import { PLAN_LIMITS } from "../config/limits.js";

export const BILLABLE_PURPOSES = {
  AI_TEST:         "ai_test",
  AGENT_TEST:      "agent_test",
  SUPPORT_CHAT:    "support_chat",
  DEVIS_GENERATE:  "devis_generate",
  DEVIS_ASSISTANT: "devis_assistant",
  WHATSAPP_REPLY:  "whatsapp_reply",
  MEDIA_UPLOAD:    "media_upload",
  PRODUCT_UPLOAD:  "product_upload",
  OFFER_PARSE:     "offer_parse",
} as const;

export type BillablePurpose = typeof BILLABLE_PURPOSES[keyof typeof BILLABLE_PURPOSES];

export const FLAT_UPLOAD_TOKENS = 50;

export const getRemainingTokens = (tenant: { plan?: string | null; tokensUsed?: number | null; tokenTopupTotal?: number | null }): number => {
  const basLimit = PLAN_LIMITS[tenant.plan ?? "PRO"] ?? PLAN_LIMITS.PRO;
  const topup = tenant.tokenTopupTotal ?? 0;
  return basLimit + topup - Number(tenant.tokensUsed ?? 0);
};

export const assertHasCredits = (
  tenant: { plan?: string | null; tokensUsed?: number | null; tokenTopupTotal?: number | null },
  threshold: number
): void => {
  const remaining = getRemainingTokens(tenant);
  if (remaining < threshold) {
    throw new Error("INSUFFICIENT_CREDITS: Please top up to continue using AI features.");
  }
};

export const assertPaid = (tenant: { paymentVerified?: boolean | null }): void => {
  if (!tenant.paymentVerified) {
    throw new Error("PAYMENT_REQUIRED: This feature is only available for active subscribers.");
  }
};
