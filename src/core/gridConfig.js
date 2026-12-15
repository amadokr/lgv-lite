// Grid config normalization shared by Full (src/index.js) and Lite (src/lite).
// Both editions read and write the same `lgv_state` grids, so they must agree
// on defaults and limits.

import { MAX_GRIDS } from './Store';
import { normalizePageRules } from './pageScope';

export { MAX_GRIDS };
export const GRID_TYPES = Object.freeze(['columns', 'rows', 'line', 'grid', 'safe-area', 'element']);

const DEFAULT_COLORS = Object.freeze({
    columns: '#FF0000',
    rows: '#00FF00',
    line: '#0000FF',
    grid: '#FFFF00',
    'safe-area': '#C95138',
    element: '#E5484D',
});

const BLEND_MODES = new Set([
    'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light',
    'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity',
]);

const PATTERN_ORIGINS = new Set([
    'top-left', 'top-center', 'top-right', 'center',
    'bottom-left', 'bottom-center', 'bottom-right',
]);

export function normalizeGridNumber(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.min(max, number));
}

// Words a column padding expression may use: CSS math functions and length units.
const CSS_LENGTH_WORDS = new Set(['min', 'max', 'clamp', 'calc', 'px', 'vw', 'vh', 'svw', 'svh', 'dvw', 'dvh', 'lvw', 'lvh', 'rem', 'em']);

// A px number, or a CSS length expression such as 'min(32px, 1.67vw)' so a padding that scales with
// the viewport can be drawn as the page computes it. Anything else falls back to 0 (no padding).
export function normalizeGridLength(value, min, max) {
    if (typeof value !== 'string') return normalizeGridNumber(value, min, max, 0);
    const text = value.trim().replace(/\s+/g, ' ');
    if (!text || text.length > 80 || !/^[0-9a-z.%+\-*/(), ]+$/i.test(text)) return 0;
    // Unbalanced parentheses would swallow the declarations after it in cssText.
    let depth = 0;
    for (const char of text) {
        depth += char === '(' ? 1 : char === ')' ? -1 : 0;
        if (depth < 0) return 0;
    }
    if (depth) return 0;
    if ((text.match(/[a-z]+/gi) || []).some(word => !CSS_LENGTH_WORDS.has(word.toLowerCase()))) return 0;
    if (/^\d+(\.\d+)?(px)?$/i.test(text)) return normalizeGridNumber(parseFloat(text), min, max, 0);
    if (typeof CSS !== 'undefined' && CSS.supports && !CSS.supports('width', text)) return 0;
    return text;
}

export function normalizeGridColor(value, fallback) {
    const color = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(color)) return color.toUpperCase();
    if (/^#[0-9a-fA-F]{3}$/.test(color)) {
        return `#${color.slice(1).split('').map(char => char + char).join('')}`.toUpperCase();
    }
    return fallback;
}

export function normalizeGridConfigs(grids, maxGrids = MAX_GRIDS) {
    const usedIds = new Set();
    const normalized = [];

    (Array.isArray(grids) ? grids : []).slice(0, maxGrids).forEach((raw, index) => {
        if (!raw || typeof raw !== 'object' || !GRID_TYPES.includes(raw.type)) return;
        const rawId = String(raw.id || `grid-${index + 1}`)
            .trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 96) || `grid-${index + 1}`;
        let id = rawId;
        let suffix = 2;
        while (usedIds.has(id)) id = `${rawId.slice(0, 88)}-${suffix++}`;
        usedIds.add(id);

        const common = {
            id,
            type: raw.type,
            color: normalizeGridColor(raw.color, DEFAULT_COLORS[raw.type]),
            opacity: normalizeGridNumber(raw.opacity, 0, 1, 0.1),
            enabled: raw.enabled !== false,
        };
        const label = String(raw.label || '').replace(/\s+/g, ' ').trim().slice(0, 64);
        if (label) common.label = label;
        // Page-scoped grid (src/core/pageScope.js); omitted means every page.
        const pages = normalizePageRules(raw.pages);
        if (pages.length) common.pages = pages;
        // CSS mix-blend-mode for this grid against the page (e.g. 'difference').
        if (BLEND_MODES.has(raw.blendMode)) common.blendMode = raw.blendMode;

        if (raw.type === 'columns') {
            normalized.push(Object.assign(common, {
                count: Math.round(normalizeGridNumber(raw.count, 1, 24, 12)),
                margin: normalizeGridNumber(raw.margin, 0, 400, 0),
                gutter: normalizeGridNumber(raw.gutter, 0, 200, 0),
                maxWidthType: raw.maxWidthType === 'custom' ? 'custom' : 'none',
                maxWidth: normalizeGridNumber(raw.maxWidth, 0, 3840, 1200),
                gutterColor: normalizeGridColor(raw.gutterColor, '#000000'),
                gutterOpacity: normalizeGridNumber(raw.gutterOpacity, 0, 1, 0),
                // Inner padding inside every column (e.g. a caption's end padding), drawn hatched.
                paddingLeft: normalizeGridLength(raw.paddingLeft, 0, 200),
                paddingRight: normalizeGridLength(raw.paddingRight, 0, 200),
            }));
            return;
        }
        if (raw.type === 'rows') {
            normalized.push(Object.assign(common, {
                count: raw.count === 'auto' ? 'auto' : Math.round(normalizeGridNumber(raw.count, 1, 20, 10)),
                margin: normalizeGridNumber(raw.margin, 0, 400, 0),
                height: normalizeGridNumber(raw.height, 4, 600, 100),
                gutter: normalizeGridNumber(raw.gutter, 0, 200, 0),
                offset: normalizeGridNumber(raw.offset, 0, 1000, 0),
            }));
            return;
        }
        if (raw.type === 'line') {
            const direction = raw.direction === 'horizontal' ? 'horizontal' : 'vertical';
            const unit = raw.unit === 'px' ? 'px' : '%';
            const anchors = direction === 'vertical' ? ['left', 'right'] : ['top', 'bottom'];
            if (typeof raw.positionLabel === 'boolean') common.positionLabel = raw.positionLabel;
            if (typeof raw.positionLabel === 'string') {
                const text = raw.positionLabel.replace(/\s+/g, ' ').trim().slice(0, 64);
                if (text) common.positionLabel = text;
            }
            normalized.push(Object.assign(common, {
                direction,
                unit,
                position: normalizeGridNumber(raw.position, 0, unit === '%' ? 100 : 2000, 50),
                anchor: anchors.includes(raw.anchor) ? raw.anchor : anchors[0],
            }));
            return;
        }
        if (raw.type === 'element') {
            // Element-aligned columns: one band per visible child of `selector`
            // (a page's own grid/flex container), so they follow its real layout.
            const selector = String(raw.selector || '').trim().slice(0, 200);
            if (!selector) return;
            const element = Object.assign(common, { selector });
            // Optional base column width: anything wider is drawn as overflow.
            const baseWidth = normalizeGridNumber(raw.baseWidth, 0, 4000, 0);
            if (baseWidth > 0) element.baseWidth = baseWidth;
            normalized.push(element);
            return;
        }
        if (raw.type === 'safe-area') {
            normalized.push(Object.assign(common, {
                top: normalizeGridNumber(raw.top, 0, 400, 44),
                right: normalizeGridNumber(raw.right, 0, 400, 16),
                bottom: normalizeGridNumber(raw.bottom, 0, 400, 34),
                left: normalizeGridNumber(raw.left, 0, 400, 16),
            }));
            // Optional boundary-line opacity; without it the line follows the fill (+0.35).
            if (raw.lineOpacity !== undefined && raw.lineOpacity !== null) {
                normalized[normalized.length - 1].lineOpacity = normalizeGridNumber(raw.lineOpacity, 0, 1, 1);
            }
            return;
        }
        normalized.push(Object.assign(common, {
            size: normalizeGridNumber(raw.size, 4, 200, 10),
            origin: PATTERN_ORIGINS.has(raw.origin) ? raw.origin : 'top-left',
        }));
    });
    return normalized;
}

export function cloneGrids(grids) {
    return (Array.isArray(grids) ? grids : []).map(grid => Object.assign({}, grid, Array.isArray(grid.pages) ? { pages: grid.pages.slice() } : {}));
}

// Adds integrator grids that a saved list doesn't have yet (matched by id), so
// a grid added to the page's options later still appears where settings were
// saved before. Saved grids keep their edits and order.
const INTEGRATOR_FIELDS = ['pages', 'selector', 'baseWidth', 'blendMode', 'label', 'positionLabel'];

export function addMissingGrids(savedGrids, optionGrids) {
    const options = Array.isArray(optionGrids) ? optionGrids : [];
    const byId = new Map(options.filter(grid => grid && grid.id).map(grid => [grid.id, grid]));
    // These fields belong to the integrator (no UI edits them), so a saved grid
    // follows the current option's values; everything else keeps the saved values.
    const saved = (Array.isArray(savedGrids) ? savedGrids : []).map((grid) => {
        const option = grid && byId.get(grid.id);
        // Generated ids (`grid-N`) follow option order, so a grid inserted in the
        // options can share an id with a different saved grid: same type only.
        if (!option || option.type !== grid.type) return grid;
        let next = grid;
        INTEGRATOR_FIELDS.forEach((key) => {
            // Keep saved labels until the integrator supplies an explicit value.
            if ((key === 'label' || key === 'positionLabel') && option[key] === undefined) return;
            if (JSON.stringify(grid[key]) === JSON.stringify(option[key])) return;
            if (next === grid) next = Object.assign({}, grid);
            if (option[key] === undefined) delete next[key];
            else next[key] = Array.isArray(option[key]) ? option[key].slice() : option[key];
        });
        return next;
    });
    const ids = new Set(saved.map(grid => grid && grid.id));
    const additions = options.filter(grid => grid && !ids.has(grid.id));
    return additions.length ? saved.concat(additions) : saved;
}
