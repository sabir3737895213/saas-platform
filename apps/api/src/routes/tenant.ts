import { Router, type Response } from "express";
import axios from "axios";
import { z } from "zod";
import { storage } from "@whatsdash/database";
import { handleIncomingMessage, callOpenRouterForTenant } from "../services/aiGateway.js";
import { getRemainingTokens } from "../services/limits.js";
import { PLAN_LIMITS } from "../config/limits.js";
import { enqueueCampaign } from "@whatsdash/campaign";
import type { AuthRequest } from "../middleware/tenant.js";

const router = Router();

function sanitize(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}

// ── Tenant profile ─────────────────────────────────────────────────────────────
router.patch("/", async (req: AuthRequest, res: Response) => {
  try {
    res.json(sanitize(await storage.updateTenant(req.tenant!.id, req.body)));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Stats ──────────────────────────────────────────────────────────────────────
router.get("/stats", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getStats(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Business Profile ───────────────────────────────────────────────────────────
router.get("/profile", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getBusinessProfile(req.tenant!.id) ?? null); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put("/profile", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.upsertBusinessProfile({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Products ───────────────────────────────────────────────────────────────────
router.get("/products", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getProducts(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/products", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createProduct({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/products/:id", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.updateProduct(req.params.id, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/products/:id", async (req: AuthRequest, res: Response) => {
  try { await storage.deleteProduct(req.params.id); res.json({ success: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Customers ──────────────────────────────────────────────────────────────────
router.get("/customers", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getCustomers(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/customers", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createCustomer({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/customers/:id", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.updateCustomer(req.params.id, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/customers/:id", async (req: AuthRequest, res: Response) => {
  try { await storage.deleteCustomer(req.params.id); res.json({ success: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Conversations ──────────────────────────────────────────────────────────────
router.get("/conversations", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getConversations(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/conversations", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createConversation({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Messages ───────────────────────────────────────────────────────────────────
router.get("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getMessages(req.params.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const { sender, content } = req.body;

    const msg = await storage.createMessage({ conversationId: req.params.id, sender, content });
    await storage.updateTenant(tenantId, { messagesUsed: (req.tenant!.messagesUsed ?? 0) + 1 });

    if (sender === "USER") {
      handleIncomingMessage(tenantId, content)
        .then((reply) => storage.createMessage({ conversationId: req.params.id, sender: "BOT", content: reply }))
        .catch((err: any) => console.warn("[AI Reply]", err.message));
    }

    res.json(msg);
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── WhatsApp Worker proxy helpers ──────────────────────────────────────────────
const WORKER_BASE_URL = (process.env.WORKER_BASE_URL ?? "").replace(/\/$/, "");
const WORKER_SECRET = process.env.WORKER_SECRET ?? "";
const WORKER_TIMEOUT = 8_000;

function workerHeaders() {
  return { "x-worker-secret": WORKER_SECRET, "Content-Type": "application/json" };
}

async function workerGet(path: string): Promise<any> {
  if (!WORKER_BASE_URL) return null;
  const resp = await axios.get(`${WORKER_BASE_URL}${path}`, {
    headers: workerHeaders(),
    timeout: WORKER_TIMEOUT,
  });
  return resp.data;
}

async function workerPost(path: string, body: Record<string, unknown> = {}): Promise<any> {
  if (!WORKER_BASE_URL) return null;
  const resp = await axios.post(`${WORKER_BASE_URL}${path}`, body, {
    headers: workerHeaders(),
    timeout: WORKER_TIMEOUT,
  });
  return resp.data;
}

// ── WhatsApp Session — all routes proxy to the standalone Worker ──────────────
// GET /whatsapp/status → Worker GET /session/status/:tenantId
router.get("/whatsapp/status", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerGet(`/session/status/${tenantId}`);
    if (!data) return res.json({ status: "DISCONNECTED", phone: null });
    res.json({ status: data.status, phone: data.phone ?? null, updatedAt: data.updatedAt });
  } catch {
    res.json({ status: "DISCONNECTED", phone: null });
  }
});

// GET /whatsapp/qr → Worker POST /session/start/:tenantId (starts if not active; idempotent)
router.get("/whatsapp/qr", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerPost(`/session/start/${tenantId}`);
    if (!data) return res.json({ status: "DISCONNECTED", qrDataUrl: null });
    res.json({ status: data.status, qrDataUrl: data.qrDataUrl ?? null, updatedAt: data.updatedAt });
  } catch {
    res.json({ status: "DISCONNECTED", qrDataUrl: null });
  }
});

// POST /session/connect → Worker POST /session/start/:tenantId (button trigger)
router.post("/session/connect", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerPost(`/session/start/${tenantId}`);
    if (!data) return res.json({ connecting: true, workerConfigured: false });
    res.json({ connecting: true, status: data.status, workerConfigured: true });
  } catch {
    res.json({ connecting: false, error: "Worker unavailable" });
  }
});

// POST /session/disconnect → Worker POST /session/stop/:tenantId
router.post("/session/disconnect", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerPost(`/session/stop/${tenantId}`);
    res.json({ connected: false, status: data?.status ?? "DISCONNECTED" });
  } catch {
    res.json({ connected: false });
  }
});

// ── Campaigns ─────────────────────────────────────────────────────────────────
router.get("/campaigns", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getCampaigns(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/campaigns", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createCampaign({ ...req.body, tenantId: req.tenant!.id, status: "PENDING" })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.updateCampaign(req.params.id, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try { await storage.deleteCampaign(req.params.id); res.json({ success: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /campaigns/:id/run — accepts optional { message } in body for broadcast text
router.post("/campaigns/:id/run", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const camp = await storage.getCampaign(req.params.id);
    if (!camp) return res.status(404).json({ error: "Campaign not found" });

    const customers = await storage.getCustomers(tenantId);
    const updated = await storage.updateCampaign(req.params.id, { status: "RUNNING", tasks: customers.length });

    await enqueueCampaign({
      campaignId: camp.id,
      tenantId,
      message: req.body?.message ?? `Campaign: ${camp.name}`,
      customerIds: customers.map((c) => c.id),
    });

    res.json(updated);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── AI Test Endpoint ────────────────────────────────────────────────────────────
router.post("/ai/test", async (req: AuthRequest, res: Response) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string" || message.trim().length === 0 || message.length > 2000) {
      return res.status(400).json({ error: "message must be a non-empty string (max 2000 chars)" });
    }

    const tenant = req.tenant!;
    const threshold = parseInt(process.env.MIN_TOKENS_THRESHOLD ?? "500", 10);
    const remaining = getRemainingTokens(tenant);

    if (remaining < threshold) {
      return res.status(402).json({
        error: "Insufficient AI credits. Please top up to continue.",
        remaining,
      });
    }

    const { replyText, model, usage, remainingTokens } = await callOpenRouterForTenant({
      tenant,
      messages: [{ role: "user", content: message.trim() }],
      purpose: "ai_test",
    });

    res.json({ reply: replyText, model, usage, remainingTokens });
  } catch (e: any) {
    console.error("[AI Test] Error:", e.message);
    const status = e.response?.status ?? 500;
    res.status(status).json({ error: e.response?.data?.error?.message ?? e.message });
  }
});

// ── WhatsApp Worker — health / backup / restore proxy ─────────────────────
// GET /whatsapp/health → Worker GET /health
router.get("/whatsapp/health", async (_req: AuthRequest, res: Response) => {
  try {
    const data = await workerGet("/health");
    if (!data) return res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
    res.json({ ok: true, ...data });
  } catch {
    res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
  }
});

// POST /whatsapp/session/backup → Worker POST /session/backup/:tenantId
router.post("/whatsapp/session/backup", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerPost(`/session/backup/${tenantId}`);
    if (!data) return res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
    res.json(data);
  } catch {
    res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
  }
});

// POST /whatsapp/session/restore → Worker POST /session/restore/:tenantId
router.post("/whatsapp/session/restore", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerPost(`/session/restore/${tenantId}`);
    if (!data) return res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
    res.json(data);
  } catch {
    res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
  }
});

// GET /whatsapp/session/backup/status → Worker GET /session/backup/status/:tenantId
router.get("/whatsapp/session/backup/status", async (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const data = await workerGet(`/session/backup/status/${tenantId}`);
    if (!data) return res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
    res.json(data);
  } catch {
    res.json({ ok: false, status: "WORKER_UNAVAILABLE" });
  }
});

// ── Locale / i18n preference ────────────────────────────────────────────────
router.patch("/settings/locale", async (req: AuthRequest, res: Response) => {
  try {
    const { locale } = z.object({
      locale: z.string().min(2).max(10),
    }).parse(req.body);

    const lang = locale.split("-")[0].toLowerCase();
    await storage.updateTenant(req.tenant!.id, {
      preferredLocale: locale,
      preferredLanguage: lang,
    } as any);

    res.json({ ok: true, preferredLocale: locale, preferredLanguage: lang });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(400).json({ error: e.message });
  }
});

// ── Metrics overview (dashboard analytics hub) ──────────────────────────────
router.get("/metrics/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const [stats, devisList, campaigns, conversations, adminSettings] = await Promise.all([
      storage.getStats(tenantId),
      storage.getDevisList(tenantId),
      storage.getCampaigns(tenantId),
      storage.getConversations(tenantId),
      storage.getAdminSettings(),
    ]);

    const plan = req.tenant!.plan ?? "FREE";
    const LIMITS: Record<string, number> = { FREE: 100_000, PRO: 10_000_000, BUSINESS: 100_000_000 };
    const planLimit      = LIMITS[plan] ?? LIMITS.FREE;
    const tokensUsed     = stats.tokensUsed;
    const tokensRemaining = Math.max(0, planLimit - tokensUsed);
    const tokenLimitPct  = planLimit > 0 ? Math.min(Math.round((tokensUsed / planLimit) * 100), 100) : 0;

    const sellPricePer1M = parseFloat(adminSettings?.sellTokenPricePer1M ?? "0.75");
    const currency       = adminSettings?.currency ?? "EUR";
    const estimatedCost  = (tokensUsed * (sellPricePer1M / 1_000_000)).toFixed(2);

    const now            = new Date();
    const firstOfMonth   = new Date(now.getFullYear(), now.getMonth(), 1);
    const devisThisMo    = devisList.filter((d: any) => d.createdAt && new Date(d.createdAt) >= firstOfMonth);
    const devisRevenue   = devisThisMo.reduce((s: number, d: any) => s + parseFloat(String(d.total ?? "0")), 0);

    // 7-day conversation chart
    const days: { label: string; date: string; value: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ date: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en", { weekday: "short" }), value: 0 });
    }
    conversations.forEach((c: any) => {
      const key  = new Date(c.updatedAt ?? "").toISOString().slice(0, 10);
      const slot = days.find((d) => d.date === key);
      if (slot) slot.value++;
    });

    const running   = campaigns.filter((c: any) => c.status === "RUNNING").length;
    const completed = campaigns.filter((c: any) => c.status === "COMPLETED").length;
    const other     = campaigns.length - running - completed;

    res.json({
      kpis: {
        totalCustomers:        stats.totalCustomers,
        activeConversations:   stats.activeConversations,
        totalCampaigns:        stats.totalCampaigns,
        messagesUsed:          stats.messagesUsed,
        tokensUsed,
        tokensRemaining,
        tokenLimitPct,
        planLimit,
        devisTotal:            devisList.length,
        devisThisMonth:        devisThisMo.length,
        devisRevenueThisMonth: devisRevenue.toFixed(2),
        estimatedCost,
        currency,
      },
      charts: {
        activity7d:        days,
        campaignBreakdown: [
          { name: "Running",   value: running },
          { name: "Completed", value: completed },
          { name: "Other",     value: other },
        ],
      },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Token usage billing summary ─────────────────────────────────────────────
router.get("/billing/usage-summary", async (req: AuthRequest, res: Response) => {
  try {
    const tenant = req.tenant!;
    const adminSettings = await storage.getAdminSettings();
    const plan = tenant.plan ?? "FREE";
    const tokensUsed = tenant.tokensUsed ?? 0;
    const planLimit = PLAN_LIMITS[plan as keyof typeof PLAN_LIMITS] ?? PLAN_LIMITS.FREE;
    const remainingTokens = Math.max(0, planLimit - tokensUsed);

    const sellPricePer1M = parseFloat(adminSettings?.sellTokenPricePer1M ?? "0.75");
    const currency = adminSettings?.currency ?? "EUR";
    const estimatedCost = +(tokensUsed * (sellPricePer1M / 1_000_000)).toFixed(4);

    res.json({
      plan,
      tokensUsed,
      planLimit,
      remainingTokens,
      estimatedCost,
      currency,
      sellTokenPricePer1M: sellPricePer1M,
      note: "Indicative cost. Final invoice will be issued separately.",
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Support Chat ───────────────────────────────────────────────────────────────
router.post("/support-chat", async (req: AuthRequest, res: Response) => {
  try {
    const { messages } = z.object({
      messages: z.array(z.object({ role: z.string(), content: z.string() })).min(1).max(50),
    }).parse(req.body);

    const systemPrompt = [
      "You are the WhatsDash Support Assistant — a helpful, professional support bot.",
      "You help tenants with: workspace setup, AI credits and usage, Devis/estimate tools, WhatsApp connection, billing questions, and general troubleshooting.",
      "Keep answers concise and practical. Use bullet points for steps when listing instructions.",
      "",
      "NAVIGATION GUIDE (suggest these paths when relevant):",
      "- WhatsApp connection issues → /whatsapp",
      "- AI usage and credits → /billing",
      "- Devis/estimate tools → /devis-builder or /devis",
      "- Company profile and settings → /company-profile",
      "- Pricing plans and pricing configuration → /company-pricing",
      "- Campaign management → /campaigns",
      "",
      "STRICT RULES:",
      "- You are read-only. You cannot make any changes to the user's account, settings, or data.",
      "- For plan upgrades, top-ups, or billing changes, direct the user to the Billing page.",
      "- Never invent feature names, prices, or platform capabilities.",
      "- If you do not know the answer, say so clearly and suggest contacting platform support.",
    ].join("\n");

    const fullMessages = [
      { role: "system", content: systemPrompt },
      ...messages,
    ];

    const { replyText, model, usage, remainingTokens } = await callOpenRouterForTenant({
      tenant: req.tenant!,
      messages: fullMessages,
      purpose: "support_chat",
    });

    res.json({ replyText, model, usage, remainingTokens });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    if (e.message?.includes("INSUFFICIENT_CREDITS")) return res.status(402).json({ error: e.message, code: "INSUFFICIENT_CREDITS" });
    res.status(500).json({ error: e.message });
  }
});

export default router;
