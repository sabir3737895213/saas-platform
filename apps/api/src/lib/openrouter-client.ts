import { storage } from "@whatsdash/database";
import { decryptSecret } from "./secrets-crypto.js";

export async function getOpenRouterKey(): Promise<string> {
  try {
    const row = await storage.getProviderSecret("openrouter", "apiKey");
    if (row) return decryptSecret(row.encryptedValue);
  } catch {
  }
  const env = process.env.OPENROUTER_API_KEY;
  if (env) return env;
  throw new Error("OpenRouter API key not configured. Add it in Admin → Platform Settings.");
}
