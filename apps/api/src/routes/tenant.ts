import { Router, type Response } from "express";
import axios from "axios";
import { z } from "zod";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { storage } from "@whatsdash/database";
import { insertCustomerSchema, insertProductSchema, insertOrderSchema, insertCampaignSchema } from "@shared/schema";

import { handleIncomingMessage, callOpenRouterForTenant, buildTenantSystemPrompt } from "../services/aiGateway.js";
import { getRemainingTokens, BILLABLE_PURPOSES, FLAT_UPLOAD_TOKENS } from "../services/limits.js";
import { PLAN_LIMITS } from "../config/limits.js";
import { createStripeClient, isStripeConfigured } from "../lib/stripe-client.js";
import { enqueueCampaign } from "@whatsdash/campaign";
import {
  isGoogleConfigured,
  buildOAuthUrl,
  validateOAuthState,
  extractTenantIdFromState,
  exchangeCode,
  getValidAccessToken,
  listCalendars,
  fetchUpcomingEvents,
  encryptTokensIntoConfig,
  type GCalConfig,
} from "../lib/google-calendar.js";
import {
  isGoogleConfigured as isSheetsConfigured,
  buildOAuthUrl as buildSheetsOAuthUrl,
  validateOAuthState as validateSheetsState,
  extractTenantIdFromState as extractSheetstenantId,
  exchangeCode as exchangeSheetsCode,
  getValidAccessToken as getSheetsToken,
  listSpreadsheets,
  listSheets,
  checkConnection as checkSheetsConnection,
  encryptTokensIntoConfig as encryptSheetsTokens,
  type GSheetsConfig,
} from "../lib/google-sheets.js";
import {
  isSlackConfigured,
  buildOAuthUrl as buildSlackOAuthUrl,
  validateOAuthState as validateSlackState,
  extractTenantIdFromState as extractSlackTenantId,
  exchangeCode as exchangeSlackCode,
  getBotToken,
  authTest as slackAuthTest,
  listChannels as listSlackChannels,
  encryptInstallIntoConfig,
  type SlackConfig,
} from "../lib/slack.js";
import {
  isStripeConnectConfigured,
  buildOAuthUrl as buildStripeOAuthUrl,
  validateOAuthState as validateStripeState,
  extractTenantIdFromState as extractStripeTenantId,
  exchangeCode as exchangeStripeCode,
  getAccessToken as getStripeAccessToken,
  fetchAccount as fetchStripeAccount,
  encryptInstallIntoConfig as encryptStripeInstall,
  type StripeConnectConfig,
} from "../lib/stripe-connect.js";
import {
  isWordPressConfigured,
  encryptAppPassword as encryptWpAppPassword,
  getAppPassword    as getWpAppPassword,
  normaliseSiteUrl  as normaliseWpUrl,
  fetchSiteInfo     as fetchWpSiteInfo,
  fetchCurrentUser  as fetchWpCurrentUser,
  type WordPressConfig,
} from "../lib/wordpress.js";
import {
  isHubSpotConfigured,
  buildAuthUrl   as buildHubSpotAuthUrl,
  extractTenantIdFromState as extractHubSpotTenantId,
  validateOAuthState as validateHubSpotState,
  exchangeCode   as exchangeHubSpotCode,
  refreshTokens  as refreshHubSpotTokens,
  encryptTokensIntoConfig as encryptHubSpotTokens,
  getAccessToken  as getHubSpotAccessToken,
  getRefreshTokenValue as getHubSpotRefreshToken,
  isTokenExpiringSoon as isHubSpotTokenExpiring,
  fetchTokenInfo  as fetchHubSpotTokenInfo,
  fetchAccountDetails as fetchHubSpotAccountDetails,
  type HubSpotConfig,
} from "../lib/hubspot.js";
import {
  isInfomaniakConfigured,
  encryptToken as encryptInfomaniakToken,
  getToken as getInfomaniakToken,
  fetchProfile as fetchInfomaniakProfile,
  type InfomaniakConfig,
} from "../lib/infomaniak.js";
import {
  isZapierConfigured,
  generateWebhookToken,
  buildWebhookUrl,
  type ZapierConfig,
} from "../lib/zapier.js";
import {
  isWooCommerceConfigured,
  normalizeSiteUrl as normalizeWooUrl,
  isValidSiteUrl as isValidWooUrl,
  encryptCredentials as encryptWooCredentials,
  getCredentials as getWooCredentials,
  fetchStoreInfo as fetchWooStoreInfo,
  type WooCommerceConfig,
} from "../lib/woocommerce.js";
import {
  isShopifyConfigured,
  normalizeShopDomain,
  isValidShopDomain,
  buildOAuthUrl as buildShopifyOAuthUrl,
  validateOAuthState as validateShopifyState,
  validateShopifyHmac,
  extractTenantIdFromState as extractShopifyTenantId,
  exchangeCode as exchangeShopifyCode,
  getAccessToken as getShopifyAccessToken,
  fetchShopInfo,
  encryptAccessToken as encryptShopifyToken,
  type ShopifyConfig,
} from "../lib/shopify.js";

const TOKEN_PACKS = {
  starter: { label: "Starter",    tokens: 10_000,  price: 10  },
  growth:  { label: "Growth",     tokens: 50_000,  price: 50  },
  scale:   { label: "Scale",      tokens: 200_000, price: 200 },
  power:   { label: "Power",      tokens: 500_000, price: 500 },
} as const;
type PackKey = keyof typeof TOKEN_PACKS;

const PRODUCT_UPLOADS_DIR = path.resolve(process.cwd(), "uploads", "products");
fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PRODUCT_UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "");
    const unique = crypto.randomBytes(12).toString("hex");
    cb(null, `${unique}${ext}`);
  },
});
const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  },
});
import { getSocketManager, getOrCreateSession, removeSocketManager } from "@whatsdash/whatsapp";
import type { AuthRequest } from "../middleware/tenant.js";

// ── Media upload storage ──────────────────────────────────────────────────────
const MEDIA_UPLOADS_DIR = path.resolve(process.cwd(), "uploads", "media");
fs.mkdirSync(MEDIA_UPLOADS_DIR, { recursive: true });

const mediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MEDIA_UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "");
    const unique = crypto.randomBytes(12).toString("hex");
    cb(null, `${unique}${ext}`);
  },
});
const mediaUpload = multer({
  storage: mediaStorage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "application/pdf"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, MP4, PDF"));
  },
});

const router = Router();

async function processInboundMessage(tenantId: string, from: string, text: string) {
  let customer = await storage.getCustomerByPhone(tenantId, from);
  if (!customer) {
    customer = await storage.createCustomer({ tenantId, phone: from, name: null });
  }
  let conv = await storage.getConversationByCustomer(tenantId, customer.id);
  if (!conv) {
    conv = await storage.createConversation({ tenantId, customerId: customer.id });
  }
  const userMessage = await storage.createMessage({ conversationId: conv.id, sender: "USER", content: text });
  const reply = await handleIncomingMessage(tenantId, text, customer);
  const botMessage = await storage.createMessage({ conversationId: conv.id, sender: "BOT", content: reply });
  return { customer, conversation: conv, userMessage, botMessage };
}

async function wireInboundPersistence(tenantId: string, manager: any) {
  if (manager.listenerCount("message") > 0) return;
  manager.on("message", async (msg: { from: string; text: string }) => {
    try {
      await processInboundMessage(tenantId, msg.from, msg.text);
    } catch (err: any) {
      console.error(`[WhatsApp Inbound] Tenant ${tenantId}:`, err.message);
    }
  });
}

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

// ── Products ───────────────────────────────────────────────────────────────────
router.post("/products/upload-image", imageUpload.single("image"), async (req: AuthRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: "No image uploaded" });
  const diskPath = path.join(PRODUCT_UPLOADS_DIR, req.file.filename);

  const productUploadCost = (await storage.getBillableActionCost(BILLABLE_PURPOSES.PRODUCT_UPLOAD).catch(() => null)) ?? FLAT_UPLOAD_TOKENS;
  const remaining = getRemainingTokens(req.tenant!);
  if (remaining < productUploadCost) {
    try { fs.unlinkSync(diskPath); } catch {}
    return res.status(402).json({ error: "Insufficient token balance. Please top up to upload files." });
  }

  try {
    await storage.deductTokensAndLog(req.tenant!.id, {
      model: "platform",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: productUploadCost,
      purpose: BILLABLE_PURPOSES.PRODUCT_UPLOAD,
    });
    const url = `/api/uploads/products/${req.file.filename}`;
    res.json({ url });
  } catch (e: any) {
    try { fs.unlinkSync(diskPath); } catch {}
    res.status(500).json({ error: "Upload billing failed. Please try again." });
  }
});

router.get("/products", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getProducts(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/products", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = insertProductSchema.omit({ tenantId: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.json(await storage.createProduct({ ...parsed.data, tenantId: req.tenant!.id }));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/products/:id", async (req: AuthRequest, res: Response) => {
  try {
    const product = await storage.getProduct(req.params.id);
    if (!product || product.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Product not found" });
    const { tenantId: _, ...body } = req.body;
    const parsed = insertProductSchema.omit({ tenantId: true }).partial().safeParse(body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.json(await storage.updateProduct(req.params.id, parsed.data));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/products/:id", async (req: AuthRequest, res: Response) => {
  try {
    const product = await storage.getProduct(req.params.id);
    if (!product || product.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Product not found" });
    await storage.deleteProduct(req.params.id);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Media Library ─────────────────────────────────────────────────────────────
router.get("/media", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getMediaItems(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/media/upload", (req: AuthRequest, res: Response) => {
  mediaUpload.single("file")(req as any, res as any, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const diskPath = path.join(MEDIA_UPLOADS_DIR, req.file.filename);

    const mediaUploadCost = (await storage.getBillableActionCost(BILLABLE_PURPOSES.MEDIA_UPLOAD).catch(() => null)) ?? FLAT_UPLOAD_TOKENS;
    const remaining = getRemainingTokens(req.tenant!);
    if (remaining < mediaUploadCost) {
      try { fs.unlinkSync(diskPath); } catch {}
      return res.status(402).json({ error: "Insufficient token balance. Please top up to upload files." });
    }

    let item: Awaited<ReturnType<typeof storage.createMediaItem>> | undefined;
    try {
      const url = `/api/uploads/media/${req.file.filename}`;
      item = await storage.createMediaItem({
        tenantId:     req.tenant!.id,
        filename:     req.file.filename,
        originalName: req.file.originalname,
        mimeType:     req.file.mimetype,
        size:         req.file.size,
        url,
        alt: (req.body?.alt as string | undefined) ?? null,
      });
    } catch (e: any) {
      try { fs.unlinkSync(diskPath); } catch {}
      return res.status(500).json({ error: e.message });
    }

    try {
      await storage.deductTokensAndLog(req.tenant!.id, {
        model: "platform",
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: mediaUploadCost,
        purpose: BILLABLE_PURPOSES.MEDIA_UPLOAD,
      });
    } catch (e: any) {
      try { fs.unlinkSync(diskPath); } catch {}
      try { await storage.deleteMediaItem(item!.id); } catch {}
      return res.status(500).json({ error: "Upload billing failed. Please try again." });
    }

    res.json(item);
  });
});

router.delete("/media/:id", async (req: AuthRequest, res: Response) => {
  try {
    const items = await storage.getMediaItems(req.tenant!.id);
    const item = items.find((m) => m.id === req.params.id);
    if (!item) return res.status(404).json({ error: "Media item not found" });
    // Remove file from disk (silent failure if already gone)
    const diskPath = path.join(MEDIA_UPLOADS_DIR, item.filename);
    try { fs.unlinkSync(diskPath); } catch {}
    await storage.deleteMediaItem(req.params.id);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/media/:id", async (req: AuthRequest, res: Response) => {
  try {
    const items = await storage.getMediaItems(req.tenant!.id);
    const item = items.find((m) => m.id === req.params.id);
    if (!item) return res.status(404).json({ error: "Media item not found" });
    const { title, description } = req.body as { title?: string; description?: string };
    const updated = await storage.updateMediaItem(req.params.id, {
      title:       typeof title === "string"       ? title.trim()       || null : undefined,
      description: typeof description === "string" ? description.trim() || null : undefined,
    });
    res.json(updated);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Integrations ──────────────────────────────────────────────────────────────
const INTEGRATION_MONTHLY_EUR = 7;

const KNOWN_INTEGRATIONS = [
  { name: "Google Calendar", label: "Google Calendar", available: true  },
  { name: "Google Sheets",   label: "Google Sheets",   available: true  },
  { name: "Slack",           label: "Slack",           available: true  },
  { name: "Stripe",          label: "Stripe",          available: true  },
  { name: "Shopify",         label: "Shopify",         available: true  },
  { name: "WooCommerce",     label: "WooCommerce",     available: true  },
  { name: "HubSpot",         label: "HubSpot",         available: true  },
  { name: "WordPress",       label: "WordPress",       available: true  },
  { name: "Zapier",          label: "Zapier",          available: true  },
  { name: "Infomaniak",      label: "Infomaniak",      available: true  },
] as const;

const GCAL_NAME = "Google Calendar";

function gcalRedirectUri(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.get("host") ?? "localhost";
  return `${proto}://${host}/api/tenant/integrations/google-calendar/oauth/callback`;
}

// ── Google Calendar: OAuth start ──────────────────────────────────────────────
router.get("/integrations/google-calendar/oauth/start", async (req: AuthRequest, res: Response) => {
  try {
    if (!isGoogleConfigured()) {
      return res.redirect("/integrations?gcal=misconfigured");
    }
    const url = buildOAuthUrl(req.tenant!.id, gcalRedirectUri(req));
    res.redirect(url);
  } catch (e: any) {
    res.redirect(`/integrations?gcal=error&msg=${encodeURIComponent(e.message)}`);
  }
});

// ── Google Calendar: OAuth callback (browser redirect — no auth header) ────────
router.get("/integrations/google-calendar/oauth/callback", async (req: any, res: Response) => {
  const { code, state, error } = req.query as Record<string, string>;
  const tenantId = state ? extractTenantIdFromState(state) : null;
  try {
    if (error) throw new Error(`Google denied access: ${error}`);
    if (!code || !state || !tenantId) throw new Error("Missing OAuth parameters");
    if (!validateOAuthState(state, tenantId)) throw new Error("Invalid or expired OAuth state");

    const redirectUri = gcalRedirectUri(req);
    const tokens = await exchangeCode(code, redirectUri);

    const existing = await storage.getTenantIntegration(tenantId, GCAL_NAME);
    const existingConfig = (existing?.config ?? {}) as GCalConfig;
    const newConfig = encryptTokensIntoConfig(existingConfig, tokens);

    await storage.setTenantIntegrationStatus(tenantId, GCAL_NAME, true);
    await storage.updateTenantIntegration(tenantId, GCAL_NAME, {
      config: newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId,
      integrationName: GCAL_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected Google Calendar for ${tokens.email}`,
    });
    res.redirect("/integrations?gcal=connected");
  } catch (e: any) {
    if (tenantId) {
      await storage.addIntegrationLog({
        tenantId,
        integrationName: GCAL_NAME,
        eventType: "connect",
        status: "error",
        message: e.message,
      }).catch(() => {});
    }
    res.redirect(`/integrations?gcal=error&msg=${encodeURIComponent(e.message)}`);
  }
});

// ── Google Calendar: safe status ──────────────────────────────────────────────
router.get("/integrations/google-calendar/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GCAL_NAME);
    const cfg = (row?.config ?? {}) as GCalConfig;
    res.json({
      connected:              row?.connected ?? false,
      configured:             isGoogleConfigured(),
      account_email:          cfg.account_email ?? null,
      selected_calendar_id:   cfg.selected_calendar_id ?? null,
      selected_calendar_name: cfg.selected_calendar_name ?? null,
      sync_direction:         cfg.sync_direction ?? "read",
      token_expiry_at:        cfg.token_expiry_at ?? null,
      connectedAt:            row?.connectedAt ?? null,
      lastSyncAt:             row?.lastSyncAt ?? null,
      lastError:              row?.lastError ?? null,
      errorCount:             row?.errorCount ?? 0,
      upcoming_events_count:  cfg.upcoming_events_count ?? null,
      next_event_summary:     cfg.next_event_summary ?? null,
      next_event_at:          cfg.next_event_at ?? null,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Google Calendar: list calendars ───────────────────────────────────────────
router.get("/integrations/google-calendar/calendars", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GCAL_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as GCalConfig;
    const accessToken = await getValidAccessToken(cfg);
    const calendars = await listCalendars(accessToken);
    res.json(calendars);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Google Calendar: save settings ────────────────────────────────────────────
router.patch("/integrations/google-calendar/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GCAL_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });

    const schema = z.object({
      selected_calendar_id:   z.string().min(1),
      selected_calendar_name: z.string().optional(),
    });
    const body = schema.parse(req.body);

    const cfg = (row.config ?? {}) as GCalConfig;
    const updatedConfig: GCalConfig = {
      ...cfg,
      selected_calendar_id:   body.selected_calendar_id,
      selected_calendar_name: body.selected_calendar_name ?? body.selected_calendar_id,
    };
    await storage.updateTenantIntegration(req.tenant!.id, GCAL_NAME, {
      config: updatedConfig as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GCAL_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Selected calendar: ${body.selected_calendar_name ?? body.selected_calendar_id}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Google Calendar: real connection check ────────────────────────────────────
router.post("/integrations/google-calendar/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GCAL_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });

    const cfg = (row.config ?? {}) as GCalConfig;
    const accessToken = await getValidAccessToken(cfg);
    const calendarId  = cfg.selected_calendar_id ?? "primary";

    const events = await fetchUpcomingEvents(accessToken, calendarId);
    const duration = Date.now() - t0;

    const updatedConfig: GCalConfig = {
      ...cfg,
      upcoming_events_count: events.count,
      next_event_summary:    events.nextSummary,
      next_event_at:         events.nextAt,
    };
    await storage.updateTenantIntegration(req.tenant!.id, GCAL_NAME, {
      config:     updatedConfig as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GCAL_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — ${events.count} upcoming events in "${calendarId}"`,
      durationMs: duration,
    });
    res.json({ ok: true, events, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, GCAL_NAME).catch(() => null);
    const current = ((row?.config ?? {}) as GCalConfig);
    await storage.updateTenantIntegration(req.tenant!.id, GCAL_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GCAL_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

// ── Google Calendar: disconnect ───────────────────────────────────────────────
router.post("/integrations/google-calendar/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, GCAL_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, GCAL_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GCAL_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Google Calendar disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Google Sheets Routes ───────────────────────────────────────────────────────
const GSHEETS_NAME = "Google Sheets";

function gsheetsRedirectUri(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.get("host") ?? "localhost";
  return `${proto}://${host}/api/tenant/integrations/google-sheets/oauth/callback`;
}

router.get("/integrations/google-sheets/oauth/start", async (req: AuthRequest, res: Response) => {
  try {
    if (!isSheetsConfigured()) return res.redirect("/integrations?gsheets=misconfigured");
    const url = buildSheetsOAuthUrl(req.tenant!.id, gsheetsRedirectUri(req));
    res.redirect(url);
  } catch (e: any) {
    res.redirect(`/integrations?gsheets=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/google-sheets/oauth/callback", async (req: any, res: Response) => {
  const { code, state, error } = req.query as Record<string, string>;
  const tenantId = state ? extractSheetstenantId(state) : null;
  try {
    if (error) throw new Error(`Google denied access: ${error}`);
    if (!code || !state || !tenantId) throw new Error("Missing OAuth parameters");
    if (!validateSheetsState(state, tenantId)) throw new Error("Invalid or expired OAuth state");

    const redirectUri = gsheetsRedirectUri(req);
    const tokens = await exchangeSheetsCode(code, redirectUri);

    const existing = await storage.getTenantIntegration(tenantId, GSHEETS_NAME);
    const existingConfig = (existing?.config ?? {}) as GSheetsConfig;
    const newConfig = encryptSheetsTokens(existingConfig, tokens);

    await storage.setTenantIntegrationStatus(tenantId, GSHEETS_NAME, true);
    await storage.updateTenantIntegration(tenantId, GSHEETS_NAME, {
      config: newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId,
      integrationName: GSHEETS_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected Google Sheets for ${tokens.email}`,
    });
    res.redirect("/integrations?gsheets=connected");
  } catch (e: any) {
    if (tenantId) {
      await storage.addIntegrationLog({
        tenantId,
        integrationName: GSHEETS_NAME,
        eventType: "connect",
        status: "error",
        message: e.message,
      }).catch(() => {});
    }
    res.redirect(`/integrations?gsheets=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/google-sheets/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GSHEETS_NAME);
    const cfg = (row?.config ?? {}) as GSheetsConfig;
    res.json({
      connected:                  row?.connected ?? false,
      configured:                 isSheetsConfigured(),
      account_email:              cfg.account_email ?? null,
      selected_spreadsheet_id:    cfg.selected_spreadsheet_id ?? null,
      selected_spreadsheet_name:  cfg.selected_spreadsheet_name ?? null,
      selected_sheet_name:        cfg.selected_sheet_name ?? null,
      usage_mode:                 cfg.usage_mode ?? "read",
      token_expiry_at:            cfg.token_expiry_at ?? null,
      connectedAt:                row?.connectedAt ?? null,
      lastSyncAt:                 row?.lastSyncAt ?? null,
      lastError:                  row?.lastError ?? null,
      errorCount:                 row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/integrations/google-sheets/spreadsheets", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GSHEETS_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as GSheetsConfig;
    const accessToken = await getSheetsToken(cfg);
    const spreadsheets = await listSpreadsheets(accessToken);
    res.json(spreadsheets);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/integrations/google-sheets/sheets/:spreadsheetId", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GSHEETS_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as GSheetsConfig;
    const accessToken = await getSheetsToken(cfg);
    const sheets = await listSheets(accessToken, req.params.spreadsheetId);
    res.json(sheets);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/google-sheets/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GSHEETS_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });

    const schema = z.object({
      selected_spreadsheet_id:   z.string().min(1),
      selected_spreadsheet_name: z.string().optional(),
      selected_sheet_name:       z.string().optional(),
      usage_mode:                z.enum(["read", "export", "import"]).optional(),
    });
    const body = schema.parse(req.body);

    const cfg = (row.config ?? {}) as GSheetsConfig;
    const updatedConfig: GSheetsConfig = {
      ...cfg,
      selected_spreadsheet_id:   body.selected_spreadsheet_id,
      selected_spreadsheet_name: body.selected_spreadsheet_name ?? body.selected_spreadsheet_id,
      selected_sheet_name:       body.selected_sheet_name ?? cfg.selected_sheet_name,
      usage_mode:                body.usage_mode ?? cfg.usage_mode ?? "read",
    };
    await storage.updateTenantIntegration(req.tenant!.id, GSHEETS_NAME, {
      config: updatedConfig as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GSHEETS_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Spreadsheet: ${body.selected_spreadsheet_name ?? body.selected_spreadsheet_id}${body.selected_sheet_name ? ` / ${body.selected_sheet_name}` : ""}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/google-sheets/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, GSHEETS_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as GSheetsConfig;
    const accessToken = await getSheetsToken(cfg);
    const result = await checkSheetsConnection(accessToken, cfg.selected_spreadsheet_id);
    const duration = Date.now() - t0;
    await storage.updateTenantIntegration(req.tenant!.id, GSHEETS_NAME, {
      lastSyncAt: new Date(),
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GSHEETS_NAME,
      eventType: "check",
      status: "ok",
      message: result.spreadsheetTitle
        ? `OK — "${result.spreadsheetTitle}" (${result.sheetCount} sheet${result.sheetCount !== 1 ? "s" : ""})`
        : `OK — ${result.sheetCount} spreadsheets accessible`,
      durationMs: duration,
    });
    res.json({ ok: true, result, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, GSHEETS_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, GSHEETS_NAME, {
      lastError: e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GSHEETS_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/google-sheets/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, GSHEETS_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, GSHEETS_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: GSHEETS_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Google Sheets disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Slack Routes ──────────────────────────────────────────────────────────────
const SLACK_NAME = "Slack";

function slackRedirectUri(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.get("host") ?? "localhost";
  return `${proto}://${host}/api/tenant/integrations/slack/oauth/callback`;
}

router.get("/integrations/slack/oauth/start", async (req: AuthRequest, res: Response) => {
  try {
    if (!isSlackConfigured()) return res.redirect("/integrations?slack=misconfigured");
    const url = buildSlackOAuthUrl(req.tenant!.id, slackRedirectUri(req));
    res.redirect(url);
  } catch (e: any) {
    res.redirect(`/integrations?slack=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/slack/oauth/callback", async (req: any, res: Response) => {
  const { code, state, error } = req.query as Record<string, string>;
  const tenantId = state ? extractSlackTenantId(state) : null;
  try {
    if (error) throw new Error(`Slack denied access: ${error}`);
    if (!code || !state || !tenantId) throw new Error("Missing OAuth parameters");
    if (!validateSlackState(state, tenantId)) throw new Error("Invalid or expired OAuth state");

    const redirectUri = slackRedirectUri(req);
    const install = await exchangeSlackCode(code, redirectUri);

    const existing = await storage.getTenantIntegration(tenantId, SLACK_NAME);
    const existingConfig = (existing?.config ?? {}) as SlackConfig;
    const newConfig = encryptInstallIntoConfig(existingConfig, install);

    await storage.setTenantIntegrationStatus(tenantId, SLACK_NAME, true);
    await storage.updateTenantIntegration(tenantId, SLACK_NAME, {
      config: newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId,
      integrationName: SLACK_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected Slack workspace: ${install.teamName}`,
    });
    res.redirect("/integrations?slack=connected");
  } catch (e: any) {
    if (tenantId) {
      await storage.addIntegrationLog({
        tenantId,
        integrationName: SLACK_NAME,
        eventType: "connect",
        status: "error",
        message: e.message,
      }).catch(() => {});
    }
    res.redirect(`/integrations?slack=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/slack/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SLACK_NAME);
    const cfg = (row?.config ?? {}) as SlackConfig;
    res.json({
      connected:              row?.connected ?? false,
      configured:             isSlackConfigured(),
      team_id:                cfg.team_id ?? null,
      team_name:              cfg.team_name ?? null,
      bot_user_id:            cfg.bot_user_id ?? null,
      selected_channel_id:    cfg.selected_channel_id ?? null,
      selected_channel_name:  cfg.selected_channel_name ?? null,
      notification_mode:      cfg.notification_mode ?? "alerts",
      connectedAt:            row?.connectedAt ?? null,
      lastSyncAt:             row?.lastSyncAt ?? null,
      lastError:              row?.lastError ?? null,
      errorCount:             row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/integrations/slack/channels", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SLACK_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as SlackConfig;
    const token = getBotToken(cfg);
    const channels = await listSlackChannels(token);
    res.json(channels);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/slack/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SLACK_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({
      selected_channel_id:   z.string().min(1),
      selected_channel_name: z.string().optional(),
      notification_mode:     z.enum(["alerts", "all", "off"]).optional(),
    });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as SlackConfig;
    const updated: SlackConfig = {
      ...cfg,
      selected_channel_id:   body.selected_channel_id,
      selected_channel_name: body.selected_channel_name ?? body.selected_channel_id,
      notification_mode:     body.notification_mode ?? cfg.notification_mode ?? "alerts",
    };
    await storage.updateTenantIntegration(req.tenant!.id, SLACK_NAME, {
      config: updated as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SLACK_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Default channel: #${body.selected_channel_name ?? body.selected_channel_id}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/slack/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SLACK_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as SlackConfig;
    const token = getBotToken(cfg);
    const result = await slackAuthTest(token);
    const duration = Date.now() - t0;
    await storage.updateTenantIntegration(req.tenant!.id, SLACK_NAME, {
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SLACK_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — workspace "${result.teamName}" reachable`,
      durationMs: duration,
    });
    res.json({ ok: true, result, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, SLACK_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, SLACK_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SLACK_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/slack/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, SLACK_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, SLACK_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SLACK_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Slack disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Stripe Connect Routes ─────────────────────────────────────────────────────
const STRIPE_NAME = "Stripe";

function stripeRedirectUri(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.get("host") ?? "localhost";
  return `${proto}://${host}/api/tenant/integrations/stripe/oauth/callback`;
}

router.get("/integrations/stripe/oauth/start", async (req: AuthRequest, res: Response) => {
  try {
    const configured = await isStripeConnectConfigured();
    if (!configured) return res.redirect("/integrations?stripe=misconfigured");
    const url = buildStripeOAuthUrl(req.tenant!.id, stripeRedirectUri(req));
    res.redirect(url);
  } catch (e: any) {
    res.redirect(`/integrations?stripe=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/stripe/oauth/callback", async (req: any, res: Response) => {
  const { code, state, error } = req.query as Record<string, string>;
  const tenantId = state ? extractStripeTenantId(state) : null;
  try {
    if (error) throw new Error(`Stripe denied access: ${error}`);
    if (!code || !state || !tenantId) throw new Error("Missing OAuth parameters");
    if (!validateStripeState(state, tenantId)) throw new Error("Invalid or expired OAuth state");

    const install = await exchangeStripeCode(code);
    const accessToken = install.accessToken;

    // Fetch account info while we have the fresh token
    const account = await fetchStripeAccount(accessToken);

    const existing = await storage.getTenantIntegration(tenantId, STRIPE_NAME);
    const existingCfg = (existing?.config ?? {}) as StripeConnectConfig;
    const newConfig: StripeConnectConfig = {
      ...encryptStripeInstall(existingCfg, install),
      business_name:    account.businessName ?? undefined,
      account_email:    account.email ?? undefined,
      charges_enabled:  account.chargesEnabled,
      payouts_enabled:  account.payoutsEnabled,
      default_currency: account.defaultCurrency,
      country:          account.country ?? undefined,
    };

    await storage.setTenantIntegrationStatus(tenantId, STRIPE_NAME, true);
    await storage.updateTenantIntegration(tenantId, STRIPE_NAME, {
      config: newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId,
      integrationName: STRIPE_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected Stripe account: ${account.businessName ?? install.stripeUserId} (${install.livemode ? "live" : "test"} mode)`,
    });
    res.redirect("/integrations?stripe=connected");
  } catch (e: any) {
    if (tenantId) {
      await storage.addIntegrationLog({
        tenantId,
        integrationName: STRIPE_NAME,
        eventType: "connect",
        status: "error",
        message: e.message,
      }).catch(() => {});
    }
    res.redirect(`/integrations?stripe=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/stripe/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, STRIPE_NAME);
    const cfg = (row?.config ?? {}) as StripeConnectConfig;
    const configured = await isStripeConnectConfigured();
    res.json({
      connected:        row?.connected ?? false,
      configured,
      stripe_user_id:   cfg.stripe_user_id ?? null,
      business_name:    cfg.business_name ?? null,
      account_email:    cfg.account_email ?? null,
      charges_enabled:  cfg.charges_enabled ?? null,
      payouts_enabled:  cfg.payouts_enabled ?? null,
      default_currency: cfg.default_currency ?? null,
      country:          cfg.country ?? null,
      livemode:         cfg.livemode ?? null,
      payment_mode:     cfg.payment_mode ?? "test",
      connectedAt:      row?.connectedAt ?? null,
      lastSyncAt:       row?.lastSyncAt ?? null,
      lastError:        row?.lastError ?? null,
      errorCount:       row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/stripe/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, STRIPE_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({
      payment_mode: z.enum(["live", "test"]),
    });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as StripeConnectConfig;
    await storage.updateTenantIntegration(req.tenant!.id, STRIPE_NAME, {
      config: { ...cfg, payment_mode: body.payment_mode } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: STRIPE_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Payment mode set to: ${body.payment_mode}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/stripe/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, STRIPE_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as StripeConnectConfig;
    const token = getStripeAccessToken(cfg);
    const account = await fetchStripeAccount(token);
    const duration = Date.now() - t0;

    // Refresh account metadata in config
    const updatedCfg: StripeConnectConfig = {
      ...cfg,
      business_name:   account.businessName ?? cfg.business_name,
      account_email:   account.email ?? cfg.account_email,
      charges_enabled: account.chargesEnabled,
      payouts_enabled: account.payoutsEnabled,
    };
    await storage.updateTenantIntegration(req.tenant!.id, STRIPE_NAME, {
      config:     updatedCfg as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: STRIPE_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — account "${account.businessName ?? account.id}" (charges: ${account.chargesEnabled ? "✓" : "✗"}, payouts: ${account.payoutsEnabled ? "✓" : "✗"})`,
      durationMs: duration,
    });
    res.json({ ok: true, account, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, STRIPE_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, STRIPE_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: STRIPE_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/stripe/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, STRIPE_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, STRIPE_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: STRIPE_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Stripe disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Shopify Routes ────────────────────────────────────────────────────────────
const SHOPIFY_NAME = "Shopify";

function shopifyRedirectUri(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.get("host") ?? "localhost";
  return `${proto}://${host}/api/tenant/integrations/shopify/oauth/callback`;
}

router.get("/integrations/shopify/oauth/start", async (req: AuthRequest, res: Response) => {
  try {
    if (!isShopifyConfigured()) return res.redirect("/integrations?shopify=misconfigured");
    const raw = (req.query.shop as string) ?? "";
    const shop = normalizeShopDomain(raw);
    if (!isValidShopDomain(shop)) {
      return res.redirect(`/integrations?shopify=error&msg=${encodeURIComponent("Invalid shop domain. Use: yourstore.myshopify.com")}`);
    }
    const url = buildShopifyOAuthUrl(shop, req.tenant!.id, shopifyRedirectUri(req));
    res.redirect(url);
  } catch (e: any) {
    res.redirect(`/integrations?shopify=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/shopify/oauth/callback", async (req: any, res: Response) => {
  const query = req.query as Record<string, string>;
  const { code, state, shop, error } = query;
  const tenantId = state ? extractShopifyTenantId(state) : null;
  try {
    if (error) throw new Error(`Shopify denied access: ${error}`);
    if (!code || !state || !shop || !tenantId) throw new Error("Missing OAuth parameters");
    if (!validateShopifyState(state, tenantId)) throw new Error("Invalid or expired OAuth state");
    if (isShopifyConfigured() && !validateShopifyHmac(query)) {
      throw new Error("Invalid Shopify HMAC — possible CSRF attempt");
    }

    const normalizedShop = normalizeShopDomain(shop);
    const accessToken = await exchangeShopifyCode(normalizedShop, code);
    const shopInfo    = await fetchShopInfo(normalizedShop, accessToken);

    const existing = await storage.getTenantIntegration(tenantId, SHOPIFY_NAME);
    const existingCfg = (existing?.config ?? {}) as ShopifyConfig;
    const newConfig: ShopifyConfig = {
      ...encryptShopifyToken(existingCfg, normalizedShop, accessToken),
      shop_name:    shopInfo.name,
      shop_email:   shopInfo.email ?? undefined,
      plan_name:    shopInfo.planName ?? undefined,
      currency:     shopInfo.currency,
      country_code: shopInfo.countryCode ?? undefined,
      timezone:     shopInfo.timezone ?? undefined,
      sync_mode:    existingCfg.sync_mode ?? "read",
    };

    await storage.setTenantIntegrationStatus(tenantId, SHOPIFY_NAME, true);
    await storage.updateTenantIntegration(tenantId, SHOPIFY_NAME, {
      config: newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId,
      integrationName: SHOPIFY_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected Shopify store: ${shopInfo.name} (${normalizedShop})`,
    });
    res.redirect("/integrations?shopify=connected");
  } catch (e: any) {
    if (tenantId) {
      await storage.addIntegrationLog({
        tenantId,
        integrationName: SHOPIFY_NAME,
        eventType: "connect",
        status: "error",
        message: e.message,
      }).catch(() => {});
    }
    res.redirect(`/integrations?shopify=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/shopify/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SHOPIFY_NAME);
    const cfg = (row?.config ?? {}) as ShopifyConfig;
    res.json({
      connected:    row?.connected ?? false,
      configured:   isShopifyConfigured(),
      shop_domain:  cfg.shop_domain ?? null,
      shop_name:    cfg.shop_name ?? null,
      shop_email:   cfg.shop_email ?? null,
      plan_name:    cfg.plan_name ?? null,
      currency:     cfg.currency ?? null,
      country_code: cfg.country_code ?? null,
      timezone:     cfg.timezone ?? null,
      sync_mode:    cfg.sync_mode ?? "read",
      connectedAt:  row?.connectedAt ?? null,
      lastSyncAt:   row?.lastSyncAt ?? null,
      lastError:    row?.lastError ?? null,
      errorCount:   row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/shopify/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SHOPIFY_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({
      sync_mode: z.enum(["read", "orders", "full"]),
    });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as ShopifyConfig;
    await storage.updateTenantIntegration(req.tenant!.id, SHOPIFY_NAME, {
      config: { ...cfg, sync_mode: body.sync_mode } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SHOPIFY_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Sync mode set to: ${body.sync_mode}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/shopify/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, SHOPIFY_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as ShopifyConfig;
    const token = getShopifyAccessToken(cfg);
    const shopInfo = await fetchShopInfo(cfg.shop_domain!, token);
    const duration = Date.now() - t0;

    const updatedCfg: ShopifyConfig = {
      ...cfg,
      shop_name:   shopInfo.name ?? cfg.shop_name,
      shop_email:  shopInfo.email ?? cfg.shop_email,
      plan_name:   shopInfo.planName ?? cfg.plan_name,
      currency:    shopInfo.currency ?? cfg.currency,
    };
    await storage.updateTenantIntegration(req.tenant!.id, SHOPIFY_NAME, {
      config:     updatedCfg as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SHOPIFY_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — store "${shopInfo.name}" (${cfg.shop_domain}) on ${shopInfo.planName ?? "unknown"} plan`,
      durationMs: duration,
    });
    res.json({ ok: true, shopInfo, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, SHOPIFY_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, SHOPIFY_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SHOPIFY_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/shopify/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, SHOPIFY_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, SHOPIFY_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: SHOPIFY_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Shopify disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── WooCommerce Routes ────────────────────────────────────────────────────────
const WOO_NAME = "WooCommerce";

router.post("/integrations/woocommerce/connect", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const schema = z.object({
      site_url:        z.string().min(1),
      consumer_key:    z.string().min(1),
      consumer_secret: z.string().min(1),
    });
    const body = schema.parse(req.body);

    if (!isValidWooUrl(body.site_url)) {
      return res.status(400).json({ error: "Invalid site URL — use https://yourstore.com" });
    }
    const siteUrl = normalizeWooUrl(body.site_url);

    // Verify credentials immediately before saving
    const info = await fetchWooStoreInfo(siteUrl, body.consumer_key, body.consumer_secret);
    const duration = Date.now() - t0;

    const existing = await storage.getTenantIntegration(req.tenant!.id, WOO_NAME);
    const existingCfg = (existing?.config ?? {}) as WooCommerceConfig;
    const newConfig: WooCommerceConfig = {
      ...encryptWooCredentials(existingCfg, siteUrl, body.consumer_key, body.consumer_secret),
      site_name:       info.siteName,
      wc_version:      info.wcVersion,
      wp_version:      info.wpVersion,
      currency:        info.currency,
      currency_symbol: info.currencySymbol,
      country:         info.country,
      sync_scope:      existingCfg.sync_scope ?? "products",
    };

    await storage.setTenantIntegrationStatus(req.tenant!.id, WOO_NAME, true);
    await storage.updateTenantIntegration(req.tenant!.id, WOO_NAME, {
      config:    newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WOO_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected WooCommerce store "${info.siteName}" (WC ${info.wcVersion} / WP ${info.wpVersion})`,
      durationMs: duration,
    });
    res.json({ ok: true, info });
  } catch (e: any) {
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WOO_NAME,
      eventType: "connect",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.get("/integrations/woocommerce/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, WOO_NAME);
    const cfg = (row?.config ?? {}) as WooCommerceConfig;
    res.json({
      connected:       row?.connected ?? false,
      configured:      isWooCommerceConfigured(),
      site_url:        cfg.site_url ?? null,
      site_name:       cfg.site_name ?? null,
      wc_version:      cfg.wc_version ?? null,
      wp_version:      cfg.wp_version ?? null,
      currency:        cfg.currency ?? null,
      currency_symbol: cfg.currency_symbol ?? null,
      country:         cfg.country ?? null,
      sync_scope:      cfg.sync_scope ?? "products",
      connectedAt:     row?.connectedAt ?? null,
      lastSyncAt:      row?.lastSyncAt ?? null,
      lastError:       row?.lastError ?? null,
      errorCount:      row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/woocommerce/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, WOO_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({
      sync_scope: z.enum(["products", "orders", "full"]),
    });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as WooCommerceConfig;
    await storage.updateTenantIntegration(req.tenant!.id, WOO_NAME, {
      config: { ...cfg, sync_scope: body.sync_scope } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WOO_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Sync scope set to: ${body.sync_scope}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/woocommerce/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, WOO_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as WooCommerceConfig;
    const { consumerKey, consumerSecret } = getWooCredentials(cfg);
    const info = await fetchWooStoreInfo(cfg.site_url!, consumerKey, consumerSecret);
    const duration = Date.now() - t0;

    await storage.updateTenantIntegration(req.tenant!.id, WOO_NAME, {
      config: {
        ...cfg,
        site_name:  info.siteName,
        wc_version: info.wcVersion,
        wp_version: info.wpVersion,
        currency:   info.currency,
        country:    info.country,
      } as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WOO_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — "${info.siteName}" running WC ${info.wcVersion} / WP ${info.wpVersion}`,
      durationMs: duration,
    });
    res.json({ ok: true, info, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, WOO_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, WOO_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WOO_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/woocommerce/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, WOO_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, WOO_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WOO_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "WooCommerce disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Zapier Routes ─────────────────────────────────────────────────────────────
const ZAPIER_NAME = "Zapier";

router.post("/integrations/zapier/connect", async (req: AuthRequest, res: Response) => {
  try {
    const existing = await storage.getTenantIntegration(req.tenant!.id, ZAPIER_NAME);
    const existingCfg = (existing?.config ?? {}) as ZapierConfig;
    // Keep existing token if already connected — regenerate only if requested or not present
    const token = existingCfg.webhook_token ?? generateWebhookToken();
    const webhookUrl = buildWebhookUrl(token, req as any);
    const newConfig: ZapierConfig = {
      ...existingCfg,
      webhook_token: token,
      mode: existingCfg.mode ?? "receive",
    };
    await storage.setTenantIntegrationStatus(req.tenant!.id, ZAPIER_NAME, true);
    await storage.updateTenantIntegration(req.tenant!.id, ZAPIER_NAME, {
      config: newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: ZAPIER_NAME,
      eventType: "connect",
      status: "ok",
      message: "Zapier webhook endpoint activated",
    });
    res.json({ ok: true, webhookUrl });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/zapier/rotate-token", async (req: AuthRequest, res: Response) => {
  try {
    const existing = await storage.getTenantIntegration(req.tenant!.id, ZAPIER_NAME);
    if (!existing?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (existing.config ?? {}) as ZapierConfig;
    const newToken = generateWebhookToken();
    const webhookUrl = buildWebhookUrl(newToken, req as any);
    await storage.updateTenantIntegration(req.tenant!.id, ZAPIER_NAME, {
      config: { ...cfg, webhook_token: newToken } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: ZAPIER_NAME,
      eventType: "rotate_token",
      status: "ok",
      message: "Webhook token rotated — update your Zap URL",
    });
    res.json({ ok: true, webhookUrl });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/integrations/zapier/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, ZAPIER_NAME);
    const cfg = (row?.config ?? {}) as ZapierConfig;
    const webhookUrl = cfg.webhook_token ? buildWebhookUrl(cfg.webhook_token, req as any) : null;
    res.json({
      connected:        row?.connected ?? false,
      configured:       isZapierConfigured(),
      webhook_url:      webhookUrl,
      mode:             cfg.mode ?? "receive",
      outbound_url:     cfg.outbound_url ?? null,
      last_payload_at:  cfg.last_payload_at ?? null,
      zap_count:        cfg.zap_count ?? 0,
      connectedAt:      row?.connectedAt ?? null,
      lastSyncAt:       row?.lastSyncAt ?? null,
      lastError:        row?.lastError ?? null,
      errorCount:       row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/zapier/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, ZAPIER_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({
      mode:         z.enum(["receive", "send", "both"]).optional(),
      outbound_url: z.string().url().optional().or(z.literal("")),
    });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as ZapierConfig;
    await storage.updateTenantIntegration(req.tenant!.id, ZAPIER_NAME, {
      config: {
        ...cfg,
        ...(body.mode         !== undefined ? { mode: body.mode }                     : {}),
        ...(body.outbound_url !== undefined ? { outbound_url: body.outbound_url || undefined } : {}),
      } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: ZAPIER_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Settings updated: mode=${body.mode ?? cfg.mode}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/zapier/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, ZAPIER_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as ZapierConfig;
    if (!cfg.webhook_token) return res.status(400).json({ error: "No webhook token found — please reconnect." });

    const webhookUrl = buildWebhookUrl(cfg.webhook_token, req as any);
    // Self-ping: verify the webhook endpoint is reachable and returns 200
    const testPayload = { event: "test", source: "whatsdash", timestamp: new Date().toISOString() };
    const pingResp = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Zapier-Test": "1" },
      body: JSON.stringify(testPayload),
      signal: AbortSignal.timeout(8_000),
    });
    const duration = Date.now() - t0;

    if (!pingResp.ok) {
      throw new Error(`Webhook endpoint returned ${pingResp.status}`);
    }

    await storage.updateTenantIntegration(req.tenant!.id, ZAPIER_NAME, {
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: ZAPIER_NAME,
      eventType: "check",
      status: "ok",
      message: `Webhook endpoint reachable (${pingResp.status}) — self-ping OK`,
      durationMs: duration,
    });
    res.json({ ok: true, status: pingResp.status, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, ZAPIER_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, ZAPIER_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: ZAPIER_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/zapier/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, ZAPIER_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, ZAPIER_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: ZAPIER_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Zapier webhook disconnected — old URL is now invalid",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Infomaniak Routes ─────────────────────────────────────────────────────────
const INFO_NAME = "Infomaniak";

router.post("/integrations/infomaniak/connect", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const schema = z.object({ api_token: z.string().min(8) });
    const body = schema.parse(req.body);

    // Verify token immediately before saving
    const profile = await fetchInfomaniakProfile(body.api_token);
    const duration = Date.now() - t0;

    const existing = await storage.getTenantIntegration(req.tenant!.id, INFO_NAME);
    const existingCfg = (existing?.config ?? {}) as InfomaniakConfig;
    const newConfig: InfomaniakConfig = {
      ...encryptInfomaniakToken(existingCfg, body.api_token),
      account_id:   profile.accountId,
      account_name: profile.accountName,
      account_email:profile.email,
      login:        profile.login,
      language:     profile.language,
      scope:        existingCfg.scope ?? "profile",
    };

    await storage.setTenantIntegrationStatus(req.tenant!.id, INFO_NAME, true);
    await storage.updateTenantIntegration(req.tenant!.id, INFO_NAME, {
      config:    newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: INFO_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected Infomaniak account "${profile.accountName}" (${profile.login})`,
      durationMs: duration,
    });
    res.json({ ok: true, profile });
  } catch (e: any) {
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: INFO_NAME,
      eventType: "connect",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.get("/integrations/infomaniak/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, INFO_NAME);
    const cfg = (row?.config ?? {}) as InfomaniakConfig;
    res.json({
      connected:     row?.connected ?? false,
      configured:    isInfomaniakConfigured(),
      account_id:    cfg.account_id ?? null,
      account_name:  cfg.account_name ?? null,
      account_email: cfg.account_email ?? null,
      login:         cfg.login ?? null,
      language:      cfg.language ?? null,
      scope:         cfg.scope ?? "profile",
      connectedAt:   row?.connectedAt ?? null,
      lastSyncAt:    row?.lastSyncAt ?? null,
      lastError:     row?.lastError ?? null,
      errorCount:    row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/infomaniak/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, INFO_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({ scope: z.enum(["profile", "mail", "full"]) });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as InfomaniakConfig;
    await storage.updateTenantIntegration(req.tenant!.id, INFO_NAME, {
      config: { ...cfg, scope: body.scope } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: INFO_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Scope set to: ${body.scope}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/infomaniak/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, INFO_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as InfomaniakConfig;
    const token = getInfomaniakToken(cfg);
    const profile = await fetchInfomaniakProfile(token);
    const duration = Date.now() - t0;

    await storage.updateTenantIntegration(req.tenant!.id, INFO_NAME, {
      config: {
        ...cfg,
        account_name:  profile.accountName,
        account_email: profile.email,
        login:         profile.login,
        language:      profile.language,
      } as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: INFO_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — account "${profile.accountName}" (${profile.login}) is reachable`,
      durationMs: duration,
    });
    res.json({ ok: true, profile, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, INFO_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, INFO_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: INFO_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/infomaniak/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, INFO_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, INFO_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: INFO_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "Infomaniak disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── WordPress Routes ──────────────────────────────────────────────────────────
const WP_NAME = "WordPress";

router.post("/integrations/wordpress/connect", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const schema = z.object({
      site_url:     z.string().url("Must be a valid URL"),
      username:     z.string().min(1),
      app_password: z.string().min(4),
    });
    const body = schema.parse(req.body);

    const siteUrl = normaliseWpUrl(body.site_url);

    // Verify: fetch site info (no auth) + authenticated user in parallel
    const [siteInfo, userInfo] = await Promise.all([
      fetchWpSiteInfo(siteUrl),
      fetchWpCurrentUser(siteUrl, body.username, body.app_password),
    ]);
    const duration = Date.now() - t0;

    const existing = await storage.getTenantIntegration(req.tenant!.id, WP_NAME);
    const existingCfg = (existing?.config ?? {}) as WordPressConfig;
    const newConfig: WordPressConfig = {
      ...encryptWpAppPassword(existingCfg, body.app_password),
      site_url:          siteUrl,
      username:          body.username,
      site_name:         siteInfo.name,
      site_description:  siteInfo.description,
      wp_version:        siteInfo.wpVersion,
      user_id:           userInfo.id,
      user_display_name: userInfo.displayName,
      user_email:        userInfo.email,
      user_roles:        userInfo.roles,
      content_mode:      existingCfg.content_mode ?? "read_only",
    };

    await storage.setTenantIntegrationStatus(req.tenant!.id, WP_NAME, true);
    await storage.updateTenantIntegration(req.tenant!.id, WP_NAME, {
      config:    newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WP_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected WordPress site "${siteInfo.name}" for user "${userInfo.displayName}"`,
      durationMs: duration,
    });
    res.json({ ok: true, siteInfo, userInfo });
  } catch (e: any) {
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WP_NAME,
      eventType: "connect",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.get("/integrations/wordpress/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, WP_NAME);
    const cfg = (row?.config ?? {}) as WordPressConfig;
    res.json({
      connected:         row?.connected ?? false,
      configured:        isWordPressConfigured(),
      site_url:          cfg.site_url ?? null,
      username:          cfg.username ?? null,
      site_name:         cfg.site_name ?? null,
      site_description:  cfg.site_description ?? null,
      wp_version:        cfg.wp_version ?? null,
      user_id:           cfg.user_id ?? null,
      user_display_name: cfg.user_display_name ?? null,
      user_email:        cfg.user_email ?? null,
      user_roles:        cfg.user_roles ?? [],
      content_mode:      cfg.content_mode ?? "read_only",
      connectedAt:       row?.connectedAt ?? null,
      lastSyncAt:        row?.lastSyncAt ?? null,
      lastError:         row?.lastError ?? null,
      errorCount:        row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/wordpress/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, WP_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({ content_mode: z.enum(["read_only", "post_sync"]) });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as WordPressConfig;
    await storage.updateTenantIntegration(req.tenant!.id, WP_NAME, {
      config: { ...cfg, content_mode: body.content_mode } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WP_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Content mode set to: ${body.content_mode}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/wordpress/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, WP_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const cfg = (row.config ?? {}) as WordPressConfig;
    if (!cfg.site_url || !cfg.username) return res.status(400).json({ error: "Incomplete config — please reconnect." });

    const appPassword = getWpAppPassword(cfg);
    const [siteInfo, userInfo] = await Promise.all([
      fetchWpSiteInfo(cfg.site_url),
      fetchWpCurrentUser(cfg.site_url, cfg.username, appPassword),
    ]);
    const duration = Date.now() - t0;

    await storage.updateTenantIntegration(req.tenant!.id, WP_NAME, {
      config: {
        ...cfg,
        site_name:         siteInfo.name,
        site_description:  siteInfo.description,
        wp_version:        siteInfo.wpVersion,
        user_display_name: userInfo.displayName,
        user_email:        userInfo.email,
        user_roles:        userInfo.roles,
      } as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WP_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — site "${siteInfo.name}" accessible as "${userInfo.displayName}"`,
      durationMs: duration,
    });
    res.json({ ok: true, siteInfo, userInfo, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, WP_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, WP_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WP_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/wordpress/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, WP_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, WP_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: WP_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "WordPress site disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── HubSpot Routes ────────────────────────────────────────────────────────────
const HS_NAME = "HubSpot";

function hubspotRedirectUri(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.get("host") ?? "localhost";
  return `${proto}://${host}/api/tenant/integrations/hubspot/oauth/callback`;
}

router.get("/integrations/hubspot/oauth/start", async (req: AuthRequest, res: Response) => {
  try {
    if (!isHubSpotConfigured()) return res.redirect("/integrations?hubspot=misconfigured");
    const url = buildHubSpotAuthUrl(req.tenant!.id, hubspotRedirectUri(req));
    res.redirect(url);
  } catch (e: any) {
    res.redirect(`/integrations?hubspot=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/hubspot/oauth/callback", async (req: any, res: Response) => {
  const { code, state, error } = req.query as Record<string, string>;
  const tenantId = state ? extractHubSpotTenantId(state) : null;
  const t0 = Date.now();
  try {
    if (error) throw new Error(`HubSpot denied access: ${error}`);
    if (!code || !state || !tenantId) throw new Error("Missing OAuth parameters");
    if (!validateHubSpotState(state, tenantId)) throw new Error("Invalid or expired OAuth state");

    const redirectUri = hubspotRedirectUri(req);
    const tokens = await exchangeHubSpotCode(code, redirectUri);

    // Fetch portal/user info immediately
    const tokenInfo = await fetchHubSpotTokenInfo(tokens.accessToken);
    const accountDetails = await fetchHubSpotAccountDetails(tokens.accessToken);

    const existing = await storage.getTenantIntegration(tenantId, HS_NAME);
    const existingCfg = (existing?.config ?? {}) as HubSpotConfig;
    const newConfig: HubSpotConfig = {
      ...encryptHubSpotTokens(existingCfg, tokens),
      portal_id:    tokenInfo.portalId,
      portal_domain: tokenInfo.portalDomain,
      user_email:   tokenInfo.userEmail,
      user_id:      tokenInfo.userId,
      scopes:       tokenInfo.scopes,
      time_zone:    accountDetails.timeZone,
      currency:     accountDetails.currency,
      data_hosting: accountDetails.dataHostingLocation,
      sync_mode:    existingCfg.sync_mode ?? "read_only",
    };

    await storage.setTenantIntegrationStatus(tenantId, HS_NAME, true);
    await storage.updateTenantIntegration(tenantId, HS_NAME, {
      config:    newConfig as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId,
      integrationName: HS_NAME,
      eventType: "connect",
      status: "ok",
      message: `Connected HubSpot portal ${tokenInfo.portalId} for ${tokenInfo.userEmail}`,
      durationMs: Date.now() - t0,
    });
    res.redirect("/integrations?hubspot=connected");
  } catch (e: any) {
    if (tenantId) {
      await storage.addIntegrationLog({
        tenantId,
        integrationName: HS_NAME,
        eventType: "connect",
        status: "error",
        message: e.message,
        durationMs: Date.now() - t0,
      }).catch(() => {});
    }
    res.redirect(`/integrations?hubspot=error&msg=${encodeURIComponent(e.message)}`);
  }
});

router.get("/integrations/hubspot/status", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, HS_NAME);
    const cfg = (row?.config ?? {}) as HubSpotConfig;
    res.json({
      connected:     row?.connected ?? false,
      configured:    isHubSpotConfigured(),
      portal_id:     cfg.portal_id ?? null,
      portal_domain: cfg.portal_domain ?? null,
      user_email:    cfg.user_email ?? null,
      user_id:       cfg.user_id ?? null,
      scopes:        cfg.scopes ?? [],
      time_zone:     cfg.time_zone ?? null,
      currency:      cfg.currency ?? null,
      data_hosting:  cfg.data_hosting ?? null,
      sync_mode:     cfg.sync_mode ?? "read_only",
      token_expiring: cfg.expires_at ? isHubSpotTokenExpiring(cfg) : false,
      connectedAt:   row?.connectedAt ?? null,
      lastSyncAt:    row?.lastSyncAt ?? null,
      lastError:     row?.lastError ?? null,
      errorCount:    row?.errorCount ?? 0,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.patch("/integrations/hubspot/settings", async (req: AuthRequest, res: Response) => {
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, HS_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    const schema = z.object({ sync_mode: z.enum(["read_only", "read_write"]) });
    const body = schema.parse(req.body);
    const cfg = (row.config ?? {}) as HubSpotConfig;
    await storage.updateTenantIntegration(req.tenant!.id, HS_NAME, {
      config: { ...cfg, sync_mode: body.sync_mode } as Record<string, unknown>,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: HS_NAME,
      eventType: "settings_update",
      status: "ok",
      message: `Sync mode set to: ${body.sync_mode}`,
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/hubspot/check", async (req: AuthRequest, res: Response) => {
  const t0 = Date.now();
  try {
    const row = await storage.getTenantIntegration(req.tenant!.id, HS_NAME);
    if (!row?.connected) return res.status(400).json({ error: "Not connected" });
    let cfg = (row.config ?? {}) as HubSpotConfig;

    // Auto-refresh token if expiring soon
    if (isHubSpotTokenExpiring(cfg)) {
      const refreshToken = getHubSpotRefreshToken(cfg);
      const newTokens = await refreshHubSpotTokens(refreshToken);
      cfg = encryptHubSpotTokens(cfg, newTokens);
    }

    const accessToken = getHubSpotAccessToken(cfg);
    const [tokenInfo, accountDetails] = await Promise.all([
      fetchHubSpotTokenInfo(accessToken),
      fetchHubSpotAccountDetails(accessToken),
    ]);

    const updatedCfg: HubSpotConfig = {
      ...cfg,
      portal_id:     tokenInfo.portalId,
      portal_domain: tokenInfo.portalDomain,
      user_email:    tokenInfo.userEmail,
      user_id:       tokenInfo.userId,
      scopes:        tokenInfo.scopes,
      time_zone:     accountDetails.timeZone,
      currency:      accountDetails.currency,
      data_hosting:  accountDetails.dataHostingLocation,
    };
    const duration = Date.now() - t0;

    await storage.updateTenantIntegration(req.tenant!.id, HS_NAME, {
      config:    updatedCfg as Record<string, unknown>,
      lastSyncAt: new Date(),
      lastError:  null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: HS_NAME,
      eventType: "check",
      status: "ok",
      message: `OK — portal ${tokenInfo.portalId} (${tokenInfo.userEmail}) is reachable`,
      durationMs: duration,
    });
    res.json({ ok: true, portalId: tokenInfo.portalId, userEmail: tokenInfo.userEmail, duration });
  } catch (e: any) {
    const row = await storage.getTenantIntegration(req.tenant!.id, HS_NAME).catch(() => null);
    await storage.updateTenantIntegration(req.tenant!.id, HS_NAME, {
      lastError:  e.message,
      errorCount: (row?.errorCount ?? 0) + 1,
    }).catch(() => {});
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: HS_NAME,
      eventType: "check",
      status: "error",
      message: e.message,
      durationMs: Date.now() - t0,
    }).catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

router.post("/integrations/hubspot/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    await storage.setTenantIntegrationStatus(req.tenant!.id, HS_NAME, false);
    await storage.updateTenantIntegration(req.tenant!.id, HS_NAME, {
      config: {} as Record<string, unknown>,
      lastError: null,
      errorCount: 0,
    });
    await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: HS_NAME,
      eventType: "disconnect",
      status: "ok",
      message: "HubSpot portal disconnected",
    });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/integrations/status", async (req: AuthRequest, res: Response) => {
  try {
    const rows = await storage.getTenantIntegrations(req.tenant!.id);
    const rowMap = new Map(rows.map((r) => [r.integrationName, r]));
    const integrations = KNOWN_INTEGRATIONS.map((k) => {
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
    const monthlyEur  = activeCount * INTEGRATION_MONTHLY_EUR;
    res.json({ integrations, activeCount, monthlyEur });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/integrations/:name/logs", async (req: AuthRequest, res: Response) => {
  try {
    const logs = await storage.getIntegrationLogs(req.tenant!.id, req.params.name, 50);
    res.json(logs);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/integrations/:name/test", async (req: AuthRequest, res: Response) => {
  try {
    const { name } = req.params;
    const known = KNOWN_INTEGRATIONS.find((k) => k.name === name);
    if (!known) return res.status(404).json({ error: "Unknown integration" });
    const log = await storage.addIntegrationLog({
      tenantId: req.tenant!.id,
      integrationName: name,
      eventType: "test",
      status: "ok",
      message: `Connection test logged for ${name}. Provider not yet connected.`,
    });
    res.json({ ok: true, log });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Customers ──────────────────────────────────────────────────────────────────
router.get("/customers", async (req: AuthRequest, res: Response) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "25"), 10) || 25));
    res.json(await storage.searchCustomers(req.tenant!.id, { search, page, limit }));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.get("/customers/:id", async (req: AuthRequest, res: Response) => {
  try {
    const customer = await storage.getCustomer(req.params.id);
    if (!customer || customer.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Customer not found" });
    res.json(customer);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/customers", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = insertCustomerSchema.omit({ tenantId: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.json(await storage.createCustomer({ ...parsed.data, tenantId: req.tenant!.id }));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/customers/:id", async (req: AuthRequest, res: Response) => {
  try {
    const customer = await storage.getCustomer(req.params.id);
    if (!customer || customer.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Customer not found" });
    const { tenantId: _, ...body } = req.body;
    const parsed = insertCustomerSchema.omit({ tenantId: true }).partial().safeParse(body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.json(await storage.updateCustomer(req.params.id, parsed.data));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/customers/:id", async (req: AuthRequest, res: Response) => {
  try {
    const customer = await storage.getCustomer(req.params.id);
    if (!customer || customer.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Customer not found" });
    await storage.deleteCustomer(req.params.id);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/customers/:id/conversation", async (req: AuthRequest, res: Response) => {
  try {
    const customer = await storage.getCustomer(req.params.id);
    if (!customer || customer.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Customer not found" });
    const conv = await storage.getConversationByCustomer(req.tenant!.id, req.params.id);
    res.json(conv ?? null);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/customers/:id/devis", async (req: AuthRequest, res: Response) => {
  try {
    const customer = await storage.getCustomer(req.params.id);
    if (!customer || customer.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Customer not found" });
    const list = await storage.getDevisByCustomer(req.tenant!.id, req.params.id);
    res.json(list);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/customers/:id/orders", async (req: AuthRequest, res: Response) => {
  try {
    const customer = await storage.getCustomer(req.params.id);
    if (!customer || customer.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Customer not found" });
    const list = await storage.getOrdersByCustomer(req.tenant!.id, req.params.id);
    res.json(list);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Orders ────────────────────────────────────────────────────────────────────
const VALID_ORDER_STATUSES = ["pending", "confirmed", "completed", "cancelled"] as const;

router.get("/orders", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getOrders(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/orders", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = insertOrderSchema.omit({ tenantId: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.status(201).json(await storage.createOrder({ ...parsed.data, tenantId: req.tenant!.id }));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.patch("/orders/:id/status", async (req: AuthRequest, res: Response) => {
  try {
    const order = await storage.getOrder(req.params.id);
    if (!order || order.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Order not found" });
    const { status } = req.body;
    if (!status || !VALID_ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_ORDER_STATUSES.join(", ")}` });
    }
    res.json(await storage.updateOrderStatus(req.params.id, status));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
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
  try {
    const conv = await storage.getConversation(req.params.id);
    if (!conv || conv.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Conversation not found" });
    res.json(await storage.getMessages(req.params.id));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const conv = await storage.getConversation(req.params.id);
    if (!conv || conv.tenantId !== tenantId) return res.status(404).json({ error: "Conversation not found" });

    const { sender, content } = req.body;

    const msg = await storage.createMessage({ conversationId: req.params.id, sender, content });

    if (sender === "USER") {
      const aiCustomer = conv.customerId
        ? await storage.getCustomer(conv.customerId).catch(() => null)
        : null;
      handleIncomingMessage(tenantId, content, aiCustomer)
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

// ── WhatsApp Session — in-process socket-manager (no external worker required) ──
// GET /whatsapp/status → reads live state from in-process registry
router.get("/whatsapp/status", (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const manager = getSocketManager(tenantId);
    const state = manager.connectionState;
    res.json({ status: manager.getStatus(), phone: state.phone ?? null, simulated: state.simulated ?? false });
  } catch {
    res.json({ status: "DISCONNECTED", phone: null });
  }
});

// GET /whatsapp/qr → ensures session is starting and returns current QR data URL
router.get("/whatsapp/qr", (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const manager = getOrCreateSession(tenantId);
    const qrDataUrl = manager.connectionState.qrCode ?? null;
    res.json({ status: manager.getStatus(), qrDataUrl });
  } catch {
    res.json({ status: "DISCONNECTED", qrDataUrl: null });
  }
});

// POST /session/connect → starts session if not already active (idempotent)
router.post("/session/connect", (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    const manager = getOrCreateSession(tenantId);
    wireInboundPersistence(tenantId, manager).catch((err) =>
      console.error(`[wireInbound] setup error for tenant ${tenantId}:`, err.message)
    );
    res.json({ connecting: true, status: manager.getStatus() });
  } catch {
    res.json({ connecting: false, error: "Failed to start session" });
  }
});

// POST /session/disconnect → tears down session and removes from registry
router.post("/session/disconnect", (req: AuthRequest, res: Response) => {
  const tenantId = req.tenant!.id;
  try {
    removeSocketManager(tenantId);
    res.json({ connected: false, status: "DISCONNECTED" });
  } catch {
    res.json({ connected: false });
  }
});

// POST /whatsapp/dev-inbound — DEV ONLY: simulate an inbound WhatsApp message for testing persistence
router.post("/whatsapp/dev-inbound", async (req: AuthRequest, res: Response) => {
  if (process.env.NODE_ENV === "production") return res.status(404).json({ error: "Not found" });
  try {
    const { text, from = "+15550000001" } = req.body as { text?: string; from?: string };
    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return res.status(400).json({ error: "text is required" });
    }
    const result = await processInboundMessage(req.tenant!.id, from, text.trim());
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Campaigns ─────────────────────────────────────────────────────────────────
router.get("/campaigns", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getCampaigns(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/campaigns", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = insertCampaignSchema.omit({ tenantId: true, status: true }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.status(201).json(await storage.createCampaign({ ...parsed.data, tenantId: req.tenant!.id, status: "PENDING" }));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.patch("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try {
    const camp = await storage.getCampaign(req.params.id);
    if (!camp || camp.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Campaign not found" });
    const parsed = insertCampaignSchema.omit({ tenantId: true }).partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    res.json(await storage.updateCampaign(req.params.id, parsed.data));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.delete("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try {
    const camp = await storage.getCampaign(req.params.id);
    if (!camp || camp.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Campaign not found" });
    await storage.deleteCampaign(req.params.id);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /campaigns/:id/run — uses stored camp.message as broadcast text
router.post("/campaigns/:id/run", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const camp = await storage.getCampaign(req.params.id);
    if (!camp || camp.tenantId !== tenantId) return res.status(404).json({ error: "Campaign not found" });
    if (!camp.message) return res.status(400).json({ error: "Campaign has no message to send" });

    const customerIds = await storage.getCustomerIdsForCampaign(tenantId);
    if (customerIds.length === 0) return res.status(400).json({ error: "No customers to send to" });

    const updated = await storage.updateCampaign(req.params.id, { status: "RUNNING", tasks: customerIds.length, completed: 0 });

    await enqueueCampaign({
      campaignId: camp.id,
      tenantId,
      message: camp.message,
      customerIds,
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

// ── Language rule helper ────────────────────────────────────────────────────────
const LANG_NAMES: Record<string, string> = {
  en: "English", fr: "French", ar: "Arabic",
  es: "Spanish", de: "German", pt: "Portuguese",
};
function langRule(code: string | null | undefined): string {
  const lang = code ?? "auto";
  if (lang === "auto" || !LANG_NAMES[lang]) {
    return "- Detect the user's language and reply in the same language.";
  }
  return `- Always respond in ${LANG_NAMES[lang]}, regardless of the language the customer uses.`;
}

// ── AI Agent Test — uses the tenant's configured profile + products as context ─
router.post("/ai/agent-test", async (req: AuthRequest, res: Response) => {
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

    const [ctx, adminSettings, mediaGallery, devisSettings] = await Promise.all([
      storage.getTenantContext(tenant.id),
      storage.getAdminSettings(),
      storage.getMediaItems(tenant.id),
      storage.getDevisSettings(tenant.id),
    ]);
    if (!ctx.isConfigured) {
      return res.status(422).json({ error: "Agent not configured. Please fill in and save your business profile first." });
    }

    const { profile, products } = ctx;
    const globalPrompt = adminSettings?.tenantAiGlobalPrompt?.trim() ?? "";

    const systemPrompt = buildTenantSystemPrompt({
      profile: profile!,
      products,
      mediaItems: mediaGallery,
      devisSettings,
      globalPrompt,
      langRule,
    });

    const { replyText, model, usage, remainingTokens } = await callOpenRouterForTenant({
      tenant,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: message.trim() },
      ],
      purpose: "agent_test",
    });

    res.json({ reply: replyText, model, usage, remainingTokens });
  } catch (e: any) {
    console.error("[AI Agent Test] Error:", e.message);
    if (e.message?.includes("INSUFFICIENT_CREDITS")) {
      return res.status(402).json({ error: e.message, code: "INSUFFICIENT_CREDITS" });
    }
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

    const plan = req.tenant!.plan ?? "PRO";
    const planLimit      = (PLAN_LIMITS[plan] ?? PLAN_LIMITS.PRO) + (req.tenant!.tokenTopupTotal ?? 0);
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

// ── Token top-up: create Stripe Checkout session (one-time payment) ─────────
router.post("/billing/create-topup-session", async (req: AuthRequest, res: Response) => {
  try {
    const { packKey } = z.object({
      packKey: z.enum(["starter", "growth", "scale", "power"]),
    }).parse(req.body);

    if (!(await isStripeConfigured())) {
      return res.status(503).json({ error: "Stripe not configured", code: "STRIPE_NOT_CONFIGURED" });
    }

    const pack = TOKEN_PACKS[packKey as PackKey];
    const tenant = req.tenant!;
    const stripe = await createStripeClient();

    const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "") || `http://localhost:${process.env.PORT ?? 5000}`;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "eur",
            unit_amount: pack.price * 100,
            product_data: {
              name: `AI Token Top-Up — ${pack.label}`,
              description: `${pack.tokens.toLocaleString()} AI tokens added to your account`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        tenantId: tenant.id,
        topupType: "ai_tokens",
        tokenAmount: String(pack.tokens),
        euroAmount: String(pack.price),
        packKey,
      },
      customer_email: tenant.email,
      success_url: `${appUrl}/billing?topup=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/billing?topup=cancelled`,
    });

    res.json({ url: session.url });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

// ── Token usage billing summary ─────────────────────────────────────────────
router.get("/billing/usage-summary", async (req: AuthRequest, res: Response) => {
  try {
    const tenant = req.tenant!;
    const adminSettings = await storage.getAdminSettings();
    const plan = tenant.plan ?? "PRO";
    const tokensUsed = tenant.tokensUsed ?? 0;
    const tokenTopupTotal = tenant.tokenTopupTotal ?? 0;
    const basePlanLimit = PLAN_LIMITS[plan as keyof typeof PLAN_LIMITS] ?? PLAN_LIMITS.PRO;
    const planLimit = basePlanLimit + tokenTopupTotal;
    const remainingTokens = Math.max(0, planLimit - tokensUsed);

    const sellPricePer1M = parseFloat(adminSettings?.sellTokenPricePer1M ?? "0.75");
    const currency = adminSettings?.currency ?? "EUR";
    const estimatedCost = +(tokensUsed * (sellPricePer1M / 1_000_000)).toFixed(4);

    res.json({
      plan,
      tokensUsed,
      planLimit,
      tokenTopupTotal,
      remainingTokens,
      estimatedCost,
      currency,
      sellTokenPricePer1M: sellPricePer1M,
      model: adminSettings?.defaultModel ?? "openai/gpt-4o-mini",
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

// GET /factures — list all factures for the authenticated tenant
router.get("/factures", async (req: AuthRequest, res: Response) => {
  try {
    const factures = await storage.getFacturesByTenant(req.tenant!.id);
    res.json(factures);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
