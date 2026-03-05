import type { Queue } from "bullmq";

export interface CampaignJob {
  campaignId: string;
  tenantId: string;
  message: string;
  customerIds: string[];
}

let campaignQueue: Queue | null = null;

async function getQueue(): Promise<Queue | null> {
  if (campaignQueue) return campaignQueue;

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    console.warn("[Campaign] REDIS_URL not set — campaign queue disabled, workers run in-process");
    return null;
  }

  try {
    const { Queue } = await import("bullmq");
    const { default: Redis } = await import("ioredis");

    const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    campaignQueue = new Queue("campaigns", { connection });
    return campaignQueue;
  } catch (err: any) {
    console.error("[Campaign] Failed to connect to Redis:", err.message);
    return null;
  }
}

export async function enqueueCampaign(job: CampaignJob): Promise<void> {
  const queue = await getQueue();

  if (!queue) {
    // Fallback: run in-process (imported lazily to avoid circular deps)
    const { runCampaignInProcess } = await import("./worker.js");
    runCampaignInProcess(job).catch((err: any) =>
      console.error("[Campaign] In-process run failed:", err.message)
    );
    return;
  }

  await queue.add("run", job, {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: 100,
    removeOnFail: 50,
  });
}
