import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";

export interface AdminRequest extends Request {
  admin?: { role: string };
}

export function adminMiddleware() {
  return (req: AdminRequest, res: Response, next: NextFunction) => {
    try {
      const token = req.headers.authorization?.split(" ")[1];
      if (!token) return res.status(401).json({ error: "Unauthorized" });

      const secret = process.env.JWT_SECRET;
      if (!secret) return res.status(500).json({ error: "Server misconfiguration" });

      const decoded = jwt.verify(token, secret) as { role?: string };
      if (decoded.role !== "admin") {
        return res.status(403).json({ error: "Admin access required" });
      }

      req.admin = { role: decoded.role };
      next();
    } catch (error: any) {
      if (error.name === "TokenExpiredError") return res.status(401).json({ error: "Token expired" });
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}
