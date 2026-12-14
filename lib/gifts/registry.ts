import "next/dist/compiled/server-only";
import { signature, secret } from "./security";
import type { GiftRecord, GiftStore } from "./model";

async function registryCall(payload: object) {
  const url = process.env.GIFTS_REGISTRY_URL;
  if (!url || !/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url)) throw new Error("Gift registry is not configured.");
  const timestamp = Date.now();
  const message = JSON.stringify(payload);
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timestamp, message, signature: signature(secret("GIFTS_REGISTRY_SECRET"), `${timestamp}.${message}`) }),
    cache: "no-store", signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok || data.error) throw new Error("Gift registry request failed.");
  return data;
}
export const giftStore: GiftStore = {
  async get(field, value) { return (await registryCall({ action: "get", field, value })).record as GiftRecord | null; },
  async save(record, expectedVersion) { return !!(await registryCall({ action: "save", record, expectedVersion })).saved; },
};
