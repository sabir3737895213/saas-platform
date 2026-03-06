import { Router, type Request, type Response } from "express";
import PDFDocument from "pdfkit";
import { storage } from "@whatsdash/database";
import type { DevisItem } from "@whatsdash/database";
import { callOpenRouterForTenant } from "../services/aiGateway.js";
import { COUNTRY_PROFILES } from "../lib/countryProfiles.js";
import type { AuthRequest } from "../middleware/tenant.js";

const router = Router();

const DEVIS_SYSTEM_PROMPT = `You are "Devis AI", a professional construction estimator for European markets.
You MUST return ONLY valid JSON. No markdown. No commentary. No extra keys.
If you cannot comply, return a JSON error object: {"error":"..."}.

GOAL:
Generate a detailed, realistic estimate (devis) for a contractor based on the user inputs.
The estimate must reflect the pricing context of the tenant's country (labor + materials differ by country).

STRICT RULES:
1) OUTPUT FORMAT: JSON only, must match the exact schema below.
2) NO HALLUCINATED PRICES: Use ONLY the provided CountryPriceProfile and TenantCatalog (if provided).
   - If a unit price is unknown, set unitPrice to null and add a clear assumption.
3) COUNTRY PRICING: Adjust pricing using CountryPriceProfile multipliers.
4) VAT: Use vatRate from CountryPriceProfile unless user explicitly says VAT excluded.
5) CLARITY: Include assumptions per line item if there is uncertainty.
6) ITEMIZATION: Always separate labor vs materials where possible.
7) UNITS: Prefer local common units:
   - Flooring/tiles/paint: m2
   - Plasterboard: m2
   - Electrical points: unit
   - Plumbing: unit or hour
   - Demolition: m2 or m3
8) SAFETY: Never include illegal advice. Keep professional.
9) LANGUAGE: Produce text fields in {LANGUAGE}.

COUNTRY PRICE PROFILE (authoritative):
{COUNTRY_PRICE_PROFILE_JSON}

TENANT CATALOG (if present; authoritative if present):
{TENANT_CATALOG_JSON}

TENANT GUIDELINES (authoritative):
{TENANT_GUIDELINES_TEXT}

USER REQUEST:
{USER_REQUEST_JSON}

JSON SCHEMA YOU MUST OUTPUT (no additional keys):
{
  "projectTitle": "string",
  "country": "string",
  "currency": "string",
  "language": "string",
  "vatRate": number,
  "pricingNotes": "string",
  "items": [
    {
      "title": "string",
      "description": "string",
      "category": "materials|labor|other",
      "unit": "m2|m|hour|unit|day|m3",
      "quantity": number,
      "unitPrice": number|null,
      "assumption": "string|null"
    }
  ],
  "globalAssumptions": ["string"],
  "clientQuestions": ["string"],
  "exclusions": ["string"]
}

IMPORTANT: Do NOT compute totals. Backend computes subtotal, vatAmount, total.
Return ONLY the JSON.`;

function computeTotals(items: DevisItem[], vatRate: number) {
  const itemsWithPrices = items.filter((i) => i.unitPrice !== null && i.unitPrice !== undefined);
  const subtotal = itemsWithPrices.reduce((sum, i) => sum + (i.quantity ?? 0) * (i.unitPrice ?? 0), 0);
  const vatAmount = subtotal * (vatRate / 100);
  const total = subtotal + vatAmount;
  const isComplete = items.every((i) => i.unitPrice !== null && i.unitPrice !== undefined);
  return { subtotal: +subtotal.toFixed(2), vatAmount: +vatAmount.toFixed(2), total: +total.toFixed(2), isComplete };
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
    const { countryCode, language, qualityLevel = "standard", projectDescription, measurements, timeline, address } = req.body;

    if (!countryCode || !projectDescription) {
      return res.status(400).json({ error: "countryCode and projectDescription are required" });
    }

    const profile = COUNTRY_PROFILES[countryCode.toUpperCase()];
    if (!profile) {
      return res.status(400).json({ error: `Unknown country code: ${countryCode}. Valid: ${Object.keys(COUNTRY_PROFILES).join(", ")}` });
    }

    const resolvedLanguage = language ?? profile.languages[0];
    const tenant = req.tenant!;
    const ctx = await storage.getTenantContext(tenant.id);

    const countryPriceProfileJson = JSON.stringify({
      country: countryCode.toUpperCase(),
      name: profile.name,
      currency: profile.currency,
      vatRate: profile.vatRate,
      laborMultiplier: profile.laborMultiplier,
      materialsMultiplierStandard: profile.materialsMultiplierStandard,
      materialsMultiplierPremium: profile.materialsMultiplierPremium,
      notes: profile.notes,
    }, null, 2);

    const tenantCatalogJson = ctx.products.length > 0
      ? JSON.stringify(ctx.products.map((p) => ({ name: p.name, price: p.price, description: p.description })), null, 2)
      : "No catalog provided.";

    const tenantGuidelinesText = [
      ctx.profile ? `Profession: ${ctx.profile.profession}` : "",
      ctx.profile ? `Description: ${ctx.profile.description}` : "",
      ctx.profile?.guidelines ? `Guidelines: ${ctx.profile.guidelines}` : "",
    ].filter(Boolean).join("\n") || "No specific guidelines.";

    const userRequestJson = JSON.stringify({
      countryCode: countryCode.toUpperCase(),
      language: resolvedLanguage,
      qualityLevel,
      projectDescription,
      measurements: measurements ?? "Not provided",
      timeline: timeline ?? "Not specified",
      address: address ?? "Not provided",
    }, null, 2);

    const systemPromptFilled = DEVIS_SYSTEM_PROMPT
      .replace("{LANGUAGE}", resolvedLanguage)
      .replace("{COUNTRY_PRICE_PROFILE_JSON}", countryPriceProfileJson)
      .replace("{TENANT_CATALOG_JSON}", tenantCatalogJson)
      .replace("{TENANT_GUIDELINES_TEXT}", tenantGuidelinesText)
      .replace("{USER_REQUEST_JSON}", userRequestJson);

    const { replyText } = await callOpenRouterForTenant({
      tenant,
      messages: [{ role: "system", content: systemPromptFilled }, { role: "user", content: "Generate the estimate now." }],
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

    const items: DevisItem[] = (parsed.items ?? []).map((item: any) => ({
      title: String(item.title ?? ""),
      description: String(item.description ?? ""),
      category: ["materials", "labor", "other"].includes(item.category) ? item.category : "other",
      unit: String(item.unit ?? "unit"),
      quantity: Number(item.quantity ?? 0),
      unitPrice: item.unitPrice !== null && item.unitPrice !== undefined ? Number(item.unitPrice) : null,
      assumption: item.assumption ? String(item.assumption) : null,
    }));

    const { subtotal, vatAmount, total } = computeTotals(items, parsed.vatRate ?? profile.vatRate);

    const saved = await storage.createDevis({
      tenantId: tenant.id,
      title: parsed.projectTitle ?? `Devis ${new Date().toLocaleDateString("fr-FR")}`,
      countryCode: countryCode.toUpperCase(),
      currency: profile.currency,
      language: resolvedLanguage,
      vatRate: parsed.vatRate ?? profile.vatRate,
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
    });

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

// PUT /:id — update items/status
router.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });

    const { items, status, title } = req.body;
    const updatedItems: DevisItem[] = items ?? d.items;
    const { subtotal, vatAmount, total } = computeTotals(updatedItems, d.vatRate);

    const updated = await storage.updateDevis(req.params.id, {
      ...(items ? { items: updatedItems } : {}),
      ...(status ? { status } : {}),
      ...(title ? { title } : {}),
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

// GET /:id/pdf — stream PDF
router.get("/:id/pdf", async (req: AuthRequest, res: Response) => {
  try {
    const d = await storage.getDevis(req.params.id);
    if (!d || d.tenantId !== req.tenant!.id) return res.status(404).json({ error: "Not found" });

    const countryProfile = COUNTRY_PROFILES[d.countryCode] ?? { name: d.countryCode, currency: d.currency };
    const fmt = (n: number | null | undefined, cur: string) =>
      n == null ? "TBD" : `${cur} ${n.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="devis-${d.id.slice(0, 8)}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: "A4" });
    doc.pipe(res);

    // ── Header ─────────────────────────────────────────────────────────────────
    doc.fontSize(22).font("Helvetica-Bold").text("DEVIS / ESTIMATE", { align: "left" });
    doc.fontSize(10).font("Helvetica").fillColor("#666666")
      .text(`Ref: ${d.id.slice(0, 8).toUpperCase()}  |  Date: ${new Date(d.createdAt).toLocaleDateString("fr-FR")}  |  ${countryProfile.name} (${d.countryCode}) — ${d.language}`, { align: "left" });
    doc.moveDown(0.5);
    doc.fontSize(16).font("Helvetica-Bold").fillColor("#000000").text(d.title);
    doc.moveDown(0.3);
    doc.fontSize(9).font("Helvetica").fillColor("#666666")
      .text(`Currency: ${d.currency}  |  VAT Rate: ${d.vatRate}%  |  Status: ${d.status}`);
    doc.moveDown(1);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor("#e2e8f0").stroke();
    doc.moveDown(0.5);

    // ── Pricing Notes ──────────────────────────────────────────────────────────
    if (d.pricingNotes) {
      doc.fontSize(10).font("Helvetica-Bold").fillColor("#000000").text("Pricing Notes");
      doc.fontSize(9).font("Helvetica").fillColor("#444444").text(d.pricingNotes, { width: 495 });
      doc.moveDown(1);
    }

    // ── Items Table ────────────────────────────────────────────────────────────
    doc.fontSize(11).font("Helvetica-Bold").fillColor("#000000").text("Line Items");
    doc.moveDown(0.4);

    const tableTop = doc.y;
    const cols = { n: 50, desc: 68, cat: 270, unit: 330, qty: 365, price: 415, total: 470 };

    doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff");
    doc.rect(50, tableTop - 4, 495, 16).fill("#1e293b");
    doc.fillColor("#ffffff");
    doc.text("#", cols.n, tableTop, { width: 14 });
    doc.text("Description", cols.desc, tableTop, { width: 196 });
    doc.text("Cat.", cols.cat, tableTop, { width: 54 });
    doc.text("Unit", cols.unit, tableTop, { width: 30 });
    doc.text("Qty", cols.qty, tableTop, { width: 44 });
    doc.text("Unit Price", cols.price, tableTop, { width: 50 });
    doc.text("Subtotal", cols.total, tableTop, { width: 66, align: "right" });

    let rowY = tableTop + 16;
    const items = d.items as DevisItem[];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const itemTotal = item.unitPrice != null ? item.quantity * item.unitPrice : null;
      const rowBg = i % 2 === 0 ? "#f8fafc" : "#ffffff";
      const descLines = doc.heightOfString(item.title + (item.assumption ? "\n→ " + item.assumption : ""), { width: 196, fontSize: 8 });
      const rowH = Math.max(16, descLines + 8);

      doc.rect(50, rowY - 2, 495, rowH).fill(rowBg);
      doc.fillColor("#000000").fontSize(8).font("Helvetica");
      doc.text(String(i + 1), cols.n, rowY, { width: 14 });
      doc.font("Helvetica-Bold").text(item.title, cols.desc, rowY, { width: 196 });
      if (item.assumption) {
        const assumptionY = rowY + doc.currentLineHeight() + 1;
        doc.font("Helvetica").fillColor("#6b7280").fontSize(7).text(`→ ${item.assumption}`, cols.desc, assumptionY, { width: 196 });
      }
      doc.fillColor("#000000").fontSize(8).font("Helvetica");
      doc.text(item.category, cols.cat, rowY, { width: 54 });
      doc.text(item.unit, cols.unit, rowY, { width: 30 });
      doc.text(String(item.quantity), cols.qty, rowY, { width: 44 });
      doc.text(item.unitPrice != null ? `${d.currency} ${item.unitPrice.toFixed(2)}` : "TBD", cols.price, rowY, { width: 50 });
      doc.text(itemTotal != null ? `${d.currency} ${itemTotal.toFixed(2)}` : "—", cols.total, rowY, { width: 66, align: "right" });

      rowY += rowH;

      if (rowY > 740) {
        doc.addPage();
        rowY = 50;
      }
    }

    doc.moveTo(50, rowY + 4).lineTo(545, rowY + 4).strokeColor("#e2e8f0").stroke();
    rowY += 14;

    // ── Totals ─────────────────────────────────────────────────────────────────
    const totalsX = 380;
    doc.fontSize(9).font("Helvetica").fillColor("#000000");
    doc.text("Subtotal (excl. VAT):", totalsX, rowY, { width: 100 });
    doc.text(fmt(d.subtotal, d.currency), totalsX + 105, rowY, { width: 60, align: "right" });
    rowY += 14;
    doc.text(`VAT (${d.vatRate}%):`, totalsX, rowY, { width: 100 });
    doc.text(fmt(d.vatAmount, d.currency), totalsX + 105, rowY, { width: 60, align: "right" });
    rowY += 6;
    doc.rect(totalsX, rowY, 165, 18).fill("#1e293b");
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#ffffff")
      .text("TOTAL:", totalsX + 4, rowY + 4, { width: 100 })
      .text(fmt(d.total, d.currency), totalsX + 105, rowY + 4, { width: 56, align: "right" });
    rowY += 28;
    doc.fillColor("#000000");

    const needsReview = items.some((i) => i.unitPrice == null);
    if (needsReview) {
      doc.moveDown(0.5);
      doc.fontSize(8).font("Helvetica").fillColor("#b45309")
        .text("⚠ Some unit prices are marked TBD. Total above reflects only priced items.", 50, rowY, { width: 495 });
      rowY += 16;
    }

    rowY += 8;

    const section = (label: string, items: string[]) => {
      if (!items || items.length === 0) return;
      if (rowY > 700) { doc.addPage(); rowY = 50; }
      doc.fontSize(10).font("Helvetica-Bold").fillColor("#000000").text(label, 50, rowY);
      rowY += 14;
      for (const item of items) {
        if (rowY > 740) { doc.addPage(); rowY = 50; }
        doc.fontSize(9).font("Helvetica").fillColor("#444444").text(`• ${item}`, 58, rowY, { width: 487 });
        rowY += doc.heightOfString(item, { width: 487 }) + 4;
      }
      rowY += 6;
    };

    section("Global Assumptions", d.globalAssumptions as string[]);
    section("Client Questions", d.clientQuestions as string[]);
    section("Exclusions", d.exclusions as string[]);

    doc.moveDown(2);
    doc.fontSize(7).fillColor("#94a3b8")
      .text("Generated by Devis AI — WhatsDash. This is an estimate only. Final price may vary based on site conditions.", 50, doc.y, { align: "center", width: 495 });

    doc.end();
  } catch (e: any) {
    console.error("[Devis PDF]", e.message);
    if (!res.headersSent) res.status(500).json({ error: e.message });
  }
});

export default router;
