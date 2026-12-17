import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { giftThumbnailKey, validBrief } from "../skills/gift-search/scripts/report.mjs";
import { readSerpApiKey } from "../skills/gift-search/scripts/shopping.mjs";
import { chatWithHarness, managedSessionFiles, searchWithHarness, wipeWorkspaces } from "./claude-acp.js";
import { readDashboardAsset } from "./dashboard-assets.js";
import { MAX_RESEARCH_TURNS } from "./gift-team.js";
import { allGridUsers, gridAccountPattern, gridStorageKey } from "./grid-session.js";
import { availableHarnesses, harnessCommand, harnesses } from "./harnesses.js";
import { fetchRetailerThumbnail } from "./retailer-evidence.js";
import { gridLeaderboard, listRuns, loadRun, newRun, prepareGridHistory, runSummary, saveGridName, saveRun, wipeRuns } from "./run-history.js";
import { liveReport, searchGifts } from "./search.js";

const port = Number(process.env.PORT || 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
const demoOnly = process.argv.includes("--demo");
const apiKey = demoOnly ? undefined : process.env.OPENAI_API_KEY?.trim();
const useHarnesses = !demoOnly && process.argv.includes("--claude-acp");
const liveEnabled = useHarnesses || Boolean(apiKey);
const sessionWipe = useHarnesses && Boolean(gridStorageKey);
if (allGridUsers && !sessionWipe) {
  throw new Error("Shared Grid live search requires the managed Claude worker and the legacy Grid account.");
}
if (sessionWipe) {
  if (!managedSessionFiles || !process.env.GIFT_HISTORY_DIR?.trim()) {
    throw new Error("Set dedicated history and session directories for the paired Grid account.");
  }
  await prepareGridHistory();
}
const serpApiKey = liveEnabled ? await readSerpApiKey().catch((error) => {
  console.warn(error.message);
  return null;
}) : null;
const model = process.env.OPENAI_GIFT_MODEL || "gpt-5-mini";
const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
let searching = false;
const activeSessions = new Map();
let activeGridChats = 0;

function supportsHarness(harness) {
  return typeof harness === "string" && Object.hasOwn(harnesses, harness) && (!allGridUsers || harness === "claude");
}

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

async function readJson(request, limit) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) throw new Error("Request is too long.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function parseBrief(body) {
  if (!validBrief(body) || !body.recipient.trim() || !body.region.trim()
      || body.budget === null || body.budget <= 0 || body.budget > 1_000_000) {
    throw new Error("Invalid gift brief.");
  }
  const { recipient, occasion, interests, budget, currency, region, neededBy, exclude, comparePriceBands } = body;
  return { recipient, occasion, interests, budget, currency, region, neededBy, exclude, ...(comparePriceBands && { comparePriceBands }) };
}

function localOrigin(request) {
  return (!request.headers.origin || request.headers.origin === `http://${request.headers.host}`)
    && request.headers["sec-fetch-site"] !== "cross-site";
}

function localJson(request) {
  return localOrigin(request) && request.headers["content-type"]?.split(";")[0] === "application/json";
}

function startStream(response) {
  response.writeHead(200, {
    "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform",
  });
  response.flushHeaders();
  return (event) => {
    if (!response.destroyed) response.write(JSON.stringify(event) + "\n");
  };
}

function logActivity(event) {
  if (sessionWipe || process.env.GIFT_CLAUDE_CONSOLE !== "1") return;
  if (event.kind === "planning-start") console.log(`[Team planner] Creating personas for turn ${event.turn}`);
  if (event.kind === "team-plan") console.log(`[Team planner] Turn ${event.turn} · ${[...event.scouts, event.reviewer].map(({ name }) => name).join(", ")}`);
  if (event.kind === "turn-start") console.log(`[Coordinator] Turn ${event.turn} of ${event.researchTurns}`);
  if (event.kind === "scout-start") console.log(`[${event.role}] Started`);
  if (event.kind === "claude-session") console.log(`[${event.role}] ACP session ready`);
  if (event.kind === "claude-tool") console.log(`[${event.role}] ${event.tool} · ${event.status}`);
  if (event.kind === "scout-handoff") console.log(`[${event.role}] Sent ${event.candidates.length} leads`);
  if (event.kind === "scout-failure") console.log(`[${event.role}] Unavailable`);
  if (event.kind === "review-start") console.log(`[${event.role}] Received ${event.candidates.length} distinct leads`);
  if (event.kind === "review-complete") console.log(`[${event.role}] Review complete`);
}

async function handleSearch(request, response, session) {
  if (request.method !== "POST") return sendJson(response, 405, { error: "Use POST to search." });
  if (!localJson(request)) {
    return sendJson(response, 403, { error: "Open the local dashboard to search." });
  }
  if (!liveEnabled) return sendJson(response, 503, { error: "Start with npm start for Claude Code, or set OPENAI_API_KEY and run npm run start:openai." });
  let body;
  try {
    body = await readJson(request, 8192);
    if (!body || typeof body !== "object") throw new Error("Invalid input");
  } catch {
    if (!response.destroyed) sendJson(response, 400, { error: "Enter a valid brief with a recipient, region, and budget." });
    return;
  }
  if (body.action === "stop") {
    // A resumed search reuses its run ID. Only the owning account and current attempt can stop it.
    const active = session.activeSearch;
    if (!active?.controller || active.id !== body.targetRunId || active.attemptId !== body.attemptId) {
      return sendJson(response, 404, { error: "This search is no longer active." });
    }
    active.controller.abort();
    return sendJson(response, 202, { stopping: true });
  }
  if (searching) return sendJson(response, 409, { error: allGridUsers
    ? "The Grid search worker is busy. Try again in a moment."
    : "Wait for the current research run to finish." });
  const { account } = session;
  const stream = useHarnesses && request.headers.accept === "application/x-ndjson";
  let sendEvent;
  let record;
  let pendingEvents = [];
  const controller = new AbortController();
  searching = true;
  try {
    const { researchTurns = 1, runId, refinement } = body;
    const refining = refinement !== undefined;
    let brief;
    let prior;
    if (useHarnesses && runId !== undefined) {
      prior = await loadRun(runId, account);
      if (!prior) return sendJson(response, 404, { error: "The saved run was not found." });
    }
    let focus = prior?.refinementFocus;
    if (refining) {
      if (!useHarnesses || researchTurns !== 1 || typeof refinement?.focus !== "string"
          || !refinement.focus.trim() || refinement.focus.length > 600) {
        return sendJson(response, 400, { error: "Enter a research focus for one follow-up turn." });
      }
      if (prior && refinement.expectedUpdatedAt !== prior.updatedAt) {
        return sendJson(response, 409, { error: "This run changed. Open Refine search again to review the latest brief." });
      }
      focus = refinement.focus.trim();
    }
    try {
      brief = refining ? parseBrief(refinement.brief) : (prior?.brief ?? parseBrief(body));
    } catch {
      return sendJson(response, 400, { error: "Enter a valid brief with a recipient, region, and budget." });
    }
    const harness = prior?.harness ?? body.harness ?? "claude";
    if (useHarnesses) {
      if (!Number.isInteger(researchTurns) || researchTurns < 1 || researchTurns > MAX_RESEARCH_TURNS) {
        return sendJson(response, 400, { error: `Choose between 1 and ${MAX_RESEARCH_TURNS} research turns.` });
      }
      if (!supportsHarness(harness)) {
        return sendJson(response, 400, { error: "Choose a supported research harness." });
      }
      if (!harnessCommand(harness)) {
        return sendJson(response, 503, { error: `${harnesses[harness].label} is unavailable on this computer.` });
      }
    }
    const signal = controller.signal;
    // Saved research belongs to the session. Only unsaved requests depend on the connection.
    if (!useHarnesses) {
      if (response.destroyed) return;
      response.once("close", () => controller.abort());
    } else {
      record = prior ?? newRun(brief, harness, liveReport(brief, [], []));
      record.status = "running";
      // Keep the completed turns and replace any partial attempt at the next turn.
      record.events = record.events.slice(0, record.committedEvents);
      session.activeSearch = { id: record.id, attemptId: randomUUID(), controller };
      await saveRun(record, account);
      const encoded = request.headers["x-gift-grid-name"];
      if (account && encoded && /^[A-Za-z0-9_-]{1,536}$/.test(encoded)) {
        await saveGridName(account, Buffer.from(encoded, "base64url").toString("utf8"))
          .catch(() => console.warn("Could not save the Grid display name."));
      }
    }
    if (stream && !response.destroyed) sendEvent = startStream(response);
    if (record) sendEvent?.({
      kind: "run-started", id: record.id, attemptId: session.activeSearch.attemptId,
      harness, completedTurns: record.completedTurns,
    });
    const onEvent = (event) => {
      logActivity(event);
      if (record) pendingEvents.push(structuredClone(event));
      sendEvent?.(event);
    };
    const report = record
      ? await searchWithHarness(brief, {
        harness, account, serpApiKey, signal, researchTurns, onEvent, resume: record.checkpoint, focus,
        recheckGifts: refining ? record.report.gifts : undefined,
        checkedOn: !refining && record.report.gifts.length ? record.report.checkedOn : undefined,
        async onCheckpoint(checkpoint, report) {
          record.checkpoint = checkpoint;
          record.completedTurns = checkpoint.completedTurns;
          record.brief = brief;
          if (focus) record.refinementFocus = focus;
          record.report = report;
          record.events.push(...pendingEvents);
          record.committedEvents = record.events.length;
          pendingEvents = [];
          await saveRun(record, account);
        },
      })
      : await searchGifts(brief, { apiKey, serpApiKey, model, signal });
    signal.throwIfAborted();
    if (record) {
      session.activeSearch.controller = null;
      record.report = report;
      record.status = "complete";
      record.events.push(...pendingEvents);
      pendingEvents = [];
      await saveRun(record, account);
    }
    if (response.destroyed) return;
    if (stream) {
      sendEvent({ kind: "report", report, ...(record && { id: record.id }) });
      response.end();
    } else sendJson(response, 200, report);
  } catch (error) {
    if (record) {
      if (session.activeSearch) session.activeSearch.controller = null;
      record.status = controller.signal.aborted ? "stopped" : "failed";
      record.events.push(...pendingEvents);
      await saveRun(record, account).catch(() => console.warn("Could not save the latest research history."));
    }
    if (!response.destroyed) {
      if (useHarnesses) {
        if (stream && response.headersSent) {
          sendEvent(record?.status === "stopped" ? { kind: "stopped" } : { kind: "error", error: error.message });
          response.end();
        } else if (record?.status === "stopped") sendJson(response, 409, { error: "Search stopped." });
        else sendJson(response, 502, { error: error.message });
        return;
      }
      const diagnostic = /^(Search provider (returned HTTP \d+\.|did not finish the response\.|returned no usable research\.))$/.test(error.message)
        ? ` ${error.message}` : "";
      sendJson(response, 502, { error: `Live search could not finish.${diagnostic} Check the API key and model, then try again.` });
    }
  } finally {
    searching = false;
    session.activeSearch = null;
  }
}

async function handleChat(request, response, account) {
  if (!useHarnesses) return sendJson(response, 503, { error: "Start the local harness dashboard with npm start." });
  if (request.method !== "POST") return sendJson(response, 405, { error: "Use POST to chat." });
  if (!localJson(request)) return sendJson(response, 403, { error: "Open the local page to chat." });
  let body;
  try {
    body = await readJson(request, 2 * 1024 * 1024);
    if (!Array.isArray(body?.messages) || body.messages.length > 12 || body.messages.at(-1)?.role !== "user"
        || body.messages.some((message) => !["user", "assistant"].includes(message?.role)
          || typeof message.content !== "string" || !message.content.trim())) {
      throw new Error("Invalid chat messages.");
    }
  } catch (error) {
    const tooLong = error.message === "Request is too long.";
    if (!response.destroyed) sendJson(response, tooLong ? 413 : 400, { error: tooLong ? "This chat request is too large." : "Send a chat message." });
    return;
  }
  const harness = body.harness ?? "claude";
  if (!supportsHarness(harness) || !harnessCommand(harness)) {
    return sendJson(response, 400, { error: "Select an available chat harness." });
  }
  const controller = new AbortController();
  response.once("close", () => controller.abort());
  const send = startStream(response);
  try {
    const messages = body.messages.map(({ role, content }) => ({ role, content }));
    await chatWithHarness({ messages, context: body.context, suggestRefinement: body.suggestRefinement === true }, {
      harness, account,
      signal: controller.signal,
      onEvent(event) {
        logActivity(event);
        send(event);
      },
    });
    send({ kind: "done" });
  } catch (error) {
    send({ kind: "error", error: error.message });
  }
  response.end();
}

async function handleHistory(request, response, id, { account, activeSearch }) {
  const activeRunId = activeSearch?.id;
  if (!useHarnesses) return sendJson(response, 404, { error: "Search history is unavailable." });
  if (request.method !== "GET") return sendJson(response, 405, { error: "Use GET to read search history." });
  if (!localOrigin(request)) return sendJson(response, 403, { error: "Open the local dashboard to read history." });
  try {
    if (!id) return sendJson(response, 200, await listRuns(activeRunId, account));
    const thumbnail = /^([^/]+)\/gifts\/([0-4])\/thumbnail\/([0-9a-f]{8})$/.exec(id);
    if (thumbnail) {
      const [, runId, position, key] = thumbnail;
      const record = await loadRun(runId, account);
      const gift = record?.report.mode === "live" ? record.report.gifts[Number(position)] : null;
      if (typeof gift?.url !== "string" || giftThumbnailKey(gift.url) !== key) return sendJson(response, 404, { error: "No product photo." });
      const controller = new AbortController();
      response.once("close", () => controller.abort());
      const photo = await fetchRetailerThumbnail(gift.url, controller.signal);
      if (response.destroyed) return;
      if (!photo) return sendJson(response, 404, { error: "No product photo." });
      response.writeHead(200, { "Content-Type": photo.type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      return response.end(photo.body);
    }
    const record = await loadRun(id, account);
    if (!record) return sendJson(response, 404, { error: "The saved run was not found." });
    return sendJson(response, 200, {
      ...runSummary(record, activeRunId), report: record.report, events: record.events, committedEvents: record.committedEvents,
      ...(record.status === "running" && id === activeRunId && { attemptId: activeSearch.attemptId }),
      ...(record.refinementFocus && { refinementFocus: record.refinementFocus }),
    });
  } catch {
    return sendJson(response, 500, { error: "Could not read saved search history." });
  }
}

async function handleWipe(request, response, session) {
  if (!sessionWipe) return sendJson(response, 404, { error: "Session wipe is unavailable." });
  if (request.method !== "POST") return sendJson(response, 405, { error: "Use POST to wipe the session." });
  if (!localJson(request)) return sendJson(response, 403, { error: "Open the dashboard to wipe the session." });
  if (session.wiping || session.requests) {
    return sendJson(response, 409, { error: "Wait for active searches and chat replies to finish, then try again." });
  }
  session.wiping = true;
  try {
    await wipeWorkspaces(session.account);
    await wipeRuns(session.account);
    sendJson(response, 200, { wiped: true });
  } catch {
    sendJson(response, 500, { error: "The session could not be fully wiped. Try again." });
  } finally {
    session.wiping = false;
  }
}

async function handleSession(request, response, path, account) {
  const session = activeSessions.get(account) ?? { account, activeSearch: null, wiping: false, requests: 0 };
  activeSessions.set(account, session);
  try {
    if (path === "/api/session/wipe") return await handleWipe(request, response, session);
    if (session.wiping) return sendJson(response, 409, { error: "The session is being wiped. Try again in a moment." });
    const chat = allGridUsers && (path === "/api/chat" || path === "/api/claude/chat");
    if (chat && activeGridChats >= 2) return sendJson(response, 409, { error: "Grid chat is busy. Try again in a moment." });
    if (chat) activeGridChats++;
    session.requests++;
    try {
      if (path === "/api/search") return await handleSearch(request, response, session);
      if (path === "/api/chat" || path === "/api/claude/chat") return await handleChat(request, response, account);
      return await handleHistory(request, response, path.slice("/api/runs/".length), session);
    } finally {
      session.requests--;
      if (chat) activeGridChats--;
    }
  } finally {
    if (!session.requests && !session.wiping) activeSessions.delete(account);
  }
}

const server = createServer(async (request, response) => {
  if (!hosts.has(request.headers.host)) return sendJson(response, 403, { error: "Use the loopback dashboard address." });

  const path = request.url.split("?")[0];
  const account = sessionWipe ? request.headers["x-gift-grid-account"] : null;
  if (sessionWipe && path.startsWith("/api/") && (path !== "/api/config" || account !== undefined)
      && (!gridAccountPattern.test(account ?? "") || (!allGridUsers && account !== gridStorageKey))) {
    return sendJson(response, 403, { error: "Open Gift Search from an authorized Grid account." });
  }
  const admin = sessionWipe && account === gridStorageKey && request.headers["x-gift-grid-admin"] === "1";
  if (path === "/api/admin/leaderboard") {
    if (!admin || request.method !== "GET") return sendJson(response, 403, { error: "Access denied." });
    try {
      return sendJson(response, 200, await gridLeaderboard());
    } catch {
      return sendJson(response, 503, { error: "Usage data is unavailable." });
    }
  }
  const historyRoute = path === "/api/runs" || path.startsWith("/api/runs/");
  const chatRoute = path === "/api/chat" || path === "/api/claude/chat";
  if (path === "/api/search" || path === "/api/session/wipe" || chatRoute || historyRoute) {
    return handleSession(request, response, path, account);
  }
  if (path === "/api/config" && request.method === "GET") {
    return sendJson(response, 200, {
      live: liveEnabled, shopping: liveEnabled && Boolean(serpApiKey), claude: useHarnesses, maxResearchTurns: MAX_RESEARCH_TURNS,
      ...(useHarnesses && { harnesses: availableHarnesses().filter(({ id }) => supportsHarness(id)), defaultHarness: "claude", history: true, refinements: true, retailerThumbnails: true }),
      ...(sessionWipe && { sessionWipe: true }),
      ...(admin && { leaderboard: true }),
    });
  }

  if (!["GET", "HEAD"].includes(request.method)) return sendJson(response, 404, { error: "Page not found." });

  try {
    const asset = await readDashboardAsset(path);
    if (!asset) return sendJson(response, 404, { error: "Page not found." });
    const { type, content } = asset;
    response.writeHead(200, { "Content-Type": type, "Content-Length": content.length });
    response.end(request.method === "HEAD" ? null : content);
  } catch {
    sendJson(response, 500, { error: "Unable to read the requested file." });
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE"
    ? `Port ${port} is already in use. Choose another with ./runme.sh --port <port>.`
    : error.message);
  process.exitCode = 1;
});

server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${port}`;
  console.log(`Gift Search is running at ${url}`);
  if (!process.argv.includes("--open")) return;
  const browser = process.platform === "darwin" ? "open"
    : process.platform === "linux" && process.env.WSL_DISTRO_NAME ? "wslview"
    : process.platform === "linux" && (process.env.DISPLAY || process.env.WAYLAND_DISPLAY) ? "xdg-open" : null;
  if (!browser) return;
  const open = spawn(browser, [url], { stdio: "ignore", detached: true });
  const manual = () => console.log(`Open ${url} in your browser.`);
  open.once("error", manual);
  open.once("exit", (code) => { if (code) manual(); });
  open.unref();
});
