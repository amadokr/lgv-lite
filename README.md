# Layout Grid Viewer Lite

Draw your design's column grid over the real page, switch it by breakpoint, and copy what you
measure as text to paste into a prompt or an issue. One script, no extension, no account, no
dependencies.

[Project page](https://amadokr.github.io/lgv-lite/) · [Download ZIP](https://amadokr.github.io/lgv-lite/layout-grid-viewer-lite.zip) · MIT license

![Columns drawn over a page, with the Lite panel open](docs/og.png)

[![CI](https://github.com/amadokr/lgv-lite/actions/workflows/ci.yml/badge.svg)](https://github.com/amadokr/lgv-lite/actions/workflows/ci.yml)

- Column, row, line and safe-area grids, with margins, gutters, offsets, colour and opacity
- Grids per breakpoint, switched automatically by viewport width
- Grids that apply only to certain pages (paths or CSS selectors)
- Element-aligned columns that follow a real grid or flex container on the page
- Measure mode: size, typography, box model and distances of any element
- Spacing view: padding, radius, child sizes and the gaps between children at once
- Copy as text: the selected element's measurements (C) or the grid spec with column x positions (panel footer), ready to paste into a prompt or an issue. Only measurements and selectors are copied, never the page text, and nothing leaves the clipboard
- A compact panel or a bottom dock, keyboard shortcuts, light and dark themes, English and Korean
- One file with no runtime dependencies, about 143 KiB minified (about 41 KB gzipped)

## Install

```bash
npm install
npm run build
```

The build writes `dist/lite/layout-grid-viewer.lite.min.js`. Load it on the page and create a viewer:

```html
<script src="layout-grid-viewer.lite.min.js"></script>
<script>
  new LayoutGridViewer(document.body, {
    locale: 'en',
    breakpoints: {
      mobile:  { label: 'Mobile', width: 390, minWidth: 0,
                 grids: [{ type: 'columns', count: 2, margin: 25, gutter: 25, color: '#E5484D', opacity: 0.12 }] },
      desktop: { label: 'Desktop', width: 1440, minWidth: 810,
                 grids: [{ type: 'columns', count: 4, margin: 20, gutter: 20, color: '#E5484D', opacity: 0.12 }] }
    }
  });
</script>
```

Load the script only on development or staging pages. Settings changed in the panel are saved in `localStorage` for that site. The script loads its panel fonts (Inter, IBM Plex Sans KR, JetBrains Mono) from Google Fonts and falls back to system fonts when that request is blocked.

## Shortcuts

| Key | Action |
|---|---|
| G | Open or close the panel |
| H | Show or hide all grids |
| M | Measure mode (P pins the selection) |
| I | Spacing view (click pins, ↑ ↓ move to parent / child) |
| C | In Measure or the spacing view, copy the selected element's measurements as plain text for a prompt or an issue |
| 1–9 | Toggle a grid |
| Esc | Leave the current mode |

The keys also work on a Korean two-set keyboard layout.

## Options

| Option | Default | Description |
|---|---|---|
| `grids` | `[]` | Grids to show when no breakpoint applies |
| `show` | `true` | Whether grids are visible on the first visit; later the user's choice is kept |
| `breakpoints` | — | `{ mobile, tablet, desktop }`, each `{ label, width, minWidth, grids }`. For other ids, pass an array of `{ id, label, width, minWidth, grids }` (or put it in `items`); other keys are ignored |
| `autoBreakpoint` | `true` when `breakpoints` is set | Switch breakpoints by viewport width |
| `activeBreakpointId` | — | Breakpoint to start on |
| `view` | `'panel'` | `'panel'` or `'dock'` for the first visit; later the user's choice is kept |
| `panelExpanded` | `false` | Whether the panel starts open |
| `panelPosition` | `'bottom-right'` | `'top-left'`, `'top-right'`, `'bottom-left'` or `'bottom-right'` |
| `locale` | `'system'` | `'en'`, `'ko'` or `'system'` |
| `theme` | `'system'` | `'light'`, `'dark'` or `'system'` |
| `showGuideLabels` | `true` | Show coordinate labels on line grids |
| `features` | `{ measure: true, spacing: true }` | Set `measure` or `spacing` to `false` to leave out Measure mode or the spacing view |
| `consoleApi` | `false` | Install `window.__LGV__` for test runners and the console (see below) |

The full option and method types are in [`types/lite.d.ts`](types/lite.d.ts).

### Console API

With `consoleApi: true` the viewer installs `window.__LGV__`, so a test runner (for example Playwright's `page.evaluate`) or the browser console can read the same measurements the C key copies:

```js
__LGV__.inspect('.card')  // one element: selector, box, padding, margin, border, radius, font, layout, children, gaps
__LGV__.inspect()         // the element selected in Measure or the spacing view
__LGV__.grid()            // every breakpoint with its grids and column x positions
```

Both return plain objects and never include the page text. Nothing is sent anywhere. Any script on the page can call the API, so turn it on only on development pages.

### Grid types

```js
{ type: 'columns', count: 12, margin: 24, gutter: 16, color: '#E5484D', opacity: 0.1 }
{ type: 'rows', count: 'auto', height: 8, gutter: 0, color: '#10B981', opacity: 0.06 }
{ type: 'line', direction: 'horizontal', position: 120, positionLabel: true }
{ type: 'element', selector: '.cards', baseWidth: 200 }
```

Column padding (`paddingLeft`, `paddingRight`) accepts a px number or a CSS length such as `'min(32px, 1.67vw)'`, and is drawn hatched.

### Page-scoped grids

Add `pages` to show a grid only on some pages. Any matching rule shows it.

| Rule | Matches |
|---|---|
| `'/about/'` | That path (trailing slash optional) |
| `'/projects/*'` | `/projects/` and everything below it |
| `'/projects/:slug'` | One segment below `/projects/` |
| `'.page-template-info'` | Pages where the selector matches an element |

Single-page apps are handled: rules and element grids are evaluated again when the path or the DOM changes.

## Development

```bash
npm run dev    # http://localhost:3011
npm test       # build, then run the browser tests
LITE_BROWSER=firefox npm run test:run
LITE_BROWSER=webkit npm run test:run
```

The tests use Playwright. Install the browsers once with `npx playwright install`.

When the UI uses a new translation key, refresh the key list with `node scripts/collect_lite_string_keys.js --write`; the tests fail while it is out of date.

The project page is in `docs/`: plain HTML, CSS and JavaScript, with the built bundle (`docs/lgv-lite.js`) and the demo ZIP next to it.

## Browser support

Current Chrome, Edge, Firefox and Safari. CI runs the tests in Chromium, Firefox and WebKit.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup and the checks a change needs, [CHANGELOG.md](CHANGELOG.md) for what changed, [ROADMAP.md](ROADMAP.md) for what is planned, and [SECURITY.md](SECURITY.md) to report a vulnerability privately. Releases follow [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE)
