import { storage } from "@whatsdash/database";
import { getSocketManager } from "@whatsdash/whatsapp";
import type { CampaignJob } from "./queue.js";

const SEND_DELAY_MS = 1500;

/**
 * Core campaign execution — sends the campaign message to each customer.
 * Used both by the BullMQ worker and the in-process fallback.
 */
export async function runCampaignInProcess(job: CampaignJob): Promise<void> {
  const { campaignId, tenantId, message, customerIds } = job;

  await storage.updateCampaign(campaignId, { status: "RUNNING", tasks: customerIds.length, completed: 0 });

  let completed = 0;
  const manager = getSocketManager(tenantId);

  for (const customerId of customerIds) {
    const customer = await storage.getCustomer(customerId);
    if (!customer) continue;

    try {
      if (manager.connectionState.connected) {
        await manager.sendMessage(customer.phone, message);
      }
      // Always persist the message to conversation history
      const conversations = await storage.getConversations(tenantId);
      const conv = conversations.find((c: any) => c.customerId === customerId);
      if (conv) {
        await storage.createMessage({ conversationId: conv.id, sender: "BOT", content: message });
      }
    } catch (err: any) {
      console.warn(`[Campaign] Failed to send to ${customer.phone}:`, err.message);
    }

    completed += 1;
    await storage.updateCampaign(campaignId, { completed });

    await new Promise((r) => setTimeout(r, SEND_DELAY_MS));
  }

  await storage.updateCampaign(campaignId, { status: "COMPLETED", completed });
  await storage.updateTenant(tenantId, { messagesUsed: undefined } as any);
}

/**
 * Start a BullMQ worker that processes campaigns from the Redis queue.
 * Call this once at API startup when REDIS_URL is configured.
 */
export async function startCampaignWorker(): Promise<void> {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return;

  try {
    const { Worker } = await import("bullmq");
    const { default: Redis } = await import("ioredis");

    const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

    const worker = new Worker(
      "campaigns",
      async (job: any) => {
        console.log(`[Campaign Worker] Processing job ${job.id}`);
        await runCampaignInProcess(job.data as CampaignJob);
      },
      { connection, concurrency: 3 }
    );

    worker.on("completed", (job: any) =>
      console.log(`[Campaign Worker] Job ${job.id} completed`)
    );
    worker.on("failed", (job: any, err: Error) =>
      console.error(`[Campaign Worker] Job ${job?.id} failed:`, err.message)
    );

    console.log("✅ Campaign worker started");
  } catch (err: any) {
    console.error("[Campaign] Worker start failed:", err.message);
  }
}
