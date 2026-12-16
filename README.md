# Layout Grid Viewer Lite

A small script that draws layout grids over any web page while you build it, and lets you measure elements without opening DevTools.

- Column, row, line and safe-area grids, with margins, gutters, offsets, colour and opacity
- Grids per breakpoint, switched automatically by viewport width
- Grids that apply only to certain pages (paths or CSS selectors)
- Element-aligned columns that follow a real grid or flex container on the page
- Measure mode: size, typography, box model and distances of any element
- Spacing view: padding, radius, child sizes and the gaps between children at once
- A compact panel or a bottom dock, keyboard shortcuts, light and dark themes, English and Korean
- One file with no runtime dependencies, about 140 KiB minified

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

Load the script only on development or staging pages. Settings changed in the panel are saved in `localStorage` for that site.

## Shortcuts

| Key | Action |
|---|---|
| G | Open or close the panel |
| H | Show or hide all grids |
| M | Measure mode (P pins the selection) |
| I | Spacing view (click pins, ↑ ↓ move to parent / child) |
| 1–9 | Toggle a grid |
| Esc | Leave the current mode |

The keys also work on a Korean two-set keyboard layout.

## Options

| Option | Default | Description |
|---|---|---|
| `grids` | `[]` | Grids to show when no breakpoint applies |
| `breakpoints` | — | `{ id: { label, width, minWidth, grids } }` |
| `autoBreakpoint` | `true` when `breakpoints` is set | Switch breakpoints by viewport width |
| `activeBreakpointId` | — | Breakpoint to start on |
| `view` | `'panel'` | `'panel'` or `'dock'` for the first visit; later the user's choice is kept |
| `panelExpanded` | `false` | Whether the panel starts open |
| `panelPosition` | `'bottom-right'` | `'top-left'`, `'top-right'`, `'bottom-left'` or `'bottom-right'` |
| `locale` | `'system'` | `'en'`, `'ko'` or `'system'` |
| `theme` | `'system'` | `'light'`, `'dark'` or `'system'` |
| `showGuideLabels` | `true` | Show coordinate labels on line grids |

The full option and method types are in [`types/lite.d.ts`](types/lite.d.ts).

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

## License

[ISC](LICENSE)
