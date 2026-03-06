import { PLAN_LIMITS } from "../config/limits.js";

export const getRemainingTokens = (tenant: { plan?: string | null; tokensUsed?: number | null }): number => {
  const limit = PLAN_LIMITS[tenant.plan ?? "FREE"] ?? PLAN_LIMITS.FREE;
  return limit - Number(tenant.tokensUsed ?? 0);
};

export const assertHasCredits = (
  tenant: { plan?: string | null; tokensUsed?: number | null },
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
