import { randomUUID } from "node:crypto";

export function createTelemetry(env = process.env, send = fetch) {
  if (env.GIFT_SEARCH_TRACING !== "1") return null;
  const host = env.LANGFUSE_HOST?.trim();
  const publicKey = env.LANGFUSE_PUBLIC_KEY?.trim();
  const secret = env.LANGFUSE_SECRET_KEY?.trim();
  if (!host || !publicKey || !secret || !URL.canParse(host)) return null;
  const url = new URL(host);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
  const environment = env.GIFT_SEARCH_ENVIRONMENT || "default";
  if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(environment)) return null;
  const authorization = "Basic " + Buffer.from(publicKey + ":" + secret).toString("base64");
  async function post(path, data) {
    const result = await send(host.replace(/\/+$/, "") + "/api/public/" + path, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4500),
      headers: { authorization, "content-type": "application/json" }, body: JSON.stringify(data),
    });
    if (!result.ok) throw new Error("Telemetry request failed.");
    const reply = await result.json();
    if (Number(reply.partialSuccess?.rejectedSpans) > 0) throw new Error("Trace rejected.");
    return reply;
  }

  function start() {
    return { traceId: randomUUID().replaceAll("-", ""), scoreId: randomUUID(), start: Date.now() };
  }

  const details = env.GIFT_SEARCH_TRACE_DETAILS === "1";
  async function finish(attempt, status, gifts, events = [], observations) {
    // Only aggregate explicitly recognized outcomes. Never attach application objects or raw exceptions.
    const outcome = ["complete", "failed", "stopped"].includes(status) ? status : "unknown";
    const attributes = {
      "langfuse.trace.name": "gift-search", "langfuse.environment": environment,
      "langfuse.trace.metadata.outcome": outcome,
      "langfuse.trace.metadata.gifts": Number.isSafeInteger(gifts) ? String(gifts) : "0",
      "langfuse.trace.metadata.scoutFailures": String(events.filter(e => e.kind === "scout-failure").length),
      "langfuse.trace.metadata.toolFailures": String(events.filter(e => e.kind === "claude-tool" && e.status === "failed").length),
    };
    const span = {
      name: "gift-search", kind: 1, traceId: attempt.traceId, spanId: attempt.traceId.slice(-16),
      startTimeUnixNano: attempt.start + "000000", endTimeUnixNano: Math.max(attempt.start + 1, Date.now()) + "000000",
      attributes: Object.entries(attributes).map(([key, stringValue]) => ({ key, value: { stringValue } })),
      status: { code: outcome === "failed" ? 2 : 1 },
    };
    const spans = details && observations?.length ? observations : [span];
    if (spans[0] !== span) {
      spans[0].attributes.push(...span.attributes);
      for (const child of spans.slice(1)) child.attributes.push(...span.attributes.slice(0, 2));
    }
    // Bound each OTLP request independently of the number of research turns.
    let batch = [], bytes = 0;
    async function flush() {
      const payload = { resourceSpans: [{
        resource: { attributes: [{ key: "service.name", value: { stringValue: "gift-search" } }] },
        scopeSpans: [{ scope: { name: "gift-search" }, spans: batch }],
      }] };
      await post("otel/v1/traces", payload);
      batch = [];
      bytes = 0;
    }
    for (const item of spans) {
      const size = Buffer.byteLength(JSON.stringify(item));
      if (batch.length && bytes + size > 750000) await flush();
      batch.push(item);
      bytes += size;
    }
    await flush();
  }

  async function rate(attempt, helpful) {
    if (typeof helpful !== "boolean") throw new Error("Invalid rating.");
    const result = await post("scores", {
      id: attempt.scoreId, traceId: attempt.traceId, name: "gift-search-helpful",
      environment, dataType: "BOOLEAN", value: Number(helpful),
    });
    if (result.id !== attempt.scoreId) throw new Error("Score was not acknowledged.");
  }
  return { start, finish, rate, details };
}
