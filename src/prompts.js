// Prompt templates for Shipcast. Remix this file to change the writing brief.
// Shipcast never sends these anywhere. The visitor pastes them into their own Grok.

export const LANGUAGES = [
  { id: "en", label: "English", promptName: "English" },
  { id: "zh", label: "繁體中文", promptName: "繁體中文" },
  { id: "ja", label: "日本語", promptName: "日本語" },
  { id: "es", label: "Español", promptName: "Español" },
];

export const MARKERS = [
  "===POST 1===",
  "===POST 2===",
  "===POST 3===",
  "===POST 4===",
  "===POST 5===",
  "===TAGLINE===",
  "===IMAGE PROMPT===",
  "===END===",
];

const FORMAT_TAIL = `Each post must fit 280 characters as X counts them (a URL counts as 23; each Chinese/Japanese/Korean character counts as 2).
Reply with ONLY the block below, inside one code block, nothing else:
===POST 1===
===POST 2===
===POST 3===
===POST 4===
===POST 5===
===TAGLINE===
(English/Spanish: max 8 words. Chinese/Japanese: max 16 characters.)
===IMAGE PROMPT===
(one paragraph: 16:9 cover art for Grok Imagine, no text or letters in the image)
===END===`;

function languageName(id) {
  const found = LANGUAGES.find((item) => item.id === id);
  return found ? found.promptName : "English";
}

// Only lines that have real data. Never emit placeholders like "none" or "0".
function factLines(data) {
  const lines = [`PROJECT NAME: ${data.projectName}`, `LINK: ${data.link}`];
  const description = (data.description || "").trim();
  if (description) lines.push(`DESCRIPTION: ${description}`);
  if (typeof data.stars === "number") lines.push(`STARS: ${data.stars}`);
  const repoLanguage = (data.repoLanguage || "").trim();
  if (repoLanguage) lines.push(`MAIN PROGRAMMING LANGUAGE: ${repoLanguage}`);
  const topics = (data.topics || []).map((topic) => String(topic).trim()).filter(Boolean);
  if (topics.length) lines.push(`TOPICS: ${topics.join(", ")}`);
  const body = (data.readmeOrDescription || "").trim();
  lines.push(`README or DESCRIPTION (may be truncated): ${body}`);
  return lines.join("\n");
}

function sharedFacts(data) {
  return `Write the posts in ${languageName(data.lang)}. Keep the markers below in English exactly as written; translate only the content.
Use ONLY the facts above. If something is unknown, leave it out. Never invent users, numbers, performance or tech details.
If there is little information, cover another real aspect of the project instead (what it does, how to use it),
but always write 5 non-empty posts.`;
}

export function buildPrompt(data) {
  const facts = factLines(data);
  const shared = sharedFacts(data);
  if (data.mode === "roast") {
    return `You are writing an X thread that playfully roasts this project.
${facts}
${shared}
Tone: playfully roast the project (its README, its naming, its tech choices, and its star count only if a star count is given above) in a witty style.
Roast the project, never the person. No slurs. Only use the facts above.
Post 5 ends with one sincere compliment.
No hype words (revolutionary, game-changer). Max 1 emoji per post. Max 2 hashtags in the whole thread.
${FORMAT_TAIL}`;
  }
  return `You are writing an X launch thread for this project.
${facts}
${shared}
Tone: honest build log, concrete and specific.
Post 1 = hook + what it does. Then: who it's for, how it's built (only if the data says so),
one interesting detail from the data, and finally the link + a request for feedback.
No hype words (revolutionary, game-changer). Max 1 emoji per post. Max 2 hashtags in the whole thread.
${FORMAT_TAIL}`;
}

export function buildFixup(problem) {
  return `Your last reply could not be read: ${problem}
Resend the whole answer in this exact format, inside one code block, and nothing else. Keep the markers in English. Fill every section. Do not include a second copy of the block.
===POST 1===
===POST 2===
===POST 3===
===POST 4===
===POST 5===
===TAGLINE===
===IMAGE PROMPT===
===END===`;
}

// Asks Grok to shorten only the posts that failed twitter-text, and to echo
// everything else — including an edited tagline and image prompt — unchanged.
// The credit post is intentionally absent.
export function buildShortenRequest({ posts, tagline, imagePrompt, mode, lang, overages }) {
  const which = overages
    .map((item) => `Post ${item.n} is ${item.over} over the 280 limit.`)
    .join("\n");
  const roast =
    mode === "roast" ? "\nPost 5 must still end with one sincere compliment.\n" : "\n";
  const blocks = posts.map((post, index) => `===POST ${index + 1}===\n${post}`).join("\n");
  return `Some posts are over X's 280-character limit.
${which}
Mode: ${mode}
Output language: ${languageName(lang)}
Change ONLY the posts named above so each fits 280 characters as X counts them (a URL counts as 23; each Chinese, Japanese, or Korean character counts as 2).
Return every other post, the tagline, and the image prompt word-for-word.
${roast}Reply with ONLY the block below, inside one code block, nothing else, so it can be pasted back:
${blocks}
===TAGLINE===
${tagline}
===IMAGE PROMPT===
${imagePrompt}
===END===`;
}

export function creditText(appUrl) {
  return `Launch kit by Shipcast -> ${appUrl} (runs on your own Grok)`;
}
