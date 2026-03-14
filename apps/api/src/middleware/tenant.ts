import jwt from "jsonwebtoken";
import { storage } from "@whatsdash/database";
import type { Tenant } from "@whatsdash/database";
import type { Request, Response, NextFunction } from "express";
import { PLAN_LIMITS } from "../config/limits.js";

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
      const effectiveLimit = (PLAN_LIMITS[tenant.plan ?? "PRO"] ?? PLAN_LIMITS.PRO) + (tenant.tokenTopupTotal ?? 0);
      if ((tenant.tokensUsed ?? 0) >= effectiveLimit) {
        return res.status(402).json({
          error: `AI token limit exceeded. Top up your token balance to continue.`,
          code: "LIMIT_EXCEEDED",
          tokensUsed: tenant.tokensUsed,
          limit: effectiveLimit,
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
