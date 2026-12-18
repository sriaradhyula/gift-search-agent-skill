import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { accountNamespace, hostedAccountPattern, displayName, hostedStorageKey } from "./hosted-session.js";

const historyRoot = resolve(process.env.GIFT_HISTORY_DIR?.trim() || join(homedir(), ".local", "state", "gift-search", "runs"));
const runIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

function historyDirectory(account) {
  return account ? join(historyRoot, accountNamespace, account) : historyRoot;
}

async function readDirectory(directory) {
  return readdir(directory).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
}

function runFile(file) {
  return file.endsWith(".json") && runIdPattern.test(file.slice(0, -5));
}

function checkpointFile(file) {
  const parts = /^\.([a-f0-9-]+)\.([a-f0-9-]+)\.tmp$/.exec(file);
  return parts && runIdPattern.test(parts[1]) && runIdPattern.test(parts[2]);
}

export async function prepareHostedHistory() {
  const historyDir = historyDirectory(hostedStorageKey);
  await mkdir(historyDir, { recursive: true, mode: 0o700 });
  // The old volume had one paired account. Claim its unscoped history exactly once.
  const claim = join(historyRoot, `.${accountNamespace}-history-owner`);
  try {
    await writeFile(claim, hostedStorageKey, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  if (await readFile(claim, "utf8") !== hostedStorageKey) return;
  for (const file of await readDirectory(historyRoot)) {
    if (runFile(file)) await rename(join(historyRoot, file), join(historyDir, file));
    if (checkpointFile(file)) await rm(join(historyRoot, file), { force: true });
  }
}

const nameFile = ".display-name";

// Keep names out of saved reports, research prompts and downloadable run data.
export async function saveDisplayName(account, value, { onlyIfMissing = false } = {}) {
  const name = displayName(value);
  if (!name || !hostedAccountPattern.test(account ?? "")) return false;
  const dir = historyDirectory(account);
  const file = join(dir, nameFile);
  if (onlyIfMissing) {
    // A directory backfill must never overwrite a newer signed-in user's name.
    try {
      await writeFile(file, name, { flag: "wx", mode: 0o600 });
      return true;
    } catch (error) {
      if (error.code === "EEXIST" || error.code === "ENOENT") return false;
      throw error;
    }
  }
  const tmp = join(dir, nameFile + "." + randomUUID());
  try {
    await writeFile(tmp, name, { flag: "wx", mode: 0o600 });
    await rename(tmp, file);
    return true;
  } finally {
    await rm(tmp, { force: true });
  }
}

async function readDisplayName(account) {
  try {
    const value = await readFile(join(historyDirectory(account), nameFile), {
      encoding: "utf8", flag: constants.O_RDONLY | constants.O_NOFOLLOW,
    });
    return displayName(value);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ELOOP") return "";
    throw error;
  }
}

export async function wipeRuns(account) {
  const historyDir = historyDirectory(account);
  for (const file of await readDirectory(historyDir)) {
    if (runFile(file) || checkpointFile(file) || (account && (file === nameFile || file.startsWith(nameFile + ".")))) {
      await rm(join(historyDir, file), { force: true });
    }
  }
}

export function newRun(brief, harness, report) {
  const createdAt = new Date().toISOString();
  return {
    id: randomUUID(), version: 1, harness, brief, report, createdAt, updatedAt: createdAt,
    status: "running", completedTurns: 0, checkpoint: null, committedEvents: 0, events: [],
  };
}

export async function saveRun(record, account) {
  const historyDir = historyDirectory(account);
  await mkdir(historyDir, { recursive: true, mode: 0o700 });
  const temporary = join(historyDir, `.${record.id}.${randomUUID()}.tmp`);
  const file = join(historyDir, `${record.id}.json`);
  record.updatedAt = new Date().toISOString();
  try {
    await writeFile(temporary, JSON.stringify(record) + "\n", { mode: 0o600, flag: "wx" });
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

export async function loadRun(id, account) {
  if (typeof id !== "string" || !runIdPattern.test(id)) return null;
  try {
    const record = JSON.parse(await readFile(join(historyDirectory(account), `${id}.json`), "utf8"));
    if (record?.version === 1 && record.id === id && record.brief && Array.isArray(record.report?.gifts)
        && Array.isArray(record.events) && Number.isInteger(record.committedEvents)) return record;
    return null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export function runSummary(record, activeRunId) {
  const { id, harness, brief, status, completedTurns, createdAt, updatedAt } = record;
  return {
    id, harness, recipient: brief.recipient, occasion: brief.occasion, interests: brief.interests,
    status: status === "running" && id !== activeRunId ? "interrupted" : status,
    completedTurns, createdAt, updatedAt, gifts: record.report.gifts.length,
  };
}

// Construct a closed set of counters. Never spread a run, an event or its details into a row.
function countRun(row, run) {
  row.searches++;
  row.gifts += run.report.gifts.length;
  if (run.status === "failed") row.failed++;
  if (run.status === "stopped") row.stopped++;
  if (run.status === "complete" && !run.report.gifts.length) row.empty++;
  for (const event of run.events) {
    if (event.kind === "scout-failure") row.scoutFailures++;
    if (event.kind === "review-skipped" && event.status === "Unavailable") row.reviewFailures++;
    if (event.kind !== "claude-tool" || event.status !== "failed") continue;
    if (event.tool === "AgentCore Web Search") row.webFailures++;
    if (event.tool === "Retailer page") row.retailerFailures++;
  }
}

export async function hostedLeaderboard() {
  const rows = [];
  const root = join(historyRoot, accountNamespace);
  for (const dir of await readdir(root, { withFileTypes: true })) {
    if (!dir.isDirectory() || !hostedAccountPattern.test(dir.name)) continue;
    const counts = {
      searches: 0, gifts: 0, failed: 0, stopped: 0, empty: 0,
      scoutFailures: 0, webFailures: 0, retailerFailures: 0, reviewFailures: 0,
    };
    for (const file of await readdir(join(root, dir.name), { withFileTypes: true })) {
      if (!file.isFile() || !runFile(file.name)) continue;
      const run = await loadRun(file.name.slice(0, -5), dir.name);
      if (!run) continue; // A wipe may remove a run between enumeration and reading.
      countRun(counts, run);
    }
    if (counts.searches) rows.push({ name: await readDisplayName(dir.name) || "Unknown user", ...counts });
  }
  rows.sort((a, b) => b.searches - a.searches || b.gifts - a.gifts || a.name.localeCompare(b.name));
  return { rows, asOf: new Date().toISOString() };
}

export async function listRuns(activeRunId, account) {
  const files = await readDirectory(historyDirectory(account));
  const records = await Promise.all(files
    .filter(runFile)
    .map((file) => loadRun(file.slice(0, -5), account).catch(() => null)));
  return records.filter(Boolean).map((record) => runSummary(record, activeRunId))
    .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
}
