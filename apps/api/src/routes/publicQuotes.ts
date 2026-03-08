import { Router, type Request, type Response } from "express";
import { db } from "@whatsdash/database";
import { quotes } from "../../../../shared/schema.js";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/:publicId", async (req: Request, res: Response) => {
  const [row] = await db.select().from(quotes).where(eq(quotes.publicId, req.params.publicId));
  if (!row) return res.status(404).json({ error: "Quote not found" });
  const d = row.data as object;
  return res.json({ publicId: row.publicId, createdAt: row.createdAt, ...d });
});

export default router;
