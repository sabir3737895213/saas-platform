(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { createServer } from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import authRouter from "./routes/auth.js";
import tenantRouter from "./routes/tenant.js";
import adminRouter from "./routes/admin.js";
import webhookRouter from "./routes/webhooks.js";
import workerRouter from "./routes/worker.js";
import emailRouter from "./routes/email.js";
import devisRouter from "./routes/devis.js";
import devisSettingsRouter from "./routes/devisSettings.js";
import { COUNTRY_PROFILES } from "./lib/countryProfiles.js";
import offersRouter from "./routes/offers.js";
import estimateRouter from "./routes/estimate.js";
import quotesRouter from "./routes/quotes.js";
import publicQuotesRouter from "./routes/publicQuotes.js";
import testRouter from "./routes/test.routes.js";
import { tenantMiddleware, jwtOnly, type AuthRequest } from "./middleware/tenant.js";
import { PLAN_LIMITS } from "./config/limits.js";
import { storage, db } from "@whatsdash/database";
import { sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { startCampaignWorker } from "@whatsdash/campaign";
import { startEmailWorker } from "./workers/email.worker.js";
import { enqueueEmailCampaign } from "./lib/emailQueue.js";
import { getResendFromEmail } from "./lib/resend-client.js";
import { insertProductSchema } from "@shared/schema";
import { getOrCreateSession, getSocketManager } from "@whatsdash/whatsapp";

const app = express();
const httpServer = createServer(app);
const API_PORT = parseInt(process.env.API_PORT ?? "3000", 10);

// ── CORS ───────────────────────────────────────────────────────────────────────
app.use(cors({ origin: [`http://localhost:${process.env.PORT ?? 5000}`, /\.replit\.app$/] }));

// ── Static: uploaded product images ───────────────────────────────────────────
const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use("/api/uploads", express.static(UPLOADS_DIR));

// ── Webhooks: raw body BEFORE express.json so Stripe sig verification works ───
app.use("/api/webhooks", express.raw({ type: "application/json" }), webhookRouter);

// ── Standard body parsing ──────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ── Public Zapier webhook receiver ────────────────────────────────────────────
app.post("/api/zapier/:token", async (req: Request, res: Response) => {
  const { token } = req.params;
  if (!token || token.length < 32) return res.status(400).json({ error: "Invalid token" });
  try {
    const row = await storage.findIntegrationByZapierToken(token);
    if (!row || !row.connected) return res.status(404).json({ error: "Unknown or inactive webhook" });
    const cfg = (row.config ?? {}) as Record<string, any>;
    const payload = req.body ?? {};
    const isTest = req.headers["x-zapier-test"] === "1";

    if (!isTest) {
      const updatedCfg = {
        ...cfg,
        last_payload_at: new Date().toISOString(),
        zap_count: ((cfg.zap_count as number) ?? 0) + 1,
      };
      await storage.updateTenantIntegration(row.tenantId, "Zapier", {
        config: updatedCfg,
        lastSyncAt: new Date(),
      });
      await storage.addIntegrationLog({
        tenantId: row.tenantId,
        integrationName: "Zapier",
        eventType: "webhook_received",
        status: "ok",
        message: `Zapier payload received — keys: ${Object.keys(payload).join(", ") || "(empty)"}`,
      });
    }
    res.json({ received: true, test: isTest });
  } catch (e: any) {
    console.error("Zapier webhook error:", e.message);
    res.status(500).json({ error: "Internal error" });
  }
});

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
  const tokenLimit = (PLAN_LIMITS[safe.plan ?? "PRO"] ?? PLAN_LIMITS.PRO) + (safe.tokenTopupTotal ?? 0);
  const remainingTokens = Math.max(0, tokenLimit - (safe.tokensUsed ?? 0));
  res.json({ ...safe, tokenLimit, remainingTokens });
});

// ── Static lookup: countries list (jwtOnly — no payment/token gate needed) ────
app.get("/api/tenant/devis/countries", jwtOnly(), (_req: Request, res: Response) => {
  res.json(Object.entries(COUNTRY_PROFILES).map(([code, p]) => ({
    code,
    name: p.name,
    currency: p.currency,
    vatRate: p.vatRate,
    languages: p.languages,
  })));
});

// ── Shared constants mirrored from tenant.ts for jwtOnly bypass routes ────────
const _KNOWN_INTEGRATIONS = [
  { name: "Google Calendar", label: "Google Calendar", available: true },
  { name: "Google Sheets",   label: "Google Sheets",   available: true },
  { name: "Slack",           label: "Slack",           available: true },
  { name: "Stripe",          label: "Stripe",          available: true },
  { name: "Shopify",         label: "Shopify",         available: true },
  { name: "WooCommerce",     label: "WooCommerce",     available: true },
  { name: "HubSpot",         label: "HubSpot",         available: true },
  { name: "WordPress",       label: "WordPress",       available: true },
  { name: "Zapier",          label: "Zapier",          available: true },
  { name: "Infomaniak",      label: "Infomaniak",      available: true },
] as const;
const _INTEGRATION_MONTHLY_EUR = 7;

// ── Onboarding-safe routes (jwtOnly — no payment gate, accessible during setup) ─
// These must be registered BEFORE the tenantMiddleware router so Express
// resolves them first and never hits the payment/status gate.
app.get("/api/tenant/whatsapp/qr", jwtOnly(), (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const manager = getOrCreateSession(tenantId);
    const qrDataUrl = manager.connectionState.qrCode ?? null;
    res.json({ status: manager.getStatus(), qrDataUrl });
  } catch {
    res.json({ status: "DISCONNECTED", qrDataUrl: null });
  }
});

app.post("/api/tenant/whatsapp/session/connect", jwtOnly(), (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const manager = getOrCreateSession(tenantId);
    res.json({ connecting: true, status: manager.getStatus() });
  } catch {
    res.json({ connecting: false, error: "Failed to start session" });
  }
});

app.post("/api/tenant/whatsapp/request-pairing-code", jwtOnly(), async (req: AuthRequest, res: Response) => {
  const { phoneNumber } = req.body as { phoneNumber?: string };
  if (!phoneNumber) return res.status(400).json({ error: "phoneNumber is required" });
  try {
    const manager = getSocketManager(req.tenant!.id);
    const code = await manager.requestPairingCode(phoneNumber);
    res.json({ code });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.put("/api/tenant/profile", jwtOnly(), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await storage.getBusinessProfile(req.tenant!.id);
    const currentSource = (existing as any)?.profileSource ?? "manual";
    const nextSource = currentSource === "admin_generated" ? "mixed" : currentSource;
    res.json(await storage.upsertBusinessProfile({
      ...req.body,
      tenantId: req.tenant!.id,
      profileSource: nextSource,
    }));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

app.post("/api/tenant/products", jwtOnly(), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = insertProductSchema.omit({ tenantId: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.json(await storage.createProduct({ ...parsed.data, tenantId: req.tenant!.id }));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Integrations status — jwtOnly so payment/token gates never hide the catalog ─
// All tenants must be able to view the integrations catalog regardless of plan state.
app.get("/api/tenant/integrations/status", jwtOnly(), async (req: AuthRequest, res: Response) => {
  try {
    const rows = await storage.getTenantIntegrations(req.tenant!.id);
    const rowMap = new Map(rows.map((r) => [r.integrationName, r]));
    const integrations = _KNOWN_INTEGRATIONS.map((k) => {
      const row = rowMap.get(k.name);
      return {
        name:        k.name,
        label:       k.label,
        available:   k.available,
        connected:   row?.connected ?? false,
        connectedAt: row?.connectedAt ?? null,
        lastSyncAt:  row?.lastSyncAt ?? null,
        lastError:   row?.lastError ?? null,
        errorCount:  row?.errorCount ?? 0,
      };
    });
    const activeCount = integrations.filter((i) => i.connected).length;
    const monthlyEur  = activeCount * _INTEGRATION_MONTHLY_EUR;
    res.json({ integrations, activeCount, monthlyEur });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Tenant routes (payment & status gated) ────────────────────────────────────
app.use("/api/tenant", tenantMiddleware(), tenantRouter);

// ── Admin routes ───────────────────────────────────────────────────────────────
app.use("/api/admin", adminRouter);

// ── Public unsubscribe (no auth, token-verified) ────────────────────────────
function unsubscribeHtml(title: string, message: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family:sans-serif;text-align:center;padding:64px;background:#0f0f0f;color:#e5e5e5"><h2 style="color:#14b8a6">${title}</h2><p style="color:#aaa;max-width:400px;margin:16px auto">${message}</p></body></html>`;
}

app.get("/api/email/unsubscribe", async (req: Request, res: Response) => {
  const { c: contactId, token } = req.query as { c?: string; token?: string };
  if (!contactId || !token) {
    return res.status(400).send(unsubscribeHtml("Invalid Link", "This unsubscribe link is missing required parameters."));
  }
  const secret = process.env.SESSION_SECRET ?? "whatsdash-unsub-secret";
  const expected = crypto.createHmac("sha256", secret).update(contactId).digest("hex");
  if (expected !== token) {
    return res.status(400).send(unsubscribeHtml("Invalid Link", "This unsubscribe link is invalid or has expired."));
  }
  try {
    const contact = await storage.getContact(contactId);
    if (!contact) return res.status(404).send(unsubscribeHtml("Not Found", "Contact not found."));
    if (!contact.unsubscribedAt) await storage.unsubscribeContact(contactId);
    return res.send(unsubscribeHtml("Unsubscribed", "You have been removed from our mailing list and will no longer receive marketing emails."));
  } catch (err: any) {
    return res.status(500).send(unsubscribeHtml("Error", "Something went wrong. Please try again later."));
  }
});

app.use("/api/tenant/email", tenantMiddleware(), emailRouter);
app.use("/api/tenant/devis", tenantMiddleware(), devisRouter);
app.use("/api/tenant/devis-settings", tenantMiddleware(), devisSettingsRouter);
app.use("/api/tenant/offers", tenantMiddleware(), offersRouter);

// ── E2E Test Harness (ONLY when E2E_MODE=true) ────────────────────────────────
if (process.env.E2E_MODE === "true") {
  app.use("/api/test", testRouter);
  console.log("⚠️  E2E_MODE active — /api/test routes enabled");
}

// ── WhatsApp Worker webhook (no tenantMiddleware — uses x-worker-secret) ───────
app.use("/api/worker", workerRouter);

// ── Public: Pricing engine ─────────────────────────────────────────────────────
app.use("/api/estimate", estimateRouter);
app.use("/api/quotes", quotesRouter);
app.use("/api/public/quotes", publicQuotesRouter);

// ── Health check ───────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

// ── Global error handler ───────────────────────────────────────────────────────
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || err.statusCode || 500;
  console.error("[API Error]:", err.message);
  if (!res.headersSent) res.status(status).json({ message: err.message || "Internal Server Error" });
});

// ── Startup migrations — idempotent DDL for columns not yet in all envs ────────
async function runStartupMigrations() {
  try {
    await db.execute(sql`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`);
    await db.execute(sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT`);
    await db.execute(sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS category TEXT`);
    await db.execute(sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'`);
    await db.execute(sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT`);
    await db.execute(sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW()`);
    await db.execute(sql`ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS message TEXT`);
    await db.execute(sql`ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW()`);
    await db.execute(sql`ALTER TABLE tenants ALTER COLUMN plan SET DEFAULT 'PRO'::plan`);
    await db.execute(sql`ALTER TYPE action_type ADD VALUE IF NOT EXISTS 'DELETE'`);
    await db.execute(sql`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS phone TEXT`);
    await db.execute(sql`ALTER TABLE admin_settings ADD COLUMN IF NOT EXISTS resend_from_email TEXT`);
    await db.execute(sql`ALTER TABLE admin_settings ADD COLUMN IF NOT EXISTS openrouter_site_url TEXT`);
    await db.execute(sql`ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS response_language TEXT NOT NULL DEFAULT 'auto'`);
    await db.execute(sql`ALTER TABLE devis_settings ADD COLUMN IF NOT EXISTS custom_trades JSONB`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS password_reset_codes (
        id          VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id   VARCHAR NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        code_hash   TEXT NOT NULL,
        expires_at  TIMESTAMP NOT NULL,
        used        BOOLEAN NOT NULL DEFAULT false,
        created_at  TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS orders (
        id          VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id   VARCHAR NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        customer_id VARCHAR REFERENCES customers(id) ON DELETE SET NULL,
        product_id  VARCHAR REFERENCES products(id) ON DELETE SET NULL,
        amount      REAL NOT NULL,
        currency    VARCHAR(3) NOT NULL DEFAULT 'USD',
        status      TEXT NOT NULL DEFAULT 'pending',
        note        TEXT,
        created_at  TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
  } catch (err: any) {
    console.warn("[Migration] startup migration warning (non-fatal):", err.message);
  }
}

// ── Admin bootstrap — ensures ADMIN_EMAIL/ADMIN_PASSWORD env vars create the admin row ──
async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!email || !password) {
    console.warn("[Bootstrap] ADMIN_EMAIL or ADMIN_PASSWORD not set — skipping admin bootstrap");
    return;
  }
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await storage.getAdminByEmail(email);
    if (existing) {
      await db.execute(sql`UPDATE admins SET password_hash = ${passwordHash} WHERE id = ${existing.id}`);
      console.log(`[Bootstrap] Admin password synced for: ${email}`);
    } else {
      await storage.createAdmin({ email, passwordHash, role: "SUPERADMIN" });
      console.log(`[Bootstrap] Admin created: ${email}`);
    }
  } catch (err: any) {
    console.error("[Bootstrap] Failed to bootstrap admin:", err.message);
  }
}

// ── Start ──────────────────────────────────────────────────────────────────────
httpServer.listen({ port: API_PORT, host: "0.0.0.0" }, async () => {
  console.log(`🚀 API running on port ${API_PORT}`);
  console.log(`🔒 Multi-Tenant Environment Active`);
  await runStartupMigrations();
  await bootstrapAdmin();
  await startCampaignWorker();
  await startEmailWorker();

  // ── Scheduled email campaign fallback (runs every 60s for no-Redis envs) ───
  setInterval(async () => {
    try {
      const pending = await storage.getPendingScheduledCampaigns();
      for (const campaign of pending) {
        const contacts = await storage.getContacts(campaign.tenantId);
        const active = contacts.filter((c) => !c.unsubscribedAt);
        if (!active.length) {
          await storage.updateEmailCampaign(campaign.id, { status: "FAILED" });
          continue;
        }
        await storage.updateEmailCampaign(campaign.id, { status: "QUEUED" });
        await enqueueEmailCampaign({
          tenantId: campaign.tenantId,
          campaignId: campaign.id,
          contacts: active.map((c) => ({ id: c.id, email: c.email, firstName: c.firstName, lastName: c.lastName })),
          subject: campaign.subject,
          content: campaign.content,
          fromEmail: await getResendFromEmail(null).catch(() => process.env.RESEND_FROM_EMAIL ?? "noreply@whatsdash.app"),
        });
      }
    } catch (err: any) {
      console.error("[Scheduler] Error checking scheduled campaigns:", err.message);
    }
  }, 60_000);
});

export default app;
