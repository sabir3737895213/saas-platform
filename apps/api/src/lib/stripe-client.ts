import Stripe from "stripe";
import { storage } from "@whatsdash/database";
import { decryptSecret } from "./secrets-crypto";

async function resolveSecret(secretKey: string): Promise<string | undefined> {
  try {
    const row = await storage.getProviderSecret("stripe", secretKey);
    if (row) return decryptSecret(row.encryptedValue);
  } catch {
  }
  return undefined;
}

export async function getStripeSecretKey(): Promise<string> {
  const db = await resolveSecret("secretKey");
  if (db) return db;
  const env = process.env.STRIPE_SECRET_KEY;
  if (env) return env;
  throw new Error("Stripe secret key not configured. Add it in Admin → Platform Settings → Stripe.");
}

export async function getStripeWebhookSecret(): Promise<string> {
  const db = await resolveSecret("webhookSecret");
  if (db) return db;
  const env = process.env.STRIPE_WEBHOOK_SECRET;
  if (env) return env;
  throw new Error("Stripe webhook secret not configured. Add it in Admin → Platform Settings → Stripe.");
}

export async function createStripeClient(): Promise<Stripe> {
  const key = await getStripeSecretKey();
  return new Stripe(key, { apiVersion: "2025-01-27.acacia" });
}

export function getPriceId(plan: "PRO" | "BUSINESS"): string {
  const key = plan === "PRO" ? process.env.STRIPE_PRICE_ID_PRO : process.env.STRIPE_PRICE_ID_BUSINESS;
  if (!key) throw new Error(`Stripe Price ID for plan "${plan}" is not configured. Set STRIPE_PRICE_ID_${plan} in environment variables.`);
  return key;
}

export async function isStripeConfigured(): Promise<boolean> {
  try {
    await getStripeSecretKey();
    return true;
  } catch {
    return false;
  }
}
