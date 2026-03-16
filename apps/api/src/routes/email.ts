import { Router, Request, Response } from "express";
import multer from "multer";
import { parse } from "csv-parse";
import { Readable } from "stream";
import { storage } from "@whatsdash/database";
import { enqueueEmailCampaign } from "../lib/emailQueue.js";
import { EMAIL_LIMITS } from "../config/limits.js";
import { createResendClient, getResendApiKey, getResendFromEmail } from "../lib/resend-client.js";
import { encryptTenantSecret, decryptTenantSecret } from "../lib/tenant-secrets.js";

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
  const tenantId = (req as any).tenant.id;
  const contact = await storage.getContact(req.params.id);
  if (!contact || contact.tenantId !== tenantId) return res.status(404).json({ error: "Not found" });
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
  const tenantId = (req as any).tenant.id;
  const existing = await storage.getEmailCampaign(req.params.id);
  if (!existing || existing.tenantId !== tenantId) return res.status(404).json({ error: "Not found" });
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
  const tenantId = (req as any).tenant.id;
  const campaign = await storage.getEmailCampaign(req.params.id);
  if (!campaign || campaign.tenantId !== tenantId) return res.status(404).json({ error: "Not found" });
  if (campaign.status === "QUEUED") return res.status(409).json({ error: "Cannot delete a campaign that is currently being sent" });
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

  const plan = tenant.plan ?? "PRO";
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

  const adminSettings = await storage.getAdminSettings();
  const fromEmail = await getResendFromEmail(adminSettings?.resendFromEmail ?? null).catch(
    () => `noreply@${process.env.RESEND_DOMAIN ?? "whatsdash.app"}`
  );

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

// ── Tenant Email Config ───────────────────────────────────────────────────────

router.get("/email-config", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant?.id;
  if (!tenantId) return res.status(401).json({ error: "Unauthorized" });
  try {
    const cfg = await storage.getTenantEmailConfig(tenantId);
    res.json({
      configured: !!(cfg?.resendApiKeyEnc && cfg?.resendFromEmail),
      resendFromEmail: cfg?.resendFromEmail ?? null,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.put("/email-config", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant?.id;
  if (!tenantId) return res.status(401).json({ error: "Unauthorized" });
  try {
    const { resendApiKey, resendFromEmail } = req.body;
    if (!resendApiKey || !String(resendApiKey).trim()) {
      return res.status(400).json({ error: "resendApiKey is required" });
    }
    if (!resendFromEmail || !String(resendFromEmail).trim()) {
      return res.status(400).json({ error: "resendFromEmail is required" });
    }
    const key = String(resendApiKey).trim();
    let enc: string;
    try {
      enc = encryptTenantSecret(key);
    } catch {
      enc = "b64:" + Buffer.from(key).toString("base64");
    }
    await storage.upsertTenantEmailConfig(tenantId, {
      resendApiKeyEnc: enc,
      resendFromEmail: String(resendFromEmail).trim(),
    });
    res.json({ configured: true, resendFromEmail: String(resendFromEmail).trim() });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.delete("/email-config", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant?.id;
  if (!tenantId) return res.status(401).json({ error: "Unauthorized" });
  try {
    await storage.upsertTenantEmailConfig(tenantId, { resendApiKeyEnc: null, resendFromEmail: null });
    res.json({ configured: false, resendFromEmail: null });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Health Check ──────────────────────────────────────────────────────────────

router.get("/health", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant?.id;

  // Check tenant-specific config first
  let fromEmailRaw = "";
  let tenantHasKey = false;
  if (tenantId) {
    try {
      const cfg = await storage.getTenantEmailConfig(tenantId);
      if (cfg?.resendApiKeyEnc && cfg.resendFromEmail) {
        tenantHasKey = true;
        fromEmailRaw = cfg.resendFromEmail;
      }
    } catch { /* fall through to platform config */ }
  }

  // Fall back to platform admin config
  if (!tenantHasKey) {
    const adminSettings = await storage.getAdminSettings().catch(() => null);
    fromEmailRaw = adminSettings?.resendFromEmail ?? process.env.RESEND_FROM_EMAIL ?? "";
  }

  const emailMatch = fromEmailRaw.match(/<([^>]+)>|([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/);
  const emailPart = emailMatch ? (emailMatch[1] ?? emailMatch[2]) : null;

  let fromEmailMasked: string | null = null;
  if (emailPart) {
    const [user, domain] = emailPart.split("@");
    if (user.length <= 2) {
      fromEmailMasked = `${user}@${domain}`;
    } else {
      fromEmailMasked = `${user[0]}${"*".repeat(user.length - 2)}${user[user.length - 1]}@${domain}`;
    }
  }

  let apiKeyConfigured = false;
  if (tenantHasKey) {
    apiKeyConfigured = true;
  } else {
    try {
      await getResendApiKey();
      apiKeyConfigured = true;
    } catch {}
  }

  res.json({
    resendConfigured: apiKeyConfigured && !!fromEmailRaw,
    fromEmailMasked,
    redisConfigured: !!process.env.REDIS_URL,
    tenantConfigured: tenantHasKey,
  });
});

// ── Test Send ─────────────────────────────────────────────────────────────────

router.post("/test-send", async (req: Request, res: Response) => {
  const tenant = (req as any).tenant;
  const toEmail: string = tenant.email;

  try {
    // Prefer tenant-specific config, fall back to admin/env
    let resend: Awaited<ReturnType<typeof createResendClient>>;
    let fromEmail: string;
    const tenantCfg = await storage.getTenantEmailConfig(tenant.id).catch(() => null);
    if (tenantCfg?.resendApiKeyEnc && tenantCfg.resendFromEmail) {
      let rawKey: string;
      try {
        rawKey = decryptTenantSecret(tenantCfg.resendApiKeyEnc);
      } catch {
        rawKey = tenantCfg.resendApiKeyEnc.startsWith("b64:")
          ? Buffer.from(tenantCfg.resendApiKeyEnc.slice(4), "base64").toString()
          : tenantCfg.resendApiKeyEnc;
      }
      const { Resend } = await import("resend");
      resend = new Resend(rawKey);
      fromEmail = tenantCfg.resendFromEmail;
    } else {
      const adminSettings = await storage.getAdminSettings().catch(() => null);
      fromEmail = await getResendFromEmail(adminSettings?.resendFromEmail ?? null);
      resend = await createResendClient();
    }
    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: toEmail,
      subject: "WhatsDash — Email Configuration Test",
      html: `<div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
<h2 style="color:#14b8a6">✅ Your email configuration works!</h2>
<p>This test email was sent from your <strong>WhatsDash</strong> account to confirm that Resend is correctly configured.</p>
<p style="color:#888;font-size:13px">You can now send email marketing campaigns to your contacts.</p>
<hr style="border:none;border-top:1px solid #333;margin:20px 0"/>
<p style="font-size:12px;color:#888;text-align:center">
  <a href="{{UNSUBSCRIBE_URL}}" style="color:#888;text-decoration:underline">Unsubscribe</a>
</p></div>`,
    });
    if (error) return res.status(502).json({ error: error.message });
    res.json({ ok: true, resendId: data?.id, sentTo: toEmail });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── Email Templates ───────────────────────────────────────────────────────────

router.get("/templates", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const templates = await storage.getEmailTemplates(tenantId);
  res.json(templates);
});

router.post("/templates", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const { name, heading, subtext, imageUrl, ctaText, ctaUrl } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "Template name is required" });
  const template = await storage.createEmailTemplate({
    tenantId, name: name.trim(),
    heading: heading?.trim() || null,
    subtext: subtext?.trim() || null,
    imageUrl: imageUrl?.trim() || null,
    ctaText: ctaText?.trim() || null,
    ctaUrl: ctaUrl?.trim() || null,
  });
  res.status(201).json(template);
});

router.patch("/templates/:id", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const { id } = req.params;
  const { name, heading, subtext, imageUrl, ctaText, ctaUrl } = req.body;
  const update: Record<string, string | null> = {};
  if (name !== undefined)     update.name     = name?.trim() || null;
  if (heading !== undefined)  update.heading  = heading?.trim()  || null;
  if (subtext !== undefined)  update.subtext  = subtext?.trim()  || null;
  if (imageUrl !== undefined) update.imageUrl = imageUrl?.trim() || null;
  if (ctaText !== undefined)  update.ctaText  = ctaText?.trim()  || null;
  if (ctaUrl !== undefined)   update.ctaUrl   = ctaUrl?.trim()   || null;
  const template = await storage.updateEmailTemplate(id, tenantId, update as any);
  if (!template) return res.status(404).json({ error: "Template not found" });
  res.json(template);
});

router.delete("/templates/:id", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  await storage.deleteEmailTemplate(req.params.id, tenantId);
  res.json({ ok: true });
});

// ── Stats ─────────────────────────────────────────────────────────────────────

router.get("/stats", async (req: Request, res: Response) => {
  const tenantId = (req as any).tenant.id;
  const tenant = (req as any).tenant;
  const plan = tenant.plan ?? "PRO";
  const monthlyLimit = EMAIL_LIMITS[plan] ?? 0;
  const stats = await storage.getEmailStats(tenantId);
  res.json({ ...stats, monthlyLimit, plan });
});

export default router;
