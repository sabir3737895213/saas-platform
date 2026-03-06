import { Resend } from "resend";
import { storage } from "@whatsdash/database";
import type { EmailJobData } from "../lib/emailQueue.js";

export const EMAIL_LIMITS: Record<string, number> = {
  FREE: 0,
  PRO: 5000,
  BUSINESS: 20000,
};

let resendClient: Resend | null = null;
export function getResend(): Resend {
  if (!resendClient) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY environment variable is not set");
    resendClient = new Resend(key);
  }
  return resendClient;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function wrapWithUnsubscribeFooter(html: string): string {
  return `${html}
<br/><br/>
<hr style="border:none;border-top:1px solid #333;margin:24px 0"/>
<p style="font-size:12px;color:#888;text-align:center;font-family:sans-serif">
  You received this email because you are subscribed to our mailing list.<br/>
  <a href="{{UNSUBSCRIBE_URL}}" style="color:#888;text-decoration:underline">Unsubscribe</a>
</p>`;
}

export async function runEmailCampaignInProcess(data: EmailJobData): Promise<void> {
  const { tenantId, campaignId, contacts, subject, content, fromEmail } = data;
  const html = wrapWithUnsubscribeFooter(content);
  let sentCount = 0;
  let failedCount = 0;

  for (const contact of contacts) {
    try {
      const { data: result, error } = await getResend().emails.send({
        from: fromEmail,
        to: contact.email,
        subject,
        html,
      });
      await storage.createEmailLog({
        tenantId,
        campaignId,
        contactId: contact.id,
        email: contact.email,
        status: error ? "FAILED" : "SENT",
        resendId: result?.id ?? null,
        error: error?.message ?? null,
      });
      if (error) failedCount++;
      else sentCount++;
    } catch (err: any) {
      await storage.createEmailLog({
        tenantId,
        campaignId,
        contactId: contact.id,
        email: contact.email,
        status: "FAILED",
        resendId: null,
        error: err.message,
      });
      failedCount++;
    }
    await sleep(1000);
  }

  await storage.updateEmailCampaign(campaignId, {
    status: "SENT",
    sentCount,
    failedCount,
  });
}

export async function startEmailWorker(): Promise<void> {
  let connection: any;
  if (process.env.REDIS_URL) {
    const { default: Redis } = await import("ioredis").catch(() => ({ default: null as any }));
    if (!Redis) return;
    connection = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
  } else if (process.env.REDIS_HOST) {
    const { default: Redis } = await import("ioredis").catch(() => ({ default: null as any }));
    if (!Redis) return;
    connection = new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT ?? 6379),
      maxRetriesPerRequest: null,
    });
  } else {
    return;
  }

  try {
    const { Worker } = await import("bullmq");
    const worker = new Worker<EmailJobData>(
      "emailQueue",
      async (job) => {
        await runEmailCampaignInProcess(job.data);
      },
      {
        connection,
        concurrency: 3,
      }
    );
    worker.on("completed", (job) =>
      console.log(`[EmailWorker] Campaign ${job.data.campaignId} completed`)
    );
    worker.on("failed", (job, err) =>
      console.error(`[EmailWorker] Campaign ${job?.data?.campaignId} failed:`, err.message)
    );
    console.log("✅ Email worker started (BullMQ)");
  } catch (err: any) {
    console.error("[EmailWorker] Start failed:", err.message);
  }
}
