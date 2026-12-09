// Shipcast UI. No model calls. Text the visitor pastes is never treated as HTML.

import { buildFixup, buildPrompt, buildShortenRequest, creditText } from "./prompts.js";
import { parseReply } from "./parse.js";
import { loadGithubRepo, parseGithubUrl } from "./github.js";
import { measure } from "./count.js";
import { COVER_H, COVER_W, drawCover } from "./cover.js";
import { readKits, upsertKit, writeKits } from "./history.js";

const EXAMPLE = "https://github.com/xai-org/grok-build";

const $ = (id) => document.getElementById(id);

const state = {
  kitId: "",
  sourceUrl: "",
  kind: "",
  projectName: "",
  link: "",
  description: "",
  stars: null,
  repoLanguage: "",
  topics: [],
  readme: "",
  mode: "launch",
  lang: "en",
  readmeNote: "",
  posts: ["", "", "", "", ""],
  tagline: "",
  imagePrompt: "",
  hasResults: false,
  resultsSignature: "",
  resultsForName: "",
  creditOn: true,
  background: "builtin",
  image: null,
  imageUrl: "",
  uploadAgain: false,
  loading: false,
};

let saveTimer = 0;

function appUrl() {
  const url = new URL(location.href);
  url.hash = "";
  url.search = "";
  return url.toString();
}

function signature() {
  return JSON.stringify({
    sourceUrl: state.sourceUrl,
    projectName: state.projectName.trim(),
    link: state.link,
    description: state.description.trim(),
    stars: state.stars,
    repoLanguage: state.repoLanguage,
    topics: state.topics,
    readme: state.readme,
    mode: state.mode,
    lang: state.lang,
  });
}

function isStale() {
  return state.hasResults && state.resultsSignature !== signature();
}

function promptData() {
  const description = state.description.trim();
  const readme = state.readme.trim();
  return {
    projectName: state.projectName.trim(),
    link: state.link,
    description,
    stars: state.stars,
    repoLanguage: state.repoLanguage,
    topics: state.topics,
    readmeOrDescription: readme || description,
    mode: state.mode,
    lang: state.lang,
  };
}

function canPrompt() {
  const data = promptData();
  if (!data.projectName || !data.link || !data.readmeOrDescription) return false;
  if (state.kind === "app") {
    const count = sentenceCount(data.description);
    if (count < 2 || count > 5) return false;
  }
  return true;
}

function sentenceCount(text) {
  return text
    .split(/[.!?。！？]+/)
    .map((part) => part.trim())
    .filter(Boolean).length;
}

function setText(id, text) {
  const node = $(id);
  if (node) node.textContent = text || "";
}

function syncInputsFromState() {
  $("project-name").value = state.projectName;
  $("description").value = state.description;
  $("mode").value = state.mode;
  $("lang").value = state.lang;
  $("source-url").value = state.sourceUrl;
  $("tagline").value = state.tagline;
  $("image-prompt").value = state.imagePrompt;
  $("credit-on").checked = state.creditOn;
  for (let i = 0; i < 5; i += 1) {
    const box = $(`post-${i + 1}`);
    if (box) box.value = state.posts[i];
  }
}

function readInputs() {
  state.projectName = $("project-name").value;
  state.description = $("description").value;
  state.mode = $("mode").value === "roast" ? "roast" : "launch";
  state.lang = $("lang").value || "en";
  state.tagline = $("tagline").value;
  state.imagePrompt = $("image-prompt").value;
  state.creditOn = $("credit-on").checked;
  for (let i = 0; i < 5; i += 1) {
    const box = $(`post-${i + 1}`);
    if (box) state.posts[i] = box.value;
  }
}

function renderFacts() {
  const dl = $("facts");
  dl.replaceChildren();
  const rows = [];
  if (typeof state.stars === "number") rows.push(["Stars", String(state.stars)]);
  if (state.repoLanguage) rows.push(["Main programming language", state.repoLanguage]);
  if (state.topics.length) rows.push(["Topics", state.topics.join(", ")]);
  for (const [term, value] of rows) {
    const wrap = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = term;
    dd.textContent = value;
    wrap.append(dt, dd);
    dl.append(wrap);
  }
  setText("link-preview", state.link || "—");
  setText("readme-note", state.readmeNote);
}

function renderPrompt() {
  const box = $("prompt-box");
  box.value = canPrompt() ? buildPrompt(promptData()) : "";
}

function ensurePosts() {
  const list = $("post-list");
  if (list.childElementCount === 5) return;
  list.replaceChildren();
  for (let i = 1; i <= 5; i += 1) {
    const card = document.createElement("div");
    card.className = "post-card";
    card.id = `card-${i}`;
    const head = document.createElement("div");
    head.className = "post-head";
    const title = document.createElement("h3");
    title.textContent = `Post ${i}`;
    const count = document.createElement("span");
    count.className = "count";
    count.id = `count-${i}`;
    head.append(title, count);
    const area = document.createElement("textarea");
    area.id = `post-${i}`;
    area.rows = 4;
    area.addEventListener("input", onEdit);
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy";
    copy.addEventListener("click", () => copyText(area.value, $("copy-thread-status")));
    card.append(head, area, copy);
    list.append(card);
  }
}

function renderPosts() {
  ensurePosts();
  const stale = isStale();
  $("results").hidden = !state.hasResults;
  $("stale").hidden = !stale;
  if (stale) {
    $("stale").textContent = state.resultsForName
      ? `Out of date - paste a new reply. These posts were written for ${state.resultsForName}.`
      : "Out of date - paste a new reply";
  }
  const credit = creditText(appUrl());
  $("credit-text").value = credit;
  $("credit-card").hidden = !state.creditOn;
  const overs = [];
  let empty = false;
  for (let i = 0; i < 5; i += 1) {
    const text = state.posts[i];
    const card = $(`card-${i + 1}`);
    const count = $(`count-${i + 1}`);
    const measured = measure(text);
    count.textContent = `${measured.length}/280`;
    const over = text.trim().length > 0 && !measured.fits;
    count.classList.toggle("over", over);
    card.classList.toggle("over", over);
    if (!text.trim()) empty = true;
    if (over) overs.push({ n: i + 1, over: measured.over });
  }
  const creditMeasure = measure(credit);
  $("credit-count").textContent = `${creditMeasure.length}/280`;
  $("credit-count").classList.toggle("over", !creditMeasure.fits);
  $("credit-card").classList.toggle("over", state.creditOn && !creditMeasure.fits);

  const ready =
    state.hasResults &&
    !stale &&
    !empty &&
    overs.length === 0 &&
    (!state.creditOn || creditMeasure.fits);
  $("ready").hidden = !ready;
  const reasons = [];
  if (state.hasResults && !ready) {
    if (stale) reasons.push("Out of date - paste a new reply");
    if (empty) reasons.push("Every post needs text.");
    if (overs.length) reasons.push("A post is over 280.");
    if (state.creditOn && !creditMeasure.fits) reasons.push("The credit post is over 280.");
  }
  setText("ready-reason", reasons.join(" "));

  $("copy-shorten").hidden = overs.length === 0;
  const postLink = $("post-to-x");
  if (stale || !state.posts[0].trim()) {
    postLink.setAttribute("aria-disabled", "true");
    postLink.href = "https://x.com/intent/post";
  } else {
    postLink.removeAttribute("aria-disabled");
    postLink.href = `https://x.com/intent/post?text=${encodeURIComponent(state.posts[0])}`;
  }
  return { overs, credit };
}

function renderSteps() {
  const step = !canPrompt() ? 1 : !state.hasResults ? 2 : 3;
  for (let i = 1; i <= 3; i += 1) {
    const node = $(`step-${i}`);
    if (i === step) node.setAttribute("aria-current", "step");
    else node.removeAttribute("aria-current");
  }
}

function renderCover() {
  const canvas = $("cover");
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const stale = isStale();
  const drawn = drawCover(canvas.getContext("2d"), {
    image: state.background === "upload" ? state.image : null,
    name: state.projectName.trim(),
    tagline: stale ? "" : state.tagline.trim(),
  });
  setText("cover-fit", drawn.messages.join(" "));
  $("download").disabled = drawn.messages.length > 0;
  $("upload-again").hidden = !state.uploadAgain;
}

function renderHistory() {
  const host = $("history");
  host.replaceChildren();
  const kits = readKits(localStorage);
  if (!kits.length) {
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = "No kits yet.";
    host.append(p);
    return;
  }
  for (const kit of kits) {
    const button = document.createElement("button");
    button.type = "button";
    const when = kit.savedAt ? new Date(kit.savedAt).toLocaleString() : "";
    button.textContent = `${kit.projectName || "Untitled"} · ${kit.mode || "launch"} · ${kit.lang || "en"} · ${when}`;
    button.addEventListener("click", () => openKit(kit.id));
    host.append(button);
  }
}

function render() {
  renderFacts();
  renderPrompt();
  const sentence = state.kind === "app" ? sentenceCount(state.description) : 0;
  if (state.kind === "app") {
    setText(
      "sentence-hint",
      sentence >= 2 && sentence <= 5 ? `${sentence} sentences.` : "Write 2–5 sentences.",
    );
  } else {
    setText("sentence-hint", "");
  }
  renderPosts();
  renderSteps();
  renderCover();
  $("copy-prompt").disabled = !canPrompt();
  $("copy-prompt-only").disabled = !canPrompt();
  $("copy-image").disabled = !state.imagePrompt.trim();
}

function snapshot() {
  readInputs();
  return {
    id: state.kitId,
    savedAt: Date.now(),
    sourceUrl: state.sourceUrl,
    kind: state.kind,
    projectName: state.projectName.trim(),
    link: state.link,
    description: state.description,
    stars: state.stars,
    repoLanguage: state.repoLanguage,
    topics: state.topics,
    readme: state.readme,
    mode: state.mode,
    lang: state.lang,
    readmeNote: state.readmeNote,
    posts: state.posts.slice(),
    tagline: state.tagline,
    imagePrompt: state.imagePrompt,
    hasResults: state.hasResults,
    resultsSignature: state.resultsSignature,
    resultsForName: state.resultsForName,
    creditOn: state.creditOn,
    background: state.background === "upload" ? "upload" : "builtin",
    reply: $("reply").value,
  };
}

function persist(now) {
  if (!state.kitId || !state.projectName.trim()) return;
  try {
    const kits = upsertKit(readKits(localStorage), snapshot());
    writeKits(localStorage, kits);
    $("store-warn").hidden = true;
    if (now) renderHistory();
  } catch {
    $("store-warn").hidden = false;
  }
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => persist(true), 400);
}

function clearImage() {
  if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
  state.image = null;
  state.imageUrl = "";
  state.background = "builtin";
  $("upload").value = "";
}

function applyKit(kit) {
  clearImage();
  state.kitId = kit.id;
  state.sourceUrl = kit.sourceUrl || "";
  state.kind = kit.kind || "";
  state.projectName = kit.projectName || "";
  state.link = kit.link || "";
  state.description = kit.description || "";
  state.stars = typeof kit.stars === "number" ? kit.stars : null;
  state.repoLanguage = kit.repoLanguage || "";
  state.topics = Array.isArray(kit.topics) ? kit.topics : [];
  state.readme = kit.readme || "";
  state.mode = kit.mode === "roast" ? "roast" : "launch";
  state.lang = kit.lang || "en";
  state.readmeNote = kit.readmeNote || "";
  state.posts = Array.isArray(kit.posts) ? [0, 1, 2, 3, 4].map((i) => kit.posts[i] || "") : ["", "", "", "", ""];
  state.tagline = kit.tagline || "";
  state.imagePrompt = kit.imagePrompt || "";
  state.hasResults = Boolean(kit.hasResults);
  state.resultsSignature = kit.resultsSignature || "";
  state.resultsForName = kit.resultsForName || "";
  state.creditOn = kit.creditOn !== false;
  state.uploadAgain = kit.background === "upload";
  state.background = "builtin";
  $("reply").value = kit.reply || "";
  syncInputsFromState();
  render();
}

function openKit(id) {
  persist(false);
  const kit = readKits(localStorage).find((item) => item.id === id);
  if (!kit) return;
  applyKit(kit);
  renderHistory();
}

function onEdit() {
  readInputs();
  render();
  scheduleSave();
}

async function copyText(text, status) {
  try {
    await navigator.clipboard.writeText(text);
    if (status) status.textContent = "Copied";
    return true;
  } catch {
    if (status) status.textContent = "Couldn't copy. Select the text and copy it yourself.";
    return false;
  }
}

function copyAndOpen(text, status) {
  // Copy first, then open. "Copied" only if the clipboard write succeeds.
  // Don't inspect the new tab; the Open grok.com link is always on the page.
  copyText(text, status).finally(() => {
    window.open("https://grok.com", "_blank", "noopener");
  });
}

function clearGithubFacts() {
  state.stars = null;
  state.repoLanguage = "";
  state.topics = [];
  state.readme = "";
}

// A different URL must not keep the previous project's fetched name,
// description, GitHub facts, or cover. History for this URL is its own kit.
// Otherwise the name and description stay empty for the user to type.
// Posts already on screen stay, and a changed signature marks them out of date.
function switchProject(canonical) {
  const same = Boolean(state.kitId) && state.sourceUrl === canonical;
  if (!same) persist(false);
  if (same) return "same";
  const existing = readKits(localStorage).find((item) => item.sourceUrl === canonical);
  if (existing) {
    applyKit(existing);
    return "history";
  }
  clearImage();
  state.uploadAgain = false;
  state.kitId = crypto.randomUUID();
  state.sourceUrl = canonical;
  state.projectName = "";
  state.description = "";
  state.link = canonical;
  state.kind = "";
  clearGithubFacts();
  state.readmeNote = "";
  return "fresh";
}

let loadGen = 0;

async function loadProject() {
  const gen = ++loadGen;
  const raw = $("source-url").value.trim();
  setText("load-error", "");
  setText("load-status", "Loading…");
  state.loading = true;
  $("load-btn").disabled = true;
  try {
    const github = parseGithubUrl(raw);
    if (github) {
      const result = await loadGithubRepo(github.owner, github.repo);
      if (gen !== loadGen) return;
      if (!result.ok) {
        setText("load-error", result.error);
        switchProject(github.canonical);
        state.sourceUrl = github.canonical;
        state.link = github.canonical;
        state.kind = "app";
        clearGithubFacts();
        state.readmeNote = "This URL was not loaded. Add a name and description. Stars, language, and the README are left out.";
        syncInputsFromState();
        return;
      }
      switchProject(github.canonical);
      state.sourceUrl = github.canonical;
      state.kind = "github";
      state.projectName = result.repo.projectName || state.projectName;
      state.link = result.repo.link;
      state.description = result.repo.description || "";
      state.stars = result.repo.stars;
      state.repoLanguage = result.repo.repoLanguage;
      state.topics = result.repo.topics;
      state.readme = result.readme;
      state.readmeNote = result.readmeError || (result.readme ? "README loaded (first 12,000 characters)." : "");
      syncInputsFromState();
    } else {
      let url;
      try {
        url = new URL(raw.includes("://") ? raw : `https://${raw}`);
      } catch {
        setText("load-error", "That URL could not be read.");
        return;
      }
      const canonical = url.toString();
      if (gen !== loadGen) return;
      switchProject(canonical);
      state.sourceUrl = canonical;
      state.kind = "app";
      state.link = canonical;
      clearGithubFacts();
      state.readmeNote = "Using only what you type. Stars, language, and topics are left out.";
      syncInputsFromState();
    }
  } finally {
    if (gen === loadGen) {
      state.loading = false;
      setText("load-status", "");
      $("load-btn").disabled = false;
      render();
      persist(true);
    }
  }
}

function readReply() {
  const parsed = parseReply($("reply").value);
  if (!parsed.ok) {
    setText("parse-error", parsed.problem);
    $("copy-fix").hidden = false;
    $("copy-fix").dataset.problem = parsed.problem;
    return;
  }
  setText("parse-error", "");
  $("copy-fix").hidden = true;
  state.posts = parsed.posts.slice();
  state.tagline = parsed.tagline;
  state.imagePrompt = parsed.imagePrompt;
  state.hasResults = true;
  state.resultsForName = state.projectName.trim();
  state.resultsSignature = signature();
  syncInputsFromState();
  render();
  scheduleSave();
}

function threadText() {
  const parts = state.posts.map((post) => post.trim()).filter((post) => post.length);
  if (state.creditOn) parts.push($("credit-text").value.trim());
  return parts.join("\n\n");
}

function showShorten() {
  readInputs();
  const overs = [];
  state.posts.forEach((post, index) => {
    const measured = measure(post);
    if (post.trim() && !measured.fits) overs.push({ n: index + 1, over: measured.over });
  });
  const message = buildShortenRequest({
    posts: state.posts,
    tagline: state.tagline,
    imagePrompt: state.imagePrompt,
    mode: state.mode,
    lang: state.lang,
    overages: overs,
  });
  const box = $("shorten-box");
  box.hidden = false;
  box.value = message;
  copyText(message, $("copy-thread-status"));
}

function onUpload(event) {
  const file = event.target.files && event.target.files[0];
  setText("image-error", "");
  state.uploadAgain = false;
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    setText("image-error", "That file is not an image.");
    event.target.value = "";
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    setText("image-error", "That image is over 15 MB.");
    event.target.value = "";
    return;
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
    state.image = image;
    state.imageUrl = url;
    state.background = "upload";
    renderCover();
    scheduleSave();
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    state.image = null;
    state.background = "builtin";
    setText("image-error", "That image could not be decoded. Using the built-in background.");
    renderCover();
  };
  image.src = url;
}

function downloadPng() {
  renderCover();
  if ($("download").disabled) return;
  const canvas = $("cover");
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const slug = (state.projectName || "shipcast").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    link.href = url;
    link.download = `${slug || "shipcast"}-cover.png`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, "image/png");
}

function boot() {
  ensurePosts();
  const kits = readKits(localStorage);
  if (kits.length) applyKit(kits[0]);
  else render();
  renderHistory();

  $("load-btn").addEventListener("click", loadProject);
  $("source-url").addEventListener("keydown", (event) => {
    if (event.key === "Enter") loadProject();
  });
  $("example-btn").addEventListener("click", () => {
    $("source-url").value = EXAMPLE;
    loadProject();
  });
  for (const id of ["project-name", "description", "mode", "lang", "tagline", "image-prompt", "credit-on"]) {
    $(id).addEventListener("input", onEdit);
    $(id).addEventListener("change", onEdit);
  }
  $("copy-prompt").addEventListener("click", () => {
    if (!canPrompt()) return;
    copyAndOpen($("prompt-box").value, $("copy-prompt-status"));
  });
  $("copy-prompt-only").addEventListener("click", () => copyText($("prompt-box").value, $("copy-prompt-status")));
  $("read-reply").addEventListener("click", readReply);
  $("copy-fix").addEventListener("click", () => {
    copyText(buildFixup($("copy-fix").dataset.problem || "The reply did not match the format."), $("parse-error"));
  });
  $("copy-thread").addEventListener("click", () => copyText(threadText(), $("copy-thread-status")));
  $("copy-shorten").addEventListener("click", showShorten);
  $("post-to-x").addEventListener("click", (event) => {
    if ($("post-to-x").getAttribute("aria-disabled") === "true") event.preventDefault();
  });
  $("copy-image").addEventListener("click", () => {
    if (!state.imagePrompt.trim()) return;
    copyAndOpen(state.imagePrompt.trim(), $("copy-image-status"));
  });
  $("upload").addEventListener("change", onUpload);
  $("use-builtin").addEventListener("click", () => {
    clearImage();
    state.uploadAgain = false;
    setText("image-error", "");
    renderCover();
    scheduleSave();
  });
  $("download").addEventListener("click", downloadPng);
  window.addEventListener("pagehide", () => persist(false));
}

boot();
