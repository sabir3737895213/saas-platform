import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

// No platform-level credentials needed.
// Each tenant provides their own WordPress site credentials.
export function isWordPressConfigured(): boolean {
  return true;
}

// ── Config shape ──────────────────────────────────────────────────────────────
export interface WordPressConfig {
  _enc_app_password?:  string;   // AES-256-GCM encrypted Application Password
  site_url?:           string;   // Plain — not sensitive
  username?:           string;   // Plain — WP username (not the main password)
  site_name?:          string;
  site_description?:   string;
  wp_version?:         string;
  user_id?:            number;
  user_display_name?:  string;
  user_email?:         string;
  user_roles?:         string[];
  content_mode?:       "read_only" | "post_sync";
}

// ── Credential helpers ────────────────────────────────────────────────────────
export function encryptAppPassword(existing: WordPressConfig, appPassword: string): WordPressConfig {
  return { ...existing, _enc_app_password: encryptTenantSecret(appPassword) };
}

export function getAppPassword(config: WordPressConfig): string {
  if (!config._enc_app_password) {
    throw new Error("WordPress Application Password not found — please reconnect.");
  }
  return decryptTenantSecret(config._enc_app_password);
}

// ── Normalise site URL (strip trailing slash) ─────────────────────────────────
export function normaliseSiteUrl(raw: string): string {
  try {
    const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    return u.origin + u.pathname.replace(/\/$/, "");
  } catch {
    return raw.replace(/\/$/, "");
  }
}

// ── Basic Auth header ─────────────────────────────────────────────────────────
function basicAuth(username: string, appPassword: string): string {
  // App passwords may contain spaces — that's fine in the Basic auth value
  return "Basic " + Buffer.from(`${username}:${appPassword}`).toString("base64");
}

// ── REST API types ────────────────────────────────────────────────────────────
export interface WordPressSiteInfo {
  name:        string;
  description: string;
  wpVersion:   string;
  url:         string;
  namespaces:  string[];
}

export interface WordPressUserInfo {
  id:          number;
  displayName: string;
  email:       string;
  roles:       string[];
}

// ── Fetch site metadata (no auth needed) ─────────────────────────────────────
export async function fetchSiteInfo(siteUrl: string): Promise<WordPressSiteInfo> {
  const url = `${siteUrl}/wp-json`;
  const res = await fetch(url, {
    headers: { "User-Agent": "WhatsDash/1.0", "Accept": "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error("WordPress REST API not found — make sure the site URL is correct and REST API is enabled.");
    }
    throw new Error(`WordPress site unreachable (HTTP ${res.status}) — check the site URL.`);
  }
  const data = await res.json() as any;
  return {
    name:        data.name ?? "",
    description: data.description ?? "",
    wpVersion:   data.generator?.replace("WordPress ", "") ?? (data.wp_version ?? ""),
    url:         data.url ?? siteUrl,
    namespaces:  data.namespaces ?? [],
  };
}

// ── Fetch authenticated user (verifies Application Password) ─────────────────
export async function fetchCurrentUser(siteUrl: string, username: string, appPassword: string): Promise<WordPressUserInfo> {
  const url = `${siteUrl}/wp-json/wp/v2/users/me`;
  const res = await fetch(url, {
    headers: {
      Authorization: basicAuth(username, appPassword),
      "User-Agent":  "WhatsDash/1.0",
      "Accept":      "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error("Invalid WordPress credentials — check your username and Application Password.");
    }
    if (res.status === 404) {
      throw new Error("WordPress REST API users endpoint not found — make sure REST API is enabled and you have the correct permissions.");
    }
    const body = await res.json().catch(() => ({})) as any;
    throw new Error(`WordPress API error ${res.status}: ${body?.message ?? "Unknown error"}`);
  }
  const data = await res.json() as any;
  return {
    id:          data.id ?? 0,
    displayName: data.name ?? username,
    email:       data.email ?? "",
    roles:       data.roles ?? [],
  };
}
