import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";

export interface PdfResult {
  filePath: string;
  downloadUrl: string;
}

export interface CompanyProfile {
  companyName?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyTaxId?: string | null;
  companyLogoUrl?: string | null;
}

export interface DocMeta {
  refLabel: string;
  refValue: string;
  date: string;
  country: string;
  city?: string | null;
  status?: string | null;
}

export interface LineItemRow {
  title: string;
  description?: string | null;
  qty: string;
  unit: string;
  unitPrice: string;
  lineTotal: string;
  hasTbd?: boolean;
}

// ── Layout constants (exported so route files can position text consistently) ─
export const PAGE_W    = 595;
export const L_MARGIN  = 50;
export const R_MARGIN  = 50;
export const CONTENT_W = PAGE_W - L_MARGIN - R_MARGIN;   // 495
const BOTTOM_SAFE = 65;

// Column layout — 5 columns totaling exactly CONTENT_W (495)
const COL = {
  desc:      { x: L_MARGIN,       w: 248 },   // 248
  qty:       { x: L_MARGIN + 248, w: 40  },   // 40
  unit:      { x: L_MARGIN + 288, w: 40  },   // 40
  unitPrice: { x: L_MARGIN + 328, w: 82  },   // 82
  total:     { x: L_MARGIN + 410, w: 85  },   // 85  → 248+40+40+82+85 = 495 ✓
};

const HDR_H = 20;
const ROW_PAD_V = 6;   // top + bottom inner padding per row
const TITLE_SIZE = 8;
const DESC_SIZE  = 7;
const HDR_SIZE   = 8;

// ── Safe number formatter (avoids locale-dependent Unicode space chars) ─────
export function fmtMoney(n: number, decimals = 2): string {
  const [int, dec] = n.toFixed(decimals).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${grouped}.${dec}`;
}

// ── Page-break guard ────────────────────────────────────────────────────────
export function ensureSpace(doc: InstanceType<typeof PDFDocument>, neededPx: number): number {
  const pageH = (doc.page as any).height as number;
  if (doc.y + neededPx > pageH - BOTTOM_SAFE) {
    doc.addPage();
    return L_MARGIN;
  }
  return doc.y;
}

// ── Line items table ─────────────────────────────────────────────────────────
export function drawLineItemsTable(
  doc: InstanceType<typeof PDFDocument>,
  rows: LineItemRow[],
): void {
  // ── Header bar ────────────────────────────────────────────────────────────
  const tableTop = doc.y;
  doc.rect(L_MARGIN, tableTop, CONTENT_W, HDR_H).fill("#1e293b");
  doc.fontSize(HDR_SIZE).font("Helvetica-Bold").fillColor("#ffffff");
  const hdrY = tableTop + 6;
  doc.text("Description",  COL.desc.x + 2,      hdrY, { width: COL.desc.w - 2 });
  doc.text("Qty",          COL.qty.x,            hdrY, { width: COL.qty.w,       align: "center" });
  doc.text("Unit",         COL.unit.x,           hdrY, { width: COL.unit.w,      align: "center" });
  doc.text("Unit Price",   COL.unitPrice.x,      hdrY, { width: COL.unitPrice.w, align: "right"  });
  doc.text("Amount",       COL.total.x,          hdrY, { width: COL.total.w,     align: "right"  });

  let rowY = tableTop + HDR_H + 1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];

    // Measure content height for this row
    doc.fontSize(TITLE_SIZE).font("Helvetica-Bold");
    const titleH = doc.heightOfString(r.title || "—", { width: COL.desc.w - 4 });

    let descH = 0;
    if (r.description) {
      doc.fontSize(DESC_SIZE).font("Helvetica");
      descH = doc.heightOfString(r.description, { width: COL.desc.w - 4 });
    }

    const rowH = Math.max(titleH + (descH > 0 ? descH + 2 : 0) + ROW_PAD_V, 20);

    // Page-break guard
    doc.y = rowY;
    ensureSpace(doc, rowH + 4);
    rowY = doc.y;

    // Row background
    doc.rect(L_MARGIN, rowY, CONTENT_W, rowH)
      .fill(i % 2 === 0 ? "#f8fafc" : "#ffffff");

    // Subtle left accent stripe for odd rows
    if (i % 2 !== 0) {
      doc.rect(L_MARGIN, rowY, 2, rowH).fill("#e2e8f0");
    }

    // Description column — title (bold) + description (muted sub-line)
    const textStartY = rowY + Math.floor(ROW_PAD_V / 2);
    doc.fontSize(TITLE_SIZE).font("Helvetica-Bold").fillColor("#0f172a")
      .text(r.title || "—", COL.desc.x + 4, textStartY, {
        width: COL.desc.w - 6,
        lineBreak: true,
        ellipsis: true,
      });

    if (r.description) {
      const subY = textStartY + titleH + 2;
      doc.fontSize(DESC_SIZE).font("Helvetica").fillColor("#64748b")
        .text(r.description, COL.desc.x + 4, subY, {
          width: COL.desc.w - 6,
          lineBreak: true,
          ellipsis: true,
        });
    }

    // Numeric columns — vertically centred in the row
    const numY = rowY + Math.floor((rowH - TITLE_SIZE) / 2);
    doc.fontSize(TITLE_SIZE).font("Helvetica").fillColor(r.hasTbd ? "#b45309" : "#0f172a");

    doc.text(r.qty,       COL.qty.x,       numY, { width: COL.qty.w,       align: "center" });
    doc.text(r.unit,      COL.unit.x,      numY, { width: COL.unit.w,      align: "center" });
    doc.text(r.unitPrice, COL.unitPrice.x, numY, { width: COL.unitPrice.w, align: "right"  });
    doc.text(r.lineTotal, COL.total.x,     numY, { width: COL.total.w,     align: "right"  });

    // Bottom divider
    doc.moveTo(L_MARGIN, rowY + rowH)
      .lineTo(PAGE_W - R_MARGIN, rowY + rowH)
      .strokeColor("#e2e8f0").lineWidth(0.4).stroke();

    rowY += rowH;
  }

  doc.y = rowY;
  doc.fillColor("#000000");
}

// ── Page header ──────────────────────────────────────────────────────────────
export function drawPdfHeader(
  doc: InstanceType<typeof PDFDocument>,
  company: CompanyProfile,
  meta: DocMeta,
  docTitle: string,
): void {
  const startY = doc.y;
  const halfW = Math.floor(CONTENT_W / 2) - 8;
  const rightX = L_MARGIN + halfW + 16;
  const rightW = CONTENT_W - halfW - 16;

  // LEFT — company identity (with optional logo above company name)
  let leftY = startY;

  // Render logo if available (resolve URL → filesystem path)
  if (company.companyLogoUrl) {
    try {
      const UPLOADS_DIR = path.join(process.cwd(), "uploads");
      // Strip leading /api/uploads/ or /api/uploads to get relative sub-path
      const rel = company.companyLogoUrl.replace(/^\/api\/uploads\//, "");
      const logoPath = path.join(UPLOADS_DIR, rel);
      if (fs.existsSync(logoPath)) {
        const MAX_W = 120;
        const MAX_H = 48;
        doc.image(logoPath, L_MARGIN, leftY, { fit: [MAX_W, MAX_H], align: "left", valign: "top" });
        leftY += MAX_H + 8;
      }
    } catch {
      // If logo fails to load, silently skip — text header continues normally
    }
  }

  if (company.companyName) {
    doc.fontSize(14).font("Helvetica-Bold").fillColor("#0f172a")
      .text(company.companyName, L_MARGIN, leftY, { width: halfW });
    leftY += 18;
  }
  doc.fontSize(8).font("Helvetica").fillColor("#475569");
  if (company.companyAddress) {
    doc.text(company.companyAddress, L_MARGIN, leftY, { width: halfW, lineBreak: true });
    leftY += doc.heightOfString(company.companyAddress, { width: halfW, lineBreak: true }) + 2;
  }
  if (company.companyPhone) {
    doc.text(company.companyPhone, L_MARGIN, leftY, { width: halfW });
    leftY += 11;
  }
  if (company.companyEmail) {
    doc.text(company.companyEmail, L_MARGIN, leftY, { width: halfW });
    leftY += 11;
  }
  if (company.companyTaxId) {
    doc.text(`N° TVA / Tax ID: ${company.companyTaxId}`, L_MARGIN, leftY, { width: halfW });
    leftY += 11;
  }

  // RIGHT — document block
  doc.fontSize(20).font("Helvetica-Bold").fillColor("#0f172a")
    .text(docTitle, rightX, startY, { width: rightW, align: "right" });
  let rightY = startY + 26;

  const metaRows: [string, string][] = [
    [meta.refLabel, meta.refValue],
    ["Date", meta.date],
    ["Country", meta.country],
  ];
  if (meta.city)   metaRows.push(["City", meta.city]);
  if (meta.status) metaRows.push(["Status", meta.status]);

  for (const [label, value] of metaRows) {
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b")
      .text(`${label}:`, rightX, rightY, { width: rightW - 90, align: "right", continued: false });
    doc.fontSize(8).font("Helvetica").fillColor("#0f172a")
      .text(value, rightX + rightW - 88, rightY, { width: 88, align: "right" });
    rightY += 12;
  }

  const afterHeader = Math.max(leftY, rightY) + 10;
  doc.y = afterHeader;
  doc.moveTo(L_MARGIN, doc.y)
    .lineTo(PAGE_W - R_MARGIN, doc.y)
    .strokeColor("#cbd5e1").lineWidth(0.8).stroke();
  doc.y += 12;
}

// ── Totals block ─────────────────────────────────────────────────────────────
export function drawTotalsBlock(
  doc: InstanceType<typeof PDFDocument>,
  opts: {
    subtotalExclVat: number | null | undefined;
    vatRateDisplay: number;
    vatAmount: number | null | undefined;
    totalInclVat: number | null | undefined;
    currency: string;
    fmt: (n: number | null | undefined) => string;
    hasTbdItems?: boolean;
  },
): void {
  ensureSpace(doc, 90);

  // Right-aligned block: starts at 52% of content width
  const blockLabelW = 140;
  const blockValueW = 95;
  const blockTotalW = blockLabelW + blockValueW;
  const blockX = PAGE_W - R_MARGIN - blockTotalW;

  const vatPct = opts.vatRateDisplay * 100;
  const vatPctStr = vatPct % 1 === 0 ? vatPct.toFixed(0) : vatPct.toFixed(1);

  let rowY = doc.y + 6;

  // Subtle divider line full width
  doc.moveTo(L_MARGIN, rowY - 4)
    .lineTo(PAGE_W - R_MARGIN, rowY - 4)
    .strokeColor("#e2e8f0").lineWidth(0.5).stroke();

  // Background for the totals block
  const bgH = 74;
  doc.rect(blockX - 10, rowY - 4, blockTotalW + 20, bgH)
    .fillColor("#f1f5f9").fill();
  doc.rect(blockX - 10, rowY - 4, blockTotalW + 20, bgH)
    .strokeColor("#cbd5e1").lineWidth(0.5).stroke();

  // Subtotal row
  doc.fontSize(9).font("Helvetica").fillColor("#334155");
  doc.text("Subtotal (excl. VAT):", blockX, rowY, { width: blockLabelW });
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a");
  doc.text(opts.fmt(opts.subtotalExclVat), blockX + blockLabelW, rowY, { width: blockValueW, align: "right" });
  rowY += 16;

  // VAT row
  doc.fontSize(9).font("Helvetica").fillColor("#334155");
  doc.text(`VAT (${vatPctStr}%):`, blockX, rowY, { width: blockLabelW });
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a");
  doc.text(opts.fmt(opts.vatAmount), blockX + blockLabelW, rowY, { width: blockValueW, align: "right" });
  rowY += 12;

  // Divider above total
  doc.moveTo(blockX, rowY).lineTo(blockX + blockTotalW, rowY)
    .strokeColor("#94a3b8").lineWidth(0.5).stroke();
  rowY += 4;

  // TOTAL bar
  doc.rect(blockX - 10, rowY, blockTotalW + 20, 24).fill("#0f172a");
  doc.fontSize(10).font("Helvetica-Bold").fillColor("#ffffff");
  doc.text("TOTAL TTC", blockX, rowY + 7, { width: blockLabelW });
  doc.text(opts.fmt(opts.totalInclVat), blockX + blockLabelW, rowY + 7, { width: blockValueW, align: "right" });
  rowY += 32;

  if (opts.hasTbdItems) {
    doc.fontSize(7.5).font("Helvetica").fillColor("#b45309");
    doc.text("⚠  Some unit prices are pending (TBD). The total reflects only confirmed items.", L_MARGIN, rowY, { width: CONTENT_W });
    rowY += 14;
  }

  doc.y = rowY;
  doc.fillColor("#000000");
}

// ── Page footer ───────────────────────────────────────────────────────────────
export function drawPdfFooter(
  doc: InstanceType<typeof PDFDocument>,
  companyName?: string | null,
  paymentTerms?: string | null,
): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const pageH = (doc.page as any).height as number;
    const footerY = pageH - 38;

    doc.moveTo(L_MARGIN, footerY - 2)
      .lineTo(PAGE_W - R_MARGIN, footerY - 2)
      .strokeColor("#e2e8f0").lineWidth(0.5).stroke();

    const terms = paymentTerms ?? "Payment terms: 50% deposit on acceptance — 50% on completion. Valid for 30 days.";
    doc.fontSize(6.5).font("Helvetica").fillColor("#94a3b8")
      .text(terms, L_MARGIN, footerY + 1, { width: CONTENT_W, align: "center" });

    const leftLabel = companyName
      ? `Prepared by ${companyName} — WhatsDash Devis Builder`
      : "Prepared by WhatsDash Devis Builder";
    doc.fontSize(7).font("Helvetica").fillColor("#94a3b8")
      .text(leftLabel, L_MARGIN, footerY + 12, { width: CONTENT_W / 2 });
    doc.fontSize(7).font("Helvetica").fillColor("#94a3b8")
      .text(`Page ${i - range.start + 1} / ${range.count}`, L_MARGIN, footerY + 12, {
        width: CONTENT_W,
        align: "right",
      });
  }
}

// ── Legacy text-based PDF (email campaigns, etc.) ─────────────────────────────
export async function generatePdfFromText(params: {
  title: string;
  lines: string[];
  filename: string;
  tenantId: string;
}): Promise<PdfResult> {
  const { title, lines, filename, tenantId } = params;
  const dir = path.join(process.cwd(), "uploads", `tenant-${tenantId}`);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, filename);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    doc.fontSize(18).font("Helvetica-Bold").text(title, { align: "center" });
    doc.moveDown();
    doc.fontSize(12).font("Helvetica");
    for (const line of lines) doc.text(line);
    doc.end();
    stream.on("finish", resolve);
    stream.on("error", reject);
  });

  return { filePath, downloadUrl: `/api/files/tenant-${tenantId}/${filename}` };
}

export async function generatePdfFromHtml(params: {
  html: string;
  filename: string;
  tenantId: string;
}): Promise<PdfResult> {
  const stripped = params.html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const lines = stripped.match(/.{1,100}/g) ?? [stripped];
  return generatePdfFromText({ title: "Document", lines, filename: params.filename, tenantId: params.tenantId });
}
