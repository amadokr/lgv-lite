// Spacing view ("수치 보기"): hover an element to see its size, padding,
// corner radius, and every visible child's size and the gaps between them at
// once, with the authored value when it isn't px ("24 (5%)"). Click pins the
// element; while pinned, ArrowUp/ArrowDown move to the parent / first child.
// Shared by Full and Lite (I key in both).
import { alignOverlayRootToViewport, elementVisualScale } from '../utils/overlayFrame';
import { authoredNotes } from './authoredStyle';

// The viewer's own UI and overlays are never inspected (every viewer element
// has an `lgv-` class; <html> only carries the theme class).
const PRESS_EVENTS = ['pointerdown', 'mousedown'];
const SETTLE_EVENTS = ['transitionend', 'animationend'];
const rectKey = r => `${r.left},${r.top},${r.width},${r.height}`;
const IGNORE = '[class*="lgv-"]:not(html):not(body), .layout-grid-container';
const MAX_CHILDREN = 40;

const fmt = value => String(Math.round(value * 10) / 10);

function box(root, className, x, y, width, height) {
    const node = document.createElement('div');
    node.className = className;
    node.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, width)}px;height:${Math.max(0, height)}px`;
    root.appendChild(node);
    return node;
}

function label(root, className, text, x, y) {
    const node = document.createElement('span');
    node.className = className;
    node.textContent = text;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    root.appendChild(node);
    // Elements taller or wider than the screen would put the label off-screen:
    // keep it inside the viewport (4px inset), next to the edge it overflows.
    const rect = node.getBoundingClientRect();
    const width = document.documentElement.clientWidth || window.innerWidth;
    const height = document.documentElement.clientHeight || window.innerHeight;
    const shift = (start, end, limit) => (start < 4 ? 4 - start : (end > limit - 4 ? limit - 4 - end : 0));
    const dx = shift(rect.left, rect.right, width);
    const dy = shift(rect.top, rect.bottom, height);
    if (dx) node.style.left = `${x + dx}px`;
    if (dy) node.style.top = `${y + dy}px`;
}

function visibleChildren(element) {
    return Array.from(element.children)
        .filter(child => !child.closest(IGNORE))
        .map(child => ({ child, rect: child.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width > 0 && rect.height > 0)
        .slice(0, MAX_CHILDREN);
}

export class SpacingInspector {
    constructor(app) {
        this.app = app;
        this.active = false;
        this.target = null;
        this.pinned = false;
        this.root = null;
        this._frame = 0;
        this.note = authoredNotes();
        this._onMove = this._onMove.bind(this);
        this._onClick = this._onClick.bind(this);
        this._onKey = this._onKey.bind(this);
        this._schedule = this._schedule.bind(this);
        // Menus that open on pointerdown stay inert too, not only on click. Only the page's
        // handlers are stopped: focus still moves, so the arrow keys keep working.
        this._onPress = (event) => {
            if (this._pick(event.target)) event.stopPropagation();
        };
        // A hover transition or animation on the inspected element ends after the
        // pointer stopped moving: draw its final box.
        this._onSettle = (event) => {
            const target = this.target;
            const node = event.target;
            if (target && node && node.nodeType === 1 && (target.contains(node) || node.contains(target))) this._schedule();
        };
        // Authored values can change with media queries; re-read them once
        // resizing settles instead of rescanning stylesheets every frame.
        this._onResize = () => {
            clearTimeout(this._resetTimer);
            this._resetTimer = setTimeout(() => {
                this.note.reset();
                this._schedule();
            }, 150);
            this._schedule();
        };
    }

    toggle(force) {
        const next = typeof force === 'boolean' ? force : !this.active;
        if (next === this.active) return this.active;
        this.active = next;
        this.note.reset();
        if (next) {
            this.root = document.createElement('div');
            this.root.className = 'lgv-spacing-root';
            this.root.setAttribute('aria-hidden', 'true');
            document.body.appendChild(this.root);
            document.addEventListener('mousemove', this._onMove, true);
            document.addEventListener('click', this._onClick, true);
            PRESS_EVENTS.forEach(type => document.addEventListener(type, this._onPress, true));
            SETTLE_EVENTS.forEach(type => document.addEventListener(type, this._onSettle, true));
            document.addEventListener('keydown', this._onKey, true);
            window.addEventListener('scroll', this._schedule, true);
            window.addEventListener('resize', this._onResize);
            this._cursor = document.body.style.cursor;
            document.body.style.cursor = 'crosshair';
        } else {
            document.removeEventListener('mousemove', this._onMove, true);
            document.removeEventListener('click', this._onClick, true);
            PRESS_EVENTS.forEach(type => document.removeEventListener(type, this._onPress, true));
            SETTLE_EVENTS.forEach(type => document.removeEventListener(type, this._onSettle, true));
            document.removeEventListener('keydown', this._onKey, true);
            window.removeEventListener('scroll', this._schedule, true);
            window.removeEventListener('resize', this._onResize);
            clearTimeout(this._resetTimer);
            if (this._frame) cancelAnimationFrame(this._frame);
            this._frame = 0;
            if (this.root) this.root.remove();
            this.root = null;
            this.target = null;
            this.pinned = false;
            if (document.body.style.cursor === 'crosshair') document.body.style.cursor = this._cursor || '';
        }
        return this.active;
    }

    _pick(node) {
        const element = node && node.nodeType === 1 ? node : null;
        if (!element || element === document.documentElement || element.closest(IGNORE)) return null;
        return element;
    }

    _select(element) {
        if (element === this.target) {
            // Same element, but it may be moving (hover transition): redraw when its box changed.
            if (rectKey(element.getBoundingClientRect()) !== this._rectKey) this._schedule();
            return;
        }
        this.target = element;
        this.paint();
    }

    _onMove(event) {
        if (this.pinned) return;
        const element = this._pick(event.target);
        if (element) this._select(element);
    }

    _onClick(event) {
        const element = this._pick(event.target);
        if (!element) return;
        // Page links and buttons stay inert while inspecting.
        event.preventDefault();
        event.stopPropagation();
        this.pinned = !(this.pinned && element === this.target);
        this.target = element;
        this.paint();
    }

    _onKey(event) {
        if (!this.pinned || !this.target || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        // Arrow keys typed in a field (viewer number fields, page textareas) stay with it.
        const origin = event.composedPath ? event.composedPath()[0] : event.target;
        if (origin && origin.nodeType === 1 && (origin.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(origin.tagName) || origin.closest(IGNORE))) return;
        const next = event.key === 'ArrowUp'
            ? this._pick(this.target.parentElement)
            : visibleChildren(this.target).map(item => item.child).find(child => this._pick(child));
        event.preventDefault();
        event.stopPropagation();
        if (next) this._select(next);
    }

    _schedule() {
        if (this._frame) return;
        this._frame = requestAnimationFrame(() => {
            this._frame = 0;
            this.paint();
        });
    }

    paint() {
        const root = this.root;
        if (!root) return;
        root.textContent = '';
        alignOverlayRootToViewport(root);
        const target = this.target;
        if (!target || !target.isConnected) return;
        root.classList.toggle('is-pinned', this.pinned);
        // Stylesheets added later (route CSS, insertRule) are read again.
        if (this._sheets !== document.styleSheets.length) {
            this._sheets = document.styleSheets.length;
            this.note.reset();
        }

        const r = target.getBoundingClientRect();
        this._rectKey = rectKey(r);
        const cs = window.getComputedStyle(target);
        const px = name => parseFloat(cs.getPropertyValue(name)) || 0;
        const note = this.note;
        // Computed sizes are layout px; under transform: scale() or zoom the bands
        // are drawn at screen size while the labels keep the CSS values.
        const scale = elementVisualScale(target, r);
        const sides = (prefix, suffix = '') => ({
            top: px(`${prefix}-top${suffix}`), right: px(`${prefix}-right${suffix}`),
            bottom: px(`${prefix}-bottom${suffix}`), left: px(`${prefix}-left${suffix}`),
        });
        const scaled = value => ({ top: value.top * scale.y, right: value.right * scale.x, bottom: value.bottom * scale.y, left: value.left * scale.x });
        const border = scaled(sides('border', '-width'));
        const pad = sides('padding');
        const band = scaled(pad);
        const inner = {
            left: r.left + border.left,
            top: r.top + border.top,
            right: r.right - border.right,
            bottom: r.bottom - border.bottom,
        };

        // Padding: hatched bands with their value.
        const bands = [
            ['top', inner.left, inner.top, inner.right - inner.left, band.top],
            ['bottom', inner.left, inner.bottom - band.bottom, inner.right - inner.left, band.bottom],
            ['left', inner.left, inner.top + band.top, band.left, inner.bottom - inner.top - band.top - band.bottom],
            ['right', inner.right - band.right, inner.top + band.top, band.right, inner.bottom - inner.top - band.top - band.bottom],
        ];
        bands.forEach(([side, x, y, width, height]) => {
            if (pad[side] < 0.5) return;
            box(root, 'lgv-sp-pad', x, y, width, height);
            label(root, 'lgv-sp-num', fmt(pad[side]) + note(target, `padding-${side}`), x + width / 2, y + height / 2);
        });

        // Children: outline + size, and the gap to the nearest sibling right / below.
        const children = visibleChildren(target);
        // A gap equal to the parent's column-gap / row-gap shows how it was written.
        const gapNote = (gap, prop) => (Math.abs(gap - px(prop)) < 1 ? note(target, prop) : '');
        children.forEach(({ child, rect: a }) => {
            box(root, 'lgv-sp-child', a.left, a.top, a.width, a.height);
            label(root, 'lgv-sp-size is-child', `${fmt(a.width)}${note(child, 'width')} × ${fmt(a.height)}${note(child, 'height')}`, a.left + a.width / 2, a.bottom);
            let right = null;
            let below = null;
            children.forEach(({ rect: b }) => {
                const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                if (b.left >= a.right - 0.5 && overlapY > 0 && (!right || b.left < right.left)) right = b;
                if (b.top >= a.bottom - 0.5 && overlapX > 0 && (!below || b.top < below.top)) below = b;
            });
            if (right && right.left - a.right >= 0.5) {
                const y = (Math.max(a.top, right.top) + Math.min(a.bottom, right.bottom)) / 2;
                box(root, 'lgv-sp-gap', a.right, y, right.left - a.right, 1);
                label(root, 'lgv-sp-num', fmt(right.left - a.right) + gapNote(right.left - a.right, 'column-gap'), (a.right + right.left) / 2, y);
            }
            if (below && below.top - a.bottom >= 0.5) {
                const x = (Math.max(a.left, below.left) + Math.min(a.right, below.right)) / 2;
                box(root, 'lgv-sp-gap is-v', x, a.bottom, 1, below.top - a.bottom);
                label(root, 'lgv-sp-num', fmt(below.top - a.bottom) + gapNote(below.top - a.bottom, 'row-gap'), x, (a.bottom + below.top) / 2);
            }
        });

        // The element itself: outline, size, corner radius.
        box(root, 'lgv-sp-box', r.left, r.top, r.width, r.height);
        label(root, 'lgv-sp-size', `${fmt(r.width)}${note(target, 'width')} × ${fmt(r.height)}${note(target, 'height')}`, r.left + r.width / 2, r.bottom + 12);
        const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map(corner => `border-${corner}-radius`);
        const corner = corners.reduce((a, b) => (px(b) > px(a) ? b : a));
        if (px(corner) >= 0.5) label(root, 'lgv-sp-num is-radius', `r ${fmt(px(corner))}${note(target, corner)}`, r.right, r.bottom);
    }
}
