import { Router, Request, Response } from "express";
import { z } from "zod";
import { buildQuoteContext, getCatalog } from "../utils/pricingEngine.js";

const router = Router();

const lineItemSchema = z.object({
  tradeId: z.string(),
  quantity: z.number().positive(),
  pricePoint: z.enum(["low", "typical", "high"]).optional(),
  wastageFactorPct: z.number().min(0).optional(),
});

const estimateInputSchema = z.object({
  countryId: z.string().length(2).toUpperCase(),
  lineItems: z.array(lineItemSchema).min(1),
  cityType: z.enum(["capital", "majorCity", "midCity", "rural"]).optional(),
  city: z.string().optional(),
  marginPct: z.number().min(0).max(2).optional(),
  vatOverride: z.number().min(0).max(1).optional(),
});

router.post("/", (req: Request, res: Response) => {
  const parsed = estimateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }
  const result = buildQuoteContext(parsed.data);
  if ("error" in result) {
    return res.status(422).json(result);
  }
  return res.json(result);
});

router.get("/catalog", (_req: Request, res: Response) => {
  return res.json(getCatalog());
});

export default router;
