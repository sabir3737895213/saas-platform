import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "@whatsdash/database";
import { adminMiddleware, type AdminRequest } from "../middleware/admin.js";
import { z } from "zod";

const router = Router();

function signAdminToken(adminId: string) {
  return jwt.sign({ adminId, role: "SUPERADMIN" }, process.env.JWT_SECRET!, { expiresIn: "8h" });
}

function sanitize(t: any) {
  const { passwordHash, ...rest } = t;
  return rest;
}

router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }).parse(req.body);

    const admin = await storage.getAdminByEmail(email);
    if (!admin) return res.status(401).json({ error: "Invalid admin credentials" });

    if (admin.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "Insufficient privileges" });
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid admin credentials" });

    res.json({ token: signAdminToken(admin.id) });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.get("/me", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const admin = await storage.getAdminById(req.adminId!);
    if (!admin) return res.status(404).json({ error: "Admin not found" });
    res.json({ id: admin.id, email: admin.email, role: admin.role });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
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
