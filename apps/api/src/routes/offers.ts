import { Router, type Response } from "express";
import { createRequire } from "module";
import { writeFile, unlink } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { promisify } from "util";
import { exec } from "child_process";
import { callOpenRouterForTenant } from "../services/aiGateway.js";
import type { AuthRequest } from "../middleware/tenant.js";

const execAsync = promisify(exec);
const _require = createRequire(import.meta.url);
const multer = _require("multer");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req: any, file: any, cb: any) => {
    if (file.mimetype === "application/pdf" || file.originalname?.toLowerCase().endsWith(".pdf")) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are accepted"), false);
    }
  },
});

const router = Router();

async function extractPdfText(buffer: Buffer): Promise<string> {
  const tmpFile = path.join(tmpdir(), `offer_${Date.now()}_${Math.random().toString(36).slice(2)}.pdf`);
  try {
    await writeFile(tmpFile, buffer);
    const { stdout } = await execAsync(`pdftotext -layout "${tmpFile}" -`);
    return stdout.trim();
  } finally {
    unlink(tmpFile).catch(() => {});
  }
}

function buildExtractionPrompt(text: string): string {
  return `You are a construction project analyst. Extract structured information from this offer/tender document.

RETURN ONLY valid JSON matching this exact schema — no markdown, no extra keys:
{
  "projectTitle": "string (inferred from document, or 'Construction Project')",
  "projectScope": "string (2-5 sentence summary of the work)",
  "quantities": [
    { "item": "string", "quantity": "string", "unit": "string" }
  ],
  "location": "string or null",
  "clientName": "string or null",
  "timeline": "string or null",
  "tradeHints": ["string array of trades mentioned, e.g. painting, plumbing, tiling"]
}

DOCUMENT TEXT:
${text.slice(0, 8000)}`;
}

// POST /parse — multipart PDF upload
router.post("/parse", upload.single("file"), async (req: AuthRequest, res: Response) => {
  try {
    const file = (req as any).file;
    if (!file) {
      return res.status(400).json({ error: "No file uploaded. Attach a PDF as form-data field 'file'." });
    }

    let extractedText = "";
    try {
      extractedText = await extractPdfText(file.buffer as Buffer);
    } catch (err: any) {
      return res.status(422).json({ error: `PDF text extraction failed: ${err.message}` });
    }

    if (!extractedText || extractedText.length < 20) {
      return res.status(422).json({
        error: "Could not extract readable text from this PDF. The file may be image-based or password-protected.",
      });
    }

    let structured: any = null;
    try {
      const { replyText } = await callOpenRouterForTenant({
        tenant: req.tenant!,
        messages: [
          { role: "user", content: buildExtractionPrompt(extractedText) },
        ],
        purpose: "offer_parse",
      });
      const clean = replyText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
      structured = JSON.parse(clean);
    } catch {
      structured = null;
    }

    res.json({
      extractedText,
      structured,
      fileName: file.originalname,
      sizeBytes: file.size,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
