import axios from "axios";
import { storage } from "@whatsdash/database";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

export const handleIncomingMessage = async (tenantId: string, userText: string): Promise<string> => {
  try {
    const [profile, products] = await Promise.all([
      storage.getBusinessProfile(tenantId),
      storage.getProducts(tenantId),
    ]);

    if (!profile) return "I am currently unavailable.";

    const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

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
