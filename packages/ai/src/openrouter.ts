import type { BusinessProfile, Message } from "@whatsdash/database";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIConfig {
  apiKey: string;
  model?: string;
  siteUrl?: string;
  siteName?: string;
}

/**
 * Build an OpenRouter-compatible system prompt from the tenant's business profile.
 */
export function buildSystemPrompt(profile: BusinessProfile): string {
  const lines = [
    `You are an AI assistant for a ${profile.profession} business.`,
    `About the business: ${profile.description}`,
  ];
  if (profile.offers) lines.push(`\nOffers & services:\n${profile.offers}`);
  if (profile.faq) lines.push(`\nFrequently asked questions:\n${profile.faq}`);
  if (profile.guidelines) lines.push(`\nResponse guidelines:\n${profile.guidelines}`);
  lines.push("\nAlways be helpful, concise, and professional. Respond in the same language as the customer.");
  return lines.join("\n");
}

/**
 * Send a chat request to OpenRouter and return the assistant's reply.
 * Falls back to a placeholder message if the API key is not configured.
 */
export async function chat(
  messages: ChatMessage[],
  config: Partial<AIConfig> = {}
): Promise<string> {
  const apiKey = config.apiKey ?? process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return "[AI] OpenRouter API key not configured. Set OPENROUTER_API_KEY to enable AI replies.";
  }

  const model = config.model ?? process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

  const response = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": config.siteUrl ?? process.env.OPENROUTER_SITE_URL ?? "https://localhost",
      "X-Title": config.siteName ?? process.env.OPENROUTER_SITE_NAME ?? "WhatsDash",
    },
    body: JSON.stringify({ model, messages }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenRouter error ${response.status}: ${err}`);
  }

  const data = await response.json() as any;
  return data.choices?.[0]?.message?.content ?? "";
}

/**
 * Generate an AI reply to a new customer message, given the conversation history
 * and the tenant's business profile.
 */
export async function generateReply(
  profile: BusinessProfile,
  history: Message[],
  newCustomerMessage: string,
): Promise<string> {
  const systemPrompt = buildSystemPrompt(profile);

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history.map((m) => ({
      role: m.sender === "BOT" ? ("assistant" as const) : ("user" as const),
      content: m.content,
    })),
    { role: "user", content: newCustomerMessage },
  ];

  return chat(messages);
}
