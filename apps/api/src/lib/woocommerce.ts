import { encryptTenantSecret, decryptTenantSecret } from "./tenant-secrets.js";

// WooCommerce uses per-site Consumer Keys — no platform app credentials needed.
export function isWooCommerceConfigured(): boolean {
  return true;
}

// ── Site URL helpers ──────────────────────────────────────────────────────────
export function normalizeSiteUrl(url: string): string {
  let u = url.trim().replace(/\/+$/, "");
  if (!u.startsWith("http://") && !u.startsWith("https://")) {
    u = "https://" + u;
  }
  return u;
}

export function isValidSiteUrl(url: string): boolean {
  try {
    const u = new URL(normalizeSiteUrl(url));
    return u.hostname.includes(".");
  } catch {
    return false;
  }
}

// ── Config shape ──────────────────────────────────────────────────────────────
export interface WooCommerceConfig {
  site_url?: string;
  site_name?: string;
  wc_version?: string;
  wp_version?: string;
  currency?: string;
  currency_symbol?: string;
  country?: string;
  _enc_consumer_key?: string;
  _enc_consumer_secret?: string;
  sync_scope?: "products" | "orders" | "full";
}

// ── Credential helpers ────────────────────────────────────────────────────────
export function encryptCredentials(
  existing: WooCommerceConfig,
  siteUrl: string,
  consumerKey: string,
  consumerSecret: string,
): WooCommerceConfig {
  return {
    ...existing,
    site_url: normalizeSiteUrl(siteUrl),
    _enc_consumer_key: encryptTenantSecret(consumerKey),
    _enc_consumer_secret: encryptTenantSecret(consumerSecret),
  };
}

export function getCredentials(config: WooCommerceConfig): { consumerKey: string; consumerSecret: string } {
  if (!config._enc_consumer_key || !config._enc_consumer_secret) {
    throw new Error("WooCommerce credentials not found — please reconnect.");
  }
  return {
    consumerKey: decryptTenantSecret(config._enc_consumer_key),
    consumerSecret: decryptTenantSecret(config._enc_consumer_secret),
  };
}

// ── Store info ────────────────────────────────────────────────────────────────
export interface WooStoreInfo {
  siteName: string;
  siteUrl: string;
  wcVersion: string;
  wpVersion: string;
  currency: string;
  currencySymbol: string;
  country: string;
}

export async function fetchStoreInfo(
  siteUrl: string,
  consumerKey: string,
  consumerSecret: string,
): Promise<WooStoreInfo> {
  const url = `${siteUrl}/wp-json/wc/v3/system_status`;
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");

  const response = await fetch(url, {
    headers: {
      Authorization: `Basic ${auth}`,
      "User-Agent": "WhatsDash/1.0",
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    if (response.status === 401) {
      throw new Error("Invalid credentials — check your Consumer Key and Consumer Secret.");
    }
    if (response.status === 403) {
      throw new Error("Access denied — ensure the API key has at least Read permission.");
    }
    if (response.status === 404) {
      throw new Error(
        "WooCommerce REST API not found at this URL. Is WooCommerce installed and is the REST API enabled?",
      );
    }
    throw new Error(`WooCommerce API error ${response.status}: ${text.slice(0, 200)}`);
  }

  const data = await response.json();
  const env = data.environment ?? {};
  const settings = data.settings ?? {};

  let siteName = siteUrl;
  try {
    siteName = new URL(env.site_url ?? siteUrl).hostname;
  } catch {
    // keep siteUrl as fallback
  }

  return {
    siteName,
    siteUrl: env.site_url ?? siteUrl,
    wcVersion: env.version ?? "unknown",
    wpVersion: env.wp_version ?? "unknown",
    currency: settings.currency ?? "USD",
    currencySymbol: settings.currency_symbol ?? "$",
    country: (settings.country ?? "").split(":")[0], // "US:NY" → "US"
  };
}
