const savedId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// A missing parameter allows automatic restoration. A malformed link must never
// fall back to the first item in the account's history.
export function linkedRunId(url) {
  const ids = url.searchParams.getAll("runId");
  if (!ids.length) return null;
  return ids.length === 1 && savedId.test(ids[0]) ? ids[0] : "";
}

export function connectRunLinks(page, mount) {
  const { location, history, parent } = page;
  const embedded = parent !== page;
  const envelope = { appId: "gift-search", version: "1.0" };
  let current = new URL(location.href);
  const send = (type, fields) => parent.postMessage({ ...envelope, type, ...fields }, location.origin);

  // Browser Back/Forward can switch runs even during a stream. Reload only
  // the app document so stale requests cannot overwrite the selected run.
  function restore(next) {
    if (linkedRunId(next) !== linkedRunId(current) || next.searchParams.get("new") !== current.searchParams.get("new")) {
      history.replaceState(null, "", next.href);
      location.reload();
    }
    current = next;
  }

  if (embedded) {
    page.addEventListener("message", ({ source, origin, data }) => {
      if (source !== parent || origin === "null" || origin !== location.origin ||
          data?.appId !== envelope.appId || data.version !== envelope.version ||
          data.type !== "caipe.agenticApp.navigation.v1" || typeof data.href !== "string") return;
      const next = URL.parse(data.href, location.origin);
      if (!next || next.origin !== origin || next.username || next.password || next.pathname !== mount) return;
      restore(next);
    });
    send("caipe.agenticApp.bridge.connect.v1");
  } else {
    page.addEventListener("popstate", () => restore(new URL(location.href)));
  }

  return {
    initial: linkedRunId(current),
    restoreLatest: !current.searchParams.has("runId") && current.searchParams.get("new") !== "1" &&
      !current.searchParams.has("demo") && !current.hash.startsWith("#report="),
    select(id, { replace = false, fresh = false } = {}) {
      if (id !== null && !savedId.test(id)) return;
      if (linkedRunId(current) === id && fresh === (current.searchParams.get("new") === "1")) return;
      const next = new URL(current);
      if (fresh) {
        next.searchParams.set("new", "1");
        next.searchParams.delete("demo");
      } else next.searchParams.delete("new");
      if (id === null) next.searchParams.delete("runId");
      else {
        next.searchParams.delete("demo");
        next.searchParams.set("runId", id);
      }
      if (next.hash.startsWith("#report=")) next.hash = "";
      current = next;
      if (embedded) {
        send("caipe.agenticApp.navigate.v1", { href: mount + next.search + next.hash, history: replace ? "replace" : "push" });
      } else if (replace) history.replaceState(null, "", next.href);
      else history.pushState(null, "", next.href);
    },
  };
}
