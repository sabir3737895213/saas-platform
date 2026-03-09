import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { db, storage } from "@whatsdash/database";
import { quotes } from "../../../../shared/schema.js";
import { buildQuoteContext } from "../utils/pricingEngine.js";
import { eq, desc } from "drizzle-orm";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import { drawPdfHeader, drawTotalsBlock, drawPdfFooter, ensureSpace, type CompanyProfile } from "../services/pdf.js";

const router = Router();

function genPublicId(): string {
  return crypto.randomBytes(9).toString("base64url");
}

const lineItemSchema = z.object({
  tradeId: z.string(),
  quantity: z.number().positive(),
  pricePoint: z.enum(["low", "typical", "high"]).optional(),
  wastageFactorPct: z.number().min(0).optional(),
});

const createQuoteSchema = z.object({
  countryId: z.string().length(2).toUpperCase(),
  cityType: z.enum(["capital", "majorCity", "midCity", "rural"]).optional(),
  city: z.string().optional(),
  marginPct: z.number().min(0).max(2).optional(),
  vatOverride: z.number().min(0).max(1).optional(),
  clientName: z.string().min(1),
  projectName: z.string().min(1),
  notes: z.string().optional(),
  lineItems: z.array(lineItemSchema).min(1),
});

async function fetchQuoteRow(id: string) {
  const [row] = await db.select().from(quotes).where(eq(quotes.id, id));
  return row ?? null;
}

router.post("/", async (req: Request, res: Response) => {
  const parsed = createQuoteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
  }

  const { clientName, projectName, notes, ...estimateInput } = parsed.data;

  const computed = buildQuoteContext(estimateInput);
  if ("error" in computed) {
    return res.status(422).json(computed);
  }

  const fullData = {
    inputs: { clientName, projectName, notes, ...estimateInput },
    ...computed,
  };

  const [row] = await db
    .insert(quotes)
    .values({
      clientName,
      projectName,
      countryId: computed.countryId,
      totalInclVat: computed.totalInclVat,
      currency: computed.currency,
      data: fullData,
      publicId: genPublicId(),
      isPublic: 1,
    })
    .returning();

  return res.status(201).json({ quoteId: row.id, publicId: row.publicId, ...fullData, createdAt: row.createdAt });
});

router.get("/", async (_req: Request, res: Response) => {
  const rows = await db
    .select({
      id: quotes.id,
      clientName: quotes.clientName,
      projectName: quotes.projectName,
      countryId: quotes.countryId,
      totalInclVat: quotes.totalInclVat,
      currency: quotes.currency,
      createdAt: quotes.createdAt,
      publicId: quotes.publicId,
    })
    .from(quotes)
    .orderBy(desc(quotes.createdAt));

  return res.json(rows);
});

router.get("/:id", async (req: Request, res: Response) => {
  const row = await fetchQuoteRow(req.params.id);
  if (!row) return res.status(404).json({ error: "Quote not found" });
  return res.json({ quoteId: row.id, publicId: row.publicId, createdAt: row.createdAt, ...(row.data as object) });
});

async function getCompanyForRequest(req: Request): Promise<CompanyProfile> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) return {};
    const token = authHeader.slice(7);
    const secret = process.env.SESSION_SECRET ?? "fallback-secret";
    const decoded = jwt.verify(token, secret) as { tenantId?: string };
    if (!decoded.tenantId) return {};
    const settings = await storage.getDevisSettings(decoded.tenantId);
    return {
      companyName: settings?.companyName ?? null,
      companyAddress: settings?.companyAddress ?? null,
      companyPhone: settings?.companyPhone ?? null,
      companyEmail: settings?.companyEmail ?? null,
      companyTaxId: settings?.companyTaxId ?? null,
    };
  } catch {
    return {};
  }
}

router.get("/:id/pdf", async (req: Request, res: Response) => {
  const row = await fetchQuoteRow(req.params.id);
  if (!row) return res.status(404).json({ error: "Quote not found" });

  const company = await getCompanyForRequest(req);
  const d = row.data as any;
  const dataCurrency: string = d.currency ?? row.currency;
  const dataLocale: string = d.locale ?? "en-GB";
  const dataVatRate: number = d.vatRateApplied ?? d.vatRate ?? 0;
  const fmt = (n: number | null | undefined) =>
    n == null ? "TBD" : `${dataCurrency} ${n.toLocaleString(dataLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dateStr = new Date(row.createdAt!).toLocaleDateString(dataLocale);
  const shortId = row.id.slice(0, 8).toUpperCase();

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="quote-${shortId}.pdf"`);

  const doc = new PDFDocument({ margin: 50, size: "A4", bufferPages: true });
  doc.pipe(res);

  drawPdfHeader(doc, company, {
    refLabel: "Quote ID",
    refValue: shortId,
    date: dateStr,
    country: d.countryName ?? row.countryId,
    city: d.inputs?.city ?? null,
  }, "Devis / Quote");

  doc.moveDown(0.5);
  doc.fontSize(10).font("Helvetica-Bold").fillColor("#0f172a").text("Client Details");
  doc.moveDown(0.2);
  doc.fontSize(9).font("Helvetica").fillColor("#334155");
  doc.text(`Client:   ${d.inputs?.clientName ?? row.clientName}`);
  doc.text(`Project:  ${d.inputs?.projectName ?? row.projectName}`);
  if (d.inputs?.notes) doc.text(`Notes:    ${d.inputs.notes}`);
  doc.moveDown(1);

  doc.fontSize(11).font("Helvetica-Bold").fillColor("#0f172a").text("Line Items");
  doc.moveDown(0.4);

  const tableTop = doc.y;
  const L = 50;
  const cols = { trade: L, qty: L + 210, unit: L + 256, unitPrice: L + 306, total: L + 380 };

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff");
  doc.rect(L, tableTop - 4, 495, 16).fill("#0f172a");
  doc.text("Trade / Description", cols.trade, tableTop, { width: 205 });
  doc.text("Qty", cols.qty, tableTop, { width: 40 });
  doc.text("Unit", cols.unit, tableTop, { width: 46 });
  doc.text("Unit Price", cols.unitPrice, tableTop, { width: 68 });
  doc.text("Line Total", cols.total, tableTop, { width: 65, align: "right" });

  let rowY = tableTop + 16;
  for (let i = 0; i < (d.lines ?? []).length; i++) {
    doc.y = rowY; ensureSpace(doc, 20); rowY = doc.y;
    const l = d.lines[i];
    const bg = i % 2 === 0 ? "#f8fafc" : "#ffffff";
    doc.rect(L, rowY - 2, 495, 16).fill(bg);
    doc.fontSize(8).font("Helvetica").fillColor("#0f172a");
    const tradeName = String(l.tradeId).replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
    doc.text(tradeName, cols.trade, rowY, { width: 205 });
    doc.text(String(l.quantity), cols.qty, rowY, { width: 40 });
    doc.text(l.unit, cols.unit, rowY, { width: 46 });
    doc.text(fmt(l.unitPrice), cols.unitPrice, rowY, { width: 68 });
    doc.text(fmt(l.lineTotal), cols.total, rowY, { width: 65, align: "right" });
    rowY += 16;
  }

  doc.y = rowY + 8;
  drawTotalsBlock(doc, {
    subtotalExclVat: d.subtotalExclVat,
    vatRateDisplay: dataVatRate,
    vatAmount: d.vatAmount,
    totalInclVat: d.totalInclVat,
    currency: dataCurrency,
    fmt,
  });

  doc.moveDown(1);
  doc.fillColor("#64748b").fontSize(8).font("Helvetica");
  doc.text("Valid for 30 days from the date above.", 50);
  doc.moveDown(1.5);
  doc.fontSize(9).font("Helvetica").fillColor("#0f172a");
  const sigY = doc.y;
  doc.text("Client signature:", 50, sigY, { width: 200 });
  doc.text("Provider signature:", 310, sigY, { width: 200 });
  doc.moveTo(50, sigY + 32).lineTo(235, sigY + 32).strokeColor("#94a3b8").stroke();
  doc.moveTo(310, sigY + 32).lineTo(495, sigY + 32).strokeColor("#94a3b8").stroke();

  const linesWithStages = (d.lines ?? []).filter((l: any) => Array.isArray(l.stages) && l.stages.length > 0);
  if (linesWithStages.length > 0) {
    doc.addPage();
    let stY = 50;
    doc.rect(50, stY, 495, 20).fill("#0f172a");
    doc.fontSize(11).font("Helvetica-Bold").fillColor("#ffffff");
    doc.text("Appendix — Work Stages", 55, stY + 4);
    stY += 26;

    for (const l of linesWithStages) {
      doc.y = stY; ensureSpace(doc, 24); stY = doc.y;
      doc.fontSize(10).font("Helvetica-Bold").fillColor("#0f172a");
      const tradeName = String(l.tradeId).replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
      doc.text(tradeName, 50, stY);
      stY += 14;
      for (const stage of l.stages) {
        doc.y = stY; ensureSpace(doc, 28); stY = doc.y;
        doc.fontSize(9).font("Helvetica-Bold").fillColor("#334155").text(stage.title, 60, stY);
        stY += 12;
        doc.fontSize(8).font("Helvetica").fillColor("#475569");
        const h = doc.heightOfString(stage.description, { width: 460 });
        doc.y = stY; ensureSpace(doc, h + 4); stY = doc.y;
        doc.text(stage.description, 68, stY, { width: 460 });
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
            doc.text(`✓ ${qc}`, 72, stY, { width: 458 });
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
});

router.get("/:id/xlsx", async (req: Request, res: Response) => {
  const row = await fetchQuoteRow(req.params.id);
  if (!row) return res.status(404).json({ error: "Quote not found" });

  const d = row.data as any;
  const xlsCurrency: string = d.currency ?? row.currency;
  const xlsLocale: string = d.locale ?? "en-GB";
  const xlsVatRate: number = d.vatRateApplied ?? d.vatRate ?? 0;
  const shortId = row.id.slice(0, 8).toUpperCase();
  const dateStr = new Date(row.createdAt!).toLocaleDateString(xlsLocale);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "WhatsDash";
  const sheet = workbook.addWorksheet("Quote");

  const hdrStyle: Partial<ExcelJS.Style> = {
    font: { bold: true },
    fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } },
    font: { bold: true, color: { argb: "FFFFFFFF" } } as any,
  };

  sheet.getColumn("A").width = 22;
  sheet.getColumn("B").width = 14;
  sheet.getColumn("C").width = 10;
  sheet.getColumn("D").width = 16;
  sheet.getColumn("E").width = 18;

  sheet.addRow(["Devis / Quote", "", "", "", ""]).eachCell((c) => { c.font = { bold: true, size: 14 }; });
  sheet.addRow(["Quote ID:", shortId]);
  sheet.addRow(["Date:", dateStr]);
  sheet.addRow(["Client:", d.inputs?.clientName ?? row.clientName]);
  sheet.addRow(["Project:", d.inputs?.projectName ?? row.projectName]);
  sheet.addRow(["Country:", d.countryName ?? row.countryId]);
  if (d.inputs?.notes) sheet.addRow(["Notes:", d.inputs.notes]);
  sheet.addRow([]);

  const headerRow = sheet.addRow(["Trade", "Quantity", "Unit", "Unit Price", "Line Total"]);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
  });

  for (const l of d.lines ?? []) {
    const r = sheet.addRow([l.tradeId, l.quantity, l.unit, l.unitPrice, l.lineTotal]);
    r.getCell(4).numFmt = `"${xlsCurrency} "#,##0.00`;
    r.getCell(5).numFmt = `"${xlsCurrency} "#,##0.00`;
  }

  sheet.addRow([]);
  const subRow = sheet.addRow(["Subtotal (excl. VAT)", "", "", "", d.subtotalExclVat]);
  subRow.getCell(5).numFmt = `"${xlsCurrency} "#,##0.00`;
  const vatRow = sheet.addRow([`VAT (${(xlsVatRate * 100).toFixed(1)}%)`, "", "", "", d.vatAmount]);
  vatRow.getCell(5).numFmt = `"${xlsCurrency} "#,##0.00`;
  const totRow = sheet.addRow(["TOTAL incl. VAT", "", "", "", d.totalInclVat]);
  totRow.eachCell((c) => { c.font = { bold: true }; });
  totRow.getCell(5).numFmt = `"${xlsCurrency} "#,##0.00`;

  const stageLines = (d.lines ?? []).filter((l: any) => Array.isArray(l.stages) && l.stages.length > 0);
  if (stageLines.length > 0) {
    const stageSheet = workbook.addWorksheet("Work Stages");
    stageSheet.columns = [
      { key: "trade",       width: 20 },
      { key: "stageNum",    width: 6 },
      { key: "title",       width: 30 },
      { key: "description", width: 55 },
      { key: "notes",       width: 40 },
      { key: "checks",      width: 45 },
    ];
    const sh = stageSheet.addRow(["Trade", "#", "Stage Title", "Description", "Notes / Tips", "Quality Checks"]);
    sh.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    });
    for (const l of stageLines) {
      const tradeName = (l.tradeId as string).replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
      (l.stages as any[]).forEach((stage, idx) => {
        const sr = stageSheet.addRow([
          idx === 0 ? tradeName : "",
          idx + 1,
          stage.title,
          stage.description,
          stage.notes ?? "",
          Array.isArray(stage.qualityChecks) ? stage.qualityChecks.join(" | ") : "",
        ]);
        sr.alignment = { wrapText: true, vertical: "top" };
        if (idx === 0) sr.getCell(1).font = { bold: true };
      });
      stageSheet.addRow([]);
    }
    stageSheet.eachRow((row) => { row.height = 22; });
  }

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="quote-${shortId}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
});

export default router;
