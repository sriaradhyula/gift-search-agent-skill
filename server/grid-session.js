import { createHash } from "node:crypto";

export const gridSubject = process.env.GIFT_GRID_LIVE_SUBJECT?.trim();
export const allGridUsers = process.env.GIFT_GRID_ALLOW_ALL_USERS === "1";
export const gridAccountPattern = /^[a-f0-9]{64}$/;

export function gridAccountKey(subject) {
  return createHash("sha256").update(subject).digest("hex");
}

export const gridStorageKey = gridSubject ? gridAccountKey(gridSubject) : null;
