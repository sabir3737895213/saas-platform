import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

// No platform-level app credentials needed.
// Each tenant provides their own Personal Access Token.
export function isInfomaniakConfigured(): boolean {
  return true;
}

// ── Config shape ──────────────────────────────────────────────────────────────
export interface InfomaniakConfig {
  _enc_api_token?: string;
  account_id?: number;
  account_name?: string;
  account_email?: string;
  login?: string;
  language?: string;
  scope?: "profile" | "mail" | "full";
}

// ── Credential helpers ────────────────────────────────────────────────────────
export function encryptToken(existing: InfomaniakConfig, token: string): InfomaniakConfig {
  return { ...existing, _enc_api_token: encryptTenantSecret(token) };
}

export function getToken(config: InfomaniakConfig): string {
  if (!config._enc_api_token) {
    throw new Error("Infomaniak API token not found — please reconnect.");
  }
  return decryptTenantSecret(config._enc_api_token);
}

// ── Account info ──────────────────────────────────────────────────────────────
export interface InfomaniakProfile {
  accountId: number;
  accountName: string;
  email: string;
  login: string;
  language: string;
}

export async function fetchProfile(token: string): Promise<InfomaniakProfile> {
  const response = await fetch("https://api.infomaniak.com/1/profile", {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type":  "application/json",
      "User-Agent":    "WhatsDash/1.0",
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as any;
    if (response.status === 401 || response.status === 403) {
      throw new Error("Invalid or expired Infomaniak API token — check your Personal Access Token.");
    }
    throw new Error(
      `Infomaniak API error ${response.status}: ${body?.error?.description ?? body?.error ?? "Unknown error"}`,
    );
  }

  const json = await response.json() as any;
  const d = json?.data ?? {};

  return {
    accountId:   d.id ?? 0,
    accountName: d.display_name ?? d.login ?? "Infomaniak account",
    email:       d.email ?? "",
    login:       d.login ?? "",
    language:    d.language ?? "en",
  };
}
