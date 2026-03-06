import type { Queue } from "bullmq";

export interface EmailJobData {
  tenantId: string;
  campaignId: string;
  contacts: Array<{ id: string; email: string; firstName: string | null; lastName: string | null }>;
  subject: string;
  content: string;
  fromEmail: string;
}

let emailQueue: Queue | null = null;
let initialised = false;

function redisConnection() {
  if (process.env.REDIS_URL) return process.env.REDIS_URL;
  if (process.env.REDIS_HOST) {
    return { host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT ?? 6379) };
  }
  return null;
}

export async function getEmailQueue(): Promise<Queue | null> {
  if (initialised) return emailQueue;
  initialised = true;
  const conn = redisConnection();
  if (!conn) {
    console.warn("[EmailQueue] No Redis config — emails will run in-process");
    return null;
  }
  try {
    const { Queue } = await import("bullmq");
    const { default: Redis } = await import("ioredis");
    const connection =
      typeof conn === "string"
        ? new Redis(conn, { maxRetriesPerRequest: null })
        : new Redis({ ...conn, maxRetriesPerRequest: null });
    emailQueue = new Queue("emailQueue", { connection });
    return emailQueue;
  } catch (err: any) {
    console.error("[EmailQueue] Failed to init:", err.message);
    return null;
  }
}

export async function enqueueEmailCampaign(data: EmailJobData, delayMs = 0): Promise<void> {
  const queue = await getEmailQueue();
  if (!queue) {
    const { runEmailCampaignInProcess } = await import("../workers/email.worker.js");
    runEmailCampaignInProcess(data).catch((e: any) =>
      console.error("[EmailQueue] in-process failed:", e.message)
    );
    return;
  }
  await queue.add("sendEmailCampaign", data, {
    delay: delayMs,
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: 100,
    removeOnFail: 50,
  });
}
