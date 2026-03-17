import { createHmac, timingSafeEqual } from "crypto";
import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

export function isShopifyConfigured(): boolean {
  return !!(process.env.SHOPIFY_API_KEY && process.env.SHOPIFY_API_SECRET);
}

const SHOPIFY_API_VERSION = "2024-01";
const SHOPIFY_SCOPES = "read_products,read_orders,read_customers,read_shop";

// ── Shop domain helpers ───────────────────────────────────────────────────────
export function normalizeShopDomain(shop: string): string {
  let s = shop.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!s.includes(".")) s = `${s}.myshopify.com`;
  if (!s.endsWith(".myshopify.com")) s = `${s}.myshopify.com`;
  return s;
}

export function isValidShopDomain(shop: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop);
}

// ── State HMAC (CSRF — same pattern as all other providers) ──────────────────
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

// ── Shopify callback HMAC validation ──────────────────────────────────────────
// Double protection: Shopify signs all callback query params with API secret
export function validateShopifyHmac(query: Record<string, string>): boolean {
  const { hmac, ...rest } = query;
  if (!hmac) return false;
  const message = Object.keys(rest)
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("&");
  const expected = createHmac("sha256", process.env.SHOPIFY_API_SECRET!)
    .update(message)
    .digest("hex");
  try {
    return timingSafeEqual(Buffer.from(hmac, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

// ── OAuth URL ─────────────────────────────────────────────────────────────────
export function buildOAuthUrl(shop: string, tenantId: string, redirectUri: string): string {
  const state = buildOAuthState(tenantId);
  const params = new URLSearchParams({
    client_id: process.env.SHOPIFY_API_KEY!,
    scope: SHOPIFY_SCOPES,
    redirect_uri: redirectUri,
    state,
    "grant_options[]": "per-user",
  });
  return `https://${shop}/admin/oauth/authorize?${params}`;
}

// ── Token exchange ────────────────────────────────────────────────────────────
export async function exchangeCode(shop: string, code: string): Promise<string> {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id:     process.env.SHOPIFY_API_KEY,
      client_secret: process.env.SHOPIFY_API_SECRET,
      code,
    }),
  });
  if (!res.ok) throw new Error(`Shopify token exchange HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (!data.access_token) throw new Error("Shopify OAuth failed: no access token returned");
  return data.access_token;
}

// ── Config type ───────────────────────────────────────────────────────────────
export interface ShopifyConfig {
  shop_domain?: string;
  shop_name?: string;
  shop_email?: string;
  plan_name?: string;
  currency?: string;
  country_code?: string;
  timezone?: string;
  sync_mode?: "read" | "orders" | "full";
  _enc_access_token?: string;
}

// ── Token helpers ─────────────────────────────────────────────────────────────
export function encryptAccessToken(existing: ShopifyConfig, shop: string, token: string): ShopifyConfig {
  return {
    ...existing,
    shop_domain:       shop,
    _enc_access_token: encryptTenantSecret(token),
  };
}

export function getAccessToken(config: ShopifyConfig): string {
  if (!config._enc_access_token) throw new Error("No Shopify access token — reconnect required");
  return decryptTenantSecret(config._enc_access_token);
}

// ── Shop info ─────────────────────────────────────────────────────────────────
export interface ShopInfo {
  id: string;
  name: string;
  email: string | null;
  domain: string;
  myshopifyDomain: string;
  planName: string | null;
  currency: string;
  countryCode: string | null;
  timezone: string | null;
}

export async function fetchShopInfo(shop: string, accessToken: string): Promise<ShopInfo> {
  const res = await fetch(
    `https://${shop}/admin/api/${SHOPIFY_API_VERSION}/shop.json`,
    { headers: { "X-Shopify-Access-Token": accessToken } },
  );
  if (!res.ok) throw new Error(`Shopify shop info HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (data.errors) throw new Error(`Shopify shop info error: ${JSON.stringify(data.errors)}`);
  const s = data.shop;
  return {
    id:              String(s.id),
    name:            s.name ?? "",
    email:           s.email ?? null,
    domain:          s.domain ?? shop,
    myshopifyDomain: s.myshopify_domain ?? shop,
    planName:        s.plan_name ?? null,
    currency:        s.currency ?? "USD",
    countryCode:     s.country_code ?? null,
    timezone:        s.iana_timezone ?? s.timezone ?? null,
  };
}
