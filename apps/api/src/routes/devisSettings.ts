import { Router, type Response } from "express";
import { z } from "zod";
import { storage } from "@whatsdash/database";
import { COUNTRY_PROFILES } from "../lib/countryProfiles.js";
import { buildAdjustedMatrix, getCityMultiplier } from "../config/adjustedMatrix.js";
import type { AuthRequest } from "../middleware/tenant.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";

const LOGOS_DIR = path.resolve(process.cwd(), "uploads", "logos");
fs.mkdirSync(LOGOS_DIR, { recursive: true });

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, LOGOS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "");
    cb(null, `${crypto.randomBytes(12).toString("hex")}${ext}`);
  },
});
const ALLOWED_LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);

const logoUpload = multer({
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_LOGO_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Logo must be a PNG, JPG, or WebP image (SVG is not supported in PDF rendering)."));
    }
  },
});

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

interface CustomTrade {
  key: string; label: string; unit: string; group: string;
  cheap: number; standard: number; pro: number;
}

function injectCustomTrades(
  matrix: Record<string, any>,
  customTrades: CustomTrade[],
  resolvedPlan: "cheap" | "standard" | "pro",
) {
  for (const ct of customTrades) {
    const rate = ct[resolvedPlan] ?? ct.standard ?? 0;
    if (rate > 0) {
      matrix[ct.key] = {
        label: ct.label,
        unit: ct.unit,
        laborRate: +(rate * 0.7).toFixed(2),
        materialRate: +(rate * 0.3).toFixed(2),
        totalRate: rate,
        laborShare: 0.7,
        group: ct.group,
        _source: "custom",
      };
    }
  }
}

// GET /settings
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const settings = await storage.getDevisSettings(req.tenant!.id);
    res.json(settings ?? null);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /settings — upsert
router.put("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const {
      country, currency, locale, vatRateDefault, defaultMarginPct,
      laborIndexOverride, materialIndexOverride, region, city, paymentTermsText, niche,
    } = req.body;

    const profile = country ? COUNTRY_PROFILES[country.toUpperCase()] : null;

    const VALID_NICHES = ["construction", "digital", "logistics", "facility", "event"];
    const resolvedNiche = niche && VALID_NICHES.includes(niche) ? niche : undefined;

    const existing = await storage.getDevisSettings(tenantId);

    const saved = await storage.upsertDevisSettings({
      tenantId,
      country: country?.toUpperCase() ?? "FR",
      currency: currency ?? profile?.currency ?? "EUR",
      locale: locale ?? "fr-FR",
      vatRateDefault: vatRateDefault !== undefined ? Number(vatRateDefault) : (profile?.vatRate ?? 20),
      defaultMarginPct: defaultMarginPct !== undefined ? Number(defaultMarginPct) : 10,
      laborIndexOverride: laborIndexOverride !== undefined && Number(laborIndexOverride) > 0 ? Number(laborIndexOverride) : null,
      materialIndexOverride: materialIndexOverride !== undefined && Number(materialIndexOverride) > 0 ? Number(materialIndexOverride) : null,
      region: region ?? null,
      city: city ?? null,
      paymentTermsText: paymentTermsText ?? null,
      niche: resolvedNiche ?? (existing as any)?.niche ?? "construction",
    } as any);

    res.json(saved);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /preview-rates — preview adjusted pricing for country+city+quality+plan+trades
router.get("/preview-rates", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const { country, city, quality = "standard", trades, plan = "standard" } = req.query as Record<string, string>;

    if (!country) return res.status(400).json({ error: "country is required" });

    const profile = COUNTRY_PROFILES[country.toUpperCase()];
    if (!profile) return res.status(400).json({ error: `Unknown country: ${country}` });

    const settings = await storage.getDevisSettings(tenantId);
    const laborMult = (settings?.laborIndexOverride ?? 1.0) * profile.laborMultiplier;
    const matMult = (settings?.materialIndexOverride ?? 1.0) *
      (quality === "premium" ? profile.materialsMultiplierPremium : profile.materialsMultiplierStandard);
    const cityMult = getCityMultiplier(city);

    const selectedTrades = trades ? trades.split(",").map((t) => t.trim()) : [];
    const matrix = buildAdjustedMatrix(selectedTrades, laborMult, matMult, cityMult);

    // Apply company priceBook — PRIMARY source, market rates are fallback only
    const resolvedPlan = (["cheap", "standard", "pro"].includes(plan) ? plan : "standard") as "cheap" | "standard" | "pro";
    const companyPriceBook = settings?.priceBook as Record<string, { cheap: number; standard: number; pro: number; unit: string }> | null | undefined;
    if (companyPriceBook && typeof companyPriceBook === "object") {
      for (const tradeKey of Object.keys(matrix)) {
        const bookEntry = companyPriceBook[tradeKey];
        if (bookEntry && typeof bookEntry === "object") {
          const companyRate = bookEntry[resolvedPlan] ?? bookEntry.standard ?? 0;
          if (companyRate > 0) {
            const share = (matrix as any)[tradeKey]?.laborShare ?? 0.7;
            (matrix as any)[tradeKey] = {
              ...(matrix as any)[tradeKey],
              laborRate: +(companyRate * share).toFixed(2),
              materialRate: +(companyRate * (1 - share)).toFixed(2),
              totalRate: companyRate,
              unit: bookEntry.unit || (matrix as any)[tradeKey]?.unit,
              _source: "company",
            };
          }
        }
      }
    }

    // Inject custom trades into matrix
    const customTrades = (settings?.customTrades as CustomTrade[] | null) ?? [];
    injectCustomTrades(matrix as Record<string, any>, customTrades, resolvedPlan);

    // Filter matrix to enabled parent trades (empty enabledTrades = all allowed)
    const enabledTrades = (settings?.enabledTrades as string[] | null) ?? [];
    if (enabledTrades.length > 0) {
      for (const key of Object.keys(matrix)) {
        if (key.startsWith("tenant_")) continue;
        const parentKey = (matrix as any)[key]?.parentKey ?? null;
        const effectiveKey = parentKey ?? key;
        if (!enabledTrades.includes(effectiveKey)) {
          delete (matrix as any)[key];
        }
      }
    }

    res.json({
      country: country.toUpperCase(),
      city: city ?? null,
      cityMultiplier: cityMult,
      laborMultiplier: laborMult,
      materialMultiplier: matMult,
      currency: profile.currency,
      vatRate: settings?.vatRateDefault ?? profile.vatRate,
      plan: resolvedPlan,
      rates: matrix,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /company-profile
router.get("/company-profile", async (req: AuthRequest, res: Response) => {
  try {
    const settings = await storage.getDevisSettings(req.tenant!.id);
    res.json({
      companyName:    settings?.companyName    ?? null,
      companyAddress: settings?.companyAddress ?? null,
      companyPhone:   settings?.companyPhone   ?? null,
      companyEmail:   settings?.companyEmail   ?? null,
      companyTaxId:   settings?.companyTaxId   ?? null,
      companyLogoUrl: settings?.companyLogoUrl ?? null,
      paymentQrUrl:   settings?.paymentQrUrl   ?? null,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /company-profile
router.put("/company-profile", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const { companyName, companyAddress, companyPhone, companyEmail, companyTaxId } = req.body;
    if (!companyName || !String(companyName).trim()) {
      return res.status(400).json({ error: "companyName is required" });
    }
    const existing = await storage.getDevisSettings(tenantId);
    const saved = await storage.upsertDevisSettings({
      tenantId,
      country: existing?.country ?? "FR",
      currency: existing?.currency ?? "EUR",
      locale: existing?.locale ?? "fr-FR",
      vatRateDefault: existing?.vatRateDefault ?? 20,
      defaultMarginPct: existing?.defaultMarginPct ?? 10,
      laborIndexOverride: existing?.laborIndexOverride ?? null,
      materialIndexOverride: existing?.materialIndexOverride ?? null,
      region: existing?.region ?? null,
      city: existing?.city ?? null,
      paymentTermsText: existing?.paymentTermsText ?? null,
      companyName:    String(companyName).trim(),
      companyAddress: companyAddress ? String(companyAddress).trim() : null,
      companyPhone:   companyPhone   ? String(companyPhone).trim()   : null,
      companyEmail:   companyEmail   ? String(companyEmail).trim()   : null,
      companyTaxId:   companyTaxId   ? String(companyTaxId).trim()   : null,
      companyLogoUrl: existing?.companyLogoUrl ?? null,  // preserved — managed via POST/DELETE /company-logo
      paymentQrUrl:   existing?.paymentQrUrl   ?? null,  // preserved — managed via POST/DELETE /payment-qr
      niche:          (existing as any)?.niche ?? "construction",
    } as any);
    res.json({
      companyName:    saved.companyName,
      companyAddress: saved.companyAddress,
      companyPhone:   saved.companyPhone,
      companyEmail:   saved.companyEmail,
      companyTaxId:   saved.companyTaxId,
      companyLogoUrl: saved.companyLogoUrl,
      paymentQrUrl:   (saved as any).paymentQrUrl ?? null,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /company-logo — upload a new logo (multipart/form-data, field: "logo")
// Uses callback-style multer invocation so fileFilter rejections return JSON errors (not HTML 500)
router.post("/company-logo", (req: AuthRequest, res: Response) => {
  logoUpload.single("logo")(req as any, res, async (err: any) => {
    if (err) {
      // multer fileFilter or size limit error — return as clean JSON 400
      return res.status(400).json({ error: err.message ?? "File upload error" });
    }
    try {
      if (!req.file) return res.status(400).json({ error: "No image file uploaded. Use form field name 'logo'." });
      const tenantId = req.tenant!.id;
      // File is stored byte-for-byte by multer.diskStorage — no compression, no resize, no conversion
      const logoUrl = `/api/uploads/logos/${req.file.filename}`;
      const existing = await storage.getDevisSettings(tenantId);
      // Delete old logo file from disk if replacing
      if (existing?.companyLogoUrl) {
        try {
          const oldRel = existing.companyLogoUrl.replace(/^\/api\/uploads\//, "");
          const oldPath = path.join(process.cwd(), "uploads", oldRel);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        } catch { /* ignore cleanup errors */ }
      }
      await storage.upsertDevisSettings({
        tenantId,
        country:               existing?.country               ?? "FR",
        currency:              existing?.currency              ?? "EUR",
        locale:                existing?.locale                ?? "fr-FR",
        vatRateDefault:        existing?.vatRateDefault        ?? 20,
        defaultMarginPct:      existing?.defaultMarginPct      ?? 10,
        laborIndexOverride:    existing?.laborIndexOverride    ?? null,
        materialIndexOverride: existing?.materialIndexOverride ?? null,
        region:                existing?.region                ?? null,
        city:                  existing?.city                  ?? null,
        paymentTermsText:      existing?.paymentTermsText      ?? null,
        companyName:           existing?.companyName           ?? null,
        companyAddress:        existing?.companyAddress        ?? null,
        companyPhone:          existing?.companyPhone          ?? null,
        companyEmail:          existing?.companyEmail          ?? null,
        companyTaxId:          existing?.companyTaxId          ?? null,
        companyLogoUrl:        logoUrl,
        paymentQrUrl:          existing?.paymentQrUrl ?? null,
        niche:                 (existing as any)?.niche ?? "construction",
      } as any);
      res.json({ companyLogoUrl: logoUrl });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
});

// DELETE /company-logo — remove the logo
router.delete("/company-logo", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const existing = await storage.getDevisSettings(tenantId);
    if (existing?.companyLogoUrl) {
      try {
        const oldRel = existing.companyLogoUrl.replace(/^\/api\/uploads\//, "");
        const oldPath = path.join(process.cwd(), "uploads", oldRel);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch { /* ignore cleanup errors */ }
    }
    await storage.upsertDevisSettings({
      tenantId,
      country:               existing?.country               ?? "FR",
      currency:              existing?.currency              ?? "EUR",
      locale:                existing?.locale                ?? "fr-FR",
      vatRateDefault:        existing?.vatRateDefault        ?? 20,
      defaultMarginPct:      existing?.defaultMarginPct      ?? 10,
      laborIndexOverride:    existing?.laborIndexOverride    ?? null,
      materialIndexOverride: existing?.materialIndexOverride ?? null,
      region:                existing?.region                ?? null,
      city:                  existing?.city                  ?? null,
      paymentTermsText:      existing?.paymentTermsText      ?? null,
      companyName:           existing?.companyName           ?? null,
      companyAddress:        existing?.companyAddress        ?? null,
      companyPhone:          existing?.companyPhone          ?? null,
      companyEmail:          existing?.companyEmail          ?? null,
      companyTaxId:          existing?.companyTaxId          ?? null,
      companyLogoUrl:        null,
      paymentQrUrl:          existing?.paymentQrUrl          ?? null,
      niche:                 (existing as any)?.niche ?? "construction",
    } as any);
    res.json({ companyLogoUrl: null });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Payment QR / Bank Slip ────────────────────────────────────────────────────

const QR_DIR = path.resolve(process.cwd(), "uploads", "payment-qrs");
fs.mkdirSync(QR_DIR, { recursive: true });

const qrStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, QR_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "");
    cb(null, `${crypto.randomBytes(12).toString("hex")}${ext}`);
  },
});
const qrUpload = multer({
  storage: qrStorage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_LOGO_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Payment QR must be a PNG, JPG, or WebP image."));
    }
  },
});

// POST /payment-qr — upload a payment QR / bank slip image
router.post("/payment-qr", (req: AuthRequest, res: Response) => {
  qrUpload.single("qr")(req as any, res, async (err: any) => {
    if (err) return res.status(400).json({ error: err.message ?? "File upload error" });
    try {
      if (!req.file) return res.status(400).json({ error: "No image uploaded. Use form field name 'qr'." });
      const tenantId = req.tenant!.id;
      const qrUrl = `/api/uploads/payment-qrs/${req.file.filename}`;
      const existing = await storage.getDevisSettings(tenantId);
      if (existing?.paymentQrUrl) {
        try {
          const oldRel = existing.paymentQrUrl.replace(/^\/api\/uploads\//, "");
          const oldPath = path.join(process.cwd(), "uploads", oldRel);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        } catch { /* ignore */ }
      }
      await storage.upsertDevisSettings({
        tenantId,
        country:               existing?.country               ?? "FR",
        currency:              existing?.currency              ?? "EUR",
        locale:                existing?.locale                ?? "fr-FR",
        vatRateDefault:        existing?.vatRateDefault        ?? 20,
        defaultMarginPct:      existing?.defaultMarginPct      ?? 10,
        laborIndexOverride:    existing?.laborIndexOverride    ?? null,
        materialIndexOverride: existing?.materialIndexOverride ?? null,
        region:                existing?.region                ?? null,
        city:                  existing?.city                  ?? null,
        paymentTermsText:      existing?.paymentTermsText      ?? null,
        companyName:           existing?.companyName           ?? null,
        companyAddress:        existing?.companyAddress        ?? null,
        companyPhone:          existing?.companyPhone          ?? null,
        companyEmail:          existing?.companyEmail          ?? null,
        companyTaxId:          existing?.companyTaxId          ?? null,
        companyLogoUrl:        existing?.companyLogoUrl        ?? null,
        paymentQrUrl:          qrUrl,
        niche:                 (existing as any)?.niche ?? "construction",
      } as any);
      res.json({ paymentQrUrl: qrUrl });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
});

// DELETE /payment-qr — remove the payment QR
router.delete("/payment-qr", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const existing = await storage.getDevisSettings(tenantId);
    if (existing?.paymentQrUrl) {
      try {
        const oldRel = existing.paymentQrUrl.replace(/^\/api\/uploads\//, "");
        const oldPath = path.join(process.cwd(), "uploads", oldRel);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch { /* ignore */ }
    }
    await storage.upsertDevisSettings({
      tenantId,
      country:               existing?.country               ?? "FR",
      currency:              existing?.currency              ?? "EUR",
      locale:                existing?.locale                ?? "fr-FR",
      vatRateDefault:        existing?.vatRateDefault        ?? 20,
      defaultMarginPct:      existing?.defaultMarginPct      ?? 10,
      laborIndexOverride:    existing?.laborIndexOverride    ?? null,
      materialIndexOverride: existing?.materialIndexOverride ?? null,
      region:                existing?.region                ?? null,
      city:                  existing?.city                  ?? null,
      paymentTermsText:      existing?.paymentTermsText      ?? null,
      companyName:           existing?.companyName           ?? null,
      companyAddress:        existing?.companyAddress        ?? null,
      companyPhone:          existing?.companyPhone          ?? null,
      companyEmail:          existing?.companyEmail          ?? null,
      companyTaxId:          existing?.companyTaxId          ?? null,
      companyLogoUrl:        existing?.companyLogoUrl        ?? null,
      paymentQrUrl:          null,
      niche:                 (existing as any)?.niche ?? "construction",
    } as any);
    res.json({ paymentQrUrl: null });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Company Pricing Profile ───────────────────────────────────────────────────

const priceBookEntrySchema = z.object({
  cheap: z.number().min(0),
  standard: z.number().min(0),
  pro: z.number().min(0),
  unit: z.string().min(1),
});

// Units and groups — expanded to cover all 5 supported niches
const TRADE_UNITS   = ["m2", "m3", "ml", "hour", "unit", "day", "project", "month", "km", "event", "item"] as const;
const TRADE_GROUPS  = ["interior", "structure", "systems", "services", "digital", "logistics", "facility", "event"] as const;

const customTradeSchema = z.object({
  key: z.string().min(1).regex(/^tenant_/, "Custom trade key must start with tenant_"),
  label: z.string().min(1).max(80),
  unit: z.enum(TRADE_UNITS),
  group: z.enum(TRADE_GROUPS),
  cheap: z.number().min(0),
  standard: z.number().min(0),
  pro: z.number().min(0),
});

// Catalog service = label/unit/group only, no pricing
const catalogServiceSchema = z.object({
  key: z.string().min(1).regex(/^tenant_/, "Catalog service key must start with tenant_"),
  label: z.string().min(1).max(80),
  unit: z.enum(TRADE_UNITS),
  group: z.enum(TRADE_GROUPS),
});

const companyPricingSchema = z.object({
  enabledTrades:   z.array(z.string()).default([]),
  priceBook:       z.record(z.string(), priceBookEntrySchema).default({}),
  customTrades:    z.array(customTradeSchema).default([]),    // priced only
  catalogServices: z.array(catalogServiceSchema).default([]), // unpriced only
});

type CatalogService = z.infer<typeof catalogServiceSchema>;

// ── Helper: split raw customTrades stored in DB into priced vs. zero-priced ──
// Zero-priced entries are legacy "catalog only" entries from the old hack;
// they are promoted to catalogServices in the response (lazy migration).
function splitStoredCustomTrades(raw: any[]): {
  pricedTrades: CustomTrade[];
  legacyCatalogServices: CatalogService[];
} {
  const pricedTrades: CustomTrade[] = [];
  const legacyCatalogServices: CatalogService[] = [];
  for (const ct of raw) {
    if ((ct.cheap ?? 0) > 0 || (ct.standard ?? 0) > 0 || (ct.pro ?? 0) > 0) {
      pricedTrades.push(ct as CustomTrade);
    } else {
      legacyCatalogServices.push({ key: ct.key, label: ct.label, unit: ct.unit, group: ct.group });
    }
  }
  return { pricedTrades, legacyCatalogServices };
}

// GET /company-pricing
router.get("/company-pricing", async (req: AuthRequest, res: Response) => {
  try {
    const settings = await storage.getDevisSettings(req.tenant!.id);
    const rawCustomTrades = (settings?.customTrades as any[] | null) ?? [];
    const { pricedTrades, legacyCatalogServices } = splitStoredCustomTrades(rawCustomTrades);

    // Merge real catalogServices column with legacy zero-priced entries; deduplicate by key
    const storedCatalog = (settings?.catalogServices as CatalogService[] | null) ?? [];
    const seenKeys = new Set<string>(storedCatalog.map((cs) => cs.key));
    const mergedCatalog: CatalogService[] = [
      ...storedCatalog,
      ...legacyCatalogServices.filter((cs) => !seenKeys.has(cs.key)),
    ];

    res.json({
      enabledTrades:   (settings?.enabledTrades as string[] | null) ?? [],
      priceBook:       (settings?.priceBook as Record<string, any> | null) ?? {},
      customTrades:    pricedTrades,
      catalogServices: mergedCatalog,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /company-pricing
router.put("/company-pricing", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const parsed = companyPricingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Validation failed" });
    }
    const { enabledTrades, priceBook, customTrades, catalogServices } = parsed.data;

    const existing = await storage.getDevisSettings(tenantId);
    const saved = await storage.upsertDevisSettings({
      tenantId,
      country: existing?.country ?? "FR",
      currency: existing?.currency ?? "EUR",
      locale: existing?.locale ?? "fr-FR",
      vatRateDefault: existing?.vatRateDefault ?? 20,
      defaultMarginPct: existing?.defaultMarginPct ?? 10,
      laborIndexOverride: existing?.laborIndexOverride ?? null,
      materialIndexOverride: existing?.materialIndexOverride ?? null,
      region: existing?.region ?? null,
      city: existing?.city ?? null,
      paymentTermsText: existing?.paymentTermsText ?? null,
      companyName: existing?.companyName ?? null,
      companyAddress: existing?.companyAddress ?? null,
      companyPhone: existing?.companyPhone ?? null,
      companyEmail: existing?.companyEmail ?? null,
      companyTaxId: existing?.companyTaxId ?? null,
      enabledTrades,
      priceBook,
      customTrades,    // priced custom trades only
      catalogServices, // catalog-only services, no pricing
      niche: (existing as any)?.niche ?? "construction",
    } as any);

    res.json({
      enabledTrades:   (saved as any).enabledTrades   ?? [],
      priceBook:       (saved as any).priceBook        ?? {},
      customTrades:    (saved as any).customTrades     ?? [],
      catalogServices: (saved as any).catalogServices  ?? [],
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
