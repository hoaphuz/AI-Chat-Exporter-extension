# AGENTS.md

Guidance for every AI agent working in this repository (Claude Code, Codex, Gemini CLI / Antigravity, Cursor, Copilot...). This is the single source of the project rules: tool-specific files only point here. Put rules here, never in those files.

## What this is
Browser extension (Chrome + Firefox, Manifest V3, plain JavaScript, no compile step, no runtime dependencies) that exports AI chats from Google AI Mode, ChatGPT and Claude (plus a generic fallback for any page or the current selection) to Markdown, a self-contained HTML page, or JSON. Everything runs locally in the user's browser. **Releases are published to GitHub Releases, Chrome Web Store and Firefox AMO.**

## Rules (read first)
- NEVER push, create or push tags (`v*` triggers the release workflow), create GitHub releases, or submit to Chrome Web Store / AMO without explicit permission.
- NEVER change the Firefox add-on ID `ai-chat-exporter@hoaphuz.github.io`: it is already published on AMO.
- NEVER commit real conversation content or debug snapshots (`debug-*.html`, `*.export.md`). Fixtures in `tests/fixtures/` must be minimal and sanitized.
- Do not add external libraries to browser-side code (`content/`, `popup/`) or new `permissions` to `manifest.json` unless strictly required. The extension relies on `activeTab` + `scripting` only (no host permissions, no persistent content scripts).
- Every file in `content/` is an IIFE attached to `globalThis.AIX` with a re-injection guard (e.g. `if (!AIX || AIX.toMarkdown) return;`): files are injected again on every popup action. Keep this pattern.
- `AIX.HB` / `AIX.PH` in `content/core.js` look like empty strings but hold invisible private-use sentinel characters used by the converters. Never "clean them up".
- The exported HTML must contain exactly one `<script>` (its own); tests assert this.
- A new site adapter goes into both `FILES` in `popup/popup.js` and `CONTENT` in `tests/run.mjs`, before `generic.js` (first matching adapter wins).
- Language: code comments and UI text in **Vietnamese**; log/console messages, CI workflow step names and comments, commit messages and agent files (this file, `.agents/`, `.claude/`) in **English**. Human docs (`README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`) are in Vietnamese. User-facing error messages thrown in `popup/` and `content/` are UI text, so they stay Vietnamese.
- Contributors use different OSes and shells. Use cross-platform `node` / `npx` commands; do not write shell-specific scripts or assume a shell.
- Before reporting a task as done: `node scripts/check-version.mjs`, `node scripts/build.mjs`, `npx --yes web-ext@8 lint --source-dir dist/firefox` and `node tests/run.mjs` must pass (if Playwright cannot be installed, say so).
- Files with non-ASCII text are UTF-8; edit them with the agent's file-edit tool.
- When a change affects commands, architecture, conventions or the rules above, update AGENTS.md (or the matching docs-dev/agents/*.md file) in the same task and mention it in your summary. AGENTS.md must stay under ~20 KB (some tools truncate at 24 KB): put area details in docs-dev/agents/, keep only cross-cutting rules here. Record rules, data flow and non-obvious facts only; never parameter values, defaults, details readable from the code, or history ("user request", ticket numbers), which belong in CHANGELOG.md / git.

## Versioning & changelog
- Version lives in `manifest.json` → `version` and must equal `package.json` → `version` (`scripts/check-version.mjs` enforces it). Never hardcode it elsewhere.
- After each task that changes behavior or UI, bump the version in both files yourself: fix → patch, feature → minor, major only when the user asks. No bump for refactor, tests, docs or agent-file-only changes. Bumping does not release: publishing happens only when the user pushes tag `vX.Y.Z`.
- With each bump, prepend an entry to `CHANGELOG.md` (newest on top, Vietnamese): `## x.y.z – YYYY-MM-DD` + 1-5 short user-facing bullets.
- To add an entry, read only the first ~20 lines of `CHANGELOG.md`.
- Do the bump + changelog last, after tests pass. In chat, summarize in 1-2 lines and point to `CHANGELOG.md`.

## Commands
```bash
node scripts/build.mjs                 # npm run build → dist/chrome, dist/firefox, dist/*.zip (no npm install needed; Node 18+)
node scripts/check-version.mjs [vX.Y.Z] # versions match (and match the tag, if given)
npm install --no-save playwright && npx playwright install chromium   # test prerequisite, not in package.json (used by CI)
node scripts/setup-playwright.mjs [dir]   # local alternative: playwright-core only, works on synced drives; then set CHROMIUM_PATH
node tests/run.mjs                     # npm test → tests/output/ (md/html/json/png); non-zero exit on failure
npx --yes web-ext@8 lint --source-dir dist/firefox   # npm run lint:firefox (build first)
npx --yes web-ext@8 run --source-dir dist/firefox    # npm run run:firefox
```
No single-test flag: temporarily filter `CASES` in `tests/run.mjs`. `CHROMIUM_PATH` points to an installed Chrome/Edge instead of a downloaded Chromium. `PLAYWRIGHT_DIR` loads Playwright from a folder outside the repo: use it when the repo sits on a synced drive (e.g. Google Drive), where `npm install` inside the repo fails with `TAR_ENTRY_ERROR` (alternative: install elsewhere and copy the `node_modules` folder into the repo; plain file copies work).
Manual testing: Chrome → Load unpacked `dist/chrome`; Firefox → `about:debugging` → Load Temporary Add-on → `dist/firefox/manifest.json`. Rebuild and reload after edits. The build strips `browser_specific_settings` for Chrome.

## Architecture
- Flow: `popup/popup.js` → `scripting.executeScript` injects `FILES` in order → second call runs `AIX.detect()` / `AIX.extract(opts)` / `AIX.debugSnapshot()` and gets plain JSON back → `popup/render.js` (`globalThis.AIXRender`) builds the .md / .html / .json file.
- `content/core.js`: shared helpers (visibility and block/inline from real computed CSS, `SKIP_SELECTOR`, URL unwrapping of `google.com/url?q=`, math → TeX, code-language detection, `rangeState`, `topLevel`, scroll-to-load-all).
- `content/to-markdown.js`, `content/to-html.js`: walk the **live rendered DOM**, not a clone, so hidden parts, buttons and icons drop out. HTML keeps only semantic tags; math becomes MathML.
- `content/adapters/*.js`: one per site, pushed onto `AIX.adapters` (`generic.js` sets `AIX.genericAdapter`). Each has a `SEL` object at the top: site UI breakage is usually fixed there. `extract()` returns messages as `{ role, node }`, `{ role, text }` or `{ role, node, range: { after, before } }`.
- Google AI Mode does not rely on Google's obfuscated classes: it detects user bubbles heuristically (right-aligned, coloured background, rounded, text only) and splits turns there; with no bubbles it falls back to the URL `q` param and shows a warning.
- `content/extract.js`: picks the adapter, converts, merges consecutive assistant blocks, returns the conversation object (`version: 1`).
- Tests: `tests/run.mjs` serves each `tests/fixtures/<name>.html` at the real URL via Playwright routing, so `match(location)` works, and checks roles plus `has` / `not` Markdown substrings. Add a sanitized fixture + case for each site fix.
- CI: `.github/workflows/ci.yml` (push/PR: version check, build, lint, tests); `release.yml` (tag `v*`: same steps + GitHub Release with the zips).
