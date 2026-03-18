import { Router, type Request, type Response } from "express";
import PDFDocument from "pdfkit";
import { storage, db } from "@whatsdash/database";
import type { DevisItem } from "@whatsdash/database";
import { sql as rawSql } from "drizzle-orm";
import { callOpenRouterForTenant, buildCustomerContextBlock } from "../services/aiGateway.js";
import { COUNTRY_PROFILES } from "../lib/countryProfiles.js";
import { buildAdjustedMatrix, getCityMultiplier, TRADE_BASE_RATES } from "../config/adjustedMatrix.js";
import { createRequire } from "module";
const _devisRequire = createRequire(import.meta.url);
const { WORK_STAGES } = _devisRequire("../config/workStages.js") as { WORK_STAGES: Record<string, any[]> };
import type { AuthRequest } from "../middleware/tenant.js";
import { drawPdfHeader, drawTotalsBlock, drawPdfFooter, ensureSpace, drawLineItemsTable, type LineItemRow, L_MARGIN, CONTENT_W } from "../services/pdf.js";

const router = Router();

// Niche-aware domain labels for the AI identity line
const NICHE_DOMAIN_LABELS: Record<string, string> = {
  construction: "construction estimator for European and Moroccan markets",
  digital:      "professional service estimator specialising in digital / IT services",
  logistics:    "professional service estimator specialising in logistics and transport",
  facility:     "professional service estimator specialising in facility management and maintenance",
  event:        "professional service estimator specialising in events, rentals, and on-site services",
};

function buildSystemPrompt(
  language: string,
  countryPriceProfileJson: string,
  tradePricingMatrixJson: string,
  tenantCatalogJson: string,
  tenantGuidelinesText: string,
  tenantSpecialtyTradesText: string,
  userRequestJson: string,
  niche: string = "construction"
) {
  const domainLabel = NICHE_DOMAIN_LABELS[niche] ?? NICHE_DOMAIN_LABELS.construction;
  const isConstruction = !niche || niche === "construction";
  return `You are "Devis Builder", a ${domainLabel}.
You MUST return ONLY valid JSON. No markdown. No commentary. No extra keys.
If you cannot comply, return: {"error":"reason"}.

GOAL:
${isConstruction
  ? "Generate a detailed, realistic construction estimate for a contractor based on the user inputs. Pricing must reflect the specific country, city, and quality level provided."
  : `Generate a detailed, realistic professional service quote for a ${domainLabel}. Pricing must reflect the specific country and quality level provided. Use service-appropriate units (hour, day, project, month, item, km, event) rather than forcing m2 or construction-specific units on non-physical work.`
}

STRICT RULES:
1) OUTPUT FORMAT: JSON only, matching the exact schema below — no deviations.
2) AUTHORITATIVE PRICES: Use ONLY the TradePricingMatrix rates provided below. These are already adjusted for country and city. Do NOT deviate from them by more than 15% without an explicit written assumption.
3) NO HALLUCINATED PRICES: If a unit price is genuinely unknown (trade not in matrix), set unitPrice to null and add a clear written assumption explaining why.
4) MARGIN: The margin percentage is already applied to the adjusted rates in the TradePricingMatrix — do NOT double-apply it.
5) VAT: Use vatRate from CountryPriceProfile unless the user explicitly requests VAT-excluded pricing.
6) SEPARATION: ${isConstruction ? "Always separate labor and materials into distinct line items where the matrix provides both." : "Separate line items logically by service type. For service niches, labor and deliverables may be combined if no distinct material cost exists."}
7) UNITS: ${isConstruction ? "Use local common units — m2 for flooring/tiling/paint, unit for electrical points, hour for plumbing/carpentry." : "Use appropriate units for the service type — hour/day for time-based work, project/event for fixed deliverables, km for transport, item for discrete outputs."}
8) LANGUAGE: All text fields must be written in {LANGUAGE}.
9) SAFETY: Professional, legal, ethical advice only.
10) TITLES: Line item titles must be professional-standard: 3–8 words, starting with a work verb. ${isConstruction ? 'Good examples: "Supply & Install Underfloor Heating Mat", "Apply Two-Coat Matte Finish", "Remove and Dispose Existing Screed". Bad examples: "Underfloor heating", "Painting walls".' : 'Good examples: "Develop & Deploy Landing Page", "Manage Monthly Google Ads Campaign", "Deliver Goods — Paris to Lyon". Bad examples: "Website", "Ads", "Transport".'}
11) SPECIALTY TRADES: If TENANT SPECIALTY TRADES are listed below, you MUST use those exact trade keys and their rates for any relevant line items. These are the contractor's actual service catalog — they override generic base-rate entries. Only fall back to base matrix rates for work types not covered by specialty trades. Matrix entries with _source="custom" have a single "unitRate" — generate ONE combined line item per custom trade using that unitRate as the unitPrice. Do NOT split custom trade entries into separate labor and materials items.

COUNTRY PRICE PROFILE:
{COUNTRY_PRICE_PROFILE_JSON}

TRADE PRICING MATRIX (adjusted for country + city + margin — authoritative):
{TRADE_PRICING_MATRIX_JSON}

TENANT SPECIALTY TRADES (USE THESE KEYS AND RATES — they are this contractor's actual catalog):
{TENANT_SPECIALTY_TRADES_TEXT}

TENANT PRODUCT CATALOG (authoritative if provided):
{TENANT_CATALOG_JSON}

TENANT GUIDELINES:
{TENANT_GUIDELINES_TEXT}

USER REQUEST:
{USER_REQUEST_JSON}

JSON SCHEMA TO OUTPUT (no additional keys):
{
  "projectTitle": "string",
  "country": "string",
  "currency": "string",
  "language": "string",
  "vatRate": number,
  "pricingNotes": "string",
  "items": [
    {
      "title": "string — 3–8 words, work verb first: Supply & Install | Apply | Remove | Commission | Fabricate | Fix | Lay | Hang",
      "description": "string — 1–2 professional sentences: material spec + finish/standard + method. Min 10 words.",
      "category": "materials|labor|other",
      "trade": "string",
      "tradeKey": "string|null",
      "unit": "m2|m|hour|unit|day|m3",
      "quantity": number,
      "unitPrice": number|null,
      "assumption": "string|null — Only when quantity/scope/price is estimated or unconfirmed. Null if all data is confirmed."
    }
  ],
  "globalAssumptions": ["string"],
  "clientQuestions": ["string"],
  "exclusions": ["string"]
}

CRITICAL: For "tradeKey" — output the exact key from TradePricingMatrix.rates that this line item belongs to (e.g. "painting", "flooring_tiles", "plumbing"). Set to null only if no matrix key applies.
IMPORTANT: Do NOT compute subtotal/vatAmount/total — the backend recalculates all totals server-side.
Return ONLY the JSON object.`
    .replace("{LANGUAGE}", language)
    .replace("{COUNTRY_PRICE_PROFILE_JSON}", countryPriceProfileJson)
    .replace("{TRADE_PRICING_MATRIX_JSON}", tradePricingMatrixJson)
    .replace("{TENANT_SPECIALTY_TRADES_TEXT}", tenantSpecialtyTradesText)
    .replace("{TENANT_CATALOG_JSON}", tenantCatalogJson)
    .replace("{TENANT_GUIDELINES_TEXT}", tenantGuidelinesText)
    .replace("{USER_REQUEST_JSON}", userRequestJson);
}

function computeTotals(items: DevisItem[], vatRate: number, marginPct: number = 0) {
  const priced = items.filter((i) => i.unitPrice !== null && i.unitPrice !== undefined);
  const subtotalBase = priced.reduce((sum, i) => sum + (i.quantity ?? 0) * (i.unitPrice ?? 0), 0);
  const subtotal = +(subtotalBase * (1 + marginPct / 100)).toFixed(2);
  const vatAmount = +(subtotal * (vatRate / 100)).toFixed(2);
  const total = +(subtotal + vatAmount).toFixed(2);
  return { subtotal, vatAmount, total };
}

// GET /countries
router.get("/countries", (_req: Request, res: Response) => {
  const countries = Object.entries(COUNTRY_PROFILES).map(([code, p]) => ({
    code,
    name: p.name,
    currency: p.currency,
    vatRate: p.vatRate,
    languages: p.languages,
  }));
  res.json(countries);
});

// GET /trades — list of supported trades with base rates, grouping, and stages
router.get("/trades", (_req: Request, res: Response) => {
  const trades = Object.entries(TRADE_BASE_RATES).map(([key, t]) => {
    const parentKey = (t as any).parentKey ?? null;
    const stageKey = parentKey ?? key;
    return {
      key,
      label: t.label,
      unit: t.unit,
      description: t.description,
      baseTotal: +(t.laborRate + t.materialRate).toFixed(2),
      parentKey,
      group: (t as any).group ?? null,
      stages: WORK_STAGES[key] ?? WORK_STAGES[stageKey] ?? [],
    };
  });
  res.json(trades);
});

// GET / — list
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const list = await storage.getDevisList(req.tenant!.id);
    res.json(list);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /generate
router.post("/generate", async (req: AuthRequest, res: Response) => {
  try {
    const {
      countryCode,
      city,
      language,
      qualityLevel = "standard",
      plan = "standard",
      projectTitle,
      projectDescription,
      description,
      measurements,
      timeline,
      marginPct: rawMarginPct,
      tradeTypes,
      vatRateOverride,
      selectedCustomTradeKeys: rawSelectedCustomTradeKeys,
      customerId,
    } = req.body;

    const projectDesc = projectDescription ?? description;

    if (!countryCode || !projectDesc) {
      return res.status(400).json({ error: "countryCode and projectDescription are required" });
    }

    const profile = COUNTRY_PROFILES[countryCode.toUpperCase()];
    if (!profile) {
      return res.status(400).json({
        error: `Unknown country code: ${countryCode}. Valid: ${Object.keys(COUNTRY_PROFILES).join(", ")}`,
      });
    }

    const tenant = req.tenant!;
    const [ctx, settings, selectedCustomer] = await Promise.all([
      storage.getTenantContext(tenant.id),
      storage.getDevisSettings(tenant.id),
      customerId ? storage.getCustomer(customerId) : Promise.resolve(undefined),
    ]);

    const VALID_LANG_CODES = new Set(["FR", "DE", "IT", "NL", "ES", "PT", "AR", "PL", "EN"]);
    const localeDerivedLang = settings?.locale?.split("-")[0]?.toUpperCase() ?? "";
    const safeLocaleLang = VALID_LANG_CODES.has(localeDerivedLang) ? localeDerivedLang : profile.languages[0];
    const resolvedLanguage = language ?? (settings?.country === countryCode.toUpperCase()
      ? (safeLocaleLang ?? profile.languages[0])
      : profile.languages[0]);

    const marginPct = rawMarginPct !== undefined ? Number(rawMarginPct) : (settings?.defaultMarginPct ?? 0);
    const vatRate = vatRateOverride !== undefined ? Number(vatRateOverride) : (settings?.vatRateDefault ?? profile.vatRate);
    const resolvedCity = city ?? settings?.city ?? undefined;

    const laborMultiplier = (settings?.laborIndexOverride ?? 1.0) * profile.laborMultiplier;
    const materialMultiplier = (settings?.materialIndexOverride ?? 1.0) *
      (qualityLevel === "premium" ? profile.materialsMultiplierPremium : profile.materialsMultiplierStandard);
    const cityMult = getCityMultiplier(resolvedCity);

    const selectedTrades: string[] = Array.isArray(tradeTypes) && tradeTypes.length > 0 ? tradeTypes : [];
    const adjustedMatrix = buildAdjustedMatrix(selectedTrades, laborMultiplier, materialMultiplier, cityMult);

    // ── Merge company priceBook if present ────────────────────────────────────
    const companyPriceBook = settings?.priceBook as Record<string, { cheap: number; standard: number; pro: number; unit: string }> | null | undefined;
    const resolvedPlan = (["cheap", "standard", "pro"].includes(plan) ? plan : "standard") as "cheap" | "standard" | "pro";
    if (companyPriceBook && typeof companyPriceBook === "object") {
      for (const tradeKey of Object.keys(adjustedMatrix)) {
        const bookEntry = companyPriceBook[tradeKey];
        if (bookEntry && typeof bookEntry === "object") {
          const companyRate = bookEntry[resolvedPlan] ?? bookEntry.standard ?? 0;
          if (companyRate > 0) {
            const share = (adjustedMatrix as any)[tradeKey]?.laborShare ?? 0.7;
            (adjustedMatrix as any)[tradeKey] = {
              ...(adjustedMatrix as any)[tradeKey],
              laborRate: +(companyRate * share).toFixed(2),
              materialRate: +(companyRate * (1 - share)).toFixed(2),
              totalRate: companyRate,
              unit: bookEntry.unit || (adjustedMatrix as any)[tradeKey]?.unit,
              _source: "company",
            };
          }
        }
      }
    }

    // ── Inject tenant custom trades into matrix ───────────────────────────────
    type CustomTradeEntry = { key: string; label: string; unit: string; group: string; cheap: number; standard: number; pro: number };
    const allRawCustomTrades = (settings?.customTrades as CustomTradeEntry[] | null) ?? [];
    // Only use custom trades that have at least one plan rate > 0.
    // Zero-priced entries are catalog-only services with no estimate pricing.
    const allCustomTrades = allRawCustomTrades.filter(
      (ct) => (ct.cheap ?? 0) > 0 || (ct.standard ?? 0) > 0 || (ct.pro ?? 0) > 0
    );
    const selectedCustomTradeKeys: string[] = Array.isArray(rawSelectedCustomTradeKeys) && rawSelectedCustomTradeKeys.length > 0
      ? rawSelectedCustomTradeKeys as string[]
      : allCustomTrades.map((ct) => ct.key); // default: all
    const customTrades = allCustomTrades.filter((ct) => selectedCustomTradeKeys.includes(ct.key));
    const excludedCustomTrades = allCustomTrades.filter((ct) => !selectedCustomTradeKeys.includes(ct.key));
    for (const ct of customTrades) {
      const rate = ct[resolvedPlan] ?? ct.standard ?? 0;
      if (rate > 0) {
        (adjustedMatrix as any)[ct.key] = {
          label: ct.label,
          unit: ct.unit,
          unitRate: rate,   // full configured price — no labor/material split
          totalRate: rate,
          group: ct.group,
          _source: "custom",
        };
      }
    }

    // ── Filter matrix to enabled parent trades (empty = all allowed) ───────────
    const enabledTradeKeys = (settings?.enabledTrades as string[] | null) ?? [];
    if (enabledTradeKeys.length > 0) {
      for (const key of Object.keys(adjustedMatrix)) {
        if (key.startsWith("tenant_")) continue;
        const parentKey = (adjustedMatrix as any)[key]?.parentKey ?? null;
        const effectiveKey = parentKey ?? key;
        if (!enabledTradeKeys.includes(effectiveKey)) {
          delete (adjustedMatrix as any)[key];
        }
      }
    }

    const countryPriceProfileJson = JSON.stringify({
      country: countryCode.toUpperCase(),
      name: profile.name,
      currency: profile.currency,
      vatRate,
      city: resolvedCity ?? "not specified",
      cityMultiplier: cityMult,
      laborMultiplier,
      materialMultiplier,
      notes: profile.notes,
    }, null, 2);

    const tradePricingMatrixJson = JSON.stringify({
      baseCurrency: profile.currency,
      marginPctApplied: marginPct,
      note: "Rates are already adjusted for country + city + quality. Do not deviate >15% without a written assumption.",
      rates: adjustedMatrix,
    }, null, 2);

    const tenantCatalogJson = ctx.products.length > 0
      ? JSON.stringify(ctx.products.map((p) => ({ name: p.name, price: p.price, description: p.description })), null, 2)
      : "No catalog provided.";

    const niche = (settings as any)?.niche ?? "construction";

    const tenantGuidelinesText = [
      `Business niche: ${niche}`,
      ctx.profile ? `Profession: ${ctx.profile.profession}` : "",
      ctx.profile ? `Description: ${ctx.profile.description}` : "",
      ctx.profile?.guidelines ? `Guidelines: ${ctx.profile.guidelines}` : "",
    ].filter(Boolean).join("\n") || "No specific guidelines.";

    // ── Build specialty trades context for AI ─────────────────────────────────
    const specialtyParts: string[] = [];
    if (customTrades.length > 0) {
      specialtyParts.push(
        "Custom trades — MUST use these keys and rates for relevant line items:\n" +
        customTrades
          .map((ct) => {
            const rate = ct[resolvedPlan] ?? ct.standard ?? 0;
            return `  key="${ct.key}" | label="${ct.label}" | unit=${ct.unit} | ${resolvedPlan} rate=${rate} ${settings?.currency ?? ""}`;
          })
          .join("\n")
      );
    }
    if (enabledTradeKeys.length > 0) {
      specialtyParts.push(`Enabled standard trade groups: ${enabledTradeKeys.join(", ")}`);
    }
    if (excludedCustomTrades.length > 0) {
      specialtyParts.push(
        "EXCLUDED work steps (user explicitly deselected these — do NOT generate line items for them):\n" +
        excludedCustomTrades.map((ct) => `  key="${ct.key}" | label="${ct.label}"`).join("\n")
      );
    }
    const tenantSpecialtyTradesText = specialtyParts.length > 0
      ? specialtyParts.join("\n\n")
      : "None configured — use any applicable base matrix rates.";

    const clientContext = selectedCustomer ? {
      customerId: selectedCustomer.id,
      name: selectedCustomer.name ?? undefined,
      companyName: selectedCustomer.companyName ?? undefined,
      phone: selectedCustomer.phone,
      email: selectedCustomer.email ?? undefined,
      city: selectedCustomer.city ?? undefined,
      country: selectedCustomer.country ?? undefined,
      language: selectedCustomer.language ?? undefined,
      notes: selectedCustomer.notes ?? undefined,
    } : undefined;

    const isConstruction = !niche || niche === "construction";

    const userRequestJson = JSON.stringify({
      countryCode: countryCode.toUpperCase(),
      city: resolvedCity ?? "Not specified",
      language: resolvedLanguage,
      qualityLevel,
      pricingPlan: resolvedPlan,
      businessNiche: niche,
      tradesRequested: selectedTrades.length > 0 ? selectedTrades : "all applicable",
      preferredTradeKeys: customTrades.length > 0 ? customTrades.map((ct) => ct.key) : [],
      projectDescription: projectDesc,
      measurements: measurements ?? "Not provided",
      timeline: timeline ?? "Not specified",
      marginPctApplied: marginPct,
      ...(clientContext ? { clientContext } : {}),
    }, null, 2);

    const systemPrompt = buildSystemPrompt(
      resolvedLanguage,
      countryPriceProfileJson,
      tradePricingMatrixJson,
      tenantCatalogJson,
      tenantGuidelinesText,
      tenantSpecialtyTradesText,
      userRequestJson,
      niche,
    );

    const generateUserMessage = isConstruction
      ? "Generate the construction estimate now."
      : `Generate the professional service quote now. Business niche: ${niche}.`;

    const { replyText } = await callOpenRouterForTenant({
      tenant,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: generateUserMessage },
      ],
      purpose: "devis_generate",
    });

    let parsed: any;
    try {
      const clean = replyText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
      parsed = JSON.parse(clean);
    } catch {
      return res.status(422).json({ error: "AI returned invalid JSON", raw: replyText.slice(0, 500) });
    }

    if (parsed.error) {
      return res.status(422).json({ error: parsed.error });
    }

    // Build company price lookup for deterministic unit price enforcement
    // companyPriceBook is already available from the merge block above
    const companyPriceLookup: Record<string, number> = {};
    if (companyPriceBook && typeof companyPriceBook === "object") {
      for (const [tradeKey, entry] of Object.entries(companyPriceBook) as [string, any][]) {
        if (entry && typeof entry === "object") {
          const price = entry[resolvedPlan] ?? entry.standard ?? 0;
          if (price > 0) companyPriceLookup[tradeKey] = price;
        }
      }
    }
    // Also enforce custom trade prices — full configured rate, not labor-only
    for (const ct of customTrades) {
      const rate = ct[resolvedPlan] ?? ct.standard ?? 0;
      if (rate > 0) companyPriceLookup[ct.key] = rate;
    }

    const items: DevisItem[] = (parsed.items ?? []).map((item: any) => {
      const quantity = Number(item.quantity ?? 0);
      // Enforce company price as PRIMARY source — AI unitPrice is only used as fallback
      const aiTradeKey = item.tradeKey ? String(item.tradeKey).trim() : null;
      const companyEnforcedPrice = aiTradeKey && companyPriceLookup[aiTradeKey] !== undefined
        ? companyPriceLookup[aiTradeKey]
        : null;
      const unitPrice = companyEnforcedPrice !== null
        ? companyEnforcedPrice
        : (item.unitPrice !== null && item.unitPrice !== undefined ? Number(item.unitPrice) : null);
      return {
        title: String(item.title ?? ""),
        description: String(item.description ?? ""),
        category: ["materials", "labor", "other"].includes(item.category) ? item.category : "other",
        unit: String(item.unit ?? "unit"),
        quantity,
        unitPrice,
        assumption: item.assumption ? String(item.assumption) : null,
      };
    });

    const { subtotal, vatAmount, total } = computeTotals(items, vatRate, marginPct);

    // estimateNumber is NOT passed here — storage.createDevis uses pg_advisory_xact_lock
    // to generate it atomically, preventing duplicates under concurrent load.
    const saved = await storage.createDevis({
      tenantId: tenant.id,
      title: projectTitle ?? parsed.projectTitle ?? `Devis ${new Date().toLocaleDateString("fr-FR")}`,
      description: projectDesc,
      countryCode: countryCode.toUpperCase(),
      currency: profile.currency,
      language: resolvedLanguage,
      vatRate,
      items,
      globalAssumptions: parsed.globalAssumptions ?? [],
      clientQuestions: parsed.clientQuestions ?? [],
      exclusions: parsed.exclusions ?? [],
      pricingNotes: parsed.pricingNotes ?? null,
      subtotal,
      vatAmount,
      total,
      userRequest: req.body,
      status: "DRAFT",
      city: resolvedCity ?? null,
      marginPct,
      tradeTypes: selectedTrades,
      customerId: customerId ?? null,
    });

    // Populate normalized estimate_items (non-blocking — JSONB items remain authoritative)
    if (items.length > 0) {
      const insertValues = items.map((item) => ({
        devisId: saved.id,
        title: item.title,
        description: item.description ?? null,
        category: item.category,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice ?? null,
        lineTotal: item.unitPrice != null ? +(item.quantity * item.unitPrice).toFixed(2) : null,
        assumption: item.assumption ?? null,
      }));
      db.execute(rawSql`
        INSERT INTO estimate_items (id, devis_id, title, description, category, unit, quantity, unit_price, line_total, assumption)
        SELECT gen_random_uuid(), v.devis_id, v.title, v.description, v.category, v.unit, v.quantity, v.unit_price, v.line_total, v.assumption
        FROM jsonb_to_recordset(${JSON.stringify(insertValues)}::jsonb)
          AS v(devis_id text, title text, description text, category text, unit text, quantity float, unit_price float, line_total float, assumption text)
      `).catch((err: any) => console.warn("[estimate_items insert]", err.message));
    }

    res.json(saved);
  } catch (e: any) {
    console.error("[Devis Generate]", e.message);
    const status = e.response?.status ?? 500;
    res.status(status).json({ error: e.response?.data?.error?.message ?? e.message });
  }
});

// GET /:id
router.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });
    res.json(d);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /:id — update items/status/title/marginPct
router.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });

    const { items, status, title, marginPct, workflowStage } = req.body;
    const VALID_STATUSES = ["DRAFT", "CONFIRMED", "SENT", "ARCHIVED"] as const;
    const VALID_WORKFLOW_STAGES = ["estimate", "in_progress", "invoiced", "paid"] as const;
    if (status && !(VALID_STATUSES as readonly string[]).includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` });
    }
    if (workflowStage && !(VALID_WORKFLOW_STAGES as readonly string[]).includes(workflowStage)) {
      return res.status(400).json({ error: `Invalid workflowStage. Must be one of: ${VALID_WORKFLOW_STAGES.join(", ")}` });
    }
    const updatedItems: DevisItem[] = items ?? d.items;
    const updatedMarginPct = marginPct !== undefined ? Number(marginPct) : (d.marginPct ?? 0);
    const { subtotal, vatAmount, total } = computeTotals(updatedItems, d.vatRate, updatedMarginPct);

    const updated = await storage.updateDevis(req.params.id, {
      ...(items ? { items: updatedItems } : {}),
      ...(status ? { status } : {}),
      ...(title ? { title } : {}),
      ...(marginPct !== undefined ? { marginPct: updatedMarginPct } : {}),
      ...(workflowStage ? { workflowStage } : {}),
      subtotal,
      vatAmount,
      total,
    });

    res.json(updated);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /:id
router.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });
    await storage.deleteDevis(req.params.id);
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /:id/context — AI-ready estimate summary (tenant-scoped)
router.get("/:id/context", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });

    const items = d.items as DevisItem[];
    const topItems = [...items]
      .filter((i) => i.unitPrice != null)
      .sort((a, b) => (b.quantity * (b.unitPrice ?? 0)) - (a.quantity * (a.unitPrice ?? 0)))
      .slice(0, 5)
      .map((i) => ({ title: i.title, quantity: i.quantity, unitPrice: i.unitPrice, unit: i.unit }));

    res.json({
      id: d.id,
      estimateNumber: d.estimateNumber,
      projectTitle: d.title,
      country: d.countryCode,
      currency: d.currency,
      language: d.language,
      status: d.status,
      createdAt: d.createdAt,
      totals: {
        subtotal: d.subtotal,
        vatRate: d.vatRate,
        vatAmount: d.vatAmount,
        total: d.total,
        marginPct: d.marginPct,
      },
      topItems,
      itemCount: items.length,
      notes: d.pricingNotes ?? null,
      globalAssumptions: d.globalAssumptions ?? [],
      clientQuestions: d.clientQuestions ?? [],
      exclusions: d.exclusions ?? [],
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /:id/pdf — stream PDF
router.get("/:id/pdf", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });

    const countryProfile = COUNTRY_PROFILES[d.countryCode] ?? { name: d.countryCode, currency: d.currency };
    const fmt = (n: number | null | undefined, cur: string): string => {
      if (n == null) return "TBD";
      const [int, dec] = n.toFixed(2).split(".");
      const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
      return `${cur} ${grouped}.${dec}`;
    };

    const tenantSettings = await storage.getDevisSettings(d.tenantId);
    const company = {
      companyName:    tenantSettings?.companyName    ?? null,
      companyAddress: tenantSettings?.companyAddress ?? null,
      companyPhone:   tenantSettings?.companyPhone   ?? null,
      companyEmail:   tenantSettings?.companyEmail   ?? null,
      companyTaxId:   tenantSettings?.companyTaxId   ?? null,
      companyLogoUrl: tenantSettings?.companyLogoUrl ?? null,
      paymentQrUrl:   (tenantSettings as any)?.paymentQrUrl ?? null,
      paymentTermsText: tenantSettings?.paymentTermsText ?? null,
    };
    if (!company.companyName) {
      return res.status(422).json({ error: "Company profile incomplete: add a company name before generating a PDF." });
    }

    // ── Optional facture mode ──────────────────────────────────────────────────
    const isFactureMode = req.query.type === "facture";
    let facture: Awaited<ReturnType<typeof storage.getFacture>> = undefined;
    if (isFactureMode) {
      const fid = String(req.query.factureId ?? "");
      if (!fid) return res.status(400).json({ error: "factureId query param required" });
      facture = await storage.getFacture(fid);
      if (!facture || facture.devisId !== d.id || facture.tenantId !== req.tenant!.id) {
        return res.status(404).json({ error: "Facture not found" });
      }
    }

    const normalizeCity = (c: string | null): string | null => {
      if (!c || c.trim() === "" || c.toLowerCase() === "not specified") return null;
      return c.trim().split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    };

    const filePrefix = isFactureMode ? "facture" : "devis";
    const fileRef = isFactureMode
      ? (facture!.factureNumber ?? facture!.id.slice(0, 8))
      : (d.estimateNumber ?? d.id.slice(0, 8));

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filePrefix}-${fileRef}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: "A4", bufferPages: true });
    doc.pipe(res);

    const refStr = isFactureMode
      ? (facture!.factureNumber ?? facture!.id.slice(0, 8).toUpperCase())
      : (d.estimateNumber ?? d.id.slice(0, 8).toUpperCase());
    const dateStr = isFactureMode
      ? new Date(facture!.issuedAt).toLocaleDateString("fr-FR")
      : new Date(d.createdAt).toLocaleDateString("fr-FR");

    drawPdfHeader(doc, company, {
      refLabel: isFactureMode ? "Facture N°" : "Réf",
      refValue: refStr,
      date: dateStr,
      country: `${countryProfile.name} (${d.countryCode})`,
      city: normalizeCity(d.city),
      status: isFactureMode ? facture!.status : d.status,
    }, isFactureMode ? "FACTURE" : "DEVIS / ESTIMATE");

    // ── Project title + description ───────────────────────────────────────────
    doc.fontSize(15).font("Helvetica-Bold").fillColor("#0f172a")
      .text(d.title, L_MARGIN, doc.y, { width: CONTENT_W });
    if (d.description) {
      doc.moveDown(0.25);
      doc.fontSize(9).font("Helvetica").fillColor("#475569")
        .text(d.description, L_MARGIN, doc.y, { width: CONTENT_W, lineBreak: true });
    }
    doc.moveDown(0.5);

    // ── Info band (light background, 2-column) ────────────────────────────────
    const infoBandY = doc.y;
    const halfInfo = Math.floor(CONTENT_W / 2);
    doc.rect(L_MARGIN, infoBandY, CONTENT_W, 22).fill("#f1f5f9");
    doc.rect(L_MARGIN, infoBandY, CONTENT_W, 22).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
    const infoLeft = [
      `Currency: ${d.currency}`,
      `VAT: ${d.vatRate}%`,
      d.marginPct ? `Margin: ${d.marginPct}%` : null,
    ].filter(Boolean).join("   ·   ");
    const LANG_LABELS: Record<string, string> = {
      FR: "French", DE: "German", IT: "Italian", NL: "Dutch",
      ES: "Spanish", PT: "Portuguese", AR: "Arabic", PL: "Polish", EN: "English",
    };
    // If d.language is a country code (e.g. "CH") rather than a language code,
    // fall back to the first language of the country's profile (e.g. CH → ["FR","DE","IT"] → "FR" → "French")
    const rawLang = (d.language ?? "").toUpperCase();
    const langLabel = LANG_LABELS[rawLang]
      ?? LANG_LABELS[(countryProfile as any).languages?.[0]?.toUpperCase() ?? ""]
      ?? d.language
      ?? "—";
    const infoRight = `Language: ${langLabel}   ·   Ref: ${refStr}`;
    doc.fontSize(7.5).font("Helvetica").fillColor("#475569")
      .text(infoLeft, L_MARGIN + 6, infoBandY + 7, { width: halfInfo - 6, lineBreak: false });
    doc.fontSize(7.5).font("Helvetica").fillColor("#475569")
      .text(infoRight, L_MARGIN + halfInfo, infoBandY + 7, { width: halfInfo, align: "right", lineBreak: false });
    doc.y = infoBandY + 30;

    // ── Pricing notes (if present) ────────────────────────────────────────────
    if (d.pricingNotes) {
      const PLAN_LABEL_MAP: Record<string, string> = { cheap: "Budget-Friendly", standard: "Mid-Range", pro: "Premium" };
      const estimatePlan = (d.userRequest as any)?.plan ?? "";
      const planLabel = PLAN_LABEL_MAP[estimatePlan] ?? "";
      const notesHeading = planLabel ? `Estimator Notes — ${planLabel} Pricing` : "Estimator Notes";

      doc.rect(L_MARGIN, doc.y, CONTENT_W, 1).fill("#e2e8f0");
      doc.y += 6;
      doc.fontSize(8).font("Helvetica-Bold").fillColor("#334155").text(notesHeading, L_MARGIN, doc.y);
      doc.y += 11;
      doc.fontSize(8).font("Helvetica").fillColor("#475569")
        .text(d.pricingNotes, L_MARGIN + 8, doc.y, { width: CONTENT_W - 8, lineBreak: true });
      doc.y += 10;
    }

    // ── Section heading ────────────────────────────────────────────────────────
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#1e293b").text("ESTIMATE BREAKDOWN", L_MARGIN, doc.y);
    doc.moveDown(0.35);

    const items = d.items as DevisItem[];
    const lineRows: LineItemRow[] = items.map((item) => {
      const itemTotal = item.unitPrice != null ? item.quantity * item.unitPrice : null;
      const subDesc = item.assumption
        ? [item.description, item.assumption].filter(Boolean).join(" — ")
        : (item.description || null);
      return {
        title:       item.title,
        description: subDesc,
        qty:         String(item.quantity),
        unit:        item.unit,
        unitPrice:   item.unitPrice != null ? fmt(item.unitPrice, d.currency) : "TBD",
        lineTotal:   itemTotal != null ? fmt(itemTotal, d.currency) : "—",
        hasTbd:      item.unitPrice == null,
      };
    });
    drawLineItemsTable(doc, lineRows);
    doc.y += 8;
    const needsReview = items.some((i) => i.unitPrice == null);
    const vatRateDecimal = (d.vatRate ?? 0) / 100;
    drawTotalsBlock(doc, {
      subtotalExclVat: d.subtotal,
      vatRateDisplay: vatRateDecimal,
      vatAmount: d.vatAmount,
      totalInclVat: d.total,
      currency: d.currency,
      fmt: (n) => fmt(n, d.currency),
      hasTbdItems: needsReview,
    });
    let rowY = doc.y + 8;

    const section = (label: string, sectionItems: string[]) => {
      if (!sectionItems || sectionItems.length === 0) return;
      doc.y = rowY; ensureSpace(doc, 30); rowY = doc.y;
      doc.fontSize(10).font("Helvetica-Bold").fillColor("#000000").text(label, 50, rowY);
      rowY += 14;
      for (const item of sectionItems) {
        const itemH = doc.heightOfString(`• ${item}`, { width: 487 });
        doc.y = rowY; ensureSpace(doc, itemH + 6); rowY = doc.y;
        doc.fontSize(9).font("Helvetica").fillColor("#444444").text(`• ${item}`, 58, rowY, { width: 487 });
        rowY += itemH + 4;
      }
      rowY += 6;
    };

    if (!isFactureMode && d.marginPct && d.marginPct > 0) {
      doc.y = rowY; ensureSpace(doc, 20); rowY = doc.y;
      doc.fontSize(8).font("Helvetica").fillColor("#64748b")
        .text(`Margin applied: ${d.marginPct}% (included in subtotal)`, 50, rowY);
      rowY += 14;
    }

    if (!isFactureMode) {
      section("Global Assumptions", d.globalAssumptions as string[]);
      section("Client Questions", d.clientQuestions as string[]);
      section("Exclusions", d.exclusions as string[]);
    }

    // ── Payment Information (facture mode only) ───────────────────────────────
    if (isFactureMode) {
      const dueDate = new Date(facture!.issuedAt);
      dueDate.setDate(dueDate.getDate() + 30);
      const dueDateStr = dueDate.toLocaleDateString("fr-FR");

      doc.y = rowY; ensureSpace(doc, 80); rowY = doc.y;

      // Section header
      doc.fontSize(10).font("Helvetica-Bold").fillColor("#0f172a").text("Informations de paiement", 50, rowY);
      rowY += 16;

      // Teal info box
      const boxH = 44;
      doc.rect(50, rowY, 495, boxH).fill("#f0fdfa").stroke();
      doc.rect(50, rowY, 495, boxH).strokeColor("#99f6e4").lineWidth(0.75).stroke();

      const bY = rowY + 8;
      doc.fontSize(8).font("Helvetica").fillColor("#475569");
      doc.text(`Date d'émission :  ${new Date(facture!.issuedAt).toLocaleDateString("fr-FR")}`, 60, bY);
      doc.text(`Date d'échéance :  ${dueDateStr}  (30 jours nets)`, 60, bY + 14);

      const termsText = (company as any).paymentTermsText;
      if (termsText) {
        doc.text(`Conditions :  ${termsText}`, 60, bY + 28);
      }
      rowY += boxH + 12;

      // Payment QR image if uploaded
      const qrUrl = (company as any).paymentQrUrl as string | null;
      if (qrUrl) {
        const qrRel = qrUrl.replace(/^\/api\/uploads\//, "");
        const qrPath = require("path").join(process.cwd(), "uploads", qrRel);
        if (require("fs").existsSync(qrPath)) {
          doc.y = rowY; ensureSpace(doc, 160); rowY = doc.y;
          doc.fontSize(8).font("Helvetica-Bold").fillColor("#0f172a").text("Bulletin de versement / QR de paiement", 50, rowY);
          rowY += 10;
          try {
            doc.image(qrPath, 50, rowY, { fit: [200, 140], align: "left" });
            rowY += 150;
          } catch { /* ignore unreadable image */ }
        }
      }
    }

    // ── Appendix — Work Stages (devis only) ────────────────────────────────────
    // Build deduplicated list of parent trades (tradeTypes may include sub-trades)
    const tradeTypesArr: string[] = Array.isArray(d.tradeTypes) ? (d.tradeTypes as string[]) : [];
    const seenStageKeys = new Set<string>();
    const appendixTrades: { name: string; stages: any[] }[] = [];
    if (!isFactureMode) for (const tradeKey of tradeTypesArr) {
      const stageKey = (TRADE_BASE_RATES as any)[tradeKey]?.parentKey ?? tradeKey;
      if (seenStageKeys.has(stageKey)) continue;
      const stages = WORK_STAGES[stageKey] ?? [];
      if (stages.length === 0) continue;
      seenStageKeys.add(stageKey);
      const displayName = stageKey.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
      appendixTrades.push({ name: displayName, stages });
    }
    if (appendixTrades.length > 0) {
      doc.addPage();
      let stY = 50;
      doc.rect(50, stY, 495, 20).fill("#0f172a");
      doc.fontSize(11).font("Helvetica-Bold").fillColor("#ffffff");
      doc.text("Appendix \u2014 Work Stages", 55, stY + 4);
      stY += 26;
      for (const { name, stages } of appendixTrades) {
        doc.y = stY; ensureSpace(doc, 24); stY = doc.y;
        doc.fontSize(10).font("Helvetica-Bold").fillColor("#0f172a");
        doc.text(name, 50, stY);
        stY += 14;
        for (const stage of stages) {
          doc.y = stY; ensureSpace(doc, 28); stY = doc.y;
          doc.fontSize(9).font("Helvetica-Bold").fillColor("#334155").text(stage.title, 60, stY);
          stY += 12;
          const h = doc.heightOfString(stage.description, { width: 460 });
          doc.y = stY; ensureSpace(doc, h + 4); stY = doc.y;
          doc.fontSize(8).font("Helvetica").fillColor("#475569").text(stage.description, 68, stY, { width: 460 });
          stY += h + 2;
          if (stage.notes) {
            const nh = doc.heightOfString(`Note: ${stage.notes}`, { width: 460 });
            doc.y = stY; ensureSpace(doc, nh + 4); stY = doc.y;
            doc.fontSize(8).font("Helvetica-Oblique").fillColor("#64748b").text(`Note: ${stage.notes}`, 68, stY, { width: 460 });
            stY += nh + 2;
          }
          if (Array.isArray(stage.qualityChecks) && stage.qualityChecks.length > 0) {
            doc.fontSize(8).font("Helvetica").fillColor("#0f766e");
            for (const qc of stage.qualityChecks) {
              doc.y = stY; ensureSpace(doc, 14); stY = doc.y;
              doc.text(`\u2713 ${qc}`, 72, stY, { width: 458 });
              stY += 10;
            }
          }
          stY += 4;
        }
        stY += 8;
      }
    }

    drawPdfFooter(doc, company.companyName);
    doc.end();
  } catch (e: any) {
    console.error("[Devis PDF]", e.message);
    if (!res.headersSent) res.status(500).json({ error: e.message });
  }
});

// POST /:id/facture — create a facture linked to this devis (deterministic)
router.post("/:id/facture", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });

    const existing = await storage.getFacturesForDevis(d.id);
    if (existing.length > 0) {
      return res.status(409).json({ error: "A facture already exists for this devis", facture: existing[0] });
    }

    const all = await storage.getFacturesByTenant(req.tenant!.id);
    const year = new Date().getFullYear();
    const seq = all.length + 1;
    const factureNumber = `FAC-${year}-${String(seq).padStart(4, "0")}`;

    const facture = await storage.createFacture({
      tenantId: req.tenant!.id,
      devisId: d.id,
      factureNumber,
      status: "DRAFT",
      issuedAt: new Date(),
    });
    res.status(201).json(facture);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /:id/assistant — AI chat assistant for an existing estimate
router.post("/:id/assistant", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    if (!message?.trim()) {
      return res.status(400).json({ error: "message is required" });
    }

    const d = await storage.getDevis(id);
    if (!d || d.tenantId !== req.tenant!.id) {
      return res.status(404).json({ error: "Not found" });
    }

    const items = d.items as DevisItem[];
    const profile = COUNTRY_PROFILES[d.countryCode];

    const devisClient = (d as any).customerId
      ? await storage.getCustomer((d as any).customerId).catch(() => null)
      : null;
    const clientBlock = devisClient ? buildCustomerContextBlock(devisClient) : "";

    const systemPrompt = `You are "Devis Assistant", a professional construction estimator helping contractors refine existing estimates.

Respond in valid JSON only — no markdown, no extra keys.

Schema:
{
  "action": "PATCH_ESTIMATE" | "INFO",
  "text": "string — your message to the contractor",
  "patch": { "items": [ ...full updated item array... ] }
}

Rules:
- Use "PATCH_ESTIMATE" only when the user asks to add, remove, or modify line items or quantities.
- Use "INFO" for questions, explanations, or advice that does not modify the estimate.
- When patching, return the FULL items array (existing + new/modified), never a partial list.
- Each item must include: title, description, category (materials|labor|other), unit, quantity (number), unitPrice (number|null), assumption (string|null), tradeKey (string|null — exact key from the trade catalog, e.g. "painting", "plumbing_pipes". Choose from the available trade keys listed below if applicable, otherwise null).
- DO NOT compute totals — the server recalculates subtotal, VAT, and total.
- Respond in the same language as the estimate: "${d.language}".
- Available trade keys for this estimate: ${Array.isArray(d.tradeTypes) && (d.tradeTypes as string[]).length > 0 ? (d.tradeTypes as string[]).join(", ") : "not specified"}.

Current estimate:
${JSON.stringify({
  title: d.title,
  countryCode: d.countryCode,
  currency: d.currency,
  vatRate: d.vatRate,
  marginPct: d.marginPct ?? 0,
  subtotal: d.subtotal,
  total: d.total,
  city: d.city ?? "not specified",
  items: items.map((it, i) => ({
    n: i + 1, title: it.title, category: it.category,
    unit: it.unit, quantity: it.quantity, unitPrice: it.unitPrice,
  })),
}, null, 2)}

Pricing context: ${profile ? `${profile.name} (${d.countryCode}), currency ${profile.currency}, VAT ${d.vatRate}%${d.city ? ", city: " + d.city : ""}` : d.countryCode}${clientBlock ? `\n\n${clientBlock}` : ""}`;

    const { replyText } = await callOpenRouterForTenant({
      tenant: req.tenant!,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: message },
      ],
      purpose: "devis_assistant",
    });

    let data: any;
    try {
      const clean = replyText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
      data = JSON.parse(clean);
    } catch {
      return res.json({ replyText: replyText.slice(0, 600), estimate: d });
    }

    if (data.action === "PATCH_ESTIMATE" && Array.isArray(data.patch?.items)) {
      // ── Enforce company priceBook — mirrors main generate flow (lines 298–317) ──
      const assistantSettings = await storage.getDevisSettings(d.tenantId);
      const assistantPriceBook = assistantSettings?.priceBook as Record<string, { cheap: number; standard: number; pro: number }> | null | undefined;
      const assistantPriceLookup: Record<string, number> = {};
      if (assistantPriceBook && typeof assistantPriceBook === "object") {
        const resolvedAssistantPlan = (["cheap", "standard", "pro"].includes(d.plan ?? "") ? d.plan! : "standard") as "cheap" | "standard" | "pro";
        for (const [tk, entry] of Object.entries(assistantPriceBook) as [string, any][]) {
          if (entry && typeof entry === "object") {
            const price = entry[resolvedAssistantPlan] ?? entry.standard ?? 0;
            if (price > 0) assistantPriceLookup[tk] = price;
          }
        }
      }

      const updatedItems: DevisItem[] = data.patch.items.map((item: any) => {
        const aiTradeKey = item.tradeKey ? String(item.tradeKey).trim() : null;
        const enforcedPrice = aiTradeKey && assistantPriceLookup[aiTradeKey] !== undefined
          ? assistantPriceLookup[aiTradeKey]
          : null;
        return {
          title: String(item.title ?? ""),
          description: String(item.description ?? ""),
          category: ["materials", "labor", "other"].includes(item.category) ? item.category : "other",
          unit: String(item.unit ?? "unit"),
          quantity: Number(item.quantity ?? 0),
          unitPrice: enforcedPrice !== null ? enforcedPrice : (item.unitPrice != null ? Number(item.unitPrice) : null),
          assumption: item.assumption ? String(item.assumption) : null,
        };
      });

      const { subtotal, vatAmount, total } = computeTotals(updatedItems, Number(d.vatRate), d.marginPct ?? 0);

      const updated = await storage.updateDevis(id, {
        items: updatedItems,
        subtotal,
        vatAmount,
        total,
      });

      return res.json({ replyText: data.text || "Estimate updated.", estimate: updated });
    }

    return res.json({ replyText: data.text || replyText.slice(0, 600), estimate: d });
  } catch (e: any) {
    console.error("[Devis Assistant]", e.message);
    const status = e.response?.status ?? 500;
    res.status(status).json({ error: e.response?.data?.error?.message ?? e.message });
  }
});

export default router;
