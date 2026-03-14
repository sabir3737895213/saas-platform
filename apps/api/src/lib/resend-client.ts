import { Resend } from "resend";
import { storage } from "@whatsdash/database";
import { decryptSecret } from "./secrets-crypto.js";

export async function getResendApiKey(): Promise<string> {
  try {
    const row = await storage.getProviderSecret("resend", "apiKey");
    if (row) return decryptSecret(row.encryptedValue);
  } catch {
  }
  const env = process.env.RESEND_API_KEY;
  if (env) return env;
  throw new Error("Resend API key not configured. Add it in Admin → Platform Settings.");
}

export async function getResendFromEmail(dbOverride?: string | null): Promise<string> {
  if (dbOverride) return dbOverride;
  const env = process.env.RESEND_FROM_EMAIL;
  if (env) return env;
  throw new Error("Resend from-email not configured. Set it in Admin → Platform Settings → Email Configuration.");
}

export async function createResendClient(): Promise<Resend> {
  const key = await getResendApiKey();
  return new Resend(key);
}
