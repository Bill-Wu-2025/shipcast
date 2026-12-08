// Parses one Grok reply. Plain text only. Never guesses or merges two answers.

import { MARKERS } from "./prompts.js";

const MARKER_RE = /===(?:POST [1-5]|TAGLINE|IMAGE PROMPT|END)===/g;

export function parseReply(raw) {
  const text = String(raw ?? "");
  const found = [];
  MARKER_RE.lastIndex = 0;
  let match = MARKER_RE.exec(text);
  while (match) {
    found.push(match[0]);
    match = MARKER_RE.exec(text);
  }

  const counts = Object.fromEntries(MARKERS.map((marker) => [marker, 0]));
  for (const marker of found) {
    if (marker in counts) counts[marker] += 1;
  }

  const dupes = MARKERS.filter((marker) => counts[marker] > 1);
  if (dupes.length) {
    if (counts["===POST 1==="] > 1) {
      return {
        ok: false,
        problem: "Two answers: ===POST 1=== appears more than once. Paste a single reply.",
      };
    }
    return { ok: false, problem: `Duplicated marker: ${dupes.join(", ")}.` };
  }

  const missing = MARKERS.filter((marker) => counts[marker] === 0);
  if (missing.length) {
    return { ok: false, problem: `Missing marker: ${missing.join(", ")}.` };
  }

  let cursor = -1;
  for (const marker of MARKERS) {
    const at = text.indexOf(marker);
    if (at < cursor) {
      return { ok: false, problem: `Markers are out of order: ${marker} appears too early.` };
    }
    cursor = at;
  }

  const sections = {};
  for (let i = 0; i < MARKERS.length - 1; i += 1) {
    const start = text.indexOf(MARKERS[i]) + MARKERS[i].length;
    const end = text.indexOf(MARKERS[i + 1], start);
    sections[MARKERS[i]] = text.slice(start, end).trim();
  }

  const empty = MARKERS.slice(0, -1).filter((marker) => sections[marker].length === 0);
  if (empty.length) {
    return { ok: false, problem: `Empty section: ${empty.join(", ")}.` };
  }

  return {
    ok: true,
    posts: [1, 2, 3, 4, 5].map((n) => sections[`===POST ${n}===`]),
    tagline: sections["===TAGLINE==="],
    imagePrompt: sections["===IMAGE PROMPT==="],
  };
}
