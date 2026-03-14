import axios from "axios";
import { storage } from "@whatsdash/database";
import type { Tenant } from "@whatsdash/database";
import { getRemainingTokens, assertHasCredits } from "./limits.js";
import { PLAN_LIMITS } from "../config/limits.js";
import { getOpenRouterKey } from "../lib/openrouter-client.js";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const MIN_TOKENS_THRESHOLD = parseInt(process.env.MIN_TOKENS_THRESHOLD ?? "500", 10);

export async function callOpenRouterForTenant(params: {
  tenant: Tenant;
  messages: { role: string; content: string }[];
  purpose: string;
}): Promise<{
  replyText: string;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  remainingTokens: number;
}> {
  const { tenant, messages, purpose } = params;

  const planLimit = (PLAN_LIMITS[tenant.plan ?? "PRO"] ?? PLAN_LIMITS.PRO) + ((tenant as any).tokenTopupTotal ?? 0);
  const effectiveThreshold = Math.max(1, Math.min(MIN_TOKENS_THRESHOLD, Math.floor(planLimit * 0.05)));
  assertHasCredits(tenant, effectiveThreshold);

  const settings = await storage.getAdminSettings();
  const model = settings?.defaultModel ?? process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";
  const apiKey = await getOpenRouterKey();

  const response = await axios.post(
    `${OPENROUTER_BASE}/chat/completions`,
    { model, temperature: 0.2, messages, user: tenant.id },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://localhost",
        "X-Title": `WhatsDash ${purpose}`,
      },
      timeout: 30_000,
    }
  );

  const replyText: string = response.data.choices[0].message.content;
  const usage = response.data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

  if (usage.total_tokens > 0) {
    try {
      await storage.deductTokensAndLog(tenant.id, {
        model,
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        totalTokens: usage.total_tokens,
        requestId: response.data.id,
        purpose,
      });
    } catch (billingErr: any) {
      throw new Error(
        `[aiGateway] Billing commit failed for tenant ${tenant.id} — AI response withheld to prevent free bypass. Cause: ${billingErr.message}`
      );
    }
  }

  const remainingTokens = getRemainingTokens(tenant) - (usage.total_tokens ?? 0);
  return { replyText, model, usage, remainingTokens };
}

export async function callOpenRouterForAdmin(params: {
  messages: { role: string; content: string }[];
  purpose?: string;
}): Promise<{
  replyText: string;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}> {
  const { messages, purpose = "admin_ai_agent" } = params;

  const settings = await storage.getAdminSettings();
  const model = settings?.defaultModel ?? process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";
  const apiKey = await getOpenRouterKey();

  const response = await axios.post(
    `${OPENROUTER_BASE}/chat/completions`,
    { model, temperature: 0.3, messages },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://localhost",
        "X-Title": `WhatsDash Admin ${purpose}`,
      },
      timeout: 30_000,
    }
  );

  const replyText: string = response.data.choices[0].message.content;
  const usage = response.data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

  if (usage.total_tokens > 0) {
    try {
      await storage.logAdminUsage({
        model,
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        totalTokens: usage.total_tokens,
        requestId: response.data.id ?? undefined,
        purpose,
      });
    } catch (logErr: any) {
      console.warn(`[adminGateway] Usage log failed (non-blocking): ${logErr.message}`);
    }
  }

  return { replyText, model, usage };
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", fr: "French", ar: "Arabic",
  es: "Spanish", de: "German", pt: "Portuguese",
};

function languageRule(code: string | null | undefined): string {
  const lang = code ?? "auto";
  if (lang === "auto" || !LANGUAGE_NAMES[lang]) {
    return "- Detect the user's language and reply in the same language.";
  }
  return `- Always respond in ${LANGUAGE_NAMES[lang]}, regardless of the language the customer uses.`;
}

export async function handleIncomingMessage(tenantId: string, userText: string): Promise<string> {
  try {
    const ctx = await storage.getTenantContext(tenantId);

    if (!ctx.tenant) return "I am currently unavailable.";

    if (!ctx.tenant.paymentVerified) {
      console.warn(`[aiGateway] Tenant ${tenantId} payment not verified — blocking.`);
      return "Account inactive. Please contact support.";
    }

    if (!ctx.isConfigured) {
      return "I am currently unavailable.";
    }

    const remaining = getRemainingTokens(ctx.tenant);
    if (remaining < MIN_TOKENS_THRESHOLD) {
      console.warn(`[aiGateway] Tenant ${tenantId} token balance critically low (${remaining} remaining).`);
      return "AI credits depleted. Please top up to continue.";
    }

    const { profile, products } = ctx;

    const globalPrompt = settings?.tenantAiGlobalPrompt?.trim() ?? "";

    const systemPrompt = [
      globalPrompt ? `${globalPrompt}\n` : "",
      `You are an AI assistant for ${profile!.profession}.`,
      `Description: ${profile!.description}`,
      profile!.offers ? `Offers: ${profile!.offers}` : "",
      profile!.faq ? `FAQ: ${profile!.faq}` : "",
      profile!.guidelines ? `Guidelines: ${profile!.guidelines}` : "",
      products.length
        ? `Products: ${products.map((p: any) => `${p.name} ($${p.price})`).join(", ")}`
        : "",
      "",
      "RULES:",
      "- Reply in short, conversational WhatsApp-style messages.",
      '- NEVER invent information. If you don\'t know, say: "I will transfer you to a human."',
      languageRule(profile!.responseLanguage),
      "- If taking an order, explicitly ask for the shipping address.",
    ]
      .filter(Boolean)
      .join("\n")
      .trim();

    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userText.trim() },
    ];

    const { replyText } = await callOpenRouterForTenant({
      tenant: ctx.tenant,
      messages,
      purpose: "whatsapp_reply",
    });

    return replyText;
  } catch (error: any) {
    console.error(`[aiGateway] handleIncomingMessage error for tenant ${tenantId}:`, error.message);
    return "I'm having trouble connecting right now. Please try again later.";
  }
}
