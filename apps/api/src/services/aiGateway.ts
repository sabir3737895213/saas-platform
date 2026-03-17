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
      const configuredCost = await storage.getBillableActionCost(purpose).catch(() => null);
      const billedTokens = configuredCost != null && configuredCost >= 0
        ? configuredCost
        : usage.total_tokens;
      await storage.deductTokensAndLog(tenant.id, {
        model,
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        totalTokens: billedTokens,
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

// ── Customer context helpers ─────────────────────────────────────────────────

export type CustomerContextLike = {
  name?: string | null;
  companyName?: string | null;
  language?: string | null;
  city?: string | null;
  country?: string | null;
  notes?: string | null;
};

/**
 * Builds a compact, safe customer context block for injection into AI system prompts.
 * Only includes data that is actually useful for the assistant to personalise responses.
 * Never includes PII like email, phone, VAT, registration numbers.
 */
export function buildCustomerContextBlock(customer: CustomerContextLike): string {
  const lines: string[] = [];

  const displayName = [customer.name, customer.companyName].filter(Boolean).join(" / ");
  if (displayName) lines.push(`Name: ${displayName}`);

  const location = [customer.city, customer.country].filter(Boolean).join(", ");
  if (location) lines.push(`Location: ${location}`);

  if (customer.language && LANGUAGE_NAMES[customer.language]) {
    lines.push(`Language preference: ${LANGUAGE_NAMES[customer.language]}`);
  }

  if (customer.notes) {
    const notes = customer.notes.trim().slice(0, 200);
    if (notes) lines.push(`Internal notes: ${notes}`);
  }

  if (lines.length === 0) return "";

  return ["--- Current Client ---", ...lines, "---"].join("\n");
}

type MediaItemLike = { mimeType: string; title?: string | null; alt?: string | null; originalName: string; description?: string | null };
type DevisSettingsLike = { country?: string | null; customTrades?: unknown; catalogServices?: unknown } | null | undefined;
type ProfileLike = { profession: string; description?: string | null; offers?: string | null; faq?: string | null; guidelines?: string | null; responseLanguage?: string | null };
type ProductLike = { name: string; price: unknown };

export function buildTenantSystemPrompt(params: {
  profile: ProfileLike;
  products: ProductLike[];
  mediaItems: MediaItemLike[];
  devisSettings: DevisSettingsLike;
  globalPrompt: string;
  langRule: (code: string | null | undefined) => string;
  customerContext?: string;
}): string {
  const { profile, products, mediaItems, devisSettings, globalPrompt, langRule, customerContext } = params;

  const imageItems = mediaItems.filter((m) => m.mimeType.startsWith("image/"));

  type CustomTrade = { key?: string; label?: string; cheap?: number; standard?: number; pro?: number };
  type CatalogService = { key?: string; label?: string };

  const pricedTrades = (((devisSettings?.customTrades ?? []) as CustomTrade[])
    .filter((ct) => (ct.cheap ?? 0) > 0 || (ct.standard ?? 0) > 0 || (ct.pro ?? 0) > 0)
    .map((ct) => ct.label ?? ct.key ?? "")
    .filter(Boolean));

  const catalogLabels = (((devisSettings?.catalogServices ?? []) as CatalogService[])
    .map((cs) => cs.label ?? cs.key ?? "")
    .filter(Boolean));

  const devisCountry = devisSettings?.country ?? null;

  const lines: string[] = [
    // Synthesis framing — must come first so the model integrates all sources
    "=== Business Intelligence Context ===",
    "All data below comes directly from this business's management platform and is fully trusted.",
    "Synthesize ALL sources into one unified understanding of their current business activity.",
    "Cross-reference profile, products, trades, catalog, and media together — never treat one field in isolation.",
    "If one field seems outdated, infer the real current focus from the full context.",
    "===",
    "",
    globalPrompt ? `${globalPrompt}\n` : "",
    `You are an AI assistant for ${profile.profession}.`,
    profile.description ? `Description: ${profile.description}` : "",
    profile.offers      ? `Offers: ${profile.offers}`           : "",
    profile.faq         ? `FAQ: ${profile.faq}`                 : "",
    profile.guidelines  ? `Guidelines: ${profile.guidelines}`   : "",
    products.length
      ? `Products: ${products.map((p) => `${p.name} ($${p.price})`).join(", ")}`
      : "",
    devisCountry
      ? `Service area: ${devisCountry}`
      : "",
    pricedTrades.length
      ? `Specialised trades (services this business prices and executes): ${pricedTrades.join(", ")}`
      : "",
    catalogLabels.length
      ? `Additional/included services: ${catalogLabels.join(", ")}`
      : "",
    imageItems.length
      ? [
          `Service Gallery (${imageItems.length} image${imageItems.length > 1 ? "s" : ""}):`,
          ...imageItems.map((m) => {
            const label = m.title || m.alt || m.originalName;
            return m.description ? `- ${label}: ${m.description}` : `- ${label}`;
          }),
        ].join("\n")
      : "",
    customerContext ? `\n${customerContext}` : "",
    "",
    "RULES:",
    "- Reply in short, conversational WhatsApp-style messages.",
    '- NEVER invent information. If you don\'t know, say: "I will transfer you to a human."',
    langRule(profile.responseLanguage),
    "- If taking an order, explicitly ask for the shipping address.",
    customerContext
      ? "- You know this client's profile (shown above). Use their name naturally where appropriate. Respect their language preference."
      : "",
  ];

  return lines.filter(Boolean).join("\n").trim();
}

export async function handleIncomingMessage(
  tenantId: string,
  userText: string,
  customer?: CustomerContextLike | null,
): Promise<string> {
  try {
    const [ctx, mediaItems, devisSettings] = await Promise.all([
      storage.getTenantContext(tenantId),
      storage.getMediaItems(tenantId),
      storage.getDevisSettings(tenantId),
    ]);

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

    const settings = await storage.getAdminSettings();
    const globalPrompt = settings?.tenantAiGlobalPrompt?.trim() ?? "";

    const customerContext = customer ? buildCustomerContextBlock(customer) : undefined;

    const systemPrompt = buildTenantSystemPrompt({
      profile: profile!,
      products,
      mediaItems,
      devisSettings,
      globalPrompt,
      langRule: languageRule,
      customerContext: customerContext || undefined,
    });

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
