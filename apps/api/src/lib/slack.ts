import { createHmac } from "crypto";
import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

export function isSlackConfigured(): boolean {
  return !!(process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET);
}

function sConfig() {
  return {
    clientId: process.env.SLACK_CLIENT_ID!,
    clientSecret: process.env.SLACK_CLIENT_SECRET!,
  };
}

// Minimal scopes: list channels/groups, read workspace info
const SLACK_SCOPES = "channels:read,groups:read,team:read";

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
  const { clientId } = sConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    scope: SLACK_SCOPES,
    redirect_uri: redirectUri,
    state: buildOAuthState(tenantId),
  });
  return `https://slack.com/oauth/v2/authorize?${params}`;
}

// ── Token exchange ────────────────────────────────────────────────────────────
export interface SlackInstall {
  botToken: string;
  teamId: string;
  teamName: string;
  botUserId: string;
  appId: string;
}

export async function exchangeCode(code: string, redirectUri: string): Promise<SlackInstall> {
  const { clientId, clientSecret } = sConfig();
  const res = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }),
  });
  if (!res.ok) throw new Error(`Slack token exchange HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (!data.ok) throw new Error(`Slack OAuth failed: ${data.error ?? "unknown"}`);
  return {
    botToken:   data.access_token,
    teamId:     data.team?.id ?? "",
    teamName:   data.team?.name ?? "",
    botUserId:  data.bot_user_id ?? "",
    appId:      data.app_id ?? "",
  };
}

// ── Config type ───────────────────────────────────────────────────────────────
export interface SlackConfig {
  team_id?: string;
  team_name?: string;
  bot_user_id?: string;
  app_id?: string;
  selected_channel_id?: string;
  selected_channel_name?: string;
  notification_mode?: "alerts" | "all" | "off";
  _enc_bot_token?: string;
}

// ── Encrypt install into config ───────────────────────────────────────────────
export function encryptInstallIntoConfig(
  existing: SlackConfig,
  install: SlackInstall,
): SlackConfig {
  return {
    ...existing,
    team_id:      install.teamId,
    team_name:    install.teamName,
    bot_user_id:  install.botUserId,
    app_id:       install.appId,
    _enc_bot_token: encryptTenantSecret(install.botToken),
  };
}

// ── Get decrypted bot token ───────────────────────────────────────────────────
export function getBotToken(config: SlackConfig): string {
  if (!config._enc_bot_token) throw new Error("No Slack token stored — connect required");
  return decryptTenantSecret(config._enc_bot_token);
}

// ── Auth test (verify token is still valid) ───────────────────────────────────
export async function authTest(botToken: string): Promise<{
  ok: boolean;
  teamId: string;
  teamName: string;
  botUserId: string;
}> {
  const res = await fetch("https://slack.com/api/auth.test", {
    headers: { Authorization: `Bearer ${botToken}` },
  });
  if (!res.ok) throw new Error(`Slack auth.test HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (!data.ok) throw new Error(`Slack auth.test failed: ${data.error ?? "unknown"}`);
  return {
    ok:        true,
    teamId:    data.team_id ?? "",
    teamName:  data.team ?? "",
    botUserId: data.user_id ?? "",
  };
}

// ── List channels ─────────────────────────────────────────────────────────────
export interface SlackChannel {
  id: string;
  name: string;
  isPrivate: boolean;
  memberCount: number;
}

export async function listChannels(botToken: string): Promise<SlackChannel[]> {
  const res = await fetch(
    "https://slack.com/api/conversations.list?types=public_channel,private_channel&exclude_archived=true&limit=200",
    { headers: { Authorization: `Bearer ${botToken}` } },
  );
  if (!res.ok) throw new Error(`Slack conversations.list HTTP error: ${res.status}`);
  const data: any = await res.json();
  if (!data.ok) throw new Error(`Slack conversations.list failed: ${data.error ?? "unknown"}`);
  return (data.channels ?? []).map((c: any) => ({
    id:          c.id,
    name:        c.name,
    isPrivate:   !!c.is_private,
    memberCount: c.num_members ?? 0,
  }));
}
