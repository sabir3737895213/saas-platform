import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "@whatsdash/database";
import { adminMiddleware, type AdminRequest } from "../middleware/admin.js";
import { callOpenRouterForAdmin } from "../services/aiGateway.js";
import { z } from "zod";
import { encryptSecret, maskSecret } from "../lib/secrets-crypto.js";
import { getOpenRouterKey } from "../lib/openrouter-client.js";
import { createResendClient, getResendApiKey, getResendFromEmail } from "../lib/resend-client.js";

const router = Router();

function signAdminToken(adminId: string) {
  return jwt.sign({ adminId, role: "SUPERADMIN" }, process.env.JWT_SECRET!, { expiresIn: "8h" });
}

function sanitize(t: any) {
  const { passwordHash, ...rest } = t;
  return rest;
}

router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }).parse(req.body);

    const admin = await storage.getAdminByEmail(email);
    if (!admin) return res.status(401).json({ error: "Invalid admin credentials" });

    if (admin.role !== "SUPERADMIN") {
      return res.status(403).json({ error: "Insufficient privileges" });
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid admin credentials" });

    res.json({ token: signAdminToken(admin.id) });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.get("/me", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const admin = await storage.getAdminById(req.adminId!);
    if (!admin) return res.status(404).json({ error: "Admin not found" });
    res.json({ id: admin.id, email: admin.email, role: admin.role });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.get("/stats", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json(await storage.getAdminStats()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/tenants", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json((await storage.getTenants()).map(sanitize)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/tenants/:id", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const body = z.object({
      status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
      plan: z.enum(["FREE", "PRO", "BUSINESS"]).optional(),
      paymentVerified: z.boolean().optional(),
    }).parse(req.body);
    const tenant = await storage.getTenant(req.params.id);
    const updated = await storage.updateTenant(req.params.id, body as any);

    if (body.status === "ACTIVE") {
      await storage.createAuditLog({
        adminEmail: req.adminEmail!,
        actionType: "ACTIVATE",
        tenantId: req.params.id,
        note: `Status set to ACTIVE for ${tenant?.email ?? req.params.id}`,
      });
    } else if (body.status === "SUSPENDED") {
      await storage.createAuditLog({
        adminEmail: req.adminEmail!,
        actionType: "SUSPEND",
        tenantId: req.params.id,
        note: `Status set to SUSPENDED for ${tenant?.email ?? req.params.id}`,
      });
    } else if (body.plan) {
      await storage.createAuditLog({
        adminEmail: req.adminEmail!,
        actionType: "UPDATE_SETTINGS",
        tenantId: req.params.id,
        note: `Plan changed to ${body.plan} for ${tenant?.email ?? req.params.id}`,
      });
    }

    res.json(sanitize(updated));
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.patch("/tenants/:id/payment-verified", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { verified } = z.object({ verified: z.boolean() }).parse(req.body);

    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) return res.status(404).json({ error: "Tenant not found" });

    const updated = await storage.updateTenant(req.params.id, { paymentVerified: verified });

    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: verified ? "SET_PAID" : "SUSPEND",
      tenantId: req.params.id,
      note: verified
        ? `Payment verified for ${tenant.email}`
        : `Payment unverified (suspended) for ${tenant.email}`,
    });

    res.json(sanitize(updated));
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.post("/tenants/:id/topup", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { amount } = z.object({
      amount: z.number().int().positive().max(10_000_000),
    }).parse(req.body);

    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) return res.status(404).json({ error: "Tenant not found" });

    const currentTopup = tenant.tokenTopupTotal ?? 0;
    const newTopup = currentTopup + amount;
    const updated = await storage.updateTenant(req.params.id, { tokenTopupTotal: newTopup } as any);

    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "TOP_UP",
      tenantId: req.params.id,
      deltaTokens: amount,
      note: `Admin top-up of ${amount.toLocaleString()} tokens for ${tenant.email} (tokenTopupTotal: ${currentTopup} → ${newTopup})`,
    });

    res.json({ ok: true, deltaTokens: amount, tokenTopupTotal: newTopup, tenant: sanitize(updated) });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.get("/audit-logs", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const logs = await storage.getAuditLogs();
    res.json(logs);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.get("/usage-logs", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json(await storage.getUsageLogs()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/tenants/:id/usage-logs", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try { res.json(await storage.getTenantUsageLogs(req.params.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

const WINDOW_MS: Record<string, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d":   7 * 24 * 60 * 60 * 1000,
  "1m":  30 * 24 * 60 * 60 * 1000,
  "1y": 365 * 24 * 60 * 60 * 1000,
};

router.get("/billing-overview", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const window = String(req.query.window ?? "7d");
    const ms = WINDOW_MS[window] ?? WINDOW_MS["7d"];
    res.json(await storage.getAdminBillingOverview(ms));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/tenants/:id", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "DELETE",
      tenantId: req.params.id,
      note: `Tenant deleted: ${tenant?.name ?? "unknown"} (${tenant?.email ?? req.params.id})`,
    });
    await storage.deleteTenant(req.params.id);
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/campaigns", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json(await storage.getAllCampaigns()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/email/stats", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try { res.json(await storage.getAdminEmailStats()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Admin Platform Settings ─────────────────────────────────────────────────
router.get("/settings", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const s = await storage.getAdminSettings();
    if (!s) return res.status(404).json({ error: "No admin settings found" });
    const { adminEmail: _ae, ...safe } = s as any;
    res.json(safe);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/settings", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const body = z.object({
      defaultModel: z.string().min(1).optional(),
      providerTokenCostPer1M: z.string().optional(),
      markupPct: z.string().optional(),
      sellTokenPricePer1M: z.string().optional(),
      currency: z.string().length(3).optional(),
      resendFromEmail: z.string().email().or(z.literal("")).optional(),
      openrouterSiteUrl: z.string().url().or(z.literal("")).optional(),
      tenantAiGlobalPrompt: z.string().optional(),
    }).parse(req.body);

    await storage.updateAdminSettings(body);

    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: `Platform settings updated: ${Object.keys(body).join(", ")}`,
    });

    const updated = await storage.getAdminSettings();
    const { adminEmail: _ae, ...safe } = updated as any;
    res.json(safe);
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.post("/ai-chat", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { messages } = z.object({
      messages: z.array(z.object({ role: z.string(), content: z.string() })).min(1).max(50),
    }).parse(req.body);

    const [stats, recentUsage, billing] = await Promise.all([
      storage.getAdminStats(),
      storage.getUsageLogs(20),
      storage.getAdminBillingOverview(7 * 24 * 60 * 60 * 1000),
    ]);

    const tokenSummary = recentUsage.slice(0, 20).map((u: any) =>
      `- [${u.purpose ?? "unknown"}] ${u.totalTokens} tok / ${u.model} / tenant:${(u.tenantId ?? "platform").slice(0, 8)}`
    ).join("\n");

    const top5Consumers = billing.tenants.slice(0, 5).map((t) =>
      `  • ${t.email} (${t.plan}) — used:${t.tokensUsed.toLocaleString()} remaining:${t.remaining.toLocaleString()}${t.isLowBalance ? " ⚠ LOW" : ""}`
    ).join("\n");

    const lowBalanceTenants = billing.tenants.filter((t) => t.isLowBalance).slice(0, 10).map((t) =>
      `  • ${t.email} — ${t.remaining} tokens left`
    ).join("\n");

    const purposeLines = billing.purposeBreakdown.slice(0, 6).map((p) =>
      `  • ${p.purpose}: ${p.totalTokens.toLocaleString()} tok (${p.callCount} calls)`
    ).join("\n");

    const systemPrompt = [
      "You are the WhatsDash Admin AI Agent — a read-only platform intelligence assistant.",
      "Your role: analyze platform data, explain what you see, and suggest actions.",
      "You have NO ability to mutate data. You cannot top up wallets, suspend tenants, change settings, or trigger any write operation.",
      "If asked to perform a write action, clearly state that V1 is read-only and explain what the admin should do manually.",
      "",
      `=== LIVE PLATFORM SNAPSHOT ===`,
      `Total tenants: ${stats.totalTenants}`,
      `Active: ${stats.activeTenants} | Pending: ${stats.pendingTenants} | Suspended: ${stats.suspendedTenants}`,
      `Total messages used: ${stats.totalMessagesUsed.toLocaleString()}`,
      `Total campaigns: ${stats.totalCampaigns}`,
      `Est. subscription MRR: €${stats.estimatedMRR}`,
      "",
      `=== BILLING & BALANCE (7-day window) ===`,
      `Tokens consumed in window: ${billing.totals.tokensInWindow.toLocaleString()}`,
      `Low-balance tenants: ${billing.totals.lowBalanceCount} (≤100 tokens remaining OR ≥95% used — matches tenant Critical threshold)`,
      `Active integrations across platform: ${billing.totals.activeIntegrationCount}`,
      `Integration monthly revenue: €${billing.totals.integrationMonthlyEur.toFixed(2)}`,
      "",
      `Top 5 token consumers:`,
      top5Consumers || "  No data.",
      "",
      billing.totals.lowBalanceCount > 0
        ? `Low-balance tenants:\n${lowBalanceTenants}`
        : "No low-balance tenants.",
      "",
      `Token usage by purpose (7d):`,
      purposeLines || "  No purpose data in window.",
      "",
      `=== LAST 20 AI CALLS ===`,
      tokenSummary || "No AI calls yet.",
      "",
      "Answer in English. Be concise, factual, and structured. Use bullet points for lists.",
      "When you notice anomalies (e.g. excessive token usage, low balances, suspended accounts, zero activity), flag them clearly.",
    ].join("\n");

    const fullMessages = [
      { role: "system", content: systemPrompt },
      ...messages,
    ];

    const { replyText, model, usage } = await callOpenRouterForAdmin({
      messages: fullMessages,
      purpose: "admin_ai_agent",
    });

    res.json({ replyText, model, usage });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

// ── Admin AI — Generate tenant AI profile (preview only, no DB write) ─────────
router.post("/tenants/:id/generate-profile", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) return res.status(404).json({ error: "Tenant not found" });

    // Fetch all available tenant data in parallel for full business intelligence
    const [ctx, mediaItems, devisSettings, devisList, campaigns, orders, contacts] = await Promise.all([
      storage.getTenantContext(req.params.id),
      storage.getMediaItems(req.params.id),
      storage.getDevisSettings(req.params.id),
      storage.getDevisList(req.params.id),
      storage.getCampaigns(req.params.id),
      storage.getOrders(req.params.id),
      storage.getContacts(req.params.id),
    ]);
    const { profile, products } = ctx;

    // Build priced trades and catalog from devis settings
    type CustomTrade = { key?: string; label?: string; cheap?: number; standard?: number; pro?: number };
    type CatalogService = { key?: string; label?: string };
    const pricedTrades = ((devisSettings?.customTrades as CustomTrade[] | null) ?? [])
      .filter((ct) => (ct.cheap ?? 0) > 0 || (ct.standard ?? 0) > 0 || (ct.pro ?? 0) > 0)
      .map((ct) => ct.label ?? ct.key ?? "")
      .filter(Boolean);
    const catalogLabels = ((devisSettings?.catalogServices as CatalogService[] | null) ?? [])
      .map((cs) => cs.label ?? cs.key ?? "")
      .filter(Boolean);

    // Build image portfolio summary
    const imageItems = mediaItems.filter((m) => m.mimeType.startsWith("image/"));

    // Activity signal counts
    const signals = {
      estimates:  devisList.length,
      campaigns:  campaigns.length,
      orders:     orders.length,
      contacts:   contacts.length,
      mediaItems: imageItems.length,
      products:   (products as any[]).length,
      trades:     pricedTrades.length,
    };

    // Structured Tenant Intelligence Brief for the AI
    const intelligenceBrief = [
      "=== TENANT INTELLIGENCE BRIEF ===",
      "",
      "Business Identity:",
      `  Email: ${tenant.email}`,
      tenant.phone    ? `  Phone: ${tenant.phone}`       : "",
      `  Plan: ${tenant.plan ?? "unknown"}`,
      tenant.country  ? `  Country: ${tenant.country}`   : "",
      tenant.language ? `  Language: ${tenant.language}` : "",
      tenant.city     ? `  City: ${tenant.city}`         : "",
      "",
      profile ? "Business Profile (existing AI profile — use as strong hint):" : "Business Profile: not yet configured.",
      profile?.responseLanguage && profile.responseLanguage !== "auto"
        ? `  AI response language: ${profile.responseLanguage} — write all generated content in this language`
        : "",
      profile?.profession  ? `  Profession: ${profile.profession}`   : "",
      profile?.description ? `  Description: ${profile.description}` : "",
      profile?.offers      ? `  Offers: ${profile.offers}`           : "",
      "",
      (products as any[]).length
        ? `Products (${(products as any[]).length}):\n${(products as any[]).map((p: any) => `  - ${p.name} ($${p.price})`).join("\n")}`
        : "Products: none listed.",
      "",
      pricedTrades.length
        ? `Specialised Trades (priced work this business executes):\n${pricedTrades.map((t) => `  - ${t}`).join("\n")}`
        : "Specialised Trades: none configured.",
      "",
      catalogLabels.length
        ? `Additional/Included Services:\n${catalogLabels.map((s) => `  - ${s}`).join("\n")}`
        : "",
      devisSettings?.country
        ? `Service Area (devis): ${devisSettings.country}`
        : "",
      "",
      imageItems.length
        ? `Media Portfolio (${imageItems.length} image${imageItems.length !== 1 ? "s" : ""}):\n${imageItems.map((m) => {
            const label = m.title || m.alt || m.originalName;
            return m.description ? `  - ${label}: ${m.description}` : `  - ${label}`;
          }).join("\n")}`
        : "Media Portfolio: no images uploaded yet.",
      "",
      "Activity Signals (platform usage indicators):",
      `  Estimates/Quotes created: ${signals.estimates}`,
      `  Email campaigns sent: ${signals.campaigns}`,
      `  Orders received: ${signals.orders}`,
      `  Contacts imported: ${signals.contacts}`,
      "",
      "=== END BRIEF ===",
    ].filter((l) => l !== undefined && l !== null).join("\n");

    const systemPrompt = [
      "You are a business profiling AI for WhatsDash — a WhatsApp business management SaaS.",
      "Your task: generate a rich, accurate WhatsApp AI Agent profile for the business described in the intelligence brief below.",
      "",
      "The brief contains ALL available data about this tenant from the SaaS platform. Treat it as ground truth.",
      "Synthesize ALL data sources (profile hints, products, trades, catalog, portfolio, activity) into a coherent understanding of who this business is and what they do.",
      "Do NOT cherry-pick one field — infer the real business activity from the full picture.",
      "",
      "Return ONLY a valid JSON object with exactly these five string keys:",
      '{ "profession": "...", "description": "...", "offers": "...", "faq": "...", "guidelines": "..." }',
      "",
      "profession: one-line business type/role. Be specific based on their actual trades and products (e.g. 'Tile & Renovation Contractor — Geneva, CH')",
      "description: 2-3 sentences capturing what the business does, who it serves, and what sets it apart. Use trade and portfolio data.",
      "offers: bullet-style list of their actual services and products (use trades, catalog, products, and media clues)",
      "faq: 3-5 realistic customer questions with concise answers based on actual business data",
      "guidelines: 3-5 concise rules for the AI agent to follow when responding to customers",
      "",
      `Language: write all content in the business's language. Language hint: ${tenant.language ?? "en"}, country: ${tenant.country ?? "unknown"}.`,
      "If an existing profession or description is provided, use it as a strong signal but enrich with the full context.",
      "Do NOT include markdown code fences. Return raw JSON only.",
    ].join("\n");

    const { replyText, model, usage } = await callOpenRouterForAdmin({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: intelligenceBrief },
      ],
      purpose: "admin_generate_tenant_profile",
    });

    let generated: Record<string, string>;
    try {
      const jsonMatch = replyText.match(/\{[\s\S]*\}/);
      generated = JSON.parse(jsonMatch ? jsonMatch[0] : replyText);
    } catch {
      return res.status(500).json({ error: "AI returned invalid JSON. Please try again." });
    }

    const profileShape = z.object({
      profession:  z.string().min(1),
      description: z.string().min(1),
      offers:      z.string().optional().default(""),
      faq:         z.string().optional().default(""),
      guidelines:  z.string().optional().default(""),
    });

    const parsed = profileShape.safeParse(generated);
    if (!parsed.success) {
      return res.status(500).json({ error: "AI returned unexpected format. Please try again." });
    }

    res.json({
      profile: parsed.data,
      model,
      usage,
      contextSummary: {
        productCount:  signals.products,
        tradeCount:    signals.trades,
        catalogCount:  catalogLabels.length,
        mediaCount:    signals.mediaItems,
        estimateCount: signals.estimates,
        campaignCount: signals.campaigns,
        orderCount:    signals.orders,
        contactCount:  signals.contacts,
        serviceArea:   devisSettings?.country ?? null,
      },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Admin AI — Apply generated profile to tenant (writes to DB) ───────────────
router.post("/tenants/:id/apply-profile", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const bodyShape = z.object({
      profession:  z.string().min(1),
      description: z.string().min(1),
      offers:      z.string().optional().default(""),
      faq:         z.string().optional().default(""),
      guidelines:  z.string().optional().default(""),
      model:       z.string().optional(),
    });

    const body = bodyShape.parse(req.body);
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) return res.status(404).json({ error: "Tenant not found" });

    await storage.upsertBusinessProfile({
      tenantId:              req.params.id,
      profession:            body.profession,
      description:           body.description,
      offers:                body.offers ?? "",
      faq:                   body.faq ?? "",
      guidelines:            body.guidelines ?? "",
      profileSource:         "admin_generated",
      generatedByAdminAt:    new Date(),
      generatedByAdminModel: body.model ?? null,
    } as any);

    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "APPLY_AI_PROFILE",
      tenantId:   req.params.id,
      note:       `Admin AI generated and applied AI profile for tenant ${tenant.email}`,
    });

    res.json({ ok: true });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.get("/openrouter-budget", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    let key: string;
    try {
      key = await getOpenRouterKey();
    } catch {
      return res.json({ available: false, reason: "OPENROUTER_API_KEY not configured" });
    }
    const r = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!r.ok) return res.json({ available: false, reason: `OpenRouter responded ${r.status}` });
    const body = await r.json() as any;
    res.json({ available: true, data: body.data });
  } catch (e: any) {
    res.json({ available: false, reason: e.message });
  }
});

// ── OpenRouter Secret Management ──────────────────────────────────────────────
router.get("/openrouter-secrets", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const row = await storage.getProviderSecret("openrouter", "apiKey");
    let status: { configured: boolean; hint: string | null; source: string };
    if (row) {
      status = { configured: true, hint: row.hint, source: "db" };
    } else if (process.env.OPENROUTER_API_KEY) {
      status = { configured: true, hint: maskKey(process.env.OPENROUTER_API_KEY), source: "env" };
    } else {
      status = { configured: false, hint: null, source: "none" };
    }
    res.json({ apiKey: status });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/openrouter-secrets", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { apiKey } = z.object({ apiKey: z.string().min(10) }).parse(req.body);
    const encrypted = encryptSecret(apiKey);
    const hint = maskSecret(apiKey);
    await storage.upsertProviderSecret("openrouter", "apiKey", encrypted, hint);
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: "OpenRouter API key saved to DB",
    });
    res.json({ ok: true });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.delete("/openrouter-secrets", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    await storage.deleteProviderSecret("openrouter", "apiKey");
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: "OpenRouter API key removed from DB",
    });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Provider Status ──────────────────────────────────────────────────────────
function maskKey(key: string | undefined): string | null {
  if (!key || key.length < 10) return null;
  return key.slice(0, 6) + "..." + key.slice(-4);
}

router.get("/provider-status", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const [s, stripeSecrets, orRow, resendRow] = await Promise.all([
      storage.getAdminSettings(),
      storage.getAllProviderSecrets("stripe"),
      storage.getProviderSecret("openrouter", "apiKey"),
      storage.getProviderSecret("resend", "apiKey"),
    ]);

    const dbSecretKey = stripeSecrets.find((r) => r.key === "secretKey");
    const dbWebhookSecret = stripeSecrets.find((r) => r.key === "webhookSecret");

    const stripeSecretKeyConfigured = !!(dbSecretKey || process.env.STRIPE_SECRET_KEY);
    const stripeWebhookSecretConfigured = !!(dbWebhookSecret || process.env.STRIPE_WEBHOOK_SECRET);
    const stripeSecretKeyHint = dbSecretKey?.hint ?? maskKey(process.env.STRIPE_SECRET_KEY);
    const stripeWebhookSecretHint = dbWebhookSecret?.hint ?? maskKey(process.env.STRIPE_WEBHOOK_SECRET);

    const orConfigured = !!(orRow || process.env.OPENROUTER_API_KEY);
    const orHint = orRow?.hint ?? maskKey(process.env.OPENROUTER_API_KEY);
    const orSource = orRow ? "db" : (process.env.OPENROUTER_API_KEY ? "env" : "none");

    const resendKeyConfigured = !!(resendRow || process.env.RESEND_API_KEY);

    res.json({
      openrouter: {
        configured: orConfigured,
        hint: orHint,
        source: orSource,
        model: s?.defaultModel ?? "openai/gpt-4o-mini",
        siteUrl: s?.openrouterSiteUrl ?? process.env.OPENROUTER_SITE_URL ?? null,
      },
      resend: {
        configured: resendKeyConfigured && !!(s?.resendFromEmail ?? process.env.RESEND_FROM_EMAIL),
        apiKeyConfigured: resendKeyConfigured,
        hint: resendRow?.hint ?? maskKey(process.env.RESEND_API_KEY),
        source: resendRow ? "db" : (process.env.RESEND_API_KEY ? "env" : "none"),
        fromEmail: s?.resendFromEmail ?? process.env.RESEND_FROM_EMAIL ?? null,
      },
      stripe: {
        secretKey: { configured: stripeSecretKeyConfigured, hint: stripeSecretKeyHint, source: dbSecretKey ? "db" : "env" },
        webhookSecret: { configured: stripeWebhookSecretConfigured, hint: stripeWebhookSecretHint, source: dbWebhookSecret ? "db" : "env" },
      },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Stripe Secret Management ──────────────────────────────────────────────────
const stripeSecretKeysSchema = z.object({
  secretKey: z.string().min(10).optional(),
  webhookSecret: z.string().min(10).optional(),
});

router.get("/stripe-secrets", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const rows = await storage.getAllProviderSecrets("stripe");
    const result: Record<string, { configured: boolean; hint: string | null; source: string }> = {
      secretKey: { configured: false, hint: null, source: "none" },
      webhookSecret: { configured: false, hint: null, source: "none" },
    };
    for (const row of rows) {
      result[row.key] = { configured: true, hint: row.hint, source: "db" };
    }
    if (!result.secretKey.configured && process.env.STRIPE_SECRET_KEY) {
      result.secretKey = { configured: true, hint: maskKey(process.env.STRIPE_SECRET_KEY), source: "env" };
    }
    if (!result.webhookSecret.configured && process.env.STRIPE_WEBHOOK_SECRET) {
      result.webhookSecret = { configured: true, hint: maskKey(process.env.STRIPE_WEBHOOK_SECRET), source: "env" };
    }
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/stripe-secrets", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const body = stripeSecretKeysSchema.parse(req.body);
    if (!body.secretKey && !body.webhookSecret) {
      return res.status(400).json({ error: "Provide at least one of secretKey or webhookSecret" });
    }
    const saved: string[] = [];
    if (body.secretKey) {
      const encrypted = encryptSecret(body.secretKey);
      const hint = maskSecret(body.secretKey);
      await storage.upsertProviderSecret("stripe", "secretKey", encrypted, hint);
      saved.push("secretKey");
    }
    if (body.webhookSecret) {
      const encrypted = encryptSecret(body.webhookSecret);
      const hint = maskSecret(body.webhookSecret);
      await storage.upsertProviderSecret("stripe", "webhookSecret", encrypted, hint);
      saved.push("webhookSecret");
    }
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: `Stripe secrets saved: ${saved.join(", ")}`,
    });
    res.json({ ok: true, saved });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.delete("/stripe-secrets/:key", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { key } = req.params;
    if (key !== "secretKey" && key !== "webhookSecret") {
      return res.status(400).json({ error: "key must be secretKey or webhookSecret" });
    }
    await storage.deleteProviderSecret("stripe", key);
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: `Stripe secret removed: ${key}`,
    });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Resend Secret Management ──────────────────────────────────────────────────
router.get("/resend-secrets", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const row = await storage.getProviderSecret("resend", "apiKey");
    let status: { configured: boolean; hint: string | null; source: string };
    if (row) {
      status = { configured: true, hint: row.hint, source: "db" };
    } else if (process.env.RESEND_API_KEY) {
      status = { configured: true, hint: maskKey(process.env.RESEND_API_KEY), source: "env" };
    } else {
      status = { configured: false, hint: null, source: "none" };
    }
    res.json({ apiKey: status });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/resend-secrets", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { apiKey } = z.object({ apiKey: z.string().min(10) }).parse(req.body);
    const encrypted = encryptSecret(apiKey);
    const hint = maskSecret(apiKey);
    await storage.upsertProviderSecret("resend", "apiKey", encrypted, hint);
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: "Resend API key saved to DB",
    });
    res.json({ ok: true });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.delete("/resend-secrets", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    await storage.deleteProviderSecret("resend", "apiKey");
    await storage.createAuditLog({
      adminEmail: req.adminEmail!,
      actionType: "UPDATE_SETTINGS",
      note: "Resend API key removed from DB",
    });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Billable Action Rules ─────────────────────────────────────────────────────
const BILLABLE_ACTIONS_CATALOG: Array<{ key: string; label: string; description: string; defaultCost: string }> = [
  { key: "whatsapp_reply",  label: "WhatsApp AI Reply",      description: "Token cost per WhatsApp message replied by AI (default: actual usage)",        defaultCost: "actual" },
  { key: "devis_generate",  label: "Devis Generation",       description: "Token cost per AI-generated estimate (default: actual usage)",                  defaultCost: "actual" },
  { key: "devis_assistant", label: "Devis Assistant Chat",   description: "Token cost per devis assistant message (default: actual usage)",                defaultCost: "actual" },
  { key: "ai_test",         label: "AI Test",                description: "Token cost per admin AI test call (default: actual usage)",                     defaultCost: "actual" },
  { key: "agent_test",      label: "Agent Test",             description: "Token cost per tenant AI agent test call (default: actual usage)",              defaultCost: "actual" },
  { key: "support_chat",    label: "Support Chat",           description: "Token cost per support help chat message (default: actual usage)",              defaultCost: "actual" },
  { key: "offer_parse",     label: "Offer / Product Parse",  description: "Token cost per AI offer parsing call (default: actual usage)",                  defaultCost: "actual" },
  { key: "media_upload",    label: "Media Upload",           description: "Flat token cost per media file upload (default: 50 tokens)",                   defaultCost: "50" },
  { key: "product_upload",  label: "Product Image Upload",   description: "Flat token cost per product image upload (default: 50 tokens)",                defaultCost: "50" },
];

router.get("/billable-actions", adminMiddleware(), async (_req: AdminRequest, res: Response) => {
  try {
    const dbRules = await storage.getBillableActionRules();
    const rulesMap = new Map(dbRules.map((r) => [r.actionKey, r]));
    const merged = BILLABLE_ACTIONS_CATALOG.map((c) => ({
      ...c,
      tokenCost: rulesMap.get(c.key)?.tokenCost ?? null,
      updatedAt: rulesMap.get(c.key)?.updatedAt ?? null,
    }));
    res.json(merged);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.patch("/billable-actions/:key", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const { key } = req.params;
    if (!BILLABLE_ACTIONS_CATALOG.find((c) => c.key === key)) {
      return res.status(404).json({ error: "Unknown action key" });
    }
    const { tokenCost } = req.body;
    const cost = tokenCost === null || tokenCost === "" || tokenCost === undefined
      ? null
      : parseInt(String(tokenCost), 10);
    if (cost !== null && (isNaN(cost) || cost < 0)) {
      return res.status(400).json({ error: "tokenCost must be a non-negative integer or null" });
    }
    await storage.upsertBillableActionRule(key, cost);
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Resend Connection Test ────────────────────────────────────────────────────
router.post("/test-resend", adminMiddleware(), async (req: AdminRequest, res: Response) => {
  try {
    const s = await storage.getAdminSettings();
    const fromEmail = await getResendFromEmail(s?.resendFromEmail ?? null);
    const resend = await createResendClient();
    const toEmail = req.adminEmail!;
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: toEmail,
      subject: "WhatsDash — Resend connection test",
      html: "<p>This is a test email from your <strong>WhatsDash</strong> admin panel. Resend is configured correctly.</p>",
    });
    if (error) return res.json({ ok: false, to: toEmail, error: error.message });
    res.json({ ok: true, to: toEmail, messageId: data?.id });
  } catch (e: any) {
    res.json({ ok: false, error: e.message });
  }
});

export default router;
