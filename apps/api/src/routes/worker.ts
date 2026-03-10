import { Router, type Request, type Response } from "express";
import { workerAuth } from "../middleware/workerAuth.js";
import { handleIncomingMessage } from "../services/aiGateway.js";

const router = Router();

router.use(workerAuth);

/**
 * POST /api/worker/tenants/:tenantId/inbound-message
 * Called by the WhatsApp Worker when a user sends a message.
 * All gates (payment, credits, profile) handled inside handleIncomingMessage.
 * Returns { replyText } — friendly user-facing text for all outcomes.
 */
router.post("/tenants/:tenantId/inbound-message", async (req: Request, res: Response) => {
  const { tenantId } = req.params;
  const { text } = req.body as { text: string };

  if (!text || typeof text !== "string") {
    res.status(400).json({ blockedReason: "Missing text" });
    return;
  }

  try {
    const replyText = await handleIncomingMessage(tenantId, text);
    res.json({ replyText });
  } catch (err: any) {
    console.error(`[Worker Webhook] Error for tenant ${tenantId}:`, err.message);
    res.status(500).json({ blockedReason: "AI service temporarily unavailable." });
  }
});

export default router;
