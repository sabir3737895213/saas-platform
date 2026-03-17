import { createHmac } from "crypto";
import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

const SHEETS_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://www.googleapis.com/auth/drive.metadata.readonly",
  "openid",
  "email",
].join(" ");

export function isGoogleConfigured(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function gConfig() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
  };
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
    return Buffer.from(state, "base64url").toString("utf8").split(":")[0] ?? null;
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
    scope: SHEETS_SCOPES,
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
async function refreshAccessToken(encRefreshToken: string): Promise<{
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
export interface GSheetsConfig {
  account_email?: string;
  selected_spreadsheet_id?: string;
  selected_spreadsheet_name?: string;
  selected_sheet_name?: string;
  usage_mode?: "read" | "export" | "import";
  token_expiry_at?: string;
  _enc_access_token?: string;
  _enc_refresh_token?: string;
}

// ── Encrypt tokens into config ────────────────────────────────────────────────
export function encryptTokensIntoConfig(
  existing: GSheetsConfig,
  tokens: { accessToken: string; refreshToken: string; expiresAt: Date; email: string },
): GSheetsConfig {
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

// ── Get valid access token (auto-refresh if needed) ───────────────────────────
export async function getValidAccessToken(config: GSheetsConfig): Promise<string> {
  const { _enc_access_token, _enc_refresh_token, token_expiry_at } = config;
  if (!_enc_access_token || !_enc_refresh_token) throw new Error("No tokens stored — connect required");
  const expiry = token_expiry_at ? new Date(token_expiry_at) : new Date(0);
  if (expiry.getTime() - Date.now() < 5 * 60 * 1000) {
    const { accessToken } = await refreshAccessToken(_enc_refresh_token);
    return accessToken;
  }
  return decryptTenantSecret(_enc_access_token);
}

// ── List spreadsheets (Drive API) ─────────────────────────────────────────────
export async function listSpreadsheets(accessToken: string): Promise<Array<{
  id: string;
  name: string;
  modifiedTime: string | null;
}>> {
  const url =
    "https://www.googleapis.com/drive/v3/files?" +
    new URLSearchParams({
      q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
      fields: "files(id,name,modifiedTime)",
      orderBy: "modifiedTime desc",
      pageSize: "50",
    });
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error("Failed to list spreadsheets — check Drive permissions");
  const data: any = await res.json();
  return (data.files ?? []).map((f: any) => ({
    id: f.id,
    name: f.name,
    modifiedTime: f.modifiedTime ?? null,
  }));
}

// ── List sheets/tabs in a spreadsheet ────────────────────────────────────────
export async function listSheets(accessToken: string, spreadsheetId: string): Promise<Array<{
  sheetId: number;
  title: string;
  index: number;
}>> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error("Failed to fetch sheet tabs — check Sheets permissions");
  const data: any = await res.json();
  return (data.sheets ?? []).map((s: any) => ({
    sheetId: s.properties?.sheetId ?? 0,
    title: s.properties?.title ?? "Sheet1",
    index: s.properties?.index ?? 0,
  }));
}

// ── Connection check (verify token + selected spreadsheet reachable) ──────────
export async function checkConnection(accessToken: string, spreadsheetId: string | undefined): Promise<{
  ok: boolean;
  spreadsheetTitle: string | null;
  sheetCount: number;
}> {
  if (!spreadsheetId) {
    const sheets = await listSpreadsheets(accessToken);
    return { ok: true, spreadsheetTitle: null, sheetCount: sheets.length };
  }
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.sheetId`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error("Selected spreadsheet is not accessible — re-check or choose another");
  const data: any = await res.json();
  return {
    ok: true,
    spreadsheetTitle: data.properties?.title ?? null,
    sheetCount: (data.sheets ?? []).length,
  };
}
