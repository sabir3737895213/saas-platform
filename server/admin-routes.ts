import type { Express, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { storage } from "./storage";
import { adminMiddleware, type AdminRequest } from "./middleware/admin";
import { z } from "zod";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@whatsdash.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin1234";

function signAdminToken() {
  return jwt.sign({ role: "admin" }, process.env.JWT_SECRET!, { expiresIn: "8h" });
}

// Strip password hash from tenant output
function sanitize(t: any) {
  const { passwordHash, ...rest } = t;
  return rest;
}

export function registerAdminRoutes(app: Express) {

  // ── Admin Auth ─────────────────────────────────────────────────────────────

  app.post("/api/admin/login", (req: Request, res: Response) => {
    const { email, password } = req.body;
    if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
      return res.status(401).json({ error: "Invalid admin credentials" });
    }
    res.json({ token: signAdminToken() });
  });

  app.get("/api/admin/me", adminMiddleware(), (req: AdminRequest, res: Response) => {
    res.json({ role: "admin", email: ADMIN_EMAIL });
  });

  // ── Admin Stats ────────────────────────────────────────────────────────────

  app.get("/api/admin/stats", adminMiddleware(), async (req: AdminRequest, res: Response) => {
    try {
      res.json(await storage.getAdminStats());
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Tenants ────────────────────────────────────────────────────────────────

  app.get("/api/admin/tenants", adminMiddleware(), async (req: AdminRequest, res: Response) => {
    try {
      const list = await storage.getTenants();
      res.json(list.map(sanitize));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.patch("/api/admin/tenants/:id", adminMiddleware(), async (req: AdminRequest, res: Response) => {
    try {
      const schema = z.object({
        status: z.enum(["PENDING_PAYMENT", "ACTIVE", "SUSPENDED"]).optional(),
        plan: z.enum(["PRO", "BUSINESS"]).optional(),
      });
      const body = schema.parse(req.body);
      const updated = await storage.updateTenant(req.params.id, body as any);
      res.json(sanitize(updated));
    } catch (e: any) {
      if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/admin/tenants/:id", adminMiddleware(), async (req: AdminRequest, res: Response) => {
    try {
      await storage.deleteTenant(req.params.id);
      res.json({ ok: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Global Campaigns ───────────────────────────────────────────────────────

  app.get("/api/admin/campaigns", adminMiddleware(), async (req: AdminRequest, res: Response) => {
    try {
      res.json(await storage.getAllCampaigns());
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
}
