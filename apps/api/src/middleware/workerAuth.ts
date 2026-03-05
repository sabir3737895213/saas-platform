import type { Request, Response, NextFunction } from "express";

export function workerAuth(req: Request, res: Response, next: NextFunction): void {
  const secret = process.env.WORKER_SECRET;
  if (!secret) {
    res.status(503).json({ error: "Worker secret not configured" });
    return;
  }
  if (req.headers["x-worker-secret"] !== secret) {
    res.status(401).json({ error: "Invalid worker secret" });
    return;
  }
  next();
}
