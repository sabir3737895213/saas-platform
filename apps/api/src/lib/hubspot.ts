import { createHmac } from "crypto";
import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

// ── Platform-level check ──────────────────────────────────────────────────────
export function isHubSpotConfigured(): boolean {
  return !!(process.env.HUBSPOT_CLIENT_ID && process.env.HUBSPOT_CLIENT_SECRET);
}

// Minimal CRM foundation scopes — no heavy sync yet, but future-ready
const HUBSPOT_SCOPES = [
  "crm.objects.contacts.read",
  "crm.objects.companies.read",
].join(" ");

// ── State HMAC (CSRF protection) — same pattern as GCal/Slack/Shopify ─────────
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
    const decoded = Buffer.from(state, "base64url").toString("utf8");
    return decoded.split(":")[0] ?? null;
  } catch {
    return null;
  }
}

// ── OAuth URL ─────────────────────────────────────────────────────────────────
export function buildAuthUrl(tenantId: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id:    process.env.HUBSPOT_CLIENT_ID!,
    redirect_uri: redirectUri,
    scope:        HUBSPOT_SCOPES,
    state:        buildOAuthState(tenantId),
  });
  return `https://app.hubspot.com/oauth/authorize?${params}`;
}

// ── Token types ───────────────────────────────────────────────────────────────
export interface HubSpotTokens {
  accessToken:  string;
  refreshToken: string;
  expiresAt:    Date;
}

// ── Token exchange ────────────────────────────────────────────────────────────
export async function exchangeCode(code: string, redirectUri: string): Promise<HubSpotTokens> {
  const body = new URLSearchParams({
    grant_type:    "authorization_code",
    client_id:     process.env.HUBSPOT_CLIENT_ID!,
    client_secret: process.env.HUBSPOT_CLIENT_SECRET!,
    redirect_uri:  redirectUri,
    code,
  });
  const res = await fetch("https://api.hubapi.com/oauth/v1/token", {
    method:  "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:    body.toString(),
    signal:  AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    throw new Error(`HubSpot token exchange failed: ${err.message ?? err.error_description ?? `HTTP ${res.status}`}`);
  }
  const data = await res.json() as any;
  return {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token,
    expiresAt:    new Date(Date.now() + (data.expires_in ?? 1800) * 1000),
  };
}

// ── Token refresh ─────────────────────────────────────────────────────────────
export async function refreshTokens(refreshToken: string): Promise<HubSpotTokens> {
  const body = new URLSearchParams({
    grant_type:    "refresh_token",
    client_id:     process.env.HUBSPOT_CLIENT_ID!,
    client_secret: process.env.HUBSPOT_CLIENT_SECRET!,
    refresh_token: refreshToken,
  });
  const res = await fetch("https://api.hubapi.com/oauth/v1/token", {
    method:  "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:    body.toString(),
    signal:  AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    throw new Error(`HubSpot token refresh failed: ${err.message ?? err.error_description ?? `HTTP ${res.status}`}`);
  }
  const data = await res.json() as any;
  return {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    expiresAt:    new Date(Date.now() + (data.expires_in ?? 1800) * 1000),
  };
}

// ── Config shape (stored in tenant_integrations.config) ───────────────────────
export interface HubSpotConfig {
  _enc_access_token?:  string;  // AES-256-GCM encrypted
  _enc_refresh_token?: string;  // AES-256-GCM encrypted
  expires_at?:         string;  // ISO8601 — access token expiry
  portal_id?:          number;  // HubSpot hub_id / portal ID
  portal_domain?:      string;  // e.g. "12345.hs-sites.com" or custom domain
  user_email?:         string;  // HubSpot user who authorized
  user_id?:            string;  // HubSpot user_id
  scopes?:             string[];
  time_zone?:          string;
  currency?:           string;
  data_hosting?:       string;
  sync_mode?:          "read_only" | "read_write";
}

// ── Token helpers ─────────────────────────────────────────────────────────────
export function encryptTokensIntoConfig(existing: HubSpotConfig, tokens: HubSpotTokens): HubSpotConfig {
  return {
    ...existing,
    _enc_access_token:  encryptTenantSecret(tokens.accessToken),
    _enc_refresh_token: encryptTenantSecret(tokens.refreshToken),
    expires_at:         tokens.expiresAt.toISOString(),
  };
}

export function getAccessToken(cfg: HubSpotConfig): string {
  if (!cfg._enc_access_token) throw new Error("HubSpot access token not found — please reconnect.");
  return decryptTenantSecret(cfg._enc_access_token);
}

export function getRefreshTokenValue(cfg: HubSpotConfig): string {
  if (!cfg._enc_refresh_token) throw new Error("HubSpot refresh token not found — please reconnect.");
  return decryptTenantSecret(cfg._enc_refresh_token);
}

export function isTokenExpiringSoon(cfg: HubSpotConfig): boolean {
  if (!cfg.expires_at) return true;
  return new Date(cfg.expires_at).getTime() - Date.now() < 5 * 60 * 1000;
}

// ── Account information ───────────────────────────────────────────────────────
export interface HubSpotTokenInfo {
  portalId:     number;
  portalDomain: string;
  userEmail:    string;
  userId:       string;
  scopes:       string[];
}

/** Lightweight call — no Authorization header needed, token is in URL path */
export async function fetchTokenInfo(accessToken: string): Promise<HubSpotTokenInfo> {
  const res = await fetch(
    `https://api.hubapi.com/oauth/v1/access-tokens/${encodeURIComponent(accessToken)}`,
    { signal: AbortSignal.timeout(12_000) },
  );
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error("HubSpot token is invalid or revoked — please reconnect.");
    }
    throw new Error(`HubSpot API error ${res.status}`);
  }
  const data = await res.json() as any;
  return {
    portalId:     data.hub_id ?? 0,
    portalDomain: data.hub_domain ?? "",
    userEmail:    data.user ?? "",
    userId:       String(data.user_id ?? ""),
    scopes:       data.scopes ?? [],
  };
}

export interface HubSpotAccountDetails {
  timeZone?:           string;
  currency?:           string;
  dataHostingLocation?: string;
  uiDomain?:           string;
}

export async function fetchAccountDetails(accessToken: string): Promise<HubSpotAccountDetails> {
  const res = await fetch("https://api.hubapi.com/account-info/v3/details", {
    headers: { Authorization: `Bearer ${accessToken}`, "User-Agent": "WhatsDash/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return {};
  const data = await res.json() as any;
  return {
    timeZone:            data.timeZone ?? undefined,
    currency:            data.companyCurrency ?? undefined,
    dataHostingLocation: data.dataHostingLocation ?? undefined,
    uiDomain:            data.uiDomain ?? undefined,
  };
}
