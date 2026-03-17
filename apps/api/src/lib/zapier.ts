import { randomBytes } from "crypto";

// No platform-level app credentials needed.
// Each tenant generates their own unique webhook URL.
export function isZapierConfigured(): boolean {
  return true;
}

// ── Token helpers ─────────────────────────────────────────────────────────────
export function generateWebhookToken(): string {
  return randomBytes(32).toString("hex");
}

export function buildWebhookUrl(token: string, req: { headers: Record<string, string | string[] | undefined>; protocol?: string; hostname?: string }): string {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host  = (req.headers["x-forwarded-host"] as string) ?? req.headers["host"] as string ?? "localhost";
  return `${proto}://${host}/api/zapier/${token}`;
}

// ── Config shape ──────────────────────────────────────────────────────────────
export interface ZapierConfig {
  webhook_token?: string;
  mode?: "receive" | "send" | "both";
  outbound_url?: string;
  last_payload_at?: string;
  zap_count?: number;
}
