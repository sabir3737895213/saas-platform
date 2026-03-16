import { createCipheriv, createDecipheriv, randomBytes, createHash } from "crypto";

function getTenantEncKey(): Buffer {
  const raw = process.env.SECRETS_ENCRYPTION_KEY ?? process.env.SESSION_SECRET;
  if (!raw) throw new Error("No encryption key available for tenant secrets");
  return createHash("sha256").update("tenant_email_cfg:" + raw).digest();
}

export function encryptTenantSecret(plaintext: string): string {
  const key = getTenantEncKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptTenantSecret(stored: string): string {
  const key = getTenantEncKey();
  const parts = stored.split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted tenant secret format");
  const iv = Buffer.from(parts[0], "hex");
  const authTag = Buffer.from(parts[1], "hex");
  const data = Buffer.from(parts[2], "hex");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
