import { examples, runSample, sampleImage } from "./sample.js";
import { createDemoRun, demoScenarios } from "./demos.js";
import { formatMoney, giftThumbnailKey, productUrl, shoppingThumbnail, usdPriceBand, usdPriceBandLabels, usdPriceComparisonCap, validBrief, validateReport } from "./report.js";
import { consumeEvents, finishTeam, recentResearchNotes, replayTimeline, researchMemory, resetTeam, showTeamEvent, showTimelineForMode, stopTeam } from "./team.js";
import { enableChat } from "./chat.js";
import { enableShareResults } from "./share.js";
import { connectRunLinks } from "./run-links.js";

const select = (id) => document.getElementById(id);
const form = select("gift-form");
const recipientChoice = select("recipient");
const customRecipient = select("custom-recipient");
const interestsInput = select("interests");
const budgetInput = select("budget");
const priceComparison = select("compare-price-bands");
const interestSuggestions = document.querySelectorAll("[data-interest]");
const surprise = select("surprise-brief");
const briefStatus = select("brief-status");
const cards = select("cards");
const sort = select("sort");
const searchMode = select("search-mode");
const demoMode = select("demo-mode");
const demoOptions = select("demo-options");
const runDemo = select("run-demo");
const harnessChoice = select("run-harness");
const savedRuns = select("saved-runs");
const region = select("region");
const dialog = select("gift-detail");
const linkInspection = select("link-inspection");
const refineDialog = select("refine-dialog");
const refineForm = select("refine-form");
const appMount = document.querySelector('meta[name="gift-search-mount"]')?.content;
const runLinks = appMount ? connectRunLinks(window, appMount) : null;
const bookmarkedRun = runLinks?.initial ?? null;
const wipedSessionKey = "gift-search-session-wiped";
const liveApi = (path) => `${appMount ?? "."}/api/${path}`;
const reportFragment = "#report=";
const teamIntroduction = "";
const regionCurrencies = { US: "USD", CA: "CAD", GB: "GBP", AU: "AUD", DE: "EUR", FR: "EUR", IN: "INR", JP: "JPY" };
const modeDescriptions = {
  sample: "Demo results",
  live: "Live results · Prices can change",
  ideas: "Unverified ideas",
};
const exampleBriefs = Object.values(examples);

let liveReady = false;
let report = runSample(readBrief());
let reportVisible = false;
let running = false;
let harnessMode = false;
let historyEnabled = false;
let retailerThumbnails = false;
let wipeEnabled = false;
let loadingRun = false;
let restoreLatest = Boolean(runLinks?.restoreLatest);
function keepDraft() {
  restoreLatest = false;
}
form.addEventListener("input", keepDraft);
form.addEventListener("click", keepDraft);
surprise.addEventListener("click", keepDraft);
let loadedRun;
let displayedRunId;
let refinementSource;
const harnessOptions = new Map();
let activeSearch;
let lastRun;
let budgetBeforeComparison;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function price(gift) {
  return gift.price === null ? "Price unknown" : formatMoney(gift.price, report.brief.currency);
}

function inspectLink(destination) {
  const url = URL.parse(destination);
  if (!url || !["https:", "http:", "mailto:"].includes(url.protocol) || url.username || url.password) return;
  select("link-inspection-host").textContent = url.host || "Email link";
  select("link-inspection-url").textContent = url.href;
  select("open-inspected-link").href = url.href;
  linkInspection.showModal();
}

function inspectLinkButton(url, name, iconOnly = false) {
  const button = element("button", iconOnly ? "text-link inspect-card-link" : "text-link", iconOnly ? "ⓘ" : "ⓘ Inspect link");
  button.type = "button";
  button.title = "Inspect link";
  button.setAttribute("aria-label", `Inspect link for ${name}`);
  button.addEventListener("click", () => inspectLink(url));
  return button;
}

function openGift(gift) {
  select("detail-category").textContent = gift.category;
  select("detail-title").textContent = gift.name;
  select("detail-price").textContent = [price(gift), gift.merchant].filter(Boolean).join(" · ");
  select("detail-reason").textContent = gift.reason;
  const caveat = select("detail-caveat");
  caveat.textContent = gift.caveat;
  caveat.hidden = !gift.caveat;
  const inspect = select("detail-inspect");
  const url = productUrl(gift.url);
  inspect.hidden = !url;
  inspect.onclick = url ? () => inspectLink(url) : null;
  dialog.showModal();
}

function appendThumbnail(card, imageUrl, fallback) {
  const source = shoppingThumbnail(imageUrl)?.href ?? fallback;
  if (!source) return;
  const photo = element("img", "card-thumbnail");
  photo.alt = "";
  photo.loading = "lazy";
  photo.referrerPolicy = "no-referrer";
  photo.addEventListener("error", () => {
    if (fallback && photo.getAttribute("src") !== fallback) photo.src = fallback;
    else photo.remove();
  });
  photo.src = source;
  card.append(photo);
}

function buildCard(gift, heading = "h3") {
  const card = element("article", "gift-card");
  const image = report.mode === "sample" ? sampleImage(gift.name) : -1;
  if (image >= 0) {
    const photo = element("div", `card-photo photo-${image}`);
    photo.setAttribute("aria-hidden", "true");
    card.append(photo);
  }
  if (report.mode === "live") {
    const index = report.gifts.indexOf(gift);
    const fallback = retailerThumbnails && displayedRunId && gift.url && index >= 0 && index < 5
      ? liveApi(`runs/${encodeURIComponent(displayedRunId)}/gifts/${index}/thumbnail/${giftThumbnailKey(gift.url)}`) : undefined;
    appendThumbnail(card, gift.imageUrl, fallback);
  }

  const body = element("div", "card-body");
  const title = element(heading, "", gift.name);
  const category = element("p", "card-category", [gift.category, gift.merchant].filter(Boolean).join(" · "));
  const reason = element("p", "card-reason", gift.reason);
  const footer = element("div", "card-footer");
  const cost = element("span", "card-price", price(gift));
  const details = element("button", "text-link", "Details →");
  details.type = "button";
  details.setAttribute("aria-label", `Details for ${gift.name}`);
  details.addEventListener("click", () => openGift(gift));
  const actions = element("div", "card-actions");
  const url = productUrl(gift.url);
  if (url) actions.append(inspectLinkButton(url, gift.name, true));
  actions.append(details);
  footer.append(cost, actions);
  body.append(category, title, reason, footer);
  card.append(body);
  return card;
}

function buildLeadCard(lead) {
  const card = element("article", "gift-card");
  appendThumbnail(card, lead.imageUrl);
  const body = element("div", "card-body");
  const source = lead.fromShopping ? "Google Shopping" : "Web discovery";
  const category = element("p", "card-category idea-source");
  category.append(
    select(lead.fromShopping ? "shopping-icon" : "web-icon").content.cloneNode(true),
    [source, lead.merchant].filter(Boolean).join(" · "),
  );
  body.append(category, element("h4", "", lead.name));
  if (lead.listedPrice) body.append(element("p", "card-reason", `Shopping estimate · ${lead.listedPrice}`));
  body.append(element("p", "card-reason", lead.review));
  const url = productUrl(lead.url);
  if (url) {
    const footer = element("div", "card-footer");
    footer.append(inspectLinkButton(url, lead.name));
    body.append(footer);
  }
  card.append(body);
  return card;
}

function sortedGifts() {
  if (sort.value === "recommended") return report.gifts;
  const direction = sort.value === "price-low" ? 1 : -1;
  return [...report.gifts].sort((first, second) => {
    if (first.price === null) return second.price === null ? 0 : 1;
    if (second.price === null) return -1;
    return direction * (first.price - second.price);
  });
}

function renderGiftCards() {
  const gifts = sortedGifts();
  const compare = report.brief.comparePriceBands === true;
  cards.classList.toggle("card-grid", !compare);
  if (!compare) {
    cards.replaceChildren(...gifts.map((gift) => buildCard(gift)));
    return;
  }
  const groups = usdPriceBandLabels.map((label, band) => ({ label, band }));
  if (sort.value === "price-high") groups.reverse();
  groups.push({ label: "Other gifts", band: null });
  cards.replaceChildren(...groups.flatMap(({ label, band }) => {
    const matches = gifts.filter(({ price }) => usdPriceBand(price) === band);
    if (!matches.length && (!gifts.length || band === 0 || band === null)) return [];
    const section = element("section", "price-band");
    section.append(element("h3", "", label));
    if (matches.length) {
      const grid = element("div", "card-grid");
      grid.replaceChildren(...matches.map((gift) => buildCard(gift, "h4")));
      section.append(grid);
    } else {
      const message = report.mode === "live" ? "No verified gifts in this range." : "No gifts in this range.";
      section.append(element("p", "price-band-empty", message));
    }
    return [section];
  }));
}

function render() {
  const { mode, brief, gifts, notes, checkedOn, discovery, leads = [] } = report;
  select("mode-description").textContent = checkedOn
    ? `Checked ${checkedOn} · Prices can change` : modeDescriptions[mode];
  const matchesMode = (mode === "sample") === demoMode.checked;
  select("results-display").hidden = !reportVisible || (!matchesMode && !form.hidden);
  const budget = brief.budget === null ? "" : ` · Up to ${formatMoney(brief.budget, brief.currency)} ${brief.currency}`;
  const details = [brief.recipient, brief.occasion].filter(Boolean).join(" · ");
  const resultType = mode === "live" ? (gifts.length === 1 ? "verified gift" : "verified gifts")
    : (gifts.length === 1 ? "idea" : "ideas");
  const ideaCount = leads.length ? `${leads.length} unverified ${leads.length === 1 ? "idea" : "ideas"}` : "";
  select("summary").textContent = [`${gifts.length} ${resultType}`, ideaCount, details].filter(Boolean).join(" · ") + budget;
  const discoveryStatus = select("discovery-status");
  const sampleAlternatives = select("sample-alternatives");
  sampleAlternatives.hidden = mode !== "sample" || !discovery;
  sampleAlternatives.textContent = sampleAlternatives.hidden ? "" : discovery;
  discoveryStatus.hidden = !discovery || !sampleAlternatives.hidden;
  discoveryStatus.textContent = discovery ?? "";
  select("link-advice").hidden = ![...gifts, ...leads].some(({ url }) => productUrl(url));
  renderGiftCards();
  select("share-results").disabled = !gifts.length && !leads.length;
  select("research-leads").hidden = !leads.length;
  select("idea-count").textContent = String(leads.length);
  select("lead-cards").replaceChildren(...leads.map(buildLeadCard));
  select("empty").hidden = gifts.length > 0 || leads.length > 0;
  select("empty-title").textContent = mode === "live" ? "No verified gifts" : "No matching gifts";
  select("empty-message").textContent = mode === "sample"
    ? "Try a higher budget or fewer exclusions."
    : "See run notes or try a broader search.";
  sort.disabled = gifts.length < 2;
  const notesList = select("run-notes");
  notesList.replaceChildren(...notes.map((note) => element("li", "", note)));
  notesList.hidden = !notes.length || (mode === "sample" && notes.length === 1 && notes[0] === examplesNote);
  select("run-details").hidden = discoveryStatus.hidden && notesList.hidden;
}

const examplesNote = report.notes[0];

function message(text = "") {
  const banner = select("message");
  banner.hidden = !text;
  banner.textContent = text;
}

function searchesLive() {
  return liveReady && !demoMode.checked;
}

function updateSearchButton() {
  select("search-button").disabled = !searchesLive() && !demoMode.checked;
  select("search-label").textContent = running ? "Searching…" : demoMode.checked ? "Find sample gifts" : "Find gifts";
}

function updateMode() {
  const liveSearch = searchesLive();
  select("demo-controls").hidden = !demoMode.checked;
  select("region-field").hidden = !liveSearch;
  region.disabled = !liveSearch;
  updateBudgetCurrency();
  const showResearchTurns = harnessMode && liveSearch;
  select("harness-setting").hidden = !showResearchTurns;
  select("research-setting").hidden = !showResearchTurns;
  select("research-turns").disabled = !showResearchTurns;
  select("search-availability").hidden = liveSearch || demoMode.checked;
  select("search-history").hidden = !historyEnabled || !liveSearch;
  select("new-search").hidden = historyEnabled && liveSearch;
  select("wipe-session").hidden = !wipeEnabled;
  updateChatVisibility();
  updateTeamActions();
  updateSearchButton();
}

function updateRecipient() {
  const custom = recipientChoice.value === "";
  select("custom-recipient-field").hidden = !custom;
  customRecipient.disabled = !custom;
}

const wipeDialog = select("wipe-dialog");
const confirmWipe = select("confirm-wipe");
select("wipe-session").addEventListener("click", () => {
  select("wipe-status").textContent = "";
  wipeDialog.showModal();
});
select("cancel-wipe").addEventListener("click", () => wipeDialog.close());
wipeDialog.addEventListener("cancel", (event) => {
  if (confirmWipe.disabled) event.preventDefault();
});
select("wipe-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (confirmWipe.disabled || !wipeEnabled) return;
  const cancel = select("cancel-wipe");
  const status = select("wipe-status");
  confirmWipe.disabled = cancel.disabled = true;
  status.textContent = "Wiping session…";
  try {
    const response = await fetch(liveApi("session/wipe"), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    const result = response.headers.get("Content-Type")?.includes("application/json") ? await response.json() : null;
    if (!response.ok || result?.wiped !== true) throw new Error(result?.error || "Session wipe failed. Try again.");
    try {
      sessionStorage.setItem(wipedSessionKey, "1");
    } catch {
      // Keep clearing the tab even when browser storage is unavailable.
    }
    runLinks?.select(null, { replace: true });
    history.replaceState(null, "", location.pathname);
    location.reload();
  } catch (error) {
    status.textContent = error.message || "Session wipe failed. Try again.";
    confirmWipe.disabled = cancel.disabled = false;
  }
});

function readBrief() {
  const destination = searchesLive() ? region.selectedOptions[0] : region.options[0];
  return {
    recipient: recipientChoice.value || customRecipient.value.trim(),
    occasion: select("occasion").value,
    interests: interestsInput.value.trim(),
    budget: budgetInput.valueAsNumber,
    currency: regionCurrencies[destination.value],
    region: destination.text,
    neededBy: select("neededBy").value || null,
    exclude: select("exclude").value.trim(),
    ...(priceComparison.checked && { comparePriceBands: true }),
  };
}

function updateBudgetCurrency() {
  const currency = regionCurrencies[searchesLive() ? region.value : "US"];
  select("budget-currency").textContent = currency;
  const inDollars = currency === "USD";
  budgetInput.min = inDollars ? budgetInput.defaultValue : "1";
  select("price-comparison-control").hidden = !inDollars;
  if (!inDollars && priceComparison.checked) {
    priceComparison.checked = false;
    updateBudgetLimit();
  }
}

function updateBudgetLimit() {
  if (priceComparison.checked) {
    budgetBeforeComparison = budgetInput.value;
    budgetInput.value = usdPriceComparisonCap;
  } else if (budgetBeforeComparison !== undefined) {
    budgetInput.value = budgetBeforeComparison;
    budgetBeforeComparison = undefined;
  }
  budgetInput.readOnly = priceComparison.checked;
}

const feedback = select("feedback");
const feedbackStatus = select("feedback-status");
let ratingTarget;

function showFeedback(runId, version) {
  ratingTarget = runId && version ? { runId, version } : null;
  feedback.hidden = !ratingTarget;
  feedbackStatus.textContent = ratingTarget ? "Were these results helpful?" : "";
  for (const [index, button] of feedback.querySelectorAll("button").entries()) {
    button.disabled = false;
    button.hidden = false;
    button.onclick = () => submitFeedback(index === 0);
  }
}

async function submitFeedback(helpful) {
  const current = ratingTarget;
  if (!current || running || current.runId !== displayedRunId) return;
  const buttons = feedback.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  feedbackStatus.textContent = "Sending…";
  try {
    const response = await fetch(liveApi("feedback"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...current, helpful }),
    });
    if (current !== ratingTarget) return;
    if (!response.ok || !(await response.json()).saved) throw new Error();
    if (current !== ratingTarget) return;
    feedbackStatus.textContent = "Thanks for your feedback!";
    for (const button of buttons) button.hidden = true;
  } catch {
    if (current !== ratingTarget) return;
    feedbackStatus.textContent = "Couldn’t send feedback. Try again.";
    for (const button of buttons) button.disabled = false;
  }
}

function showReport(nextReport, { runId, feedbackVersion, visible = true } = {}) {
  report = nextReport;
  reportVisible = visible;
  displayedRunId = runId;
  showFeedback(runId, feedbackVersion);
  sort.value = "recommended";
  render();
}

function showSampleBrief(brief) {
  resetTeam(teamIntroduction);
  showReport(runSample(brief));
}

function showReportBrief(brief, focus) {
  const fields = [
    ["Recipient", brief.recipient],
    ["Occasion", brief.occasion],
    ["Interests", brief.interests],
    ["Max budget", brief.budget === null ? "" : `${formatMoney(brief.budget, brief.currency)} ${brief.currency}`],
    ["Ship to", brief.region],
    ["Needed by", brief.neededBy],
    ["Exclusions", brief.exclude],
    ["Research focus", focus],
  ];
  const list = select("report-brief-fields");
  list.replaceChildren(...fields.filter(([, value]) => value).map(([label, value]) => {
    const row = element("div");
    row.append(element("dt", "", label), element("dd", "", value));
    return row;
  }));
  form.hidden = true;
  surprise.hidden = true;
  briefStatus.textContent = "";
  select("report-brief").hidden = false;
}

function openReport(nextReport, saved) {
  const { brief } = validateReport(nextReport);
  resetTeam(teamIntroduction);
  showReportBrief(brief, saved?.refinementFocus);
  loadedRun = undefined;
  select("resume-run").hidden = true;
  showReport(nextReport, { runId: saved?.id, feedbackVersion: saved?.feedbackVersion });
}

function showBriefForm() {
  if (history.state?.giftReport) history.replaceState(null, "", location.href);
  form.hidden = false;
  surprise.hidden = false;
  loadedRun = undefined;
  select("resume-run").hidden = true;
  select("report-brief").hidden = true;
  updateMode();
}

function newSearch() {
  if (running || loadingRun) return;
  keepDraft();
  runLinks?.select(null, { fresh: true });
  const harness = harnessChoice.value;
  form.reset();
  harnessChoice.value = harness;
  budgetBeforeComparison = undefined;
  updateBudgetLimit();
  updateRecipient();
  clearBriefFeedback();
  lastRun = undefined;
  select("history-status").textContent = "";
  showBriefForm();
  resetTeam(teamIntroduction);
  showReport(runSample(readBrief()), { visible: false });
  select("recipient").focus();
}

select("new-search").addEventListener("click", newSearch);
select("fresh-search").addEventListener("click", newSearch);

function openInitialReport() {
  const linked = location.hash.startsWith(reportFragment);
  try {
    const embedded = select("initial-report")?.textContent;
    if (embedded) openReport(JSON.parse(embedded));
    else if (linked) {
      const nextReport = JSON.parse(decodeURIComponent(location.hash.slice(reportFragment.length)));
      openReport(nextReport);
      history.replaceState({ giftReport: nextReport }, "", location.pathname + location.search);
    } else if (history.state?.giftReport) openReport(history.state.giftReport);
  } catch {
    if (linked) history.replaceState(null, "", location.pathname + location.search);
    message("The dashboard could not load the gift report.");
  }
}

window.addEventListener("hashchange", () => {
  if (location.hash.startsWith(reportFragment)) openInitialReport();
});

function setRunning(value) {
  running = value;
  feedback.hidden = value || !ratingTarget;
  select("brief-fields").disabled = value;
  surprise.disabled = value;
  updateTeamActions();
  updateSearchButton();
  cards.setAttribute("aria-busy", String(value));
}

function updateTeamActions() {
  searchMode.disabled = demoMode.disabled = running || loadingRun;
  select("demo-scenarios").disabled = runDemo.disabled = select("replay-run").disabled = running;
  select("replay-run").hidden = demoMode.checked || !lastRun?.events.length;
  const stop = select("stop-run");
  stop.hidden = !activeSearch;
  stop.disabled = Boolean(activeSearch?.stopping);
  stop.textContent = activeSearch?.stopping ? "Stopping…" : "Stop";
  savedRuns.disabled = running || loadingRun || !savedRuns.options.length;
  select("load-run").disabled = savedRuns.disabled;
  select("resume-run").hidden = !loadedRun || !searchesLive();
  const canResume = searchesLive() && loadedRun && loadedRun.status !== "running" && harnessOptions.get(loadedRun.harness)?.available;
  select("continue-run").disabled = running || loadingRun || !canResume;
  select("additional-turns").disabled = running || loadingRun || !canResume;
  select("new-search").disabled = select("fresh-search").disabled = running || loadingRun;
  select("refine-search").disabled = running || loadingRun;
}

select("stop-run").addEventListener("click", async () => {
  const search = activeSearch;
  if (!search || search.stopping) return;
  search.stopping = true;
  updateTeamActions();
  try {
    const response = await fetch(liveApi("search"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "stop", targetRunId: search.id, attemptId: search.attemptId }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok || !(await response.json()).stopping) throw new Error("Stop unavailable");
  } catch {
    if (activeSearch !== search) return;
    search.stopping = false;
    updateTeamActions();
    message("Could not confirm Stop. Try again or check Search history.");
  }
});

function selectedHarness(id = harnessChoice.value) {
  return harnessOptions.get(id) ?? { id: "claude", label: "Claude Code" };
}

function updateChatVisibility() {
  select("chat-dock").hidden = !searchesLive() || !harnessOptions.get(harnessChoice.value)?.available;
}

function restoreTimeline(label, events, harness) {
  resetTeam(label, { expand: true, consoleLabel: `${harness.label} console` });
  for (const event of events) showTeamEvent(event);
}

async function readHistory(path) {
  const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not load saved runs.");
  return data;
}

async function refreshHistory(preferred = savedRuns.value) {
  if (!historyEnabled) return;
  const status = select("history-status");
  try {
    const runs = await readHistory(liveApi("runs"));
    const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" });
    savedRuns.replaceChildren(...runs.map((run) => new Option(
      [formatDate.format(new Date(run.updatedAt)), run.recipient, run.occasion,
        run.interests?.slice(0, 64), run.status, selectedHarness(run.harness).label].filter(Boolean).join(" · "),
      run.id,
    )));
    if (runs.some(({ id }) => id === preferred)) savedRuns.value = preferred;
    const active = runs.find((run) => run.status === "running");
    if (active && !running && !loadedRun) {
      savedRuns.value = active.id;
      status.textContent = "Search in progress. Load it to follow progress or stop it.";
    } else if (!loadedRun) status.textContent = runs.length ? "" : "No saved searches yet.";
    return active ?? runs[0];
  } catch {
    status.textContent = "Could not load saved runs.";
  } finally {
    updateTeamActions();
  }
}

window.addEventListener("online", () => {
  if (!running && !loadingRun) void refreshHistory();
});

async function followSavedRun(saved) {
  const status = select("history-status");
  const path = liveApi(`runs/${encodeURIComponent(saved.id)}`);
  if (saved.status === "running") {
    const harness = selectedHarness(saved.harness);
    restoreTimeline(`Research in progress · ${harness.label}`, saved.events, harness);
    showReportBrief(saved.report.brief, saved.refinementFocus);
    showReport(saved.report, { runId: saved.id, visible: saved.completedTurns > 0 });
    status.textContent = "Search in progress. Results will appear here when ready.";
    if (saved.attemptId && !activeSearch) {
      activeSearch = { id: saved.id, attemptId: saved.attemptId };
    }
    setRunning(true);
    while (saved.status === "running") {
      if (activeSearch && activeSearch.attemptId !== saved.attemptId) {
        message("This search has restarted. Load the latest run from Past searches.");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
      saved = await readHistory(path);
    }
  }
  openReport(saved.report, saved);
  loadedRun = saved;
  if (harnessOptions.get(saved.harness)?.available) harnessChoice.value = saved.harness;
  updateChatVisibility();
  const harness = selectedHarness(saved.harness);
  restoreTimeline(`Saved ${harness.label} run`, saved.events, harness);
  if (saved.status === "complete") finishTeam(saved.report.gifts.length);
  else stopTeam();
  lastRun = { id: saved.id, feedbackVersion: saved.feedbackVersion, events: saved.events, report: saved.report, harness, completed: saved.status === "complete" };
  const summary = `${saved.completedTurns} ${saved.completedTurns === 1 ? "turn" : "turns"} saved.`;
  status.textContent = saved.status === "complete" ? summary : `Search ${saved.status}. ${summary} Continue from the last completed turn.`;
  select("additional-turns").value = "1";
  message();
}

async function loadSavedRun(id, { replace = false } = {}) {
  if (running || loadingRun || !id) return;
  keepDraft();
  loadingRun = true;
  select("brief-fields").disabled = surprise.disabled = true;
  select("history-status").textContent = "Loading saved search…";
  updateTeamActions();
  try {
    const saved = await readHistory(liveApi(`runs/${encodeURIComponent(id)}`));
    if (saved.id !== id) throw new Error("The saved run was not found.");
    runLinks?.select(saved.id, { replace });
    await followSavedRun(saved);
    if (replace && loadedRun?.status === "complete") {
      select("history-status").textContent = "Showing your latest search.";
    }
  } catch (error) {
    select("history-status").textContent = "";
    message(running ? "Connection lost. Check Past searches when you reconnect." : error.message);
  } finally {
    activeSearch = undefined;
    loadingRun = false;
    const refresh = !replace || running || !loadedRun;
    setRunning(false);
    if (refresh) void refreshHistory(id);
  }
}

select("load-run").addEventListener("click", () => loadSavedRun(savedRuns.value));

select("resume-run").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (running || loadingRun || !loadedRun || select("continue-run").disabled) return;
  const researchTurns = select("additional-turns").valueAsNumber;
  await startSearch({ runId: loadedRun.id, researchTurns }, loadedRun);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  await liveAvailability;
  if (running || loadingRun) return;
  message();
  briefStatus.textContent = "";
  const brief = readBrief();
  if (!validBrief(brief) || !brief.recipient) {
    message("Enter a recipient and a valid budget.");
    return;
  }
  if (!searchesLive()) {
    if (demoMode.checked) {
      showSampleBrief(brief);
      focusResultHeading("results-title");
    }
    return;
  }
  const researchTurns = select("research-turns").valueAsNumber;
  await startSearch(harnessMode ? { ...brief, researchTurns, harness: selectedHarness().id } : brief);
});

async function startSearch(body, saved) {
  const harness = selectedHarness(saved?.harness ?? body.harness);
  let runId = saved?.id;
  let completed, feedbackVersion;
  const events = saved?.events.slice(0, saved.committedEvents) ?? [];
  message();
  setRunning(true);
  if (harnessMode) restoreTimeline(`Live ${harness.label} run`, events, harness);
  try {
    const response = await fetch(liveApi("search"), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(harnessMode && { Accept: "application/x-ndjson" }) },
      body: JSON.stringify(body),
    });
    if (harnessMode && response.ok) {
      await consumeEvents(response, (event) => {
        if (event.kind === "report") {
          completed = validateReport(event.report);
          feedbackVersion = event.feedbackVersion;
        }
        else if (event.kind === "run-started") {
          runId = event.id;
          if (historyEnabled) runLinks?.select(runId);
          if (event.attemptId) {
            activeSearch = { id: runId, attemptId: event.attemptId };
            updateTeamActions();
            select("history-status").textContent = "Search in progress. Bookmark this page to come back to the results.";
          }
        } else if (event.kind === "stopped") {
          throw new Error("Search stopped.");
        } else {
          events.push(event);
          showTeamEvent(event);
        }
      });
      if (!completed) throw new Error("The agent team did not finish the shortlist.");
      if (body.refinement) {
        showReportBrief(completed.brief, body.refinement.focus);
        select("additional-turns").value = "1";
      }
      showReport(completed, { runId, feedbackVersion });
      finishTeam(completed.gifts.length);
      if (events.length) lastRun = { id: runId, feedbackVersion, events, report: completed, harness, completed: true };
    } else {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Live search could not finish.");
      showReport(validateReport(result));
    }
  } catch (error) {
    if (activeSearch && historyEnabled) {
      try {
        const current = await readHistory(liveApi(`runs/${encodeURIComponent(runId)}`));
        await followSavedRun(current);
        if (current.status === "failed") message(error.message);
      } catch {
        message("Connection lost. Check Past searches when you reconnect.");
      }
    } else {
      if (harnessMode && error instanceof TypeError) {
        message("Connection lost. Check Past searches before starting another search.");
      } else {
        if (harnessMode) stopTeam();
        message(error.message || "Live search could not finish.");
      }
    }
  } finally {
    activeSearch = undefined;
    if (completed && (saved || body.refinement) && runId && historyEnabled) {
      try {
        loadedRun = await readHistory(liveApi(`runs/${encodeURIComponent(runId)}`));
        select("history-status").textContent = `${loadedRun.completedTurns} turns saved.`;
      } catch {
        // The currently loaded checkpoint can still be retried.
      }
    }
    setRunning(false);
    void refreshHistory(runId);
  }
}

select("replay-run").addEventListener("click", async () => {
  if (running || !lastRun) return;
  message();
  setRunning(true);
  try {
    const { id, events, report, harness, completed } = lastRun;
    await replayTimeline(events, `Replay · ${harness.label}`, report.gifts.length, { consoleLabel: `${harness.label} console`, completed });
    showReport(report, { runId: id, feedbackVersion: lastRun.feedbackVersion });
    if (id) runLinks?.select(id);
  } finally {
    setRunning(false);
  }
});

const linkedDemo = bookmarkedRun === null && demoScenarios.find(({ id }) => id === new URLSearchParams(location.search).get("demo"));
demoOptions.replaceChildren(...demoScenarios.map(({ id, title }) => {
  const input = element("input", "sr-only");
  input.type = "radio";
  input.name = "demo-scenario";
  input.id = `demo-${id}`;
  input.value = id;
  input.checked = id === (linkedDemo ?? demoScenarios[0]).id;
  const label = element("label", "", title);
  label.htmlFor = input.id;
  const option = element("div");
  option.append(input, label);
  return option;
}));
const selectedScenario = () => demoOptions.querySelector("input:checked");

function changeMode() {
  keepDraft();
  runLinks?.select(demoMode.checked ? null : displayedRunId ?? null);
  message();
  briefStatus.textContent = "";
  updateMode();
  showTimelineForMode(demoMode.checked);
  render();
}

demoMode.addEventListener("change", changeMode);
searchMode.addEventListener("change", () => {
  if (linkedDemo) {
    const url = new URL(location.href);
    url.searchParams.delete("demo");
    history.replaceState(history.state, "", url);
  }
  changeMode();
});
demoOptions.addEventListener("change", () => {
  select("demo-link").hidden = true;
  select("demo-link-status").textContent = "";
});

const copyDemoLink = select("copy-demo-link");
copyDemoLink.hidden = location.protocol === "file:";
copyDemoLink.addEventListener("click", async () => {
  const url = new URL(location.href);
  if (appMount) url.pathname = appMount;
  url.search = "";
  url.hash = "";
  url.searchParams.set("demo", selectedScenario().value);
  const status = select("demo-link-status");
  try {
    await navigator.clipboard.writeText(url.href);
    copyDemoLink.textContent = "Copied";
    status.textContent = "Demo link copied.";
    setTimeout(() => { copyDemoLink.textContent = "Copy link"; }, 1500);
  } catch {
    const field = select("demo-link");
    field.value = url.href;
    field.hidden = false;
    field.focus();
    field.select();
    status.textContent = "Demo link selected. Copy it with your keyboard or device menu.";
  }
});

function focusResultHeading(id) {
  const heading = select(id);
  heading.focus({ preventScroll: true });
  const { top, bottom } = heading.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight) heading.scrollIntoView({ block: "start" });
}

runDemo.addEventListener("click", async () => {
  if (running || !demoMode.checked) return;
  const scenario = demoScenarios.find(({ id }) => id === selectedScenario().value);
  showBriefForm();
  priceComparison.checked = false;
  updateBudgetLimit();
  fillExampleBrief(scenario.brief);
  reportVisible = false;
  render();
  setRunning(true);
  runDemo.textContent = "Playing…";
  try {
    const { events, report } = createDemoRun(scenario);
    const playback = replayTimeline(events, `Demo · ${scenario.title}`, report.gifts.length, { demo: true });
    focusResultHeading("team-title");
    await playback;
    showReport(report);
    if (document.activeElement === select("team-title")) focusResultHeading("results-title");
  } finally {
    setRunning(false);
    runDemo.textContent = "Start demo";
  }
});

function currentChatBrief() {
  return report.mode === "sample" && !form.hidden ? readBrief() : report.brief;
}

function chatContext() {
  const gifts = reportVisible ? report.gifts : [];
  const notes = reportVisible ? report.notes : [];
  return {
    research: {
      runId: displayedRunId,
      activeTurn: select("team-turn").hidden ? null : select("team-turn").textContent,
      inProgress: Boolean(activeSearch),
      handoffs: recentResearchNotes(),
    },
    latestShortlist: {
      mode: report.mode,
      brief: currentChatBrief(),
      gifts: gifts.slice(0, 5).map(({ name, merchant, price, url, caveat }) => ({ name, merchant, price, url, caveat })),
      notes: notes.slice(0, 8).map((note) => note.slice(0, 500)),
    },
  };
}

function updateRefineCurrency() {
  const comparison = refineForm.elements.namedItem("comparePriceBands");
  const usd = refineForm.elements.namedItem("currency").value.trim().toUpperCase() === "USD";
  select("refine-comparison-control").hidden = !usd;
  comparison.disabled = !usd;
}

async function openRefinement(suggestion) {
  if (!searchesLive() || running || loadingRun || refineDialog.open) return;
  const runId = displayedRunId;
  const currentBrief = currentChatBrief();
  keepDraft();
  loadingRun = true;
  select("brief-fields").disabled = surprise.disabled = true;
  select("history-status").textContent = "Loading saved search…";
  updateTeamActions();
  try {
    const saved = runId && historyEnabled ? await readHistory(liveApi(`runs/${encodeURIComponent(runId)}`)) : undefined;
    if (saved?.status === "running") throw new Error("Wait for this search to finish before refining it.");
    const brief = saved?.report.brief ?? currentBrief;
    const fields = refineForm.elements;
    for (const name of ["recipient", "occasion", "interests", "budget", "currency", "region", "neededBy", "exclude"]) {
      fields.namedItem(name).value = brief[name] ?? "";
    }
    const sameBrief = suggestion && suggestion.context.research.runId === runId
      && JSON.stringify(suggestion.context.latestShortlist.brief) === JSON.stringify(brief);
    fields.namedItem("focus").value = sameBrief ? suggestion.focus : "";
    fields.namedItem("comparePriceBands").checked = brief.comparePriceBands === true;
    updateRefineCurrency();
    refinementSource = saved;
    select("refine-status").textContent = "";
    refineDialog.showModal();
  } catch (error) {
    message(error.message || "Could not open the refinement brief.");
  } finally {
    loadingRun = false;
    updateTeamActions();
  }
}

select("refine-currency").addEventListener("input", updateRefineCurrency);
select("cancel-refinement").addEventListener("click", () => refineDialog.close());
refineForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (running || loadingRun || !searchesLive()) return;
  const { focus, ...fields } = Object.fromEntries(new FormData(refineForm));
  const brief = {
    ...fields, recipient: fields.recipient.trim(), occasion: fields.occasion.trim(), interests: fields.interests.trim(),
    budget: Number(fields.budget), currency: fields.currency.trim().toUpperCase(), region: fields.region.trim(),
    neededBy: fields.neededBy || null, exclude: fields.exclude.trim(),
    ...(fields.comparePriceBands && { comparePriceBands: true }),
  };
  if (!focus.trim() || !validBrief(brief) || !brief.recipient || !brief.occasion || !brief.region) {
    select("refine-status").textContent = "Enter a valid brief and research focus.";
    return;
  }
  const saved = refinementSource;
  const refinement = { brief, focus: focus.trim(), ...(saved && { expectedUpdatedAt: saved.updatedAt }) };
  refineDialog.close();
  await startSearch({ refinement, researchTurns: 1, ...(saved && { runId: saved.id }) }, saved);
});

function updateInterestSuggestions() {
  const chosen = interestsInput.value.trim().toLowerCase();
  for (const button of interestSuggestions) {
    button.setAttribute("aria-pressed", String(button.dataset.interest.toLowerCase() === chosen));
  }
}

function clearBriefFeedback() {
  updateInterestSuggestions();
  message();
  briefStatus.textContent = "";
}

function fillExampleBrief({ recipient, occasion, interests, budget }) {
  recipientChoice.value = [...recipientChoice.options].some((option) => option.value === recipient) ? recipient : "";
  if (!recipientChoice.value) customRecipient.value = recipient;
  updateRecipient();
  select("occasion").value = occasion;
  interestsInput.value = interests;
  if (priceComparison.checked) budgetBeforeComparison = String(budget);
  else budgetInput.value = budget;
  clearBriefFeedback();
}

surprise.addEventListener("click", () => {
  const choices = exampleBriefs.filter((brief) => brief.interests !== interestsInput.value);
  fillExampleBrief(choices[Math.floor(Math.random() * choices.length)]);
});

for (const button of interestSuggestions) {
  button.addEventListener("click", () => {
    interestsInput.value = button.dataset.interest;
    clearBriefFeedback();
  });
}

sort.addEventListener("change", render);
recipientChoice.addEventListener("change", updateRecipient);
interestsInput.addEventListener("input", updateInterestSuggestions);
region.addEventListener("change", updateBudgetCurrency);
priceComparison.addEventListener("change", () => {
  updateBudgetLimit();
  clearBriefFeedback();
});

function downloadFile(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = element("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

select("download").addEventListener("click", () => downloadFile(JSON.stringify(report, null, 2) + "\n", "gift-report.json", "application/json"));
select("download-memory").addEventListener("click", () => downloadFile(researchMemory(), "memory.md", "text/markdown;charset=utf-8"));
enableShareResults(() => ({ report, gifts: sortedGifts() }), downloadFile);

function enableLeaderboard() {
  const open = select("open-leaderboard");
  const panel = select("leaderboard");
  const refresh = select("refresh-leaderboard");
  const status = select("leaderboard-status");
  const results = select("leaderboard-results");
  const body = select("leaderboard-rows");
  const footer = select("leaderboard-totals");
  const columns = ["searches", "gifts", "failed", "stopped", "empty", "scoutFailures", "webFailures", "retailerFailures", "reviewFailures"];
  function renderRow(name, values) {
    const tr = element("tr");
    const user = element("th", "", name);
    user.scope = "row";
    tr.append(user);
    for (const field of columns) {
      const value = values[field];
      const cell = element("td", "", value.toLocaleString());
      if (value && (field === "failed" || field.endsWith("Failures"))) cell.className = "failure-count";
      tr.append(cell);
    }
    return tr;
  }
  let pending;
  function clear() {
    pending?.abort();
    results.hidden = true;
    body.replaceChildren();
    footer.replaceChildren();
    status.textContent = "";
  }
  async function load() {
    clear();
    const controller = pending = new AbortController();
    refresh.disabled = true;
    status.textContent = "Loading saved searches…";
    try {
      const response = await fetch(liveApi("admin/leaderboard"), {
        cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      if (response.status === 401 || response.status === 403) {
        panel.close();
        open.hidden = true;
        return;
      }
      if (!response.ok) throw new Error("Usage unavailable");
      const { rows, asOf } = await response.json();
      if (controller.signal.aborted) return;
      const updated = new Date(asOf).toLocaleString();
      if (!rows.length) {
        status.textContent = `No saved searches as of ${updated}.`;
        return;
      }
      const totals = Object.fromEntries(columns.map((field) => [field, 0]));
      const entries = rows.map((row) => {
        for (const field of columns) {
          if (!Number.isSafeInteger(row[field]) || row[field] < 0) throw new Error("Invalid count");
          totals[field] += row[field];
        }
        return renderRow(row.name, row);
      });
      body.replaceChildren(...entries);
      footer.replaceChildren(renderRow("Total", totals));
      results.hidden = false;
      const count = (value, label) => `${value.toLocaleString()} ${label}${value === 1 ? "" : label === "search" ? "es" : "s"}`;
      status.textContent = `${count(rows.length, "user")} · ${count(totals.searches, "search")} · ${count(totals.gifts, "verified gift")} · Updated ${updated}`;
    } catch {
      if (!controller.signal.aborted) status.textContent = "Could not load saved searches. Try Refresh.";
    } finally {
      if (pending === controller) refresh.disabled = false;
    }
  }
  open.hidden = false;
  open.addEventListener("click", () => {
    panel.showModal();
    void load();
  });
  refresh.addEventListener("click", load);
  panel.addEventListener("close", clear);
  window.addEventListener("pagehide", () => panel.close());
}

async function checkLiveAvailability() {
  // A static site can omit this endpoint. An HTML fallback also leaves the demo available.
  if (!appMount && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;
  try {
    const response = await fetch(liveApi("config"));
    if (!response.ok || !response.headers.get("Content-Type")?.includes("application/json")) return;
    const config = await response.json();
    liveReady = config.live === true;
    if (appMount && liveReady && config.leaderboard === true) enableLeaderboard();
    wipeEnabled = Boolean(appMount) && liveReady && config.sessionWipe === true;
    if (config.claude === true) {
      harnessMode = true;
      const available = config.harnesses ?? [{ id: "claude", label: "Claude Code", available: true }];
      for (const option of available) harnessOptions.set(option.id, option);
      harnessChoice.replaceChildren(...available.map(({ id, label, available }) => {
        const option = new Option(available ? label : `${label} (unavailable)`, id);
        option.disabled = !available;
        return option;
      }));
      const preferred = harnessOptions.get(config.defaultHarness ?? "claude");
      harnessChoice.value = preferred?.available ? preferred.id : available.find((option) => option.available)?.id ?? "";
      liveReady &&= Boolean(harnessChoice.value);
      select("research-turns").max = config.maxResearchTurns ?? 5;
      select("additional-turns").max = config.maxResearchTurns ?? 5;
      harnessChoice.addEventListener("change", updateChatVisibility);
      if (harnessChoice.value) enableChat({
        endpoint: liveApi("chat"), getContext: chatContext, getHarness: selectedHarness, onActivity: showTeamEvent,
        onInspectLink: inspectLink,
        onRefine: config.refinements === true ? openRefinement : undefined,
      });
      historyEnabled = config.history === true;
      retailerThumbnails = config.retailerThumbnails === true;
    }
  } catch {
    // A separate server is optional for the sample and import workflows.
  }
}

updateRecipient();
updateInterestSuggestions();
render();
if (bookmarkedRun === null) openInitialReport();
if (appMount) {
  form.autocomplete = "off";
  select("claude-chat").autocomplete = "off";
  try {
    if (sessionStorage.getItem(wipedSessionKey)) {
      sessionStorage.removeItem(wipedSessionKey);
      briefStatus.textContent = "Session wiped.";
    }
  } catch {
    // Browser storage is optional.
  }
}
if (linkedDemo && !form.hidden) demoMode.checked = true;
updateMode();
const liveAvailability = checkLiveAvailability().finally(updateMode);
async function restoreSearch() {
  if (!historyEnabled) {
    if (bookmarkedRun !== null) message("Saved searches are unavailable. Reload to try again.");
    return;
  }
  if (bookmarkedRun) return loadSavedRun(bookmarkedRun);
  if (bookmarkedRun === "") message("Invalid saved run link. Choose a past search above.");
  const latest = await refreshHistory();
  if (latest && restoreLatest && searchesLive() && !form.hidden && !running && !loadingRun && !reportVisible) {
    await loadSavedRun(latest.id, { replace: true });
  }
}
void liveAvailability.then(restoreSearch);
