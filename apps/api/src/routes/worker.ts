import { Router, type Request, type Response } from "express";
import axios from "axios";
import { storage } from "@whatsdash/database";
import { workerAuth } from "../middleware/workerAuth.js";

const router = Router();

router.use(workerAuth);

const PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10_000, BUSINESS: 100_000 };
const MIN_TOKENS_THRESHOLD = parseInt(process.env.MIN_TOKENS_THRESHOLD ?? "500", 10);
const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

/**
 * POST /api/worker/tenants/:tenantId/inbound-message
 * Called by the WhatsApp Worker when a user sends a message.
 * Returns { replyText } on success or { blockedReason } if gated.
 */
router.post("/tenants/:tenantId/inbound-message", async (req: Request, res: Response) => {
  const { tenantId } = req.params;
  const { text, from } = req.body as { text: string; from?: string };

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

    const planLimit = PLAN_LIMITS[tenant.plan ?? "FREE"] ?? PLAN_LIMITS.FREE;
    const remaining = planLimit - (tenant.tokensUsed ?? 0);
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

    const model = settings?.defaultModel ?? process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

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

    const response = await axios.post(
      `${OPENROUTER_BASE}/chat/completions`,
      {
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text.trim() },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://whatsdash.app",
          "X-Title": "WhatsDash",
        },
        timeout: 30_000,
      }
    );

    const replyText: string = response.data.choices[0].message.content;
    const usage = response.data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

    if (usage.total_tokens > 0) {
      await storage.deductTokensAndLog(tenantId, {
        model,
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        totalTokens: usage.total_tokens,
        requestId: response.data.id,
      }).catch((err: any) => console.warn("[Worker Webhook] Usage tracking failed:", err.message));
    }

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
