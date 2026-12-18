import { createServer } from "node:http";
import { jwtVerify } from "jose";
import { readDashboardAsset } from "../../server/dashboard-assets.js";
import { allHostedUsers, hostedAccountKey, displayName, hostedSubject as liveSubject } from "../../server/hosted-session.js";
import { forwardLiveRequest, isLiveRoute, replyJson } from "./live-proxy.js";
import registration from "./registration.json" with { type: "json" };

const { id, runtime, access } = registration.agentic_apps.packages[0].manifest;
const { mountPath } = runtime;
const [readScope, liveScope] = access.tokenScopes;
const issuer = process.env.AGENTIC_APP_TOKEN_ISSUER?.trim() || "caipe-agentic-apps";
const key = Buffer.from(process.env.AGENTIC_APP_TOKEN_SECRET?.trim() || "");
if (key.length < 32) throw new Error("AGENTIC_APP_TOKEN_SECRET must contain at least 32 bytes.");

const port = Number(process.env.PORT || 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT.");
const adminEmail = process.env.GIFT_HOSTED_ADMIN_EMAIL?.trim().toLowerCase();
const workerToken = process.env.GIFT_HOSTED_LIVE_TOKEN?.trim();
const workerOrigin = process.env.GIFT_HOSTED_LIVE_WORKER && new URL(process.env.GIFT_HOSTED_LIVE_WORKER);
const browserOrigin = process.env.GIFT_HOSTED_BROWSER_ORIGIN;
const liveEnabled = Boolean(liveSubject && /^[a-f0-9]{64}$/.test(workerToken ?? "") &&
  workerOrigin?.protocol === "http:" && !workerOrigin.username && !workerOrigin.password &&
  workerOrigin.pathname === "/" && !workerOrigin.search && !workerOrigin.hash && browserOrigin);

function send(response, status, headers = {}) {
  response.writeHead(status, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers });
}

const server = createServer(async (request, response) => {
  const urlPath = request.url.split("?")[0];
  const path = urlPath === mountPath ? "/" : urlPath.startsWith(`${mountPath}/`) ? urlPath.slice(mountPath.length) : urlPath;
  const liveRoute = isLiveRoute(request.method, path);
  if (request.method !== "GET" && request.method !== "HEAD" && !(liveRoute && liveEnabled)) {
    send(response, 405, { Allow: "GET, HEAD" });
    return response.end();
  }
  if (path === "/healthz") {
    send(response, 200, { "Content-Type": "text/plain; charset=utf-8" });
    return response.end(request.method === "HEAD" ? undefined : "ok\n");
  }

  const token = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  let identity;
  try {
    if (!token) throw new Error("Missing token.");
    ({ payload: identity } = await jwtVerify(token, key, {
      algorithms: ["HS256"], issuer, audience: `agentic-app:${id}`, requiredClaims: ["exp", "sub"],
    }));
    if (identity.app_id !== id || typeof identity.sub !== "string" || !identity.sub.trim()) throw new Error("Invalid identity.");
  } catch {
    send(response, 401, { "WWW-Authenticate": "Bearer" });
    return response.end();
  }
  const requiredScope = request.method === "POST" ? liveScope : readScope;
  if (!Array.isArray(identity.scp) || !identity.scp.includes(requiredScope)) {
    send(response, 403);
    return response.end();
  }

  if (liveRoute) {
    // Only a verified app token can grant this capability. Never forward browser identity headers.
    const admin = liveEnabled && identity.sub === liveSubject && typeof identity.email === "string" &&
      /^[^\s@,;]+@[^\s@,;]+$/.test(adminEmail ?? "") && identity.email.trim().toLowerCase() === adminEmail;
    if (path === "/api/admin/leaderboard" && !admin) return replyJson(response, 403, { error: "Access denied." });
    const canSearch = liveEnabled && (allHostedUsers || identity.sub === liveSubject);
    if (path === "/api/config" && !canSearch) return replyJson(response, 200, { live: false });
    if (!canSearch) return replyJson(response, liveEnabled ? 403 : 404, { error: "Live search is unavailable for this account." });
    if (request.method === "POST" && (request.headers.origin !== browserOrigin || request.headers["sec-fetch-site"] === "cross-site")) {
      return replyJson(response, 403, { error: "Open Gift Search on the host to start a live run." });
    }
    const name = path === "/api/search" && adminEmail ? displayName(identity.name) : "";
    return forwardLiveRequest(request, response, workerOrigin, {
      token: workerToken, path, hostedAccount: hostedAccountKey(identity.sub), admin,
      encodedName: name && Buffer.from(name).toString("base64url"),
    });
  }

  try {
    const asset = await readDashboardAsset(path, mountPath);
    if (!asset) {
      send(response, 404);
      return response.end();
    }
    send(response, 200, {
      "Content-Type": asset.type,
      "Content-Length": asset.content.length,
      "Content-Security-Policy": "base-uri 'self'; frame-ancestors 'self'",
    });
    return response.end(request.method === "HEAD" ? undefined : asset.content);
  } catch {
    send(response, 500);
    return response.end();
  }
});

server.listen(port, "0.0.0.0", () => console.log(`Gift Search hosted runtime listening on port ${port}`));
