import jwt from "jsonwebtoken";
import { storage } from "../storage";
import type { Request, Response, NextFunction } from "express";
import type { Tenant } from "@shared/schema";

const PLAN_LIMITS: Record<string, number> = {
  PRO: 10000,
  BUSINESS: 100000,
};

export interface AuthRequest extends Request {
  tenant?: Tenant;
}

// ── Full middleware — status + plan limits strictly enforced ──────────────────
export function tenantMiddleware() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const token = req.headers.authorization?.split(" ")[1];
      if (!token) return res.status(401).json({ error: "Unauthorized" });

      const secret = process.env.JWT_SECRET;
      if (!secret) return res.status(500).json({ error: "Server misconfiguration" });

      const decoded = jwt.verify(token, secret) as { tenantId: string };
      const tenant = await storage.getTenant(decoded.tenantId);
      if (!tenant) return res.status(404).json({ error: "Tenant not found" });

      if (tenant.status === "PENDING_PAYMENT") {
        return res.status(403).json({
          error: "Payment required. Please complete your subscription setup.",
          code: "PENDING_PAYMENT",
        });
      }

      if (tenant.status === "SUSPENDED") {
        return res.status(403).json({
          error: "Account suspended. Please check your billing dashboard.",
          code: "SUSPENDED",
        });
      }

      if ((tenant.messagesUsed ?? 0) >= (PLAN_LIMITS[tenant.plan ?? "PRO"] ?? 10000)) {
        return res.status(402).json({
          error: "Plan message limit exceeded. Please upgrade to BUSINESS.",
          code: "LIMIT_EXCEEDED",
          messagesUsed: tenant.messagesUsed,
          limit: PLAN_LIMITS[tenant.plan ?? "PRO"],
          plan: tenant.plan,
        });
      }

      req.tenant = tenant;
      next();
    } catch (error: any) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({ error: "Token expired" });
      }
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}

// ── JWT-only middleware — validates token, attaches tenant, no status checks ──
// Used only for: GET /api/auth/me, POST /api/auth/activate, GET /api/tenant
export function jwtOnly() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const token = req.headers.authorization?.split(" ")[1];
      if (!token) return res.status(401).json({ error: "Unauthorized" });

      const secret = process.env.JWT_SECRET;
      if (!secret) return res.status(500).json({ error: "Server misconfiguration" });

      const decoded = jwt.verify(token, secret) as { tenantId: string };
      const tenant = await storage.getTenant(decoded.tenantId);
      if (!tenant) return res.status(404).json({ error: "Tenant not found" });

      req.tenant = tenant;
      next();
    } catch (error: any) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({ error: "Token expired" });
      }
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}
