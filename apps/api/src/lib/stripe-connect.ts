import { createHmac } from "crypto";
import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";
import { getStripeSecretKey } from "./stripe-client.js";

export async function isStripeConnectConfigured(): Promise<boolean> {
  if (!process.env.STRIPE_CONNECT_CLIENT_ID) return false;
  try {
    await getStripeSecretKey();
    return true;
  } catch {
    return false;
  }
}

// ── State HMAC (CSRF — same pattern as Google/Slack) ─────────────────────────
export function buildOAuthState(tenantId: string): string {
  const ts = Date.now();
  const payload = `${tenantId}:${ts}`;
  const sig = createHmac("sha256", process.env.SESSION_SECRET!)
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

export function validateOAuthState(state: string, tenantId: string): boolean {
  try {
    const decoded = Buffer.from(state, "base64url").toString("utf8");
    const idx = decoded.lastIndexOf(":");
    const payload = decoded.slice(0, idx);
    const sig = decoded.slice(idx + 1);
    const [tid, tsStr] = payload.split(":");
    if (tid !== tenantId) return false;
    if (Date.now() - parseInt(tsStr) > 10 * 60 * 1000) return false;
    const expected = createHmac("sha256", process.env.SESSION_SECRET!)
      .update(payload)
      .digest("hex");
    return sig === expected;
  } catch {
    return false;
  }
}

export function extractTenantIdFromState(state: string): string | null {
  try {
    return Buffer.from(state, "base64url").toString("utf8").split(":")[0] ?? null;
  } catch {
    return null;
  }
}

// ── OAuth URL ─────────────────────────────────────────────────────────────────
export function buildOAuthUrl(tenantId: string, redirectUri: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.STRIPE_CONNECT_CLIENT_ID!,
    scope: "read_write",
    redirect_uri: redirectUri,
    state: buildOAuthState(tenantId),
  });
  return `https://connect.stripe.com/oauth/authorize?${params}`;
}

// ── Token exchange ────────────────────────────────────────────────────────────
export interface StripeInstall {
  accessToken: string;
  stripeUserId: string;
  scope: string;
  livemode: boolean;
}

export async function exchangeCode(code: string): Promise<StripeInstall> {
  const secretKey = await getStripeSecretKey();
  const res = await fetch("https://connect.stripe.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_secret: secretKey,
    }),
  });
  if (!res.ok) throw new Error(`Stripe token exchange HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (data.error) throw new Error(`Stripe OAuth failed: ${data.error_description ?? data.error}`);
  return {
    accessToken:  data.access_token,
    stripeUserId: data.stripe_user_id,
    scope:        data.scope ?? "read_write",
    livemode:     data.livemode ?? false,
  };
}

// ── Config type ───────────────────────────────────────────────────────────────
export interface StripeConnectConfig {
  stripe_user_id?: string;
  business_name?: string;
  account_email?: string;
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  default_currency?: string;
  country?: string;
  livemode?: boolean;
  payment_mode?: "live" | "test";
  _enc_access_token?: string;
}

// ── Encrypt install into config ───────────────────────────────────────────────
export function encryptInstallIntoConfig(
  existing: StripeConnectConfig,
  install: StripeInstall,
): StripeConnectConfig {
  return {
    ...existing,
    stripe_user_id:   install.stripeUserId,
    livemode:         install.livemode,
    payment_mode:     install.livemode ? "live" : "test",
    _enc_access_token: encryptTenantSecret(install.accessToken),
  };
}

// ── Decrypt access token ──────────────────────────────────────────────────────
export function getAccessToken(config: StripeConnectConfig): string {
  if (!config._enc_access_token) throw new Error("No Stripe access token — reconnect required");
  return decryptTenantSecret(config._enc_access_token);
}

// ── Fetch connected account info ──────────────────────────────────────────────
export interface StripeAccount {
  id: string;
  businessName: string | null;
  email: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  defaultCurrency: string;
  country: string | null;
}

export async function fetchAccount(accessToken: string): Promise<StripeAccount> {
  const res = await fetch("https://api.stripe.com/v1/account", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Stripe account fetch HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (data.error) throw new Error(`Stripe account error: ${data.error.message ?? data.error}`);
  return {
    id:              data.id,
    businessName:    data.business_profile?.name
                      ?? data.settings?.dashboard?.display_name
                      ?? null,
    email:           data.email ?? null,
    chargesEnabled:  !!data.charges_enabled,
    payoutsEnabled:  !!data.payouts_enabled,
    defaultCurrency: data.default_currency ?? "eur",
    country:         data.country ?? null,
  };
}
