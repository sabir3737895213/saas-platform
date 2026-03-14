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

    const [stats, recentUsage] = await Promise.all([
      storage.getAdminStats(),
      storage.getUsageLogs(20),
    ]);

    const tokenSummary = recentUsage.slice(0, 20).map((u: any) =>
      `- [${u.purpose ?? "unknown"}] ${u.totalTokens} tok / ${u.model} / tenant:${(u.tenantId ?? "platform").slice(0, 8)}`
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
      `Est. MRR: $${stats.estimatedMRR}`,
      "",
      `=== LAST 20 AI CALLS ===`,
      tokenSummary || "No AI calls yet.",
      "",
      "Answer in English. Be concise, factual, and structured. Use bullet points for lists.",
      "When you notice anomalies (e.g. excessive token usage, suspended accounts, zero activity), flag them clearly.",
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

    const ctx = await storage.getTenantContext(req.params.id);
    const { profile, products } = ctx;

    const contextLines = [
      `Business email: ${tenant.email}`,
      tenant.phone    ? `Phone: ${tenant.phone}`       : "",
      tenant.country  ? `Country: ${tenant.country}`   : "",
      tenant.language ? `Language: ${tenant.language}` : "",
      tenant.city     ? `City: ${tenant.city}`         : "",
      tenant.plan     ? `Plan: ${tenant.plan}`         : "",
      profile?.responseLanguage && profile.responseLanguage !== "auto"
        ? `Tenant AI response language: ${profile.responseLanguage} — write all profile content in this language`
        : "",
      profile?.profession  ? `Existing profession hint: ${profile.profession}`   : "",
      profile?.description ? `Existing description hint: ${profile.description}` : "",
      (products as any[])?.length
        ? `Products: ${(products as any[]).map((p: any) => `${p.name} ($${p.price})`).join(", ")}`
        : "No products listed yet.",
    ].filter(Boolean).join("\n");

    const systemPrompt = [
      "You are a business profiling AI for WhatsDash.",
      "Generate a suggested WhatsApp AI Agent profile for the business described below.",
      "Return ONLY a valid JSON object with exactly these five string keys:",
      '{ "profession": "...", "description": "...", "offers": "...", "faq": "...", "guidelines": "..." }',
      "profession: one-line business type/role (e.g. 'Online clothing boutique')",
      "description: 2-3 sentences about what the business does and who it serves",
      "offers: bullet-style list of products or services offered",
      "faq: 3-5 common customer questions with short clear answers",
      "guidelines: 3-5 concise rules for the AI agent to follow",
      `Write in the appropriate language. Business language hint: ${tenant.language ?? "en"}, country: ${tenant.country ?? "unknown"}.`,
      "Do NOT include markdown code fences. Return raw JSON only.",
    ].join("\n");

    const { replyText, model, usage } = await callOpenRouterForAdmin({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: `Generate AI profile for this business:\n\n${contextLines}` },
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

    res.json({ profile: parsed.data, model, usage });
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
