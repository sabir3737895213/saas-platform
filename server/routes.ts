import type { Express, Response } from "express";
import type { Server } from "http";
import authRouter from "./routes/auth";
import tenantRouter from "./routes/tenant";
import adminRouter from "./routes/admin";
import { tenantMiddleware, jwtOnly, type AuthRequest } from "./middleware/tenant";
import { storage } from "./storage";

function sanitizeTenant(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // ── Public: Auth ────────────────────────────────────────────────────────────
  app.use("/api/auth", authRouter);

  // ── GET /api/tenant — jwtOnly so PENDING_PAYMENT tenants can read status ───
  // Must be registered BEFORE the tenantMiddleware-guarded router below.
  app.get("/api/tenant", jwtOnly(), (req: AuthRequest, res: Response) => {
    res.json(sanitizeTenant(req.tenant!));
  });

  // ── Tenant routes (Payment & status gated) ─────────────────────────────────
  app.use("/api/tenant", tenantMiddleware(), tenantRouter);

  // ── Admin routes (per-route adminMiddleware inside the router) ──────────────
  app.use("/api/admin", adminRouter);

  return httpServer;
}
