import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { storage } from "@whatsdash/database";

export interface AdminRequest extends Request {
  adminId?: string;
  adminRole?: string;
  adminEmail?: string;
}

export function adminMiddleware() {
  return async (req: AdminRequest, res: Response, next: NextFunction) => {
    try {
      const token = req.headers.authorization?.split(" ")[1];
      if (!token) return res.status(401).json({ error: "Unauthorized" });

      const secret = process.env.JWT_SECRET;
      if (!secret) return res.status(500).json({ error: "Server misconfiguration" });

      const decoded = jwt.verify(token, secret) as { adminId?: string; role?: string };
      if (!decoded.adminId) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const admin = await storage.getAdminById(decoded.adminId);
      if (!admin || admin.role !== "SUPERADMIN") {
        return res.status(403).json({ error: "Admin access required" });
      }

      if (process.env.ADMIN_EMAIL && admin.email !== process.env.ADMIN_EMAIL) {
        return res.status(403).json({ error: "Forbidden: Invalid admin identity" });
      }

      req.adminId = admin.id;
      req.adminRole = admin.role;
      req.adminEmail = admin.email;
      next();
    } catch (error: any) {
      if (error.name === "TokenExpiredError") return res.status(401).json({ error: "Token expired" });
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}
