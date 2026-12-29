# Roadmap

What we plan for Layout Grid Viewer Lite, in rough order. Every item is a proposal: open an issue before you start on one (see [CONTRIBUTING.md](CONTRIBUTING.md)), and tell us if something here matters to you.

Lite stays small on purpose. The minified bundle must stay under `LITE_BUDGET_BYTES` in `test/run_lite_tests.js` (148 KiB). It is about 143 KiB now, which leaves about 5 KiB for everything below.

Last reviewed: 2026-12-29.

## Now

- The latest source changes are not in `docs/lgv-lite.js` or the ZIP yet. Until the release rebuilds them, the project page and the `@main` snippet serve the older bundle, where C with nothing selected still announces `promptCopyEmpty`.
- Open decisions:
  - **Version** of the first release: 0.8.22, as the files say now, or 0.9.0 or 1.0.0 (see [First release](#1-first-release)).
  - **npm**: publish or not. The typings need a fix first (see [Release and packaging](#2-release-and-packaging)).
  - **Web fonts**: keep Google Fonts, make them optional, or drop them (see [Privacy and strict pages](#4-privacy-and-strict-pages)).
- The manual checks in [Testing](#6-testing-deferred) are still open.

## 1. First release

Everything in [CHANGELOG.md](CHANGELOG.md) is still under **Unreleased**, and the repository has no tag or GitHub release yet. The install snippet on the project page loads `…/lgv-lite@main/docs/lgv-lite.js`, so every push to `main` reaches the pages that use it.

1. Pick the version. `package.json`, `src/core/version.js`, the project page (footer and ZIP button) and the bug report template say 0.8.22. A first public release could also start at 0.9.0 or 1.0.0.
2. Rebuild `docs/lgv-lite.js` and `docs/layout-grid-viewer-lite.zip` from the release build. The copies in `docs/` predate the latest source changes.
3. Run the tests and the manual checks in [Testing](#6-testing-deferred).
4. Follow [RELEASING.md](RELEASING.md): changelog heading, tag, draft release, publish.
5. Point the project page snippet at the tag (`…/lgv-lite@vX.Y.Z/docs/lgv-lite.js`), add the same snippet to the README, and consider an `integrity` hash.

## 2. Release and packaging

- **Reproducible generated files.** No script in this repository writes `docs/lgv-lite.js` or the ZIP, and the Release workflow attaches the committed ZIP as it is. The committed bundle already differs from what CI builds from the same source: 142.8 KiB against 142.2 KiB on `main`. A script such as `npm run build:docs` that copies the bundle and writes the ZIP with fixed timestamps would let anyone rebuild them. CI could then fail when the committed copies differ from a fresh build.
- **npm.** Decide whether to publish `layout-grid-viewer-lite`. Before publishing:
  - The UMD bundle exports the class itself (`module.exports = LayoutGridViewer`), but `types/lite.d.ts` also declares a named export. `import { LayoutGridViewer } from 'layout-grid-viewer-lite'` type-checks and does not exist at runtime. Change the typings to `export =`, or add the named export to the bundle.
  - `types/lite.d.ts` calls the module `layout-grid-viewer/lite`, its path in the source tree.
  - `package.json` is generated in the source tree: point its `homepage` at the project page there.
- **CI.** Install with `npm ci` so CI uses exactly what `package-lock.json` lists, and add Dependabot for GitHub Actions and the npm dev dependencies.

## 3. Quality

- **Unit tests for pure modules.** Apart from a few checks of the bundle and the translation key collector, the tests are end to end, in one Playwright script of about 1,100 lines. Fast `node:test` tests for `breakpointMatch`, `pageScope`, `gridConfig`, `parseScrubInput` and `columnRects` would run without a browser. The sources use extensionless imports (`./Store`), so Node needs a small resolve hook or `.js` extensions.
- **Start-up announcements.** The first render calls `setShowGrid()`, and `applyBreakpoint()` when a breakpoint matches, so every page load announces "Grids shown" or "Breakpoint applied" to screen readers. Check with VoiceOver and NVDA, and stay quiet during start-up.
- **Clicks in Measure mode.** Measure calls `preventDefault()` on clicks. That stops plain links, but the page's own click handlers still run, so a single-page-app link can navigate while measuring. The spacing view already stops these events; check whether Measure should do the same.
- **Ignored breakpoint keys.** In the object form of `breakpoints`, keys other than `mobile`, `tablet`, `desktop` and `items` are dropped without a message (the README says so). Warn in the console, or accept any key.

## 4. Privacy and strict pages

- **Web fonts.** Every page that loads Lite requests fonts from `fonts.googleapis.com`. Add an option to skip that request and use system fonts, or drop the web fonts from Lite. Update the README, SECURITY.md and THIRD_PARTY.md to match.
- **Content Security Policy.** The bundle injects a `<style>` element, and Measure draws its overlays with inline `style` attributes through `innerHTML`. A policy without `'unsafe-inline'` in `style-src` blocks both. Test such a page; a `nonce` option for the style element and overlays built with DOM calls would make it work there.

## 5. Small features

Each needs an issue and a size check first.

- **Visible copy feedback.** C and **Copy spec** announce the result to screen readers only. The Copy buttons in the info panel are the only ones that show it. A short "Copied" badge would confirm the copy for everyone.
- **Touch.** On phones, the project page sends a synthetic `mousemove` for each tap (`docs/page.js`) so that Measure and the spacing view respond to taps. Build that into the viewer.

## 6. Testing (deferred)

Manual testing is deferred to the release. The automated suite passed in CI for the latest changes, including the "nothing to copy" message and the CI action update, in all three browsers. Before tagging, run:

- `npm test`, `LITE_BROWSER=firefox npm run test:run`, `LITE_BROWSER=webkit npm run test:run` and `npm pack --dry-run`.
- CI on `main`: all three browsers pass, with no Node.js 20 deprecation warning.
- Manual checks:
  - With a screen reader, press M, then C before clicking anything. It should say there is nothing to copy.
  - Use the panel and the dock with the keyboard only.
  - In a single-page app (React, Vue or similar), check page rules after route changes and clicks on links in Measure mode.
  - Load a page with a strict Content Security Policy.
  - Check a zoomed or transformed page, and Safari on iOS.
