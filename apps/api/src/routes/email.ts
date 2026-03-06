import { Router, Request, Response } from "express";
import multer from "multer";
import { parse } from "csv-parse";
import { Readable } from "stream";
import { storage } from "@whatsdash/database";
import { enqueueEmailCampaign } from "../lib/emailQueue.js";
import { EMAIL_LIMITS } from "../workers/email.worker.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function requirePaymentVerified(req: Request, res: Response, next: Function) {
  const tenant = (req as any).tenant;
  if (!tenant?.paymentVerified) {
    return res.status(403).json({ error: "Payment required to access email marketing" });
  }
  next();
}

router.use(requirePaymentVerified);

// ── Contacts ──────────────────────────────────────────────────────────────────

router.get("/contacts", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const contacts = await storage.getContacts(tenantId);
  res.json(contacts);
});

router.delete("/contacts/:id", async (req: Request, res: Response) => {
  await storage.deleteContact(req.params.id);
  res.json({ ok: true });
});

router.post(
  "/contacts/import",
  upload.single("file"),
  async (req: Request, res: Response) => {
    const tenantId = (req as any).tenant.id;
    const file = req.file;
    if (!file) return res.status(400).json({ error: "No CSV file uploaded" });

    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const parsed: Array<{ email: string; firstName?: string; lastName?: string }> = [];

    try {
      await new Promise<void>((resolve, reject) => {
        Readable.from(file.buffer)
          .pipe(parse({ columns: true, skip_empty_lines: true, trim: true }))
          .on("data", (row: Record<string, string>) => {
            const email = (row.email || row.Email || row.EMAIL || "").trim().toLowerCase();
            if (EMAIL_RE.test(email)) {
              parsed.push({
                email,
                firstName: row.first_name || row.firstName || row.FirstName || row.first || undefined,
                lastName: row.last_name || row.lastName || row.LastName || row.last || undefined,
              });
            }
          })
          .on("end", resolve)
          .on("error", reject);
      });
    } catch (err: any) {
      return res.status(400).json({ error: "Invalid CSV: " + err.message });
    }

    if (!parsed.length) return res.status(400).json({ error: "No valid emails found in CSV" });

    const result = await storage.upsertContacts(tenantId, parsed);
    res.json({ imported: result.imported, skipped: result.skipped, total: parsed.length });
  }
);

// ── Campaigns ─────────────────────────────────────────────────────────────────

router.get("/campaigns", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const campaigns = await storage.getEmailCampaigns(tenantId);
  res.json(campaigns);
});

router.get("/campaigns/:id", async (req: Request, res: Response) => {
  const campaign = await storage.getEmailCampaign(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Not found" });
  res.json(campaign);
});

router.post("/campaigns", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const { name, subject, content, scheduledAt } = req.body;
  if (!name || !subject || !content) {
    return res.status(400).json({ error: "name, subject and content are required" });
  }
  const campaign = await storage.createEmailCampaign({
    tenantId,
    name,
    subject,
    content,
    status: scheduledAt ? "SCHEDULED" : "DRAFT",
    scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
  });
  res.status(201).json(campaign);
});

router.patch("/campaigns/:id", async (req: Request, res: Response) => {
  const { name, subject, content, scheduledAt } = req.body;
  const campaign = await storage.updateEmailCampaign(req.params.id, {
    ...(name && { name }),
    ...(subject && { subject }),
    ...(content && { content }),
    ...(scheduledAt !== undefined && { scheduledAt: scheduledAt ? new Date(scheduledAt) : null }),
  });
  res.json(campaign);
});

router.delete("/campaigns/:id", async (req: Request, res: Response) => {
  await storage.deleteEmailCampaign(req.params.id);
  res.json({ ok: true });
});

router.post("/campaigns/:id/send", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const tenant = (req as any).tenant;
  const campaignId = req.params.id;

  const campaign = await storage.getEmailCampaign(campaignId);
  if (!campaign) return res.status(404).json({ error: "Campaign not found" });
  if (campaign.tenantId !== tenantId) return res.status(403).json({ error: "Forbidden" });
  if (campaign.status === "QUEUED" || campaign.status === "SENT") {
    return res.status(400).json({ error: `Campaign already ${campaign.status.toLowerCase()}` });
  }

  const plan = tenant.plan ?? "FREE";
  const monthlyLimit = EMAIL_LIMITS[plan] ?? 0;
  if (monthlyLimit === 0) {
    return res.status(403).json({ error: "Email marketing requires PRO or BUSINESS plan" });
  }

  const stats = await storage.getEmailStats(tenantId);
  const contacts = await storage.getContacts(tenantId);
  const activeContacts = contacts.filter((c) => !c.unsubscribedAt);

  if (!activeContacts.length) {
    return res.status(400).json({ error: "No active contacts to send to" });
  }

  const remaining = monthlyLimit - stats.emailsSentThisMonth;
  if (activeContacts.length > remaining) {
    return res.status(403).json({
      error: `Monthly email limit would be exceeded. Remaining: ${remaining}, contacts: ${activeContacts.length}`,
    });
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL ?? `noreply@${process.env.RESEND_DOMAIN ?? "whatsdash.app"}`;

  const jobData = {
    tenantId,
    campaignId,
    contacts: activeContacts.map((c) => ({
      id: c.id,
      email: c.email,
      firstName: c.firstName,
      lastName: c.lastName,
    })),
    subject: campaign.subject,
    content: campaign.content,
    fromEmail,
  };

  let delayMs = 0;
  let newStatus = "QUEUED";

  if (campaign.scheduledAt && new Date(campaign.scheduledAt) > new Date()) {
    delayMs = new Date(campaign.scheduledAt).getTime() - Date.now();
    newStatus = "SCHEDULED";
  }

  await storage.updateEmailCampaign(campaignId, { status: newStatus });
  await enqueueEmailCampaign(jobData, delayMs);

  res.json({
    ok: true,
    status: newStatus,
    recipients: activeContacts.length,
    scheduledAt: campaign.scheduledAt,
  });
});

router.get("/campaigns/:id/logs", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const campaign = await storage.getEmailCampaign(req.params.id);
  if (!campaign || campaign.tenantId !== tenantId) {
    return res.status(404).json({ error: "Not found" });
  }
  const logs = await storage.getEmailLogs(req.params.id);
  res.json(logs);
});

// ── Stats ─────────────────────────────────────────────────────────────────────

router.get("/stats", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const tenant = (req as any).tenant;
  const plan = tenant.plan ?? "FREE";
  const monthlyLimit = EMAIL_LIMITS[plan] ?? 0;
  const stats = await storage.getEmailStats(tenantId);
  res.json({ ...stats, monthlyLimit, plan });
});

export default router;
