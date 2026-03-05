import type { Queue } from "bullmq";

/** One BullMQ job = one customer message. */
export interface CampaignMessageJob {
  tenantId: string;
  phone: string;
  messageText: string;
  campaignId: string;
}

/** Legacy batch type kept for the in-process fallback path */
export interface CampaignJob {
  campaignId: string;
  tenantId: string;
  message: string;
  customerIds: string[];
}

let campaignQueue: Queue | null = null;
let queueInitialised = false;

function redisConnection() {
  // Support both REDIS_URL (single string) and REDIS_HOST+REDIS_PORT (split config)
  if (process.env.REDIS_URL) {
    return process.env.REDIS_URL;
  }
  if (process.env.REDIS_HOST) {
    return {
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
  }
  return null;
}

async function getQueue(): Promise<Queue | null> {
  if (queueInitialised) return campaignQueue;
  queueInitialised = true;

  const conn = redisConnection();
  if (!conn) {
    console.warn("[Campaign] No Redis config — campaign queue disabled, workers run in-process");
    return null;
  }

  try {
    const { Queue } = await import("bullmq");
    const { default: Redis } = await import("ioredis");

    const connection =
      typeof conn === "string"
        ? new Redis(conn, { maxRetriesPerRequest: null })
        : new Redis({ ...conn, maxRetriesPerRequest: null });

    campaignQueue = new Queue("campaignQueue", { connection });
    return campaignQueue;
  } catch (err: any) {
    console.error("[Campaign] Failed to connect to Redis:", err.message);
    return null;
  }
}

/**
 * Enqueue one BullMQ job per customer. If Redis is not configured, runs
 * the in-process fallback (sequential, with anti-ban delay).
 */
export async function enqueueCampaign(job: CampaignJob): Promise<void> {
  const queue = await getQueue();

  if (!queue) {
    const { runCampaignInProcess } = await import("./worker.js");
    runCampaignInProcess(job).catch((err: any) =>
      console.error("[Campaign] In-process run failed:", err.message)
    );
    return;
  }

  // Resolve customer phone numbers from customerIds
  const { storage } = await import("@whatsdash/database");
  for (const customerId of job.customerIds) {
    const customer = await storage.getCustomer(customerId);
    if (!customer) continue;

    const jobData: CampaignMessageJob = {
      tenantId: job.tenantId,
      phone: customer.phone,
      messageText: job.message,
      campaignId: job.campaignId,
    };

    await queue.add("sendMessage", jobData, {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 50,
    });
  }
}
