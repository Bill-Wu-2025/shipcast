# Shipcast

You built it. Your Grok ships it to X.

Shipcast prepares an X launch for a public GitHub repo or any app URL: a 5-post thread, an optional credit post, and a 1600×900 cover. You paste a prompt into **your** Grok, paste the reply back, and open an X draft of post 1.

![demo](docs/demo.gif)

This folder is the whole site. It is static. It has no server, no API keys, and it does not call a model.

## What it does

- Loads a public GitHub repo in the browser (`GET https://api.github.com` only), or uses an app URL plus a description you write.
- Switching to a different URL does not keep the previous project's fetched name, description, stars, language, README, or cover. If that URL is already in history, its own kit is loaded. Otherwise the name and description are left blank for you to type. Posts already on screen stay, and are marked out of date.
- If a GitHub load fails (for example 404), the prompt uses the URL you just typed plus the name and description you add. It does not keep the previous project's link, stars, language, or README.
- Builds a Launch or Roast prompt in English, 繁體中文, 日本語, or Español. Prompts live in [src/prompts.js](src/prompts.js).
- Copies that prompt and opens grok.com. You send it on your own account.
- Parses one reply in the `===POST 1===` … `===END===` format. Nothing is guessed.
- Counts every post with the bundled `twitter-text` library (URLs count as 23, CJK as 2).
- Shows **Copy shorten request** only when a post is over 280.
- Copies the thread, and opens `https://x.com/intent/post` with the edited text of post 1.
- Draws a cover in the browser (uploaded image, center-cropped, or a built-in grid) and downloads a 1600×900 PNG.

## What it does not do

- It does not write the posts or the image. Visitors generate text and images in their own Grok account.
- It does not auto-post the thread.
- It does not attach the cover to the X draft. Download the PNG and add it yourself.
- It does not call any model, and it has no API keys.

## Manual steps

1. Load a GitHub repo, or an app URL with a 2–5 sentence description. Try the example: `https://github.com/xai-org/grok-build`.
2. Copy the prompt and open Grok. Paste, send, copy the whole reply.
3. Paste it into step 3 and press Read reply. Edit any post. Post to X opens a draft of post 1 only.
4. For the cover, copy the image prompt, use Imagine in your Grok, download the image, and upload it here. Or use the built-in background. Download the PNG.

## History

The last 10 kits are stored in `localStorage` under `shipcast.kits.v1`. Editing updates the same kit (same id or same source URL) instead of creating a duplicate. Reload restores the newest kit's text. Uploaded images are not stored. Reopening a kit that used an upload asks you to choose the image again, and does not show another kit's image. If storage is full, a warning appears and the page stays usable.

## No AI inside

Visitors generate text and images in their own Grok account, on their own usage. This site has no AI code, no keys and no backend. Its Content-Security-Policy limits the page's programmatic connections to api.github.com. Every release is re-checked.

The page is `index.html`, `shipcast.css`, and `src/*.js`, bundled to `shipcast.js` (so `twitter-text` is served from this site, not a CDN).

## How to run

Serve this folder at the site root. Do not open `index.html` as a file.

```sh
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080/`. Any other static host works the same way. Asset paths are relative, so a project site such as `https://<user>.github.io/shipcast/` also works.

`shipcast.js` is already built. You only need Node if you change the source:

```sh
npm install
npm test
npm run build
```

`npm run build` rewrites `shipcast.js` from `src/main.js` and bundles `twitter-text` 3.1.0.

## Files

| Path | Role |
|---|---|
| `index.html` | Page. CSP meta is the first element in `<head>` |
| `shipcast.css` | Styles |
| `src/*.js` | App source. Edit prompts in `src/prompts.js` |
| `shipcast.js` | Browser bundle. No network except `api.github.com` |
| `favicon.svg`, `og.jpg` | Icon and share image |
| `docs/demo.gif` | Placeholder demo |
| `shipcast.test.mjs` | Unit tests |
| `LICENSE` | MIT, for Shipcast's own code |
| `THIRD_PARTY_LICENSES` | Original licenses and copyright notices for `twitter-text` and its bundled dependencies |

## Built with Grok Build

Shipcast was built with Grok Build. This export is only the static site. It does not include the builder's preview server or install page.

## Licenses

`LICENSE` is MIT and covers Shipcast's own code. `THIRD_PARTY_LICENSES` contains the original licenses and copyright notices for `twitter-text` (Apache-2.0) and its bundled dependencies: `core-js`, `punycode`, `twemoji-parser`, and `@babel/runtime` (MIT).
