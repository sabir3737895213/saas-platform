import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import { storage } from "@whatsdash/database";
import { adminMiddleware, type AdminRequest } from "../middleware/admin.js";
import { z } from "zod";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@whatsdash.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin1234";

const router = Router();

function signAdminToken() {
  return jwt.sign({ role: "admin" }, process.env.JWT_SECRET!, { expiresIn: "8h" });
}

function sanitize(t: any) {
  const { passwordHash, ...rest } = t;
  return rest;
}

router.post("/login", (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Invalid admin credentials" });
  }
  res.json({ token: signAdminToken() });
});

router.get("/me", adminMiddleware(), (req: AdminRequest, res: Response) => {
  res.json({ role: "admin", email: ADMIN_EMAIL });
});

router.get("/stats", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json(await storage.getAdminStats()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/tenants", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json((await storage.getTenants()).map(sanitize)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/tenants/:id", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const body = z.object({
      status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
      plan: z.enum(["FREE", "PRO", "BUSINESS"]).optional(),
      paymentVerified: z.boolean().optional(),
    }).parse(req.body);
    const updated = await storage.updateTenant(req.params.id, body as any);
    res.json(sanitize(updated));
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.delete("/tenants/:id", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try { await storage.deleteTenant(req.params.id); res.json({ ok: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/campaigns", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json(await storage.getAllCampaigns()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
