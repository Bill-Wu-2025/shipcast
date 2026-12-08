import assert from "node:assert/strict";
import test from "node:test";
import { buildPrompt, buildShortenRequest, creditText } from "./src/prompts.js";
import { parseReply } from "./src/parse.js";
import { parseGithubUrl, mapRepo } from "./src/github.js";
import { measure } from "./src/count.js";
import { upsertKit } from "./src/history.js";

const base = {
  projectName: "Grok Build",
  link: "https://github.com/xai-org/grok-build",
  description: "A coding agent.",
  stars: 12,
  repoLanguage: "TypeScript",
  topics: ["agent"],
  readmeOrDescription: "Build things.",
  mode: "launch",
  lang: "en",
};

test("output language and repo language stay separate", () => {
  const prompt = buildPrompt({ ...base, lang: "ja" });
  assert.match(prompt, /Write the posts in 日本語/);
  assert.match(prompt, /MAIN PROGRAMMING LANGUAGE: TypeScript/);
  assert.doesNotMatch(prompt, /MAIN PROGRAMMING LANGUAGE: 日本語/);
});

test("all four output languages appear in the prompt", () => {
  for (const [id, name] of [
    ["en", "English"],
    ["zh", "繁體中文"],
    ["ja", "日本語"],
    ["es", "Español"],
  ]) {
    assert.match(buildPrompt({ ...base, lang: id }), new RegExp(`Write the posts in ${name}`));
  }
});

test("launch and roast differ, and the credit post is not in the prompt", () => {
  const launch = buildPrompt(base);
  const roast = buildPrompt({ ...base, mode: "roast" });
  assert.match(launch, /honest build log/);
  assert.match(roast, /sincere compliment/);
  assert.doesNotMatch(launch, /sincere compliment/);
  assert.doesNotMatch(roast, /Launch kit by Shipcast/);
  assert.doesNotMatch(launch, /Launch kit by Shipcast/);
});

test("empty homepage, topics, language, and description are omitted", () => {
  const prompt = buildPrompt({
    ...base,
    description: "",
    stars: null,
    repoLanguage: "",
    topics: [],
    link: "https://github.com/xai-org/grok-build",
  });
  assert.doesNotMatch(prompt, /DESCRIPTION:/);
  assert.doesNotMatch(prompt, /STARS:/);
  assert.doesNotMatch(prompt, /MAIN PROGRAMMING LANGUAGE:/);
  assert.doesNotMatch(prompt, /TOPICS:/);
  assert.doesNotMatch(prompt, /\bnone\b/i);
  assert.match(prompt, /LINK: https:\/\/github.com\/xai-org\/grok-build/);
});

test("github url parse and homepage fallback", () => {
  assert.equal(parseGithubUrl("https://github.com/xai-org/grok-build").canonical, "https://github.com/xai-org/grok-build");
  assert.equal(parseGithubUrl("https://example.com/app"), null);
  const mapped = mapRepo({
    name: "grok-build",
    description: "",
    stargazers_count: 0,
    language: null,
    topics: [],
    homepage: "",
    html_url: "https://github.com/xai-org/grok-build",
  });
  assert.equal(mapped.link, "https://github.com/xai-org/grok-build");
  assert.equal(mapped.description, "");
  assert.equal(mapped.repoLanguage, "");
  assert.deepEqual(mapped.topics, []);
  assert.equal(mapped.stars, 0);
});

function block(posts, tagline = "Ship it", image = "A dark dock at night, no letters.") {
  return ["Here is the answer", "```", ...posts.map((post, i) => `===POST ${i + 1}===\n${post}`), `===TAGLINE===\n${tagline}`, `===IMAGE PROMPT===\n${image}`, "===END===", "```", "thanks"].join("\n");
}

test("a correct reply gives 5 posts", () => {
  const parsed = parseReply(block(["one", "two", "three", "four", "five"]));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.posts, ["one", "two", "three", "four", "five"]);
  assert.equal(parsed.tagline, "Ship it");
});

test("missing, duplicate, empty, and out-of-order markers are reported", () => {
  const missing = parseReply("===POST 1===\nhi\n===END===");
  assert.equal(missing.ok, false);
  assert.match(missing.problem, /Missing marker/);

  const dupe = parseReply(`${block(["a", "b", "c", "d", "e"])}\n===POST 1===\nagain\n===END===`);
  assert.equal(dupe.ok, false);
  assert.match(dupe.problem, /Two answers/);

  const empty = parseReply(block(["a", "   ", "c", "d", "e"]));
  assert.equal(empty.ok, false);
  assert.match(empty.problem, /Empty section: ===POST 2===/);

  const disorder = parseReply("===POST 2===\nb\n===POST 1===\na\n===POST 3===\nc\n===POST 4===\nd\n===POST 5===\ne\n===TAGLINE===\nt\n===IMAGE PROMPT===\ni\n===END===");
  assert.equal(disorder.ok, false);
  assert.match(disorder.problem, /out of order/);
});

test("twitter-text counts urls, CJK, and emoji", () => {
  assert.equal(measure("https://example.com/some/very/long/path").length, 23);
  assert.equal(measure("你好").length, 4);
  assert.equal(measure("こんにちは").length, 10);
  assert.equal(measure("😀").length, 2);
  assert.equal(measure("a".repeat(281)).fits, false);
  assert.equal(measure("a".repeat(280)).fits, true);
});

test("credit post is counted on its own and is not a numbered post", () => {
  const credit = creditText("https://shipcast.example/app");
  assert.match(credit, /Launch kit by Shipcast/);
  assert.equal(measure(credit).fits, true);
  assert.ok(measure(credit).length < 280);
});

test("shorten request keeps the edited tagline and parses back", () => {
  const message = buildShortenRequest({
    posts: ["a".repeat(300), "two", "three", "four", "five sincere thanks"],
    tagline: "Edited tagline stays",
    imagePrompt: "A copper rule on black paper, no letters.",
    mode: "roast",
    lang: "zh",
    overages: [{ n: 1, over: measure("a".repeat(300)).over }],
  });
  assert.match(message, /Mode: roast/);
  assert.match(message, /Output language: 繁體中文/);
  assert.match(message, /Post 1 is \d+ over/);
  assert.match(message, /sincere compliment/);
  assert.doesNotMatch(message, /Launch kit by Shipcast/);
  const parsed = parseReply(message);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.tagline, "Edited tagline stays");
  assert.equal(parsed.posts[1], "two");
  assert.equal(parsed.imagePrompt, "A copper rule on black paper, no letters.");
});

test("history keeps 10 and updates the same kit", () => {
  const kits = [];
  let list = kits;
  for (let i = 0; i < 12; i += 1) {
    list = upsertKit(list, { id: `id-${i}`, sourceUrl: `https://example.com/${i}`, projectName: `P${i}`, savedAt: i });
  }
  assert.equal(list.length, 10);
  assert.equal(list[0].projectName, "P11");
  const updated = upsertKit(list, { id: "new", sourceUrl: "https://example.com/11", projectName: "Renamed", savedAt: 50 });
  assert.equal(updated.filter((item) => item.sourceUrl === "https://example.com/11").length, 1);
  assert.equal(updated.find((item) => item.sourceUrl === "https://example.com/11").projectName, "Renamed");
  assert.equal(updated.find((item) => item.sourceUrl === "https://example.com/11").id, "id-11");
});
