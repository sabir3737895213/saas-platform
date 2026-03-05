import axios from "axios";
import { storage } from "@whatsdash/database";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

const PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10_000, BUSINESS: 100_000 };
const MIN_TOKENS_THRESHOLD = parseInt(process.env.MIN_TOKENS_THRESHOLD ?? "500", 10);

export const handleIncomingMessage = async (tenantId: string, userText: string): Promise<string> => {
  try {
    const [tenant, profile, products] = await Promise.all([
      storage.getTenant(tenantId),
      storage.getBusinessProfile(tenantId),
      storage.getProducts(tenantId),
    ]);

    if (!profile) return "I am currently unavailable.";

    if (tenant) {
      if (!tenant.paymentVerified) {
        console.warn(`[AI] Tenant ${tenantId} payment not verified — blocking AI call.`);
        return "Account inactive. Please contact support.";
      }
      const planLimit = PLAN_LIMITS[tenant.plan ?? "FREE"] ?? PLAN_LIMITS.FREE;
      const remaining = planLimit - (tenant.tokensUsed ?? 0);
      if (remaining < MIN_TOKENS_THRESHOLD) {
        console.warn(`[AI] Tenant ${tenantId} token balance critically low (${remaining} remaining). Blocking OpenRouter call.`);
        return "AI credits depleted. Please top up to continue.";
      }
    }

    const settings = await storage.getAdminSettings().catch(() => null);
    const model = settings?.defaultModel ?? process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

    const systemPrompt = `
You are an AI assistant for ${profile.profession}.
Description: ${profile.description}
Offers: ${profile.offers || "None"}
FAQ: ${profile.faq || "None"}
Guidelines: ${profile.guidelines || "None"}
Products: ${products.map((p) => `${p.name} ($${p.price})`).join(", ") || "None"}

RULES:
- Reply in short, conversational WhatsApp-style messages.
- NEVER invent information. If you don't know, say: "I will transfer you to a human."
- Detect the user's language and reply in the same language.
- If taking an order, explicitly ask for the shipping address.
`.trim();

    const response = await axios.post(
      `${OPENROUTER_BASE}/chat/completions`,
      {
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userText },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://localhost",
          "X-Title": process.env.OPENROUTER_SITE_NAME ?? "WhatsDash",
        },
      }
    );

    const reply: string = response.data.choices[0].message.content;
    const usage = response.data.usage;

    if (usage && usage.total_tokens > 0) {
      storage.deductTokensAndLog(tenantId, {
        model,
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        totalTokens: usage.total_tokens,
        requestId: response.data.id,
      }).catch((err: any) => console.warn("[AI] Usage tracking failed:", err.message));
    }

    return reply;
  } catch (error: any) {
    console.error(`[AI Error] Tenant ${tenantId}:`, error.message);
    return "I'm having trouble connecting right now. Please try again later.";
  }
};
