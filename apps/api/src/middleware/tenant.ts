import jwt from "jsonwebtoken";
import { storage } from "@whatsdash/database";
import type { Tenant } from "@whatsdash/database";
import type { Request, Response, NextFunction } from "express";

const PLAN_LIMITS: Record<string, number> = {
  FREE: 100,
  PRO: 10000,
  BUSINESS: 100000,
};

export interface AuthRequest extends Request {
  tenant?: Tenant;
}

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

      if (!tenant.paymentVerified) {
        return res.status(403).json({
          error: "Payment verification required. Please complete your subscription setup.",
          code: "PAYMENT_UNVERIFIED",
        });
      }
      if (tenant.status === "SUSPENDED") {
        return res.status(403).json({
          error: "Account suspended. Please check your billing dashboard.",
          code: "SUSPENDED",
        });
      }
      if ((tenant.messagesUsed ?? 0) >= (PLAN_LIMITS[tenant.plan ?? "FREE"] ?? 500)) {
        return res.status(402).json({
          error: `Plan message limit exceeded. Please upgrade your plan.`,
          code: "LIMIT_EXCEEDED",
          messagesUsed: tenant.messagesUsed,
          limit: PLAN_LIMITS[tenant.plan ?? "FREE"],
          plan: tenant.plan,
        });
      }

      req.tenant = tenant;
      next();
    } catch (error: any) {
      if (error.name === "TokenExpiredError") return res.status(401).json({ error: "Token expired" });
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}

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
      if (error.name === "TokenExpiredError") return res.status(401).json({ error: "Token expired" });
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}
