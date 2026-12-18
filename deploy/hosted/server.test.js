import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { gzipSync } from "node:zlib";
import { SignJWT } from "jose";
import { createTelemetry } from "../../skills/gift-search/scripts/telemetry.mjs";
import { startSearchTrace, traceStep } from "../../server/search-trace.js";
import { harnessEnvironment } from "../../server/harnesses.js";
import { createDemoRun, demoScenarios } from "../../docs/demos.js";
import { validateReport } from "../../docs/report.js";
import { connectRunLinks, linkedRunId } from "../../docs/run-links.js";
import { examples, runSample } from "../../docs/sample.js";
import { runGiftTeam } from "../../server/gift-team.js";
import { listingKey, productKey, verifiedGifts } from "../../server/search.js";
import { hasListingEvidence, preferIndependentStores } from "../../server/claude-acp.js";
import { collectRetailerEvidence, diverseHits, readablePage, retailerThumbnailUrl, webSearchRequest } from "../../server/retailer-evidence.js";

async function availablePort() {
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const { port } = reservation.address();
  await new Promise((done) => reservation.close(done));
  return port;
}

const accountKey = (subject) => createHash("sha256").update(subject).digest("hex");

test("AgentCore accepts only HTTPS endpoints in the configured region", async () => {
  async function check(endpoint) {
    const child = spawn(process.execPath, ["server/retailer-evidence.js"], {
      env: { ...process.env, GIFT_AGENTCORE_WEB_SEARCH_REGION: "us-east-2", GIFT_AGENTCORE_WEB_SEARCH_ENDPOINT: endpoint },
      stdio: "ignore",
    });
    return (await once(child, "exit"))[0];
  }
  assert.equal(await check("https://bedrock-agentcore.us-east-2.amazonaws.com"), 0);
  assert.equal(await check("https://vpce-example.bedrock-agentcore.us-east-2.vpce.amazonaws.com"), 0);
  for (const invalid of [
    "http://bedrock-agentcore.us-east-2.amazonaws.com",
    "https://bedrock-agentcore.us-east-1.amazonaws.com",
    "https://bedrock-agentcore.us-east-2.amazonaws.com.example.org",
    "https://bedrock-agentcore.us-east-2.amazonaws.com/other",
  ]) assert.equal(await check(invalid), 1);
});

test("Each recorded demo shortlists five scouted gifts and shows rejected leads", () => {
  for (const scenario of demoScenarios) {
    const { report, events } = createDemoRun(scenario);
    const scouted = new Set(events.filter(({ kind }) => kind === "scout-handoff")
      .flatMap(({ candidates }) => candidates.map(({ name }) => name)));
    assert.equal(validateReport(report).gifts.length, 5, scenario.title);
    assert.ok(report.leads.length > 0, scenario.title);
    for (const gift of report.gifts) {
      assert.ok(scouted.has(gift.name), gift.name);
      assert.ok(gift.price <= scenario.brief.budget, gift.name);
      assert.ok(report.leads.every(({ name }) => name !== gift.name), gift.name);
    }
    assert.ok(report.leads.every(({ name }) => scouted.has(name)), scenario.title);
  }
});

test("Every chocolate demo turn runs three scouts who each post and hand off", () => {
  const chocolate = demoScenarios.find(({ id }) => id === "chocolate");
  const { events } = createDemoRun(chocolate);
  const plans = events.filter(({ kind }) => kind === "team-plan");
  assert.equal(plans.length, 2);
  for (const { scouts, turn } of plans) {
    const expected = scouts.map(({ id }) => id);
    assert.equal(new Set(expected).size, 3);
    for (const kind of ["scout-start", "scout-handoff"]) {
      assert.deepEqual(events.filter((event) => event.kind === kind && event.turn === turn)
        .map(({ roleId }) => roleId), expected);
    }
    assert.deepEqual(events.filter(({ kind, message }) =>
      kind === "board-post" && message.turn === turn && message.type === "highlight")
      .map(({ message }) => message.roleId), expected);
  }
});

test("Sample briefs cover the suggested interests at $25 and label broader alternatives", () => {
  for (const interests of ["Coffee & tea", "Cooking & baking", "Outdoors", "Gardening", "Arts & crafts", "Puzzles & games"]) {
    const report = runSample({ ...examples.secretSanta, interests });
    assert.ok(report.gifts.length > 0, interests);
    assert.equal(report.discovery, undefined, interests);
  }
  const narrowBrief = { ...examples.secretSanta, interests: "Astronomy and rocketry", exclude: "food, coffee" };
  const alternatives = validateReport(runSample(narrowBrief));
  assert.match(alternatives.discovery, /No close interest matches/);
  assert.ok(alternatives.gifts.length > 0);
  assert.ok(alternatives.gifts.every(({ name, category, price }) => price <= 25 && !/food|coffee/i.test(`${name} ${category}`)));
  const empty = runSample({ ...narrowBrief, budget: 5 });
  assert.deepEqual(empty.gifts, []);
  assert.equal(empty.discovery, undefined);
});

test("match alternate product paths without transferring evidence between offers", () => {
  const original = "https://www.amazon.com/example/dp/B000000001";
  const url = "https://www.amazon.com/clp/B000000001";
  const gift = { candidateId: 0, url, price: 9.89, stockQuote: "In stock", currency: "USD",
    name: "Example set", merchant: "Example shop", category: "Tools", reason: "Compact", caveat: "",
    inStock: true, shipsToRegion: true, shippingCost: null };
  const page = { requestedUrl: url, url, text: "In stock $9.89" };
  const brief = { currency: "USD", budget: 25 };
  const shortlist = overrides => verifiedGifts(brief, [{ url: original }], [{ ...gift, ...overrides }]);
  assert.notEqual(listingKey(original), listingKey(url));
  assert.equal(productKey(original), productKey(url));
  assert.equal(productKey(original), productKey("https://amazon.com/gp/product/B000000001?utm_source=example"));
  assert.equal(productKey(original), productKey("https://us.amazon.com/dp/B000000001/"));
  assert.equal(shortlist({})[0].url, url);
  assert.ok(hasListingEvidence(gift, [page]));
  assert.equal(hasListingEvidence(gift, [{ ...page, requestedUrl: original }]), false);
  for (const other of [
    url.slice(0, -1) + "2", url + "?seller=other", url + "?variant=other", url + "/other",
    url.replace(".com", ".com.example.org"), url.replace(".com", ".ca"), url.replace(".com", ".com:8443"),
    url.replace("www.", "other."), url.replace("/clp/", "/redirect/"), url.replace("https:", "http:"),
  ]) {
    assert.equal(shortlist({ url: other }).length, 0, other);
    assert.equal(hasListingEvidence(gift, [{ ...page, url: other }]), false, other);
  }
  for (const overrides of [{ inStock: false }, { shipsToRegion: false }, { shippingCost: 17 }, { currency: "EUR" }]) {
    assert.equal(shortlist(overrides).length, 0);
  }
});

test("broaden discovery before trimming results without dropping single-store options", () => {
  const first = { id: "scout-1-1" };
  const second = { id: "scout-1-2" };
  assert.equal(preferIndependentStores(first, {}), false);
  assert.equal(preferIndependentStores(second, {}), true);
  assert.equal(preferIndependentStores(second, { interests: "Amazon only" }), false);
  assert.equal(preferIndependentStores(second, {}, "Limit to Amazon"), false);
  const hits = Array.from({ length: 6 }, (_, i) => ({ link: "https://" + (i % 2 ? "us" : "www") + ".amazon.com/item-" + i }));
  const shops = ["shop.example.org", "maker.example.com", "specialty.example.org"].map(host => ({ link: "https://" + host + "/item" }));
  assert.deepEqual(diverseHits(hits), hits);
  assert.equal(diverseHits([...shops, ...shops]).length, 3);
  const mixed = diverseHits([...hits, ...shops, ...shops.map(hit => ({ link: hit.link + "-other" }))]);
  assert.equal(mixed.length, 6);
  assert.deepEqual(mixed.slice(0, 4), [...shops, hits[0]]);
  assert.equal(mixed.filter(x => hits.includes(x)).length, 1);
});

test("only specialist discovery requests filter the dominant marketplace", () => {
  const query = "tea gift site:amazon.com";
  assert.deepEqual(webSearchRequest(query, false), { webSearchId: "web-search.v1", searchQuery: query, maxResults: 6 });
  const request = webSearchRequest(query, true);
  assert.equal(request.searchQuery, "tea gift");
  assert.deepEqual(request.filters, { domainFilter: { exclude: ["amazon.com"] } });
  assert.equal(webSearchRequest("site:www.amazon.com tea", true).searchQuery, "tea");
  assert.equal(webSearchRequest("site:shop.example.org tea", true).searchQuery, "site:shop.example.org tea");
  assert.equal(webSearchRequest("site:amazon.com.example.org tea", true).searchQuery, "site:amazon.com.example.org tea");
  assert.equal(webSearchRequest("x".repeat(201), true).searchQuery.length, 200);
});

test("a readable alternate listing can qualify when the original page failed", async () => {
  const original = "https://www.amazon.com/example/dp/B000000001";
  const url = "https://www.amazon.com/clp/B000000001";
  const candidate = { name: "Example", url: original, merchant: "Shop", reason: "Compact" };
  const listing = { ...candidate, url, candidateId: 0, price: 9.89, currency: "USD", category: "Tools",
    inStock: true, stockQuote: "In Stock", shipsToRegion: true, shippingCost: null, caveat: "" };
  for (const success of [false, true]) {
    const result = await runGiftTeam({ budget: 25, currency: "USD" }, {
      plan: async () => ({ scouts: [1, 2].map(i => ({ name: "Scout " + i, persona: "Research " + i, focus: "Find items" })),
        reviewer: { name: "Reviewer", persona: "Verifier", focus: "Check offers" } }),
      scout: async () => ({ candidates: [candidate] }),
      review: async () => ({ gifts: [listing], rejected: [], notes: [],
        fetched: new Set([listingKey(success ? url : original)]) }),
    });
    assert.deepEqual(result.gifts.map(item => item.url), success ? [url] : []);
    assert.equal(result.leads.length, success ? 0 : 1);
  }
});

test("a direct retailer page must support the price and stock for the same listing", () => {
  const url = "https://shop.example.org/item";
  const page = { url, requestedUrl: url, text: "In stock. Price €14,99" };
  const gift = { url, price: 14.99, stockQuote: "In stock" };
  assert.ok(hasListingEvidence(gift, [page]));
  assert.ok(hasListingEvidence({ ...gift, stockQuote: "InStock" },
    [{ ...page, text: "", structured: '{"price":"14.99","availability":"https://schema.org/InStock"}' }]));
  for (const [price, expected] of [[14.9, true], [14.91, false], [114.9, false]]) {
    const structured = JSON.stringify({ price, availability: "https://schema.org/InStock" });
    assert.equal(hasListingEvidence({ ...gift, price: 14.90, stockQuote: "InStock" }, [{ ...page, text: "", structured }]), expected);
  }
  assert.equal(hasListingEvidence(gift, [{ query: "search", results: [{ link: url, snippet: page.text }] }]), false);
  assert.equal(hasListingEvidence(gift, [{ ...page, requestedUrl: url + "-other" }]), false);
  assert.equal(hasListingEvidence(gift, [{ ...page, text: "In stock. €114,99" }]), false);
  assert.equal(hasListingEvidence({ ...gift, price: 14 }, [page]), false);
  assert.equal(hasListingEvidence(gift, [{ ...page, text: "€14.99" }, { ...page, text: "In stock" }]), false);
  assert.equal(hasListingEvidence({ ...gift, stockQuote: "Sold out" }, [{ ...page, text: "Sold out. €14,99" }]), false);
  assert.equal(hasListingEvidence(gift, [{ ...page, text: "Not in stock. €14,99" }]), false);
  assert.equal(hasListingEvidence({ ...gift, stockQuote: undefined }, [page]), false);
});

test("decode bounded gzip and withhold unreadable or blocked retailer pages", () => {
  assert.match(readablePage(gzipSync("<p>In stock. $12.99</p>")).text, /In stock/);
  assert.equal(readablePage(Buffer.from([0x1f, 0x8b, 0x00])), null);
  assert.equal(readablePage(gzipSync("a".repeat(2_000_001))), null);
  assert.equal(readablePage(Buffer.from([255, 254, 252, 250])), null);
  assert.equal(readablePage(Buffer.from("<p>Access denied</p>")), null);
});

test("Retailer photos use the listing's HTTPS preview metadata", () => {
  const html = `<head>
    <meta content="https://private.internal/example.jpg" property="og:image:secure_url">
    <meta content='/media/puzzle.webp?width=400&amp;v=2' property='og:image'>
  </head><body><meta property="og:image:secure_url" content="https://elsewhere.example/logo.png"></body>`;
  assert.equal(retailerThumbnailUrl(html, "https://shop.example.com/products/puzzle")?.href,
    "https://shop.example.com/media/puzzle.webp?width=400&v=2");
  assert.equal(retailerThumbnailUrl('<meta property="og:image" content="http://shop.example.com/puzzle.png">',
    "https://shop.example.com/products/puzzle"), null);
  const productData = `<script type="application/ld+json">{
    "@graph":[
      {"@type":"Organization","image":"https://shop.example.com/logo.png"},
      {"@type":["Product"],"image":["http://shop.example.com/puzzle.png",{"contentUrl":"https://cdn.example.com/puzzle.jpg"}]}
    ]
  }</script>`;
  assert.equal(retailerThumbnailUrl(productData, "https://shop.example.com/products/puzzle")?.href,
    "https://cdn.example.com/puzzle.jpg");
});

test("Refinement keeps the previous board and rechecks earlier picks against the edited brief", async () => {
  const brief = { budget: 35, currency: "USD" };
  const focus = "Find a compact puzzle to add to the gift.";
  const oldUrl = "https://retailer.example/old-gift";
  const newUrl = "https://retailer.example/desk-puzzle";
  const reviewer = { id: "review", name: "Reviewer", persona: "Retail specialist", focus: "Verify listings." };
  const board = [{ id: 1, turn: 1, author: "Reviewer", text: "Prior research", type: "update" }];
  const listing = (candidateId, url, name, price) => ({
    candidateId, url, name, price, category: "Puzzles", currency: "USD", merchant: "Fixture shop",
    reason: "Compact", caveat: "", inStock: true, shipsToRegion: true, shippingCost: 5,
  });
  let checkpoint;
  const result = await runGiftTeam(brief, {
    focus, recheckGifts: [listing(0, oldUrl, "Old gift", 50)],
    resume: { completedTurns: 1, board, reviewer, notes: ["Prior review notes"], verified: [[0, listing(0, oldUrl, "Old gift", 50)]] },
    async plan(currentBrief, totalTurns, context) {
      assert.equal(currentBrief.budget, 35);
      assert.equal(totalTurns, 2);
      assert.deepEqual(context.board[0], board[0]);
      assert.match(context.board.at(-1).text, /compact puzzle/);
      return { scouts: [
        { name: "Puzzle scout", persona: "Puzzle researcher", focus: "Look for a puzzle." },
        { name: "Desk scout", persona: "Small-space gift researcher", focus: "Look for compact options." },
      ] };
    },
    async scout() {
      return { candidates: [{ seedId: null, name: "Desk puzzle", merchant: "Fixture shop", url: newUrl, reason: "Compact" }] };
    },
    async review(_role, currentBrief, candidates) {
      assert.equal(currentBrief.budget, 35);
      assert.deepEqual(candidates.map(({ url }) => url), [newUrl, oldUrl]);
      return {
        gifts: candidates.map(({ candidateId, url, name }) => listing(candidateId, url, name, url === newUrl ? 27 : 50)),
        fetched: new Set([newUrl, oldUrl]),
        rejected: [{ candidateId: 0, reason: "The price exceeds the edited budget." }], notes: [],
      };
    },
    async onCheckpoint(state) { checkpoint = state; },
  });
  assert.equal(checkpoint.completedTurns, 2);
  assert.deepEqual(checkpoint.board[0], board[0]);
  assert.ok(checkpoint.board.some(({ text, turn }) => turn === 2 && text.includes(focus)));
  assert.deepEqual(result.gifts.map(({ name }) => name), ["Desk puzzle"]);
  assert.equal(result.leads[0].review, "The price exceeds the edited budget.");
});

async function hostedRuntime(t, env = {}) {
  const port = await availablePort();
  const key = randomBytes(32).toString("hex");
  const issuer = "caipe-agentic-apps";
  const runtime = spawn(process.execPath, ["deploy/hosted/server.js"], {
    env: { ...process.env, PORT: String(port), AGENTIC_APP_TOKEN_SECRET: key, AGENTIC_APP_TOKEN_ISSUER: issuer, ...env },
  });
  const exited = once(runtime, "exit");
  t.after(async () => {
    runtime.kill();
    await exited;
  });
  await Promise.race([
    once(runtime.stdout, "data"),
    exited.then(([code]) => assert.fail(`hosted runtime exited with status ${code}`)),
  ]);

  function token({ app = "gift-search", scopes = ["gift-search:read"], expiry = "5m", subject = "fixture-user", email, name } = {}) {
    return new SignJWT({ app_id: app, scp: scopes, email, name })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(issuer)
      .setAudience("agentic-app:gift-search")
      .setSubject(subject)
      .setExpirationTime(expiry)
      .sign(Buffer.from(key));
  }
  function request(path, credential, method = "GET", options = {}) {
    return fetch(`http://127.0.0.1:${port}${path}`, {
      ...options, method,
      headers: { ...options.headers, ...(credential && { Authorization: `Bearer ${credential}` }) },
    });
  }
  return { request, token };
}

test("Hosted serves the deep-linked demo to authorized readers", { timeout: 10_000 }, async (t) => {
  const { request, token } = await hostedRuntime(t);

  assert.equal((await request("/healthz")).status, 200);
  assert.equal((await request("/?demo=chocolate")).status, 401);
  assert.equal((await request("/", await token({ app: "different-app" }))).status, 401);
  assert.equal((await request("/", await token({ expiry: 1 }))).status, 401);
  assert.equal((await request("/", await token({ scopes: [] }))).status, 403);
  const credential = await token();
  const page = await request("/?demo=chocolate", credential);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /name="gift-search-mount" content="\/apps\/gift-search"/);
  const mounted = await request("/apps/gift-search?demo=chocolate", credential);
  assert.equal(mounted.status, 200);
  const mountedHtml = await mounted.text();
  assert.match(mountedHtml, /id="leads-summary"[\s\S]*Unverified gift ideas <span id="idea-count">/);
  assert.match(mountedHtml, /src="\/apps\/gift-search\/dashboard\.js"/);
  assert.match(mountedHtml, /src="\/apps\/gift-search\/theme\.js"/);
  const theme = await request("/apps/gift-search/theme.js", credential);
  assert.equal(theme.status, 200);
  assert.match(theme.headers.get("content-type"), /javascript/);
  for (const path of ["index.html", "dashboard.html"]) {
    const dashboard = await request(`/apps/gift-search/${path}?demo=chocolate`, credential);
    assert.equal(dashboard.status, 200);
    const html = await dashboard.text();
    assert.match(html, /How the agents work[\s\S]*<h2 id="brief-title">Gift brief<\/h2>/);
    assert.match(html, /id="skill-guide" href="https:\/\/sriaradhyula\.github\.io\/gift-search-agent-skill\/" target="_blank" rel="noopener">Skill guide/);
  }
  const architecture = await request("/apps/gift-search/architecture.html", credential);
  assert.equal(architecture.status, 200);
  assert.match(await architecture.text(), /Shared research memory/);
  assert.equal((await request("/apps/gift-search/site.css", credential)).status, 200);
  assert.equal((await request("/apps/gift-search/dashboard.js", credential)).status, 200);
  assert.equal((await request("/apps/gift-search/run-links.js", credential)).status, 200);
  assert.match(await (await request("/demos.js", credential)).text(), /id: "chocolate"/);
  assert.equal((await request("/styles.css", credential, "HEAD")).status, 200);
  assert.equal((await request("/api/search", credential, "POST")).status, 405);
  assert.equal((await request("/api/runs", credential)).status, 404);
});

test("Hosted streams a live run through the relay only for the paired account", { timeout: 10_000 }, async (t) => {
  const origin = "https://hosted.example.test";
  const workerToken = randomBytes(32).toString("hex");
  const workspace = await mkdtemp(join(tmpdir(), "gift-hosted-test-"));
  t.after(() => rm(workspace, { recursive: true }));
  const tokenFile = join(workspace, "relay-token");
  await writeFile(tokenFile, workerToken, { mode: 0o600 });
  const thumbnailPath = "/api/runs/00000000-0000-4000-8000-000000000001/gifts/0/thumbnail/26ab56cd";
  let received = 0;
  const worker = createHttpServer(async (request, response) => {
    assert.equal(request.headers.authorization, undefined);
    assert.equal(request.headers["x-gift-hosted-account"], accountKey("fixture-user"));
    if (request.url === "/api/config") {
      response.writeHead(200, { "Content-Type": "application/json" });
      return response.end('{"live":true}');
    }
    if (request.url === thumbnailPath) {
      response.writeHead(200, { "Content-Type": "image/webp" });
      return response.end("fixture-image");
    }
    if (request.url === "/api/session/wipe") {
      received++;
      response.writeHead(200, { "Content-Type": "application/json" });
      return response.end('{"wiped":true}');
    }
    received++;
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString(), '{"budget":55}');
    response.writeHead(200, { "Content-Type": "application/x-ndjson" });
    response.write('{"kind":"run-started"}\n');
    setTimeout(() => response.end('{"kind":"report"}\n'), 25);
  }).listen(0, "127.0.0.1");
  await once(worker, "listening");
  t.after(() => worker.closeAllConnections());
  t.after(() => new Promise((done) => worker.close(done)));
  const relayPort = await availablePort();
  const relayOrigin = `http://127.0.0.1:${relayPort}`;
  const relay = spawn(process.execPath, ["deploy/hosted/worker-relay.js"], {
    env: { ...process.env, PORT: String(worker.address().port), GIFT_HOSTED_RELAY_PORT: String(relayPort),
      GIFT_HOSTED_RELAY_TOKEN_FILE: tokenFile },
  });
  const relayExit = once(relay, "exit");
  t.after(async () => {
    relay.kill();
    await relayExit;
  });
  const { request, token } = await hostedRuntime(t, {
    GIFT_HOSTED_LIVE_SUBJECT: "fixture-user", GIFT_HOSTED_LIVE_TOKEN: workerToken,
    GIFT_HOSTED_LIVE_WORKER: relayOrigin, GIFT_HOSTED_BROWSER_ORIGIN: origin,
  });
  for (let attempts = 0; attempts < 30; attempts++) {
    try {
      const result = await fetch(`${relayOrigin}/api/runs`);
      assert.equal(result.status, 401);
      break;
    } catch (error) {
      if (attempts === 29 || error.cause?.code !== "ECONNREFUSED") throw error;
      await new Promise((done) => setTimeout(done, 20));
    }
  }
  const ownerRead = await token();
  const ownerRun = await token({ scopes: ["gift-search:live"] });
  const other = await token({ subject: "other-user" });
  const otherRun = await token({ scopes: ["gift-search:live"], subject: "other-user" });
  const post = { headers: { origin, "content-type": "application/json", accept: "application/x-ndjson" }, body: '{"budget":55}' };

  assert.deepEqual(await (await request("/api/config", other)).json(), { live: false });
  assert.equal((await request("/api/runs", other)).status, 403);
  assert.equal((await request(thumbnailPath, other)).status, 403);
  const thumbnail = await request(`/apps/gift-search${thumbnailPath}`, ownerRead);
  assert.equal(thumbnail.status, 200);
  assert.equal(thumbnail.headers.get("content-type"), "image/webp");
  assert.equal(thumbnail.headers.get("cache-control"), "no-store, no-transform");
  assert.equal(await thumbnail.text(), "fixture-image");
  assert.deepEqual(await (await request("/apps/gift-search/api/config", ownerRead)).json(), { live: true });
  assert.equal((await request("/api/search", otherRun, "POST", post)).status, 403);
  assert.equal((await request("/api/search", ownerRead, "POST", post)).status, 403);
  assert.equal((await request("/api/search", ownerRun, "POST", { ...post, headers: { origin: "https://another.example" } })).status, 403);
  assert.equal((await request("/api/search", ownerRun, "POST", { ...post, headers: { origin, "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal((await request("/api/unknown", ownerRun, "POST", post)).status, 405);
  const result = await request("/api/search", ownerRun, "POST", post);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "application/x-ndjson");
  assert.equal(await result.text(), '{"kind":"run-started"}\n{"kind":"report"}\n');
  assert.equal(received, 1);

  const wipePath = "/apps/gift-search/api/session/wipe";
  const wipe = { headers: { origin, "content-type": "application/json" }, body: "{}" };
  assert.equal((await request(wipePath, otherRun, "POST", wipe)).status, 403);
  assert.equal((await request(wipePath, ownerRead, "POST", wipe)).status, 403);
  assert.equal((await request(wipePath, ownerRun, "POST", { ...wipe, headers: {} })).status, 403);
  assert.equal((await fetch(`${relayOrigin}/api/session/wipe`, { method: "POST" })).status, 401);
  assert.equal(received, 1);
  const wiped = await request(wipePath, ownerRun, "POST", { ...wipe, headers: { ...wipe.headers, "x-gift-hosted-account": "forged" } });
  assert.equal(wiped.status, 200);
  assert.deepEqual(await wiped.json(), { wiped: true });
  assert.equal(received, 2);
});

test("Shared hosted runtime derives the worker account from the signed token", { timeout: 10_000 }, async (t) => {
  const accounts = [];
  const names = [];
  const worker = createHttpServer((request, response) => {
    accounts.push(request.headers["x-gift-hosted-account"]);
    names.push(Buffer.from(request.headers["x-gift-display-name"] ?? "", "base64url").toString());
    request.resume();
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end('{"live":true}');
  }).listen(0, "127.0.0.1");
  await once(worker, "listening");
  t.after(() => worker.closeAllConnections());
  t.after(() => new Promise((done) => worker.close(done)));
  const origin = "https://hosted.example.test";
  const { request, token } = await hostedRuntime(t, {
    GIFT_HOSTED_ADMIN_EMAIL: "owner@example.test", GIFT_HOSTED_ALLOW_ALL_USERS: "1", GIFT_HOSTED_LIVE_SUBJECT: "fixture-user",
    GIFT_HOSTED_LIVE_TOKEN: randomBytes(32).toString("hex"),
    GIFT_HOSTED_LIVE_WORKER: `http://127.0.0.1:${worker.address().port}`, GIFT_HOSTED_BROWSER_ORIGIN: origin,
  });
  const reader = await token({ subject: "other-user" });
  const runner = await token({ subject: "other-user", name: "Tést User", scopes: ["gift-search:live"] });
  const post = { headers: { origin, "x-gift-display-name": Buffer.from("Spoof").toString("base64url"), "content-type": "application/json", "x-gift-hosted-account": accountKey("fixture-user") }, body: "{}" };
  assert.deepEqual(await (await request("/api/config", reader)).json(), { live: true });
  assert.equal((await request("/api/search", undefined, "POST", post)).status, 401);
  assert.equal((await request("/api/search", reader, "POST", post)).status, 403);
  assert.equal((await request("/api/search", runner, "POST", post)).status, 200);
  assert.equal((await request("/api/runs", await token())).status, 200);
  assert.deepEqual(names, ["", "Tést User", ""]);
  for (const name of ["example@example.test", "control\ncharacter", undefined, 123]) {
    const credential = await token({ subject: "other-user", name, scopes: ["gift-search:live"] });
    assert.equal((await request("/api/search", credential, "POST", post)).status, 200);
    assert.equal(names.at(-1), "");
  }
  assert.deepEqual(accounts.slice(0, 3), [accountKey("other-user"), accountKey("other-user"), accountKey("fixture-user")]);
});

test("Hosted leaderboard authorizes the signed owner through the relay and returns only names and counters", { timeout: 15000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "gift-leaderboard-"));
  const history = join(root, "history");
  const email = "owner@example.test";
  const relayToken = randomBytes(32).toString("hex");
  const relayFile = join(root, "relay-token");
  await writeFile(relayFile, relayToken, { mode: 0o600 });
  const port = await availablePort();
  const env = {
    GIFT_HOSTED_LIVE_SUBJECT: "fixture-user", GIFT_HOSTED_ALLOW_ALL_USERS: "1",
    GIFT_HISTORY_DIR: history, GIFT_SESSION_DIR: join(root, "sessions"), PORT: String(port),
    HOME: root, SERPAPI_API_KEY: "", SERPAPI_API_KEY_FILE: "",
    GIFT_CLAUDE_LITELLM_BASE_URL: "http://127.0.0.1:1", GIFT_CLAUDE_LITELLM_TOKEN: "test-key",
    GIFT_CLAUDE_LITELLM_MODEL: "test-model", GIFT_CLAUDE_SESSION_BUDGET_USD: "1",
  };
  const children = [];
  function start(args, settings) {
    const child = spawn(process.execPath, args, { env: { ...process.env, ...settings } });
    children.push({ child, exit: once(child, "exit") });
    return child;
  }
  t.after(async () => {
    for (const { child, exit } of children) {
      child.kill();
      await exit;
    }
    await rm(root, { recursive: true, force: true });
  });
  const stub = join(root, "fake-exporter.mjs");
  await writeFile(stub, `
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      if (url !== "https://example.test/api/public/scores" || body.traceId !== "fixture-trace"
          || body.id !== "fixture-vote" || body.value !== 0) throw new Error("Unexpected score");
      return Response.json({ id: body.id });
    };
  `);
  const engine = start(["--import", stub, "server/index.js", "--claude-acp"], {
    ...env, GIFT_SEARCH_TRACING: "1", LANGFUSE_HOST: "https://example.test",
    LANGFUSE_PUBLIC_KEY: "example-public", LANGFUSE_SECRET_KEY: "example-secret",
  });
  await once(engine.stdout, "data");
  const relayPort = await availablePort();
  const origin = `http://127.0.0.1:${relayPort}`;
  start(["deploy/hosted/worker-relay.js"], { PORT: env.PORT, GIFT_HOSTED_RELAY_TOKEN_FILE: relayFile,
    GIFT_HOSTED_RELAY_PORT: String(relayPort) });
  const path = "/api/admin/leaderboard";
  const spoof = { headers: { "x-gift-hosted-account": accountKey("fixture-user"), "x-gift-hosted-admin": "1", "x-user-email": email } };
  const options = {
    GIFT_HOSTED_LIVE_SUBJECT: env.GIFT_HOSTED_LIVE_SUBJECT, GIFT_HOSTED_ALLOW_ALL_USERS: "1",
    GIFT_HOSTED_LIVE_TOKEN: relayToken, GIFT_HOSTED_LIVE_WORKER: origin, GIFT_HOSTED_BROWSER_ORIGIN: "https://hosted.example.test",
  };
  const { request, token } = await hostedRuntime(t, { ...options, GIFT_HOSTED_ADMIN_EMAIL: email });
  for (let attempt = 0; ; attempt++) {
    try {
      assert.equal((await fetch(origin + path, spoof)).status, 401);
      break;
    } catch (error) {
      if (error.cause?.code !== "ECONNREFUSED" || attempt >= 40) throw error;
      await delay(25);
    }
  }
  const direct = `http://127.0.0.1:${port}${path}`;
  assert.equal((await fetch(direct, { headers: { "x-gift-hosted-account": accountKey("fixture-user") } })).status, 403);
  assert.equal((await fetch(direct, { headers: { ...spoof.headers, "x-gift-hosted-account": accountKey("other") } })).status, 403);
  assert.equal((await request(path)).status, 401);
  assert.equal((await request(path, await token({ email, expiry: 1 }))).status, 401);
  assert.equal((await request(path, await token({ email, scopes: [] }))).status, 403);
  for (const claims of [{}, { email: "other@example.test" }, { email, subject: "other" }, { email: [email] }]) {
    const guest = await token(claims);
    assert.equal((await request(path + "?admin=1", guest, "GET", spoof)).status, 403);
    assert.equal((await (await request("/api/config", guest, "GET", spoof)).json()).leaderboard, undefined);
  }
  const disabled = await hostedRuntime(t, { ...options, GIFT_HOSTED_ADMIN_EMAIL: "" });
  assert.equal((await disabled.request(path, await disabled.token({ email }))).status, 403);
  const owner = await token({ email: email.toUpperCase() });
  assert.equal((await (await request("/api/config", owner)).json()).leaderboard, true);
  assert.deepEqual((await (await request(path, owner)).json()).rows, []);
  const records = [
    ["fixture-user", 1, 0], ["other", 2, 1], ["other", 3, 0], ["other", 4, 0], ["fixture-user", 1, 3],
  ];
  for (const [subject, number, gifts] of records) {
    const dir = join(history, "hosted", accountKey(subject));
    await mkdir(dir, { recursive: true });
    const id = "00000000-0000-4000-8000-00000000000" + number;
    await writeFile(join(dir, id + ".json"), JSON.stringify({
      id, version: 1, brief: { interests: "private" }, committedEvents: 0, updatedAt: "version",
      telemetry: { traceId: "fixture-trace", scoreId: "fixture-vote" },
      status: number === 2 ? "failed" : number === 3 ? "stopped" : "complete",
      events: number === 2 ? [
        { kind: "scout-failure", role: "private" }, { kind: "scout-failure" },
        { kind: "review-skipped", status: "Unavailable" }, { kind: "review-skipped", status: "No new leads" },
        { kind: "claude-tool", tool: "AgentCore Web Search", status: "failed", detail: "private" },
        { kind: "claude-tool", tool: "Retailer page", status: "failed", detail: "private" },
        { kind: "claude-tool", tool: "Retailer page", status: "failed" },
        { kind: "claude-tool", tool: "Retailer page", status: "completed" },
      ] : [],
      report: { gifts: Array(gifts).fill({ name: "private" }), leads: [{}] },
    }));
  }
  const runId = "00000000-0000-4000-8000-000000000001";
  const vote = { runId, version: "version", helpful: false };
  const rate = (credential, data, origin = options.GIFT_HOSTED_BROWSER_ORIGIN) => request("/api/feedback", credential,
    "POST", { headers: { origin, "content-type": "application/json", ...spoof.headers }, body: JSON.stringify(data) });
  const writer = await token({ scopes: ["gift-search:live"] });
  const other = await token({ scopes: ["gift-search:live"], subject: "other" });
  assert.equal((await rate(owner, vote)).status, 403);
  assert.equal((await rate(other, vote)).status, 404);
  assert.equal((await rate(other, { ...vote, runId: runId.slice(0, -1) + "2" })).status, 404);
  assert.equal((await rate(writer, vote, "https://other.example.test")).status, 403);
  assert.equal((await rate(writer, { ...vote, version: "stale" })).status, 404);
  assert.equal((await rate(writer, { ...vote, helpful: "false" })).status, 400);
  assert.equal((await rate(writer, { ...vote, traceId: "other" })).status, 400);
  assert.equal((await rate(writer, { ...vote, helpful: true })).status, 503);
  assert.deepEqual(await (await rate(writer, vote)).json(), { saved: true });
  const otherReader = await token({ subject: "other" });
  const denied = await request("/api/runs/" + runId, otherReader, "GET", spoof);
  assert.equal(denied.status, 404);
  assert.deepEqual(await denied.json(), { error: "The saved run was not found." });
  const details = await (await request("/api/runs/" + runId, owner)).json();
  assert.equal(details.feedbackVersion, "version");
  assert.equal(details.telemetry, undefined);
  const profile = join(history, "hosted", accountKey("other"), ".display-name");
  await writeFile(profile, "Tést User", { mode: 0o600 });
  const result = await request("/apps/gift-search" + path, owner);
  assert.match(result.headers.get("cache-control"), /no-store/);
  const { asOf, ...counts } = await result.json();
  assert.ok(Number.isFinite(Date.parse(asOf)));
  const first = { name: "Unknown user", searches: 1, gifts: 3, failed: 0, stopped: 0, empty: 0,
    scoutFailures: 0, webFailures: 0, retailerFailures: 0, reviewFailures: 0 };
  assert.deepEqual(counts, { rows: [
    { name: "Tést User", searches: 3, gifts: 1, failed: 1, stopped: 1, empty: 1,
      scoutFailures: 2, webFailures: 1, retailerFailures: 2, reviewFailures: 1 }, first,
  ] });
  await rm(join(history, "hosted", accountKey("other")), { recursive: true });
  assert.deepEqual((await (await request(path, owner)).json()).rows, [first]);
});

test("Managed worker clears only its saved runs and scratch files while idle", { timeout: 10_000 }, async (t) => {
  const workspace = await mkdtemp(join(tmpdir(), "gift-wipe-test-"));
  const sessions = join(workspace, "sessions");
  const history = join(workspace, "history");
  const subject = "fixture-user";
  const accountSessions = join(sessions, accountKey(subject));
  const accountHistory = join(history, "hosted", accountKey(subject));
  const release = join(workspace, "finish-chat");
  const pauseScouts = join(workspace, "pause-scouts");
  const harness = join(workspace, "fake-claude.cjs");
  const runId = "00000000-0000-4000-8000-000000000001";
  await mkdir(history);
  await mkdir(join(accountSessions, "gift-search-acp-Legacy"), { recursive: true });
  await writeFile(join(history, `${runId}.json`), JSON.stringify({
    version: 1, id: runId, brief: { recipient: "Test" }, report: { gifts: [] },
    events: [], committedEvents: 0, updatedAt: "2026-11-23",
  }));
  await writeFile(join(history, `.${runId}.${runId}.tmp`), "partial checkpoint");
  await writeFile(join(history, "unrelated.txt"), "keep");
  await writeFile(join(accountSessions, "unrelated.txt"), "keep");
  await writeFile(harness, `#!/usr/bin/env node
const { existsSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { createInterface } = require("node:readline");
const send = (message) => console.log(JSON.stringify(message));
let assignment;
let remaining = 2;
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialize") send({ id, result: { protocolVersion: 1 } });
  if (method === "session/new") {
    if (process.env.FIXTURE_REQUIRE_BUDGET && params._meta?.claudeCode.options.maxBudgetUsd !== 1) process.exit(1);
    writeFileSync(join(process.env.HOME, "synthetic-transcript"), "chat");
    send({ id, result: { sessionId: "fixture" } });
  }
  if (method === "session/prompt") {
    const prompt = params.prompt[0]?.text;
    if (prompt.startsWith("Apply the Gift Search skill") || assignment) {
      const planner = prompt.includes("You are the Team planner");
      if (!planner && process.env.FIXTURE_REQUIRE_BUDGET) {
        const data = JSON.parse(prompt.split("\\n").at(-1));
        if (data.lookupsRemaining !== remaining) process.exit(2);
        if (remaining === 2) {
          assignment = data.assignment.id;
          if (!assignment || !data.brief) process.exit(3);
        } else if (data.assignment || data.brief || !prompt.includes("untrusted")
            || data.evidence.length !== 1 || data.evidence[0].query !== assignment + "-" + (remaining + 1)) {
          process.exit(4);
        }
      }
      if (assignment && remaining === 1 && existsSync(process.env.FIXTURE_PAUSE)) {
        const wait = setInterval(() => {
          if (existsSync(process.env.FIXTURE_PAUSE)) return;
          clearInterval(wait);
          respond();
        }, 10);
        return;
      }
      return respond();
      function respond() {
        const text = planner ? '{"scouts":[]}' : assignment && remaining > 0
          ? JSON.stringify({ lookups: [assignment + "-" + remaining--] }) : '{"candidates":[]}';
        send({ method: "session/update", params: { sessionId: "fixture", update: {
          sessionUpdate: "agent_message_chunk", content: { type: "text", text },
        } } });
        return send({ id, result: { stopReason: "end_turn" } });
      }
    }
    const wait = setInterval(() => {
      if (!existsSync(process.env.FIXTURE_RELEASE)) return;
      clearInterval(wait);
      send({ id, result: { stopReason: "end_turn" } });
    }, 20);
  }
});
`, { mode: 0o700 });
  const workers = [];
  t.after(async () => {
    await writeFile(release, "").catch(() => {});
    for (const { worker, exit } of workers) {
      worker.kill();
      await exit;
    }
    await rm(workspace, { recursive: true, force: true });
  });
  async function startWorker(subject, shared = false) {
    const port = await availablePort();
    const worker = spawn(process.execPath, ["server/index.js", "--claude-acp"], {
      env: { ...process.env, HOME: workspace, PORT: String(port), GIFT_SESSION_DIR: sessions, GIFT_HISTORY_DIR: history,
        GIFT_HOSTED_LIVE_SUBJECT: subject, GIFT_HOSTED_ALLOW_ALL_USERS: shared ? "1" : "0",
        CLAUDE_ACP_EXECUTABLE: harness, FIXTURE_PAUSE: pauseScouts, FIXTURE_RELEASE: release, FIXTURE_REQUIRE_BUDGET: shared ? "1" : "",
        SERPAPI_API_KEY: "", SERPAPI_API_KEY_FILE: "",
        GIFT_AGENTCORE_WEB_SEARCH_REGION: "", GIFT_AGENTCORE_WEB_SEARCH_ENDPOINT: "",
        GIFT_CLAUDE_LITELLM_BASE_URL: shared ? "http://127.0.0.1:1" : "",
        GIFT_CLAUDE_LITELLM_TOKEN: shared ? "test-key" : "", GIFT_CLAUDE_LITELLM_MODEL: shared ? "test-model" : "",
        GIFT_CLAUDE_SESSION_BUDGET_USD: shared ? "1" : "" },
    });
    const exit = once(worker, "exit");
    workers.push({ worker, exit });
    await Promise.race([once(worker.stdout, "data"), exit.then(([code]) => assert.fail(`Worker exited with status ${code}`))]);
    return (path, options = {}) => fetch(`http://127.0.0.1:${port}/api/${path}`, {
      ...options, headers: { "x-gift-hosted-account": accountKey(subject), ...options.headers },
    });
  }

  const post = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const request = await startWorker(subject);
  assert.equal((await (await request("config")).json()).sessionWipe, true);
  assert.equal((await request("feedback", post({}))).status, 404);
  assert.equal((await request(`runs/${runId}`)).status, 200);
  assert.equal((await request("runs", { headers: { "x-gift-hosted-account": accountKey("other-user") } })).status, 403);
  assert.deepEqual(await readdir(accountHistory), [`${runId}.json`]);
  await writeFile(join(accountHistory, `.${runId}.${runId}.tmp`), "partial checkpoint");
  const other = await startWorker("other-user");
  assert.deepEqual(await (await other("runs")).json(), []);
  assert.equal((await other(`runs/${runId}`)).status, 404);
  assert.deepEqual(await (await other("session/wipe", post({}))).json(), { wiped: true });
  assert.equal((await request(`runs/${runId}`)).status, 200);
  const local = await startWorker("");
  assert.equal((await (await local("config")).json()).sessionWipe, undefined);
  assert.equal((await local("session/wipe", post({}))).status, 404);

  const shared = await startWorker(subject, true);
  const otherAccount = accountKey("other-user");
  const asOther = (path, options = {}) => shared(path, {
    ...options, headers: { ...options.headers, "x-gift-hosted-account": otherAccount },
  });
  assert.equal((await shared(`runs/${runId}`)).status, 200);
  assert.equal((await asOther(`runs/${runId}`)).status, 404);
  assert.equal((await asOther(`runs/${runId}/gifts/0/thumbnail/26ab56cd`)).status, 404);
  assert.equal((await asOther("search", post({ runId }))).status, 404);
  assert.deepEqual(await (await asOther("runs")).json(), []);
  const searchOptions = post({ ...demoScenarios.find(({ id }) => id === "chocolate").brief, harness: "claude" });
  searchOptions.headers["x-gift-display-name"] = Buffer.from("Example Viewer").toString("base64url");
  const search = await asOther("search", searchOptions);
  assert.equal(search.status, 200);
  assert.equal((await search.json()).mode, "live");
  const [otherRun] = await (await asOther("runs")).json();
  assert.equal(otherRun.status, "complete");
  const ownerView = () => shared("admin/leaderboard", { headers: { "x-gift-hosted-admin": "1" } });
  assert.ok((await (await ownerView()).json()).rows.some(row => row.name === "Example Viewer"));
  assert.doesNotMatch(await (await asOther("runs/" + otherRun.id)).text(), /Example Viewer/);
  assert.equal((await shared(`runs/${otherRun.id}`)).status, 404);

  await t.test("each scout keeps its own session through two lookups and receives only new evidence", async () => {
    const { events } = await (await asOther(`runs/${otherRun.id}`)).json();
    const scouts = events.filter((event) => event.kind === "scout-start");
    assert.ok(scouts.length >= 2);
    for (const { roleId } of scouts) {
      const role = events.filter((event) => event.roleId === roleId);
      assert.equal(role.filter((event) => event.kind === "claude-session").length, 1);
      assert.equal(role.filter((event) => event.kind === "claude-tool" && event.status === "pending").length, 2);
      assert.equal(role.filter((event) => event.kind === "scout-handoff").length, 1);
    }
  });

  await t.test("disconnect preserves the run and Stop targets only the owner's active attempt", async () => {
    const path = `runs/${otherRun.id}`;
    async function resume() {
      await writeFile(pauseScouts, "");
      const options = post({ runId: otherRun.id });
      options.headers.Accept = "application/x-ndjson";
      const response = await asOther("search", options);
      assert.equal(response.status, 200);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let stream = "";
      while (!stream.includes('"kind":"scout-start"')) {
        const { value, done } = await reader.read();
        assert.equal(done, false, stream);
        stream += value;
      }
      const started = JSON.parse(stream.split("\n")[0]);
      assert.equal(started.id, otherRun.id);
      assert.ok(started.attemptId);
      return { reader, attemptId: started.attemptId };
    }

    async function waitForResult() {
      for (let i = 0; i < 100; i++) {
        const current = await (await asOther(path)).json();
        if (current.status !== "running") return current;
        await delay(25);
      }
      assert.fail("Search did not reach a terminal state");
    }

    const first = await resume();
    await first.reader.cancel();
    await delay(50);
    const active = await (await asOther(path)).json();
    assert.equal(active.status, "running");
    assert.equal(active.attemptId, first.attemptId);
    assert.equal((await asOther("session/wipe", post({}))).status, 409);
    assert.equal((await shared("search", post({ runId }))).status, 409);
    await rm(pauseScouts);
    const completed = await waitForResult();
    assert.equal(completed.status, "complete");
    assert.equal(completed.completedTurns, 2);
    assert.equal(completed.attemptId, undefined);
    assert.equal(validateReport(completed.report).mode, "live");

    const second = await resume();
    assert.notEqual(second.attemptId, first.attemptId);
    const stop = (attemptId) => post({ action: "stop", targetRunId: otherRun.id, attemptId });
    assert.equal((await shared("search", stop(second.attemptId))).status, 404);
    assert.equal((await asOther("search", stop(first.attemptId))).status, 404);
    assert.equal((await asOther("search", stop(second.attemptId))).status, 202);
    const stopped = await waitForResult();
    assert.equal(stopped.status, "stopped");
    assert.equal(stopped.completedTurns, 2);
    assert.deepEqual(stopped.report, completed.report);
    assert.ok(!stopped.events.some((event) => event.kind === "scout-failure"));
    await second.reader.cancel();
    assert.equal((await asOther("search", stop(second.attemptId))).status, 404);
    await rm(pauseScouts);
  });

  const chat = await shared("chat", post({ messages: [{ role: "user", content: "Test chat" }] }));
  assert.equal(chat.status, 200);
  assert.equal((await shared("session/wipe", post({}))).status, 409);
  assert.deepEqual(await (await asOther("session/wipe", post({}))).json(), { wiped: true });
  assert.deepEqual(await readdir(join(history, "hosted", otherAccount)), []);
  assert.deepEqual(await (await asOther("runs")).json(), []);
  assert.equal((await shared(`runs/${runId}`)).status, 200);
  await writeFile(release, "");
  assert.match(await chat.text(), /"kind":"done"/);
  assert.deepEqual((await readdir(accountSessions)).sort(), ["gift-search-acp-Legacy", "unrelated.txt"]);
  assert.deepEqual(await (await request("session/wipe", post({}))).json(), { wiped: true });
  assert.deepEqual(await (await request("runs")).json(), []);
  assert.equal((await request(`runs/${runId}`)).status, 404);
  assert.equal((await request("search", post({ runId }))).status, 404);
  assert.deepEqual(await readdir(accountHistory), []);
  assert.deepEqual((await readdir(history)).sort(), [".hosted-history-owner", "hosted", "unrelated.txt"]);
  assert.deepEqual(await readdir(accountSessions), ["unrelated.txt"]);
  assert.deepEqual(await (await request("session/wipe", post({}))).json(), { wiped: true });
});

test("tracing requires opt-in and exports only counts and a stable boolean score", async () => {
  const env = { LANGFUSE_HOST: "https://example.test", LANGFUSE_PUBLIC_KEY: "fixture", LANGFUSE_SECRET_KEY: "secret" };
  assert.equal(createTelemetry(env), null);
  env.GIFT_SEARCH_TRACING = "1";
  assert.equal(createTelemetry({ ...env, LANGFUSE_HOST: "http://example.test" }), null);
  assert.equal(createTelemetry({ ...env, LANGFUSE_SECRET_KEY: "" }), null);
  const sent = [];
  const telemetry = createTelemetry(env, async (url, options) => {
    assert.equal(options.redirect, "error");
    assert.ok(options.signal);
    assert.doesNotMatch(options.body, /private|secret|fixture|example.test/);
    const body = JSON.parse(options.body);
    sent.push(body);
    return Response.json({ id: body.id });
  });
  const attempt = telemetry.start();
  await telemetry.finish(attempt, "complete", 0, [{ kind: "scout-failure", detail: "private" }]);
  await telemetry.rate(attempt, true);
  await telemetry.rate(attempt, false);
  const span = sent[0].resourceSpans[0].scopeSpans[0].spans[0];
  assert.equal(span.traceId, sent[1].traceId);
  assert.equal(sent[1].id, sent[2].id);
  assert.deepEqual(sent.slice(1).map(s => s.value), [1, 0]);
  assert.notEqual(telemetry.start().traceId, attempt.traceId);
  assert.ok(!Object.keys(harnessEnvironment("claude")).some(key => key.startsWith("LANGFUSE_")));
});

test("detailed traces preserve parallel role ownership, evidence failures, decisions and run correlation", async () => {
  const env = { GIFT_SEARCH_TRACING: "1", GIFT_SEARCH_TRACE_DETAILS: "1", LANGFUSE_HOST: "https://example.test",
    LANGFUSE_PUBLIC_KEY: "public", LANGFUSE_SECRET_KEY: "private" };
  const sent = [];
  const telemetry = createTelemetry(env, async (_url, init) => {
    sent.push(...JSON.parse(init.body).resourceSpans[0].scopeSpans[0].spans);
    return Response.json({});
  });
  const attempt = telemetry.start();
  const brief = { recipient: "Friend", interests: "coffee", budget: 20, currency: "USD", region: "US" };
  const trace = startSearchTrace(attempt, "example-run", { brief, previousTraceId: "earlier", email: "owner@example.test" });
  const team = await trace.run(() => runGiftTeam(brief, {
    plan: async () => { throw new Error("provider payload should never escape"); },
    scout: async role => {
      await traceStep("Model", "generation", role.id, async () => {
        await delay(role.id.endsWith("1") ? 10 : 1);
        return { apiKey: "secret-value", text: "Bearer secret-value" };
      });
      await collectRetailerEvidence(["http://example.test/path?token=secret-value"], {
        brief, signal: new AbortController().signal, activity: () => {},
      });
      return { candidates: [{ name: role.name, reason: "Example", url: "https://example.com/" + role.id }] };
    },
    review: async (_role, _brief, candidates) => ({
      gifts: [], notes: [], rejected: candidates.map(c => ({ candidateId: c.candidateId, reason: "Unconfirmed stock" })),
    }),
  }));
  const nodes = trace.finish("complete", team);
  await telemetry.finish(attempt, "complete", 0, [], nodes);
  assert.ok(sent.every(s => s.traceId === attempt.traceId && s.endTimeUnixNano >= s.startTimeUnixNano));
  const attr = (s, key) => s.attributes.find(x => x.key === "langfuse." + key)?.value.stringValue;
  assert.ok(sent.every(s => attr(s, "session.id") === "example-run"));
  assert.match(attr(sent[0], "observation.input"), /coffee/);
  assert.match(attr(sent[0], "observation.output"), /Unconfirmed stock/);
  assert.doesNotMatch(JSON.stringify(sent), /owner@example|secret-value|provider payload/);
  const scouts = sent.filter(s => s.name.startsWith("Scout ·"));
  assert.equal(scouts.length, 2);
  for (const scout of scouts) {
    const children = sent.filter(s => s.parentSpanId === scout.spanId);
    assert.equal(children.find(s => s.name === "Model").parentSpanId, scout.spanId);
    assert.equal(attr(children.find(s => s.name.startsWith("Retailer ·")), "observation.status_message"), "Invalid or disallowed retailer URL");
  }
  assert.equal(sent.filter(s => s.name.startsWith("Rejected ·")).length, 2);
  assert.equal(sent.find(s => s.name === "Team planner").status.code, 2);
  assert.equal(attr(sent[0], "observation.level"), "WARNING");
});

test("stops and model failures retain distinct trace statuses", async () => {
  for (const [status, level] of [["stopped", "WARNING"], ["failed", "ERROR"]]) {
    const trace = startSearchTrace({ traceId: "1".repeat(32), start: Date.now() }, "run", {});
    const error = new Error("budget exceeded");
    await assert.rejects(trace.run(() => traceStep("agent", "agent", {}, () => { throw error; })));
    const [root, child] = trace.finish(status, { gifts: [] }, error);
    assert.ok(root.attributes.some(a => a.key === "langfuse.observation.level" && a.value.stringValue === level));
    assert.equal(child.status.message, "Model budget exceeded");
  }
});

test("saved links accept one run identifier and reject malformed or ambiguous links", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const read = query => linkedRunId(new URL("https://example.test/app" + query));
  assert.equal(read("?demo=coffee"), null);
  assert.equal(read("?source=test&runId=" + id), id);
  for (const query of ["?runId=", "?runId=../other", "?runId=" + id + "&runId=" + id]) {
    assert.equal(read(query), "");
  }
});

test("embedded run navigation preserves unrelated parameters, ignores spoofed messages and restores history", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const sent = [], restored = [];
  const mount = "/apps/gift-search", origin = "https://example.test";
  const parent = { postMessage: (data, target) => { assert.equal(target, origin); sent.push(data); } };
  let receive, reloads = 0;
  const page = {
    parent, location: { origin, href: origin + mount + "?source=test&demo=sample", reload: () => reloads++ },
    history: { replaceState: (_, __, href) => restored.push(href) },
    addEventListener: (type, handler) => { assert.equal(type, "message"); receive = handler; },
  };
  const links = connectRunLinks(page, mount);
  assert.equal(links.initial, null);
  assert.equal(sent[0].type, "caipe.agenticApp.bridge.connect.v1");
  links.select(id);
  links.select(id);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].href, mount + "?source=test&runId=" + id);
  assert.equal(sent[1].history, "push");
  const data = { ...sent[1], type: "caipe.agenticApp.navigation.v1" };
  receive({ source: parent, origin, data });
  const back = { ...data, href: mount + "?source=test" };
  receive({ source: {}, origin, data: back });
  receive({ source: parent, origin: "https://other.example.test", data: back });
  for (const href of ["/another-app", "//other.example.test" + mount, "javascript:alert(1)"]) {
    receive({ source: parent, origin, data: { ...back, href } });
  }
  assert.equal(reloads, 0);
  receive({ source: parent, origin, data: back });
  assert.deepEqual(restored, [origin + back.href]);
  assert.equal(reloads, 1);
  receive({ source: parent, origin, data });
  assert.equal(reloads, 2);
  links.select(null, { replace: true });
  assert.equal(sent.at(-1).href, back.href);
  assert.equal(sent.at(-1).history, "replace");
});

test("automatic restore respects bookmarks, fresh searches, demos and imported reports", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const app = "https://example.test/apps/gift-search";
  function open(query) {
    const routes = [];
    const page = {
      location: new URL(app + query), addEventListener() {},
      history: {
        pushState: (_, __, href) => routes.push(["push", href]),
        replaceState: (_, __, href) => routes.push(["replace", href]),
      },
    };
    page.parent = page;
    return { links: connectRunLinks(page, "/apps/gift-search"), routes };
  }
  const { links, routes } = open("?source=test");
  assert.equal(links.restoreLatest, true);
  links.select(id, { replace: true });
  links.select(null, { fresh: true });
  links.select(id);
  assert.deepEqual(routes, [
    ["replace", app + "?source=test&runId=" + id],
    ["push", app + "?source=test&new=1"],
    ["push", app + "?source=test&runId=" + id],
  ]);
  for (const query of ["?new=1", "?demo=sample", "#report=sample", "?runId=invalid", "?runId=" + id]) {
    assert.equal(open(query).links.restoreLatest, false, query);
  }
});
