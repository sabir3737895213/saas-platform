import { Router, type Response } from "express";
import { z } from "zod";
import { storage } from "@whatsdash/database";
import { COUNTRY_PROFILES } from "../lib/countryProfiles.js";
import { buildAdjustedMatrix, getCityMultiplier } from "../config/adjustedMatrix.js";
import type { AuthRequest } from "../middleware/tenant.js";

const router = Router();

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
      laborIndexOverride, materialIndexOverride, region, city, paymentTermsText,
    } = req.body;

    const profile = country ? COUNTRY_PROFILES[country.toUpperCase()] : null;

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
    });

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
      companyName: settings?.companyName ?? null,
      companyAddress: settings?.companyAddress ?? null,
      companyPhone: settings?.companyPhone ?? null,
      companyEmail: settings?.companyEmail ?? null,
      companyTaxId: settings?.companyTaxId ?? null,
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
      companyName: String(companyName).trim(),
      companyAddress: companyAddress ? String(companyAddress).trim() : null,
      companyPhone: companyPhone ? String(companyPhone).trim() : null,
      companyEmail: companyEmail ? String(companyEmail).trim() : null,
      companyTaxId: companyTaxId ? String(companyTaxId).trim() : null,
    });
    res.json({
      companyName: saved.companyName,
      companyAddress: saved.companyAddress,
      companyPhone: saved.companyPhone,
      companyEmail: saved.companyEmail,
      companyTaxId: saved.companyTaxId,
    });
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

const companyPricingSchema = z.object({
  enabledTrades: z.array(z.string()).default([]),
  priceBook: z.record(z.string(), priceBookEntrySchema).default({}),
});

// GET /company-pricing
router.get("/company-pricing", async (req: AuthRequest, res: Response) => {
  try {
    const settings = await storage.getDevisSettings(req.tenant!.id);
    res.json({
      enabledTrades: (settings?.enabledTrades as string[] | null) ?? [],
      priceBook: (settings?.priceBook as Record<string, any> | null) ?? {},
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
    const { enabledTrades, priceBook } = parsed.data;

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
    } as any);

    res.json({
      enabledTrades: (saved as any).enabledTrades ?? [],
      priceBook: (saved as any).priceBook ?? {},
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
