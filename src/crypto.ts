import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type Cipher = { encrypt(plain: string): string; decrypt(encoded: string): string };

/** AES-256-GCM. Output is base64 of iv (12 bytes) + auth tag (16 bytes) + ciphertext. */
export function createTokenCipher(keyBase64: string): Cipher {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return {
    encrypt(plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
    },
    decrypt(encoded) {
      const raw = Buffer.from(encoded, "base64");
      const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12), { authTagLength: 16 });
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    },
  };
}
