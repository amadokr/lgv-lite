# Contributing

Thanks for taking the time to help. Bug reports, small fixes and documentation improvements are all welcome.

## Before you start

- For a bug, open an issue with the steps to reproduce it, the browser and the viewer options you use.
- For a new feature, open an issue first so we can agree on the scope. Lite stays small on purpose: the bundle has a size budget (see below), and larger inspection and screenshot tools are out of scope.

## Setup

You need Node.js 24 or newer.

```bash
npm install
npx playwright install chromium   # once; add firefox and webkit to test those too
npm run dev                       # demo page on http://localhost:3011
```

## Making a change

1. Create a branch from `main`.
2. Keep the change focused. Match the surrounding code style (4-space indentation, single quotes, semicolons).
3. Add or update a check in `test/run_lite_tests.js` for any behaviour you change.
4. If the UI uses a new translation key, run `node scripts/collect_lite_string_keys.js --write` and add the text to both `src/i18n/locales/en.js` and `src/i18n/locales/ko.js`.
5. Run the tests:

   ```bash
   npm test                              # build, then the Chromium run
   LITE_BROWSER=firefox npm run test:run
   LITE_BROWSER=webkit npm run test:run
   ```

6. Update `CHANGELOG.md` under **Unreleased** when users will notice the change.
7. Leave generated files out of the commit: `docs/lgv-lite.js`, `docs/layout-grid-viewer-lite.zip` and the license copies in `docs/`. `package.json` is generated too, so describe the change you need in the pull request instead.
8. Sign off every commit (see below).
9. Open a pull request and fill in the template. CI runs the build and the tests in Chromium, Firefox and WebKit.

## Sign your work

Every commit needs a `Signed-off-by` line with your name and email. It says that you wrote the change, or otherwise have the right to submit it under the project's license, as described in the [Developer Certificate of Origin](https://developercertificate.org/). There is no separate agreement to sign.

```bash
git commit -s                  # adds the line from your git name and email
git rebase --signoff main      # adds it to the commits you already made
```

The name and email become part of the public history. You can use the `noreply` address GitHub gives you.

## What happens to your pull request

This repository is published from another source tree, so pull requests are not merged with the button on GitHub. When a change is accepted, a maintainer:

1. applies it to the source tree, sometimes with small edits, and runs the full tests;
2. publishes it here as one commit with you as the author;
3. closes the pull request with a link to that commit.

An accepted pull request therefore shows as **Closed**, not **Merged**. If a change is not accepted, we say so and explain why.

## Bundle size budget

The minified bundle must stay under the limit in `test/run_lite_tests.js` (`LITE_BUDGET_BYTES`). The test prints the current size. If a change needs more room, say so in the pull request and explain what it buys.

## Accessibility

The panel and dock are used with the keyboard and screen readers. New controls need an accessible name, a visible focus ring and keyboard access. Shortcuts must not fire while the user is typing in a field.

## License

By contributing you agree that your contribution is licensed under the [MIT license](LICENSE).

Part of this code is shared with another edition of Layout Grid Viewer that is not open source and may be sold. An accepted change to a shared file is used there too, under the same MIT terms. You keep the copyright to your work.
