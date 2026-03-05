import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { createServer } from "http";
import authRouter from "./routes/auth.js";
import tenantRouter from "./routes/tenant.js";
import adminRouter from "./routes/admin.js";
import webhookRouter from "./routes/webhooks.js";
import workerRouter from "./routes/worker.js";
import { tenantMiddleware, jwtOnly, type AuthRequest } from "./middleware/tenant.js";
import { storage } from "@whatsdash/database";
import { startCampaignWorker } from "@whatsdash/campaign";

const app = express();
const httpServer = createServer(app);
const API_PORT = parseInt(process.env.API_PORT ?? "3000", 10);

// ── CORS ───────────────────────────────────────────────────────────────────────
app.use(cors({ origin: [`http://localhost:${process.env.PORT ?? 5000}`, /\.replit\.app$/] }));

// ── Webhooks: raw body BEFORE express.json so Stripe sig verification works ───
app.use("/api/webhooks", express.raw({ type: "application/json" }), webhookRouter);

// ── Standard body parsing ──────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ── Request logger ─────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    if (req.path.startsWith("/api")) {
      const duration = Date.now() - start;
      console.log(`${req.method} ${req.path} ${res.statusCode} in ${duration}ms`);
    }
  });
  next();
});

// ── Public: Auth ───────────────────────────────────────────────────────────────
app.use("/api/auth", authRouter);

// ── GET /api/tenant: jwtOnly so PENDING_PAYMENT tenants can read their status ─
app.get("/api/tenant", jwtOnly(), (req: AuthRequest, res: Response) => {
  const { passwordHash, ...safe } = req.tenant! as any;
  res.json(safe);
});

// ── Tenant routes (payment & status gated) ────────────────────────────────────
app.use("/api/tenant", tenantMiddleware(), tenantRouter);

// ── Admin routes ───────────────────────────────────────────────────────────────
app.use("/api/admin", adminRouter);

// ── WhatsApp Worker webhook (no tenantMiddleware — uses x-worker-secret) ───────
app.use("/api/worker", workerRouter);

// ── Health check ───────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || err.statusCode || 500;
  console.error("[API Error]:", err.message);
  if (!res.headersSent) res.status(status).json({ message: err.message || "Internal Server Error" });
});

// ── Start ──────────────────────────────────────────────────────────────────────
httpServer.listen({ port: API_PORT, host: "0.0.0.0" }, async () => {
  console.log(`🚀 API running on port ${API_PORT}`);
  console.log(`🔒 Multi-Tenant Environment Active`);
  await startCampaignWorker(); // no-op if REDIS_URL not set
});

export default app;
