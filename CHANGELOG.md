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
- Compact panel and bottom dock views, light and dark themes, English and Korean, keyboard shortcuts that also work on a Korean two-set layout.
- Settings saved per site in `localStorage`.
