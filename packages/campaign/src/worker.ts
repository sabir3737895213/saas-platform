import { storage } from "@whatsdash/database";
import { getSession } from "@whatsdash/whatsapp";
import type { CampaignJob, CampaignMessageJob } from "./queue.js";

// ── Anti-Ban: Jitter helpers ───────────────────────────────────────────────────
const jitter = (minMs: number, maxMs: number) =>
  new Promise((r) => setTimeout(r, Math.floor(Math.random() * (maxMs - minMs)) + minMs));

// ── BullMQ Worker (Redis path) ────────────────────────────────────────────────
export async function startCampaignWorker(): Promise<void> {
  let connection: any;

  if (process.env.REDIS_URL) {
    const { default: Redis } = await import("ioredis").catch(() => ({ default: null }));
    if (!Redis) return;
    connection = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
  } else if (process.env.REDIS_HOST) {
    const { default: Redis } = await import("ioredis").catch(() => ({ default: null }));
    if (!Redis) return;
    connection = new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT ?? 6379),
      maxRetriesPerRequest: null,
    });
  } else {
    return; // No Redis config — in-process fallback handles it
  }

  try {
    const { Worker } = await import("bullmq");

    const worker = new Worker<CampaignMessageJob>(
      "campaignQueue",
      async (job) => {
        const { tenantId, phone, messageText, campaignId } = job.data;
        await processSingleMessage({ tenantId, phone, messageText, campaignId });
      },
      {
        connection,
        concurrency: 5,
        limiter: {
          max: 1,
          duration: 10000, // Max 1 message per 10 seconds globally per worker instance
        },
      }
    );

    worker.on("completed", (job) =>
      console.log(`[Campaign Worker] Job ${job.id} completed (${job.data.phone})`)
    );
    worker.on("failed", (job, err) =>
      console.error(`[Campaign Worker] Job ${job?.id} failed:`, err.message)
    );

    console.log("✅ Campaign worker started (BullMQ)");
  } catch (err: any) {
    console.error("[Campaign] Worker start failed:", err.message);
  }
}

/** Process a single customer message with anti-ban mechanics. */
async function processSingleMessage(data: CampaignMessageJob): Promise<void> {
  const { tenantId, phone, messageText, campaignId } = data;
  const sock = getSession(tenantId);

  if (!sock) {
    console.warn(`[Campaign] WhatsApp session inactive for tenant ${tenantId}`);
    return;
  }

  // Anti-Ban: Randomized Jitter (5s to 15s)
  await jitter(5000, 15000);

  const jid = `${phone}@s.whatsapp.net`;

  // Anti-Ban: Simulate human typing
  await sock.sendPresenceUpdate("composing", jid);
  await jitter(1500, 3000);

  await sock.sendMessage(phone, messageText); // manager handles jid formatting

  // Persist to conversation history
  const conversations = await storage.getConversations(tenantId);
  const customers = await storage.getCustomers(tenantId);
  const customer = customers.find((c) => c.phone === phone);
  if (customer) {
    const conv = conversations.find((c) => c.customerId === customer.id);
    if (conv) {
      await storage.createMessage({
        conversationId: conv.id,
        sender: "BOT",
        content: messageText,
      });
    }
  }

  // Update campaign progress
  const campaign = await storage.getCampaign(campaignId);
  if (campaign) {
    const newCompleted = (campaign.completed ?? 0) + 1;
    const isFinished = newCompleted >= (campaign.tasks ?? 1);
    await storage.updateCampaign(campaignId, {
      completed: newCompleted,
      ...(isFinished ? { status: "COMPLETED" } : {}),
    });
  }
}

// ── In-Process Fallback (no Redis) ────────────────────────────────────────────
export async function runCampaignInProcess(job: CampaignJob): Promise<void> {
  const { campaignId, tenantId, message, customerIds } = job;

  await storage.updateCampaign(campaignId, { status: "RUNNING", tasks: customerIds.length, completed: 0 });

  let successCount = 0;

  for (const customerId of customerIds) {
    const customer = await storage.getCustomer(customerId);
    if (!customer) continue;

    try {
      await processSingleMessage({
        tenantId,
        phone: customer.phone,
        messageText: message,
        campaignId,
      });
      successCount++;
    } catch (err: any) {
      console.warn(`[Campaign] Failed for ${customer.phone}:`, err.message);
    }
  }

  // If every send attempt failed, mark campaign FAILED
  const resolvedCustomers = customerIds.length;
  if (resolvedCustomers > 0 && successCount === 0) {
    await storage.updateCampaign(campaignId, { status: "FAILED" });
    console.error(`[Campaign] All ${resolvedCustomers} sends failed — campaign ${campaignId} marked FAILED`);
  }
}
