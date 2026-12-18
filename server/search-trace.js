import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";

const scope = new AsyncLocalStorage();
const spanId = () => randomBytes(8).toString("hex");
const secrets = Object.entries(process.env)
  .filter(([key, value]) => /KEY|TOKEN|PASSWORD|SECRET|CREDENTIAL/.test(key) && value.length >= 8)
  .map(([, value]) => value);

function scrub(text) {
  for (const secret of secrets) if (text.includes(secret)) text = text.replaceAll(secret, "[redacted]");
  return text.replace(/(https?:\/\/)[^\s/]+@/gi, "$1")
    .replace(/([?&](?:[^&=\s]*?(?:key|token|signature|credential|password)|sig|auth)=)[^&#\s"']+/gi, "$1[redacted]")
    .replace(/(["']?(?:api[_-]?key|secret[_-]?key|password|access[_-]?token|auth[_-]?token|cookie)["']?\s*[:=]\s*["']?)[^\s"'&,}]+/gi, "$1[redacted]")
    .replace(/\b(?:Bearer|Basic)\s+[a-z\d._~+/=-]+|\b(?:sk-|pk-lf-|AKIA|ASIA)[a-z\d_-]{12,}/gi, "[redacted]")
    .replace(/[\w.+-]{1,100}@[\w.-]{1,253}\.[a-z]{2,}/gi, "[email]");
}

function encode(value) {
  try {
    const json = JSON.stringify(value, (key, item) => {
      if (/^(?:authorization|cookie|password|secret|api[_-]?key|access[_-]?token|account|email|userId)$/i.test(key)) return "[redacted]";
      if (item instanceof Set) return [...item];
      return typeof item === "string" ? scrub(item) : item;
    });
    if (!json) return undefined;
    return json.length <= 64000 ? json : JSON.stringify({ truncated: true, excerpt: json.slice(0, 63000) });
  } catch {
    return JSON.stringify({ unavailable: true });
  }
}

export function failureReason(error) {
  if (error?.traceReason) return scrub(error.traceReason);
  const status = error?.$metadata?.httpStatusCode;
  const code = error?.name === "AbortError" ? error.name : error?.code ?? error?.cause?.code ?? error?.name;
  const text = String(error?.message ?? "");
  if (/budget.?exceeded|exceeded.*budget|budget limit/i.test(text)) return "Model budget exceeded";
  if (/rate.limit|throttl|too many requests/i.test(text) || status === 429) return "Rate limited (HTTP 429)";
  if (/timed? ?out|timeout/i.test(text) || code === "TimeoutError") return "Request timed out";
  if (code === "AbortError") return "Request cancelled";
  if (Number.isInteger(status)) return "Provider returned HTTP " + status;
  if (/^(?:E[A-Z_]+|ERR_[A-Z_]+|UND_ERR_[A-Z_]+|[A-Za-z]+Exception)$/.test(code)) return code;
  // Never export arbitrary upstream error bodies, stacks or request headers.
  if (/^(The (retailer|planner|scout|research role)|Claude (Code |did )|Sign in with|Invalid |Could not |No |Model |Request )/.test(text)) {
    return scrub(text.split("\n")[0].slice(0, 240));
  }
  return "Operation failed";
}

export function traceInfo(fields) {
  const current = scope.getStore();
  if (current) Object.assign(current.node, fields);
}

export function traceFailure(reason) {
  traceInfo({ level: "ERROR", reason });
}

export async function traceStep(name, type, input, run, output = value => value) {
  const parent = scope.getStore();
  if (!parent) return run();
  const node = { name, type, id: spanId(), parent: parent.node.id, start: Date.now(), input: encode(input) };
  parent.nodes.push(node);
  try {
    const result = await scope.run({ node, nodes: parent.nodes }, run);
    try { node.output = encode(output(result)); } catch { node.output = undefined; }
    return result;
  } catch (error) {
    node.level = "ERROR";
    node.reason ??= failureReason(error);
    throw error;
  } finally {
    node.end = Date.now();
  }
}

export function startSearchTrace(attempt, runId, input) {
  const root = { id: attempt.traceId.slice(-16), start: attempt.start, type: "chain", name: "Gift Search", input: encode(input) };
  const nodes = [root];
  return {
    run: (fn) => scope.run({ node: root, nodes }, fn),
    finish(status, report, failure) {
      const counts = Object.create(null);
      for (const node of nodes) if (node.level === "ERROR") {
        const key = scrub(node.reason || "Operation failed");
        counts[key] = (counts[key] ?? 0) + 1;
      }
      const completed = status === "complete";
      const summary = completed ? report.gifts.length + " verified gifts, " + (report.leads?.length ?? 0) + " unverified leads"
        : status === "stopped" ? "Stopped by user" : failureReason(failure);
      root.end = Date.now();
      root.output = encode({ status, summary, failures: counts, ...(completed ? { report } : { lastCheckpoint: report }) });
      root.reason = summary;
      root.level = status === "failed" ? "ERROR" : !completed || !report.gifts.length || Object.keys(counts).length ? "WARNING" : "DEFAULT";
      return nodes.map(node => {
        const attrs = {
          "langfuse.session.id": runId,
          "langfuse.observation.type": node.type,
          "langfuse.observation.level": node.level ?? "DEFAULT",
          "langfuse.observation.status_message": node.reason && scrub(node.reason),
          "langfuse.observation.input": node.input,
          "langfuse.observation.output": node.output,
          "langfuse.observation.model.name": node.model,
          "langfuse.observation.usage_details": encode(node.usage),
          "langfuse.observation.metadata.httpStatus": node.httpStatus && String(node.httpStatus),
          "langfuse.observation.metadata.attempts": node.attempts && String(node.attempts),
        };
        return {
          traceId: attempt.traceId, spanId: node.id, parentSpanId: node.parent, kind: 1,
          name: scrub(node.name).slice(0, 160), startTimeUnixNano: node.start + "000000",
          endTimeUnixNano: Math.max(node.start + 1, node.end ?? root.end) + "000000",
          attributes: Object.entries(attrs).filter(([, value]) => value !== undefined)
            .map(([key, stringValue]) => ({ key, value: { stringValue } })),
          status: node.level === "ERROR" ? { code: 2, message: scrub(node.reason) } : { code: 1 },
        };
      });
    },
  };
}
