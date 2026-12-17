// Plain-text (and JSON) descriptions of the page grids and of one element,
// shaped to be pasted into a prompt or an issue. Only measurements, selectors
// and the page path are included, never the element's text; the result goes
// to the clipboard and nowhere else.
import { breakpointRanges } from '../core/breakpointMatch';
import { gridAppliesToPage } from '../core/pageScope';
import { copyText } from '../utils/clipboard';

const round = value => Math.round(value * 10) / 10;
// Grid fields that say nothing about the layout (colour, identity, scope is added separately).
const SKIP = /^(id|type|label|pages|enabled|color|opacity|blendMode|gutterColor|gutterOpacity|maxWidthType|lineOpacity|positionLabel)$/;

/**
 * Column edges [left, right] in viewport px for a `columns` grid drawn at
 * `width`. Mirrors Renderer.renderColumns: a custom max width centres the
 * grid, and without a gutter colour it also drops the side margins.
 */
export function columnRects(grid, width) {
    const custom = grid.maxWidthType === 'custom';
    const box = custom ? Math.min(width, grid.maxWidth) : width;
    const margin = custom && !(grid.gutter > 0 && grid.gutterOpacity > 0) ? 0 : grid.margin;
    const column = Math.max(0, (box - 2 * margin - (grid.count - 1) * grid.gutter) / grid.count);
    let x = (width - box) / 2 + margin;
    return Array.from({ length: grid.count }, () => [round(x), round((x += column + grid.gutter) - grid.gutter)]);
}

// A grid as data: identity, the fields that shape the layout and, for columns, the edges at `width`.
function gridData(grid, width) {
    const data = { id: grid.id, label: grid.label || null, type: grid.type, enabled: !!grid.enabled };
    Object.keys(grid)
        .filter(key => !SKIP.test(key) && (grid[key] || !/^padding/.test(key)) && (key !== 'maxWidth' || grid.maxWidthType === 'custom'))
        .forEach((key) => { data[key] = grid[key]; });
    if (grid.pages) data.pages = grid.pages;
    if (grid.type === 'columns') data.columns = columnRects(grid, width);
    return data;
}

/**
 * The grids on this page for every breakpoint, each at its design width; the
 * current breakpoint (or the current grids when none applies) with its live
 * grids at the current width.
 */
export function gridSpec(app) {
    const width = document.documentElement.clientWidth;
    const active = app.getActiveBreakpoint();
    const entry = (breakpoint, span) => {
        const current = !breakpoint || breakpoint.id === active?.id;
        const at = current ? width : breakpoint.width;
        return { id: breakpoint?.id || null, label: breakpoint?.label || null, span: span || null, current, width: at,
            grids: (current ? app.grids : breakpoint.grids).filter(gridAppliesToPage).map(grid => gridData(grid, at)) };
    };
    const breakpoints = breakpointRanges(app.getBreakpoints()).map(({ breakpoint, span }) => entry(breakpoint, span));
    if (!breakpoints.some(bp => bp.current)) breakpoints.unshift(entry());
    return { page: location.pathname, viewport: width, breakpoints };
}

const gridLine = ({ id, label, type, enabled, pages, columns, ...fields }) => `- ${label ? `${label} (${type})` : type}: ${Object.entries(fields)
    .map(pair => pair.join(' '))
    .concat(columns ? `x ${columns.map(edges => edges.join('-')).join(' ')}` : [], pages ? `pages ${pages}` : [])
    .join(', ')}${enabled ? '' : ' (off)'}`;

/** The text form of gridSpec(). */
export function gridSpecText(app) {
    const spec = gridSpec(app);
    return [`Layout grid, ${spec.page}, viewport ${spec.viewport}px`].concat(...spec.breakpoints.map(bp => ['',
        bp.label ? `${bp.label} ${bp.span}px (${bp.current ? 'current, ' : ''}at ${bp.width}px)` : `Current, at ${bp.width}px`,
        ...bp.grids.map(gridLine)])).join('\n');
}

const own = node => node.tagName.toLowerCase() + (node.id ? `#${node.id}`
    : typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(name => `.${name}`).join('') : '');

// "parent > element", with :nth-child only when a sibling matches the same selector.
export function selectorOf(element) {
    const parent = element.parentElement;
    if (!parent || element.id) return own(element);
    const siblings = Array.from(parent.children);
    return `${own(parent)} > ${own(element)}${siblings.filter(node => own(node) === own(element)).length > 1 ? `:nth-child(${siblings.indexOf(element) + 1})` : ''}`;
}

/** Measurements of one element as a plain object (the JSON form). */
export function elementContext(element, app) {
    const rect = element.getBoundingClientRect();
    const cs = getComputedStyle(element);
    const px = name => round(parseFloat(cs.getPropertyValue(name)) || 0);
    const sides = (prefix, suffix = '') => ['top', 'right', 'bottom', 'left'].map(side => px(`${prefix}-${side}${suffix}`));
    const info = {
        selector: selectorOf(element),
        page: location.pathname,
        viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}x`,
        breakpoint: app.getActiveBreakpoint?.()?.label || null,
        box: { x: round(rect.left), y: round(rect.top), width: round(rect.width), height: round(rect.height) },
        padding: sides('padding'),
        margin: sides('margin'),
        border: sides('border', '-width'),
        radius: cs.borderRadius,
    };
    // Typography only for an element that holds text itself (the text is not copied).
    if (Array.from(element.childNodes).some(node => node.nodeType === 3 && node.textContent.trim())) {
        info.font = { size: px('font-size'), lineHeight: cs.lineHeight, weight: cs.fontWeight, family: cs.fontFamily.split(',')[0].replace(/["']/g, ''), color: cs.color };
    }
    if (/flex|grid/.test(cs.display)) {
        info.layout = { display: cs.display, flow: /flex/.test(cs.display) ? cs.flexDirection : cs.gridTemplateColumns, gap: cs.gap, justify: cs.justifyContent, align: cs.alignItems };
    }
    const children = Array.from(element.children)
        .filter(child => !child.matches('[class*="lgv-"]'))
        .map(child => child.getBoundingClientRect())
        .filter(box => box.width && box.height)
        .slice(0, 40);
    if (children.length) {
        info.children = children.map(box => `${round(box.width)}x${round(box.height)}`);
        // Gap to the next child: across when it starts after it, else down.
        info.gaps = children.slice(1).map((box, i) => round(box.left >= children[i].right - 0.5 ? box.left - children[i].right : box.top - children[i].bottom)).filter(gap => gap >= 0);
    }
    return info;
}

/** The text form of elementContext(): one "key: value" line per field. */
export function elementText(info) {
    return Object.entries(info)
        .filter(([, value]) => value !== null)
        .map(([key, value]) => `${key}: ${typeof value !== 'object' || Array.isArray(value) ? [].concat(value).join(' ') : Object.entries(value).map(pair => pair.join(' ')).join(', ')}`)
        .join('\n');
}

/** The element Measure selected or the spacing view points at, if any. */
export function promptTarget(app) {
    const measure = app.measureTool;
    const spacing = app.spacingInspector;
    const element = measure?.measureMode ? measure.selectedElement : spacing?.active ? spacing.target : null;
    return element?.isConnected ? element : null;
}

/** Copies 'grid', 'element' or 'json' and announces the result. */
export function copyForPrompt(app, kind, element = promptTarget(app)) {
    const text = kind === 'grid' ? gridSpecText(app)
        : element ? (elementText(elementContext(element, app))) : '';
    return (text ? copyText(text) : Promise.resolve(null)).then((copied) => {
        app.announceStatus(app._t(copied ? 'clipboardCopied' : copied === null ? 'promptCopyEmpty' : 'clipboardCopyFailed'));
        return !!copied;
    });
}
