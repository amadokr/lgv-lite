// Helpers for viewer overlays that are position:fixed children of <body>.
//
// getBoundingClientRect() reports viewport CSS pixels after transforms and
// CSS zoom. A transform, filter or zoom on <html>/<body> moves a fixed
// overlay's containing block away from the viewport, so those values land in
// the wrong place. alignOverlayRootToViewport() counter-transforms the overlay
// root so its local coordinates equal viewport coordinates again; on plain
// pages it leaves the root untouched.

const EPSILON_POSITION = 0.01;
const EPSILON_SCALE = 0.001;

// Fractional layout size of a fixed root. offsetWidth/Height are rounded, and
// under zoom (e.g. 700 / 1.5 = 466.67 -> 467) that skews the measured scale.
export function layoutSize(element) {
    const cs = window.getComputedStyle(element);
    const width = parseFloat(cs.width);
    const height = parseFloat(cs.height);
    return {
        width: /px$/.test(cs.width) && width > 0 ? width : element.offsetWidth,
        height: /px$/.test(cs.height) && height > 0 ? height : element.offsetHeight,
    };
}

export function alignOverlayRootToViewport(root, { sizeToViewport = false } = {}) {
    if (!root || !root.isConnected) return false;
    root.style.transform = '';
    root.style.transformOrigin = '';
    if (sizeToViewport) {
        root.style.width = '';
        root.style.height = '';
    }
    // Until the viewer stylesheet applies, a class-styled root is still in
    // normal flow; its offset is not a containing-block offset.
    if (window.getComputedStyle(root).position !== 'fixed') return false;
    const rect = root.getBoundingClientRect();
    const { width, height } = layoutSize(root);
    const sx = width > 0 && rect.width > 0 ? rect.width / width : 1;
    const sy = height > 0 && rect.height > 0 ? rect.height / height : sx;
    if (Math.abs(rect.left) < EPSILON_POSITION && Math.abs(rect.top) < EPSILON_POSITION
        && Math.abs(sx - 1) < EPSILON_SCALE && Math.abs(sy - 1) < EPSILON_SCALE) {
        return false;
    }
    // Local point p maps to rect.left + s * (p / s - rect.left / s) = p.
    root.style.transformOrigin = '0 0';
    root.style.transform = `translate(${-rect.left / sx}px, ${-rect.top / sy}px) scale(${1 / sx}, ${1 / sy})`;
    if (sizeToViewport) {
        // Full-viewport children (ruler bars) size against the root.
        root.style.width = `${window.innerWidth}px`;
        root.style.height = `${window.innerHeight}px`;
    }
    return true;
}

// On-screen size of an element relative to its layout border box, from the
// fractional used size (offsetWidth/Height are rounded). Elements without a
// px size use 1. Values within rounding of 1 snap to exactly 1.
export function elementVisualScale(element, rect) {
    const cs = window.getComputedStyle(element);
    const size = (value, edges) => {
        if (!/px$/.test(value)) return NaN;
        const used = parseFloat(value);
        if (cs.boxSizing === 'border-box') return used;
        return used + edges.reduce((sum, edge) => sum + (parseFloat(cs[edge]) || 0), 0);
    };
    const ratio = (visual, layout) => {
        if (!(layout > 0) || !(visual > 0)) return 1;
        const value = visual / layout;
        return Math.abs(visual - layout) <= 0.05 || Math.abs(value - 1) < EPSILON_SCALE ? 1 : value;
    };
    return {
        x: ratio(rect.width, size(cs.width, ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'])),
        y: ratio(rect.height, size(cs.height, ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'])),
    };
}
