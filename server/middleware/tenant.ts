import jwt from "jsonwebtoken";
import { storage } from "../storage";
import type { Request, Response, NextFunction } from "express";
import type { Tenant } from "@shared/schema";

const PLAN_LIMITS: Record<string, number> = {
  FREE: 1000,
  PRO: 10000,
  BUSINESS: 100000,
};

export interface AuthRequest extends Request {
  tenant?: Tenant;
}

export function tenantMiddleware(options?: { checkLimit?: boolean }) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const token = req.headers.authorization?.split(" ")[1];
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        return res.status(500).json({ error: "Server misconfiguration" });
      }

      const decoded = jwt.verify(token, secret) as { tenantId: string };
      const tenant = await storage.getTenant(decoded.tenantId);

      if (!tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }
      if (tenant.status === "SUSPENDED") {
        return res.status(403).json({ error: "Account suspended" });
      }

      // Soft suspension — only block write/send operations when limit is specified
      if (options?.checkLimit) {
        const limit = PLAN_LIMITS[tenant.plan ?? "FREE"] ?? 1000;
        if ((tenant.messagesUsed ?? 0) >= limit) {
          return res.status(402).json({
            error: "Plan message limit exceeded. Please upgrade.",
            messagesUsed: tenant.messagesUsed,
            limit,
            plan: tenant.plan,
          });
        }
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
