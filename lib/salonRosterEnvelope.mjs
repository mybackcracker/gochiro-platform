import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

const prefix = "gcmSal1";
const chunkSize = 900;
const maxChunks = 24;

export function decodeRoster(properties, key, reservationId) {
  const stored = Object.entries(properties ?? {})
    .filter(([name]) => name.startsWith(prefix))
    .sort(([left], [right]) => left.localeCompare(right));
  if (!stored.length) return null;
  if (stored.length > maxChunks || stored.some(([name, value], i) =>
    name !== propertyName(i) || !/^[a-zA-Z0-9_-]+$/.test(value) || value.length > chunkSize
  )) {
    throw new Error("Invalid encrypted roster.");
  }

  const encrypted = Buffer.from(stored.map(([, value]) => value).join(""), "base64url");
  if (encrypted.length <= 28) throw new Error("Invalid encrypted roster.");
  const decipher = createDecipheriv("aes-256-gcm", key, encrypted.subarray(0, 12));
  decipher.setAAD(Buffer.from(reservationId));
  decipher.setAuthTag(encrypted.subarray(12, 28));
  const payload = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
  // Earlier envelopes stored a JSON object directly. Keep them readable.
  return (payload[0] === 0x7b ? payload : gunzipSync(payload, { maxOutputLength: 2_000_000 }))
    .toString("utf8");
}

export function encodeRoster(roster, key, reservationId) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(reservationId));
  const compressed = gzipSync(roster);
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const encoded = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
  if (encoded.length > chunkSize * maxChunks) throw new Error("Salon roster storage limit reached.");

  // Calendar removes a private extended property when its patch value is null.
  return Object.fromEntries(Array.from({ length: maxChunks }, (_, i) => [
    propertyName(i), encoded.slice(i * chunkSize, (i + 1) * chunkSize) || null,
  ]));
}

function propertyName(i) {
  return prefix + String(i).padStart(2, "0");
}
