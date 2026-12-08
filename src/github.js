// Browser-only GitHub reads. No token. GET https://api.github.com only.

const TIMEOUT_MS = 10000;

export function parseGithubUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw.includes("://") ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  if (!owner || !repo || owner === "settings" || repo === "") return null;
  return { owner, repo, canonical: `https://github.com/${owner}/${repo}` };
}

async function get(url, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: accept },
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

function statusError(status) {
  if (status === 404) return "No public repository at that URL (404).";
  if (status === 403) {
    return "GitHub refused the request (403). It may be private, or anonymous requests are rate-limited.";
  }
  if (status === 429) return "GitHub rate limit reached (429). Wait a minute and try again.";
  return `GitHub returned ${status}.`;
}

function networkError(error) {
  if (error && error.name === "AbortError") return "The request timed out after 10 seconds.";
  return "Couldn't reach GitHub. Check your connection and try again.";
}

export function mapRepo(data) {
  const homepage = typeof data.homepage === "string" ? data.homepage.trim() : "";
  const htmlUrl = typeof data.html_url === "string" ? data.html_url.trim() : "";
  return {
    projectName: typeof data.name === "string" ? data.name : "",
    description: typeof data.description === "string" ? data.description.trim() : "",
    stars: typeof data.stargazers_count === "number" ? data.stargazers_count : null,
    repoLanguage: typeof data.language === "string" ? data.language.trim() : "",
    topics: Array.isArray(data.topics) ? data.topics.filter((topic) => typeof topic === "string" && topic) : [],
    link: homepage || htmlUrl,
  };
}

// Repo info first. A README failure keeps the repo and says so.
export async function loadGithubRepo(owner, repo) {
  let response;
  try {
    response = await get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      "application/vnd.github+json",
    );
  } catch (error) {
    return { ok: false, error: networkError(error) };
  }
  if (!response.ok) return { ok: false, error: statusError(response.status) };

  let payload;
  try {
    payload = await response.json();
  } catch {
    return { ok: false, error: "GitHub sent a response that was not JSON." };
  }
  const repoInfo = mapRepo(payload);

  let readme = "";
  let readmeError = "";
  try {
    const readmeResponse = await get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`,
      "application/vnd.github.raw+json",
    );
    if (!readmeResponse.ok) {
      readmeError = "The repo loaded, but the README didn't. Add a description so the prompt has something true to use.";
    } else {
      const text = await readmeResponse.text();
      readme = Array.from(text).slice(0, 12000).join("");
      if (!readme.trim()) {
        readmeError = "The repo loaded, but the README was empty. Add a description.";
      }
    }
  } catch (error) {
    readmeError = `${networkError(error)} The repo info was kept. Add a description.`;
  }

  return { ok: true, repo: repoInfo, readme, readmeError };
}
