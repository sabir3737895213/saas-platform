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
  trade: string;
  description?: string | null;
  qty: string;
  unit: string;
  unitPrice: string;
  lineTotal: string;
}

const PAGE_W = 595;
const L_MARGIN = 50;
const R_MARGIN = 50;
const CONTENT_W = PAGE_W - L_MARGIN - R_MARGIN;
const BOTTOM_SAFE = 60;

export function ensureSpace(doc: InstanceType<typeof PDFDocument>, neededPx: number): number {
  const pageH = (doc.page as any).height as number;
  if (doc.y + neededPx > pageH - BOTTOM_SAFE) {
    doc.addPage();
    return L_MARGIN;
  }
  return doc.y;
}

export function drawLineItemsTable(
  doc: InstanceType<typeof PDFDocument>,
  rows: LineItemRow[],
): void {
  const tableTop = doc.y;
  const cols = {
    trade:     { x: L_MARGIN,       w: 80  },
    desc:      { x: L_MARGIN + 80,  w: 110 },
    qty:       { x: L_MARGIN + 190, w: 35  },
    unit:      { x: L_MARGIN + 225, w: 40  },
    unitPrice: { x: L_MARGIN + 265, w: 70  },
    total:     { x: L_MARGIN + 335, w: 110 },
  };
  doc.rect(L_MARGIN, tableTop - 2, CONTENT_W, 16).fill("#0f172a");
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff");
  doc.text("Trade",       cols.trade.x,     tableTop, { width: cols.trade.w });
  doc.text("Description", cols.desc.x,      tableTop, { width: cols.desc.w });
  doc.text("Qty",         cols.qty.x,       tableTop, { width: cols.qty.w });
  doc.text("Unit",        cols.unit.x,      tableTop, { width: cols.unit.w });
  doc.text("Unit Price",  cols.unitPrice.x,  tableTop, { width: cols.unitPrice.w });
  doc.text("Line Total",  cols.total.x,      tableTop, { width: cols.total.w, align: "right" });
  let rowY = tableTop + 16;
  for (let i = 0; i < rows.length; i++) {
    doc.y = rowY; ensureSpace(doc, 18); rowY = doc.y;
    const r = rows[i];
    doc.rect(L_MARGIN, rowY - 2, CONTENT_W, 16).fill(i % 2 === 0 ? "#f8fafc" : "#ffffff");
    doc.fontSize(8).font("Helvetica").fillColor("#0f172a");
    doc.text(r.trade,               cols.trade.x,     rowY, { width: cols.trade.w });
    doc.text(r.description ?? "—",  cols.desc.x,      rowY, { width: cols.desc.w });
    doc.text(r.qty,                  cols.qty.x,       rowY, { width: cols.qty.w });
    doc.text(r.unit,                 cols.unit.x,      rowY, { width: cols.unit.w });
    doc.text(r.unitPrice,            cols.unitPrice.x,  rowY, { width: cols.unitPrice.w });
    doc.text(r.lineTotal,            cols.total.x,      rowY, { width: cols.total.w, align: "right" });
    rowY += 16;
  }
  doc.y = rowY;
}

export function drawPdfHeader(
  doc: InstanceType<typeof PDFDocument>,
  company: CompanyProfile,
  meta: DocMeta,
  docTitle: string,
): void {
  const startY = doc.y;
  const halfW = Math.floor(CONTENT_W / 2);
  const rightX = L_MARGIN + halfW + 10;
  const rightW = halfW - 10;

  // LEFT COLUMN — Company identity
  let leftY = startY;
  if (company.companyName) {
    doc.fontSize(15).font("Helvetica-Bold").fillColor("#0f172a")
      .text(company.companyName, L_MARGIN, leftY, { width: halfW - 10 });
    leftY += 20;
  }
  doc.fontSize(8).font("Helvetica").fillColor("#475569");
  if (company.companyAddress) {
    doc.text(company.companyAddress, L_MARGIN, leftY, { width: halfW - 10 });
    leftY += 11;
  }
  if (company.companyPhone) {
    doc.text(company.companyPhone, L_MARGIN, leftY, { width: halfW - 10 });
    leftY += 11;
  }
  if (company.companyEmail) {
    doc.text(company.companyEmail, L_MARGIN, leftY, { width: halfW - 10 });
    leftY += 11;
  }
  if (company.companyTaxId) {
    doc.text(`Tax ID: ${company.companyTaxId}`, L_MARGIN, leftY, { width: halfW - 10 });
    leftY += 11;
  }

  // RIGHT COLUMN — Document title and meta
  doc.fontSize(18).font("Helvetica-Bold").fillColor("#0f172a")
    .text(docTitle, rightX, startY, { width: rightW, align: "right" });
  let rightY = startY + 24;

  doc.fontSize(8).font("Helvetica").fillColor("#64748b");
  const metaLines = [
    `${meta.refLabel}: ${meta.refValue}`,
    `Date: ${meta.date}`,
    meta.country,
    meta.city ?? null,
    meta.status ? `Status: ${meta.status}` : null,
  ].filter(Boolean) as string[];
  for (const line of metaLines) {
    doc.text(line, rightX, rightY, { width: rightW, align: "right" });
    rightY += 11;
  }

  const afterHeader = Math.max(leftY, rightY) + 8;
  doc.y = afterHeader;
  doc.moveTo(L_MARGIN, doc.y).lineTo(PAGE_W - R_MARGIN, doc.y).strokeColor("#cbd5e1").lineWidth(1).stroke();
  doc.y += 10;
}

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
  const BLOCK_H = 72;
  ensureSpace(doc, BLOCK_H + 20);

  const totalsX = L_MARGIN + Math.floor(CONTENT_W * 0.52);
  const labelW = 145;
  const valueW = 80;
  const blockW = labelW + valueW + 4;

  let rowY = doc.y;

  doc.moveTo(L_MARGIN, rowY).lineTo(PAGE_W - R_MARGIN, rowY).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
  rowY += 12;

  doc.rect(totalsX - 8, rowY - 2, blockW + 16, 62).fillColor("#f8fafc").fill();
  doc.rect(totalsX - 8, rowY - 2, blockW + 16, 62).strokeColor("#d1d5db").lineWidth(0.5).stroke();

  const vatPct = opts.vatRateDisplay * 100;
  const vatPctStr = vatPct % 1 === 0 ? vatPct.toFixed(0) : vatPct.toFixed(1);

  doc.fontSize(9).font("Helvetica").fillColor("#334155");
  doc.text("Subtotal (excl. VAT):", totalsX, rowY, { width: labelW });
  doc.text(opts.fmt(opts.subtotalExclVat), totalsX + labelW, rowY, { width: valueW, align: "right" });
  rowY += 15;

  doc.text(`VAT (${vatPctStr}%):`, totalsX, rowY, { width: labelW });
  doc.text(opts.fmt(opts.vatAmount), totalsX + labelW, rowY, { width: valueW, align: "right" });
  rowY += 10;

  doc.rect(totalsX, rowY, blockW, 20).fill("#0f172a");
  doc.fontSize(10).font("Helvetica-Bold").fillColor("#ffffff");
  doc.text("TOTAL:", totalsX + 6, rowY + 5, { width: labelW - 6 });
  doc.text(opts.fmt(opts.totalInclVat), totalsX + labelW, rowY + 5, { width: valueW, align: "right" });
  rowY += 28;

  if (opts.hasTbdItems) {
    doc.fontSize(8).font("Helvetica").fillColor("#b45309");
    doc.text("⚠ Some unit prices are TBD. Total reflects only priced items.", L_MARGIN, rowY, { width: CONTENT_W });
    rowY += 14;
  }

  doc.y = rowY;
  doc.fillColor("#000000");
}

export function drawPdfFooter(doc: InstanceType<typeof PDFDocument>, companyName?: string | null): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const pageH = (doc.page as any).height as number;
    const footerY = pageH - 35;
    doc.fontSize(6).font("Helvetica").fillColor("#b0b8c4")
      .text("Valid 30 days from issue date.  Payment: 50% upfront, 50% on delivery.", L_MARGIN, footerY - 10, { width: CONTENT_W, align: "center" });
    doc.moveTo(L_MARGIN, footerY).lineTo(PAGE_W - R_MARGIN, footerY).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
    doc.fontSize(7).font("Helvetica").fillColor("#94a3b8");
    const leftText = companyName ? `Generated by Devis Builder — ${companyName}` : "Generated by Devis Builder — WhatsDash";
    doc.text(leftText, L_MARGIN, footerY + 6, { width: CONTENT_W / 2 });
    doc.text(`Page ${i - range.start + 1} / ${range.count}`, L_MARGIN + CONTENT_W / 2, footerY + 6, { width: CONTENT_W / 2, align: "right" });
  }
}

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
    for (const line of lines) {
      doc.text(line);
    }

    doc.end();
    stream.on("finish", resolve);
    stream.on("error", reject);
  });

  const downloadUrl = `/api/files/tenant-${tenantId}/${filename}`;
  return { filePath, downloadUrl };
}

export async function generatePdfFromHtml(params: {
  html: string;
  filename: string;
  tenantId: string;
}): Promise<PdfResult> {
  const { filename, tenantId } = params;
  const stripped = params.html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const lines = stripped.match(/.{1,100}/g) ?? [stripped];
  return generatePdfFromText({ title: "Document", lines, filename, tenantId });
}
