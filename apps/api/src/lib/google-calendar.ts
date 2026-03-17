import { createHmac } from "crypto";
import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

const GCAL_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "openid",
  "email",
].join(" ");

export function isGoogleConfigured(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function gConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID!;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET!;
  return { clientId, clientSecret };
}

// ── State HMAC (CSRF protection) ──────────────────────────────────────────────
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
export function buildOAuthUrl(tenantId: string, redirectUri: string): string {
  const { clientId } = gConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GCAL_SCOPES,
    access_type: "offline",
    prompt: "consent select_account",
    state: buildOAuthState(tenantId),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

// ── Token exchange ────────────────────────────────────────────────────────────
export async function exchangeCode(code: string, redirectUri: string): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  email: string;
}> {
  const { clientId, clientSecret } = gConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    const err: any = await res.json().catch(() => ({}));
    throw new Error(err.error_description ?? err.error ?? `Token exchange failed (${res.status})`);
  }
  const data: any = await res.json();

  const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${data.access_token}` },
  });
  const user: any = userRes.ok ? await userRes.json() : {};

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? "",
    expiresAt: new Date(Date.now() + (data.expires_in ?? 3600) * 1000),
    email: user.email ?? "",
  };
}

// ── Token refresh ─────────────────────────────────────────────────────────────
export async function refreshAccessToken(encRefreshToken: string): Promise<{
  accessToken: string;
  expiresAt: Date;
}> {
  const { clientId, clientSecret } = gConfig();
  const refreshToken = decryptTenantSecret(encRefreshToken);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error("Google token refresh failed — re-connect required");
  const data: any = await res.json();
  return {
    accessToken: data.access_token,
    expiresAt: new Date(Date.now() + (data.expires_in ?? 3600) * 1000),
  };
}

// ── Config type ───────────────────────────────────────────────────────────────
export interface GCalConfig {
  account_email?: string;
  selected_calendar_id?: string;
  selected_calendar_name?: string;
  sync_direction?: "read";
  token_expiry_at?: string;
  upcoming_events_count?: number;
  next_event_summary?: string | null;
  next_event_at?: string | null;
  _enc_access_token?: string;
  _enc_refresh_token?: string;
}

// ── Encrypt tokens into config ────────────────────────────────────────────────
export function encryptTokensIntoConfig(
  existing: GCalConfig,
  tokens: { accessToken: string; refreshToken: string; expiresAt: Date; email: string },
): GCalConfig {
  return {
    ...existing,
    account_email: tokens.email,
    token_expiry_at: tokens.expiresAt.toISOString(),
    _enc_access_token: encryptTenantSecret(tokens.accessToken),
    _enc_refresh_token: tokens.refreshToken
      ? encryptTenantSecret(tokens.refreshToken)
      : existing._enc_refresh_token,
  };
}

// ── Get a valid access token (refresh if needed) ──────────────────────────────
export async function getValidAccessToken(config: GCalConfig): Promise<string> {
  const { _enc_access_token, _enc_refresh_token, token_expiry_at } = config;
  if (!_enc_access_token || !_enc_refresh_token) throw new Error("No tokens stored — connect required");

  const expiry = token_expiry_at ? new Date(token_expiry_at) : new Date(0);
  if (expiry.getTime() - Date.now() < 5 * 60 * 1000) {
    const { accessToken } = await refreshAccessToken(_enc_refresh_token);
    return accessToken;
  }
  return decryptTenantSecret(_enc_access_token);
}

// ── Calendar list ─────────────────────────────────────────────────────────────
export async function listCalendars(accessToken: string): Promise<Array<{
  id: string;
  summary: string;
  primary: boolean;
}>> {
  const res = await fetch(
    "https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) throw new Error("Failed to fetch calendar list");
  const data: any = await res.json();
  return (data.items ?? []).map((c: any) => ({
    id: c.id,
    summary: c.summary ?? c.id,
    primary: !!c.primary,
  }));
}

// ── Upcoming events (AI-ready context) ────────────────────────────────────────
export async function fetchUpcomingEvents(
  accessToken: string,
  calendarId: string,
  maxResults = 5,
): Promise<{ count: number; nextSummary: string | null; nextAt: string | null }> {
  try {
    const url =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?` +
      new URLSearchParams({
        timeMin: new Date().toISOString(),
        maxResults: String(maxResults),
        singleEvents: "true",
        orderBy: "startTime",
      });
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return { count: 0, nextSummary: null, nextAt: null };
    const data: any = await res.json();
    const items: any[] = data.items ?? [];
    return {
      count: items.length,
      nextSummary: items[0]?.summary ?? null,
      nextAt: items[0]?.start?.dateTime ?? items[0]?.start?.date ?? null,
    };
  } catch {
    return { count: 0, nextSummary: null, nextAt: null };
  }
}
