import { Router, type Request, type Response } from "express";
import { storage } from "@whatsdash/database";
import { workerAuth } from "../middleware/workerAuth.js";
import { callOpenRouterForTenant } from "../services/aiGateway.js";
import { getRemainingTokens } from "../services/limits.js";

const router = Router();

router.use(workerAuth);

const MIN_TOKENS_THRESHOLD = parseInt(process.env.MIN_TOKENS_THRESHOLD ?? "500", 10);

/**
 * POST /api/worker/tenants/:tenantId/inbound-message
 * Called by the WhatsApp Worker when a user sends a message.
 * Returns { replyText } on success or { blockedReason } if gated.
 */
router.post("/tenants/:tenantId/inbound-message", async (req: Request, res: Response) => {
  const { tenantId } = req.params;
  const { text } = req.body as { text: string; from?: string };

  if (!text || typeof text !== "string") {
    res.status(400).json({ blockedReason: "Missing text" });
    return;
  }

  try {
    const tenant = await storage.getTenant(tenantId);
    if (!tenant) {
      res.status(404).json({ blockedReason: "Tenant not found" });
      return;
    }

    if (!tenant.paymentVerified) {
      res.json({ blockedReason: "Account inactive. Please contact support." });
      return;
    }

    const remaining = getRemainingTokens(tenant);
    if (remaining < MIN_TOKENS_THRESHOLD) {
      res.json({ blockedReason: "AI credits depleted. Please top up to continue." });
      return;
    }

    const [settings, profile, products] = await Promise.all([
      storage.getAdminSettings().catch(() => null),
      storage.getBusinessProfile(tenantId).catch(() => null),
      storage.getProducts(tenantId).catch(() => []),
    ]);

    if (!profile) {
      res.json({ blockedReason: "I am currently unavailable." });
      return;
    }

    const systemPrompt = [
      `You are an AI assistant for ${profile.profession}.`,
      `Description: ${profile.description}`,
      profile.offers ? `Offers: ${profile.offers}` : "",
      profile.faq ? `FAQ: ${profile.faq}` : "",
      profile.guidelines ? `Guidelines: ${profile.guidelines}` : "",
      products.length
        ? `Products: ${products.map((p: any) => `${p.name} ($${p.price})`).join(", ")}`
        : "",
      "",
      "RULES:",
      "- Reply in short, conversational WhatsApp-style messages.",
      "- NEVER invent information. If you don't know, say: \"I will transfer you to a human.\"",
      "- Detect the user's language and reply in the same language.",
      "- If taking an order, explicitly ask for the shipping address.",
    ]
      .filter(Boolean)
      .join("\n")
      .trim();

    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: text.trim() },
    ];

    const { replyText } = await callOpenRouterForTenant({
      tenant,
      messages,
      purpose: "whatsapp_reply",
    });

    res.json({ replyText });
  } catch (err: any) {
    console.error(`[Worker Webhook] Error for tenant ${tenantId}:`, err.message);
    const status = err.response?.status ?? 500;
    res.status(status).json({
      blockedReason: err.response?.data?.error?.message ?? "AI service temporarily unavailable.",
    });
  }
});

export default router;
