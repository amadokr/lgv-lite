# Contributing

Thanks for taking the time to help. Bug reports, small fixes and documentation improvements are all welcome.

## Before you start

- For a bug, open an issue with the steps to reproduce it, the browser and the viewer options you use.
- For a new feature, open an issue first so we can agree on the scope. Lite stays small on purpose: the bundle has a size budget (see below), and larger tools such as layout debugging or screenshot capture are out of scope.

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
7. Open a pull request and fill in the template. CI runs the build and the tests in Chromium, Firefox and WebKit.

## Bundle size budget

The minified bundle must stay under the limit in `test/run_lite_tests.js` (`LITE_BUDGET_BYTES`). The test prints the current size. If a change needs more room, say so in the pull request and explain what it buys.

## Accessibility

The panel and dock are used with the keyboard and screen readers. New controls need an accessible name, a visible focus ring and keyboard access. Shortcuts must not fire while the user is typing in a field.

## License

By contributing you agree that your contribution is licensed under the [MIT license](LICENSE).
