import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { db } from "@whatsdash/database";
import { quotes } from "../../../../shared/schema.js";
import { computeEstimate } from "../utils/pricingEngine.js";
import { eq, desc } from "drizzle-orm";

const router = Router();

const lineItemSchema = z.object({
  tradeId: z.string(),
  quantity: z.number().positive(),
  pricePoint: z.enum(["low", "typical", "high"]).optional(),
  wastageFactorPct: z.number().min(0).optional(),
});

const createQuoteSchema = z.object({
  countryId: z.string().length(2).toUpperCase(),
  cityType: z.enum(["capital", "majorCity", "midCity", "rural"]).optional(),
  marginPct: z.number().min(0).max(2).optional(),
  clientName: z.string().min(1),
  projectName: z.string().min(1),
  notes: z.string().optional(),
  lineItems: z.array(lineItemSchema).min(1),
});

router.post("/", async (req: Request, res: Response) => {
  const parsed = createQuoteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }

  const { clientName, projectName, notes, ...estimateInput } = parsed.data;

  const computed = computeEstimate(estimateInput);
  if ("error" in computed) {
    return res.status(422).json(computed);
  }

  const fullData = {
    inputs: { clientName, projectName, notes, ...estimateInput },
    ...computed,
  };

  const [row] = await db
    .insert(quotes)
    .values({
      clientName,
      projectName,
      countryId: computed.countryId,
      totalInclVat: computed.totalInclVat,
      currency: computed.currency,
      data: fullData,
    })
    .returning();

  return res.status(201).json({ quoteId: row.id, ...fullData, createdAt: row.createdAt });
});

router.get("/", async (_req: Request, res: Response) => {
  const rows = await db
    .select({
      id: quotes.id,
      clientName: quotes.clientName,
      projectName: quotes.projectName,
      countryId: quotes.countryId,
      totalInclVat: quotes.totalInclVat,
      currency: quotes.currency,
      createdAt: quotes.createdAt,
    })
    .from(quotes)
    .orderBy(desc(quotes.createdAt));

  return res.json(rows);
});

router.get("/:id", async (req: Request, res: Response) => {
  const [row] = await db.select().from(quotes).where(eq(quotes.id, req.params.id));
  if (!row) return res.status(404).json({ error: "Quote not found" });
  return res.json({ quoteId: row.id, createdAt: row.createdAt, ...(row.data as object) });
});

export default router;
