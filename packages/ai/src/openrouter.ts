import type { BusinessProfile, Message } from "@whatsdash/database";

/**
 * @deprecated Direct LLM calls have been consolidated into
 * apps/api/src/services/aiGateway.ts. The chat() and generateReply()
 * functions below are stubs — they are not called by any active code path.
 * Use aiGateway.callOpenRouterForTenant or aiGateway.handleIncomingMessage instead.
 */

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

/** @deprecated Use aiGateway.callOpenRouterForTenant */
export async function chat(
  _messages: ChatMessage[],
  _config: Partial<AIConfig> = {}
): Promise<string> {
  console.warn("[packages/ai] chat() is deprecated. Use apps/api/src/services/aiGateway.ts instead.");
  return "[AI] Please use the gateway API.";
}

/** @deprecated Use aiGateway.handleIncomingMessage */
export async function generateReply(
  profile: BusinessProfile,
  history: Message[],
  newCustomerMessage: string
): Promise<string> {
  console.warn("[packages/ai] generateReply() is deprecated. Use apps/api/src/services/aiGateway.ts instead.");
  return "[AI] Please use the gateway API.";
}
