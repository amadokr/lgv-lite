# Changelog

All notable changes to Layout Grid Viewer Lite are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

First public release, under the MIT license.

### Added

- Column, row, line, pattern, safe-area and element-aligned grids drawn over the page, with margins, gutters, offsets, column padding, colour and opacity.
- Breakpoints with their own grids, switched automatically by viewport width (`autoBreakpoint`), or picked by hand.
- Page-scoped grids (`pages`: paths, path patterns or CSS selectors), evaluated again on single-page-app route and DOM changes.
- Measure mode (M): size, typography, box model, distances to other elements and to the viewport edges; P pins a measurement.
- Spacing view (I): padding, radius, child sizes and the gaps between children; click pins, arrow keys move to the parent or a child.
- Copy as text: in Measure or the spacing view, C copies the selected element as plain `key: value` text (selector, page path, viewport, breakpoint, box, padding, margin, border, radius, font, flex/grid layout, child sizes and gaps), ready to paste into a prompt or an issue. "Copy grid spec" in the panel footer copies every breakpoint's grids with their column x positions. The page text is never copied and nothing is sent anywhere.
- Console API (`consoleApi: true`, off by default): a frozen `window.__LGV__` with `inspect(selectorOrElement)` and `grid()` for test runners and the browser console, returning the same data as the copy. `destroy()` removes it.
- Compact panel and bottom dock views, light and dark themes, English and Korean, keyboard shortcuts that also work on a Korean two-set layout.
- Settings saved per site in `localStorage`.
