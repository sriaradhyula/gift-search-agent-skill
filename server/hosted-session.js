import { createHash } from "node:crypto";

// Existing deployments can retain their account directories and relay headers during upgrades.
export const accountNamespace = process.env.GIFT_HOSTED_NAMESPACE ?? "hosted";
if (!/^[a-z][a-z0-9-]{0,30}$/.test(accountNamespace)) throw new Error("Invalid account namespace.");
export const accountHeader = `x-gift-${accountNamespace}-account`;
export const adminHeader = `x-gift-${accountNamespace}-admin`;
export const hostedSubject = process.env.GIFT_HOSTED_LIVE_SUBJECT?.trim();
export const allHostedUsers = process.env.GIFT_HOSTED_ALLOW_ALL_USERS === "1";
export const hostedAccountPattern = /^[a-f0-9]{64}$/;

export function hostedAccountKey(subject) {
  return createHash("sha256").update(subject).digest("hex");
}

export const hostedStorageKey = hostedSubject ? hostedAccountKey(hostedSubject) : null;

// The identity provider can fall back to an email address when a display name is missing.
export function displayName(value) {
  if (typeof value !== "string" || /[@\p{Cc}\p{Cf}]/u.test(value)) return "";
  return Array.from(value.trim().replace(/\s+/gu, " ")).slice(0, 100).join("");
}
