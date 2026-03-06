import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";

export interface PdfResult {
  filePath: string;
  downloadUrl: string;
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
