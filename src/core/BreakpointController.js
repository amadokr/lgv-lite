const DEFAULT_BREAKPOINT_IDS = ['mobile', 'tablet', 'desktop'];
export const MAX_BREAKPOINTS = 64;
// Older normalized configs can contain 64 custom entries plus the built-ins.
// Keep that existing data readable even though new additions stop at 64 total.
const MAX_PERSISTED_BREAKPOINTS = MAX_BREAKPOINTS + DEFAULT_BREAKPOINT_IDS.length;
const MAX_LABEL_LENGTH = 32;
const MIN_WIDTH = 1;
const MAX_WIDTH = 10000;
const FALLBACK_WIDTH = 390;

// `minWidth` (start of the `autoBreakpoint` range): a number, `null` for
// "automatic" (kept so it overrides an integrator value), or undefined when
// the input is missing or invalid (leave the current value).
function normalizeMinWidth(value) {
    if (value === null || String(value).trim() === '') return null;
    const number = Number(value);
    return value !== undefined && number >= 0 ? Math.min(MAX_WIDTH, Math.round(number)) : undefined;
}

function normalizeBreakpointLabel(value, fallback) {
    return String(value || fallback)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_LABEL_LENGTH) || fallback;
}

export class BreakpointController {
    constructor({ translate, normalizeGrids, cloneGrids, resolveWidth } = {}) {
        this._translate = typeof translate === 'function' ? translate : (key) => key;
        this._normalizeGrids = typeof normalizeGrids === 'function' ? normalizeGrids : (grids) => grids;
        this._cloneGrids = typeof cloneGrids === 'function' ? cloneGrids : (grids) => grids;
        this._resolveWidth = typeof resolveWidth === 'function' ? resolveWidth : () => FALLBACK_WIDTH;
    }

    normalizeId(value, fallback = 'custom') {
        return String(value || fallback)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9가-힣]+/g, '-')
            .replace(/^-+|-+$/g, '') || fallback;
    }

    normalizeList(raw) {
        const defaults = [
            { id: 'mobile', label: this._translate('bpMobile'), width: 390, grids: null, updatedAt: null },
            { id: 'tablet', label: this._translate('bpTablet'), width: 768, grids: null, updatedAt: null },
            { id: 'desktop', label: this._translate('bpDesktop'), width: 1440, grids: null, updatedAt: null },
        ];
        const byId = new Map(defaults.map(bp => [bp.id, Object.assign({}, bp)]));
        const used = new Set(defaults.map(bp => bp.id));
        const normalizeEntry = (entry, index) => {
            if (!entry || typeof entry !== 'object') return null;
            const baseId = this.normalizeId(entry.id || entry.label || `breakpoint-${index + 1}`, `breakpoint-${index + 1}`);
            let id = baseId;
            let suffix = 2;
            while (used.has(id) && !byId.has(id)) {
                id = `${baseId}-${suffix}`;
                suffix += 1;
            }
            used.add(id);
            // Partial entries for built-in ids keep the built-in label and width.
            const builtIn = defaults.find(bp => bp.id === id);
            const label = normalizeBreakpointLabel(entry.label || entry.name || (builtIn && builtIn.label) || id, id);
            const requestedWidth = Math.round(Number(entry.width) || Number(entry.value) || 0);
            const width = Number.isFinite(requestedWidth) && requestedWidth > 0
                ? Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, requestedWidth))
                : (builtIn ? builtIn.width : FALLBACK_WIDTH);
            const normalized = {
                id,
                label,
                width,
                grids: Array.isArray(entry.grids) ? this._normalizeGrids(entry.grids) : null,
                updatedAt: entry.updatedAt || null,
            };
            // Optional lower bound used by `autoBreakpoint` (src/core/breakpointMatch.js).
            const minWidth = normalizeMinWidth(entry.minWidth);
            if (minWidth !== undefined) normalized.minWidth = minWidth;
            return normalized;
        };

        if (Array.isArray(raw)) {
            raw.slice(0, MAX_PERSISTED_BREAKPOINTS).forEach((entry, index) => {
                const normalized = normalizeEntry(entry, index);
                if (normalized) byId.set(normalized.id, normalized);
            });
        } else if (raw && typeof raw === 'object') {
            DEFAULT_BREAKPOINT_IDS.forEach((id) => {
                const value = raw[id];
                if (Array.isArray(value)) {
                    const current = byId.get(id);
                    byId.set(id, Object.assign({}, current, {
                        grids: this._normalizeGrids(value),
                        updatedAt: new Date().toISOString(),
                    }));
                } else if (value && typeof value === 'object') {
                    const current = byId.get(id) || {};
                    byId.set(id, Object.assign({}, current, normalizeEntry(Object.assign({ id }, value), 0)));
                }
            });
            if (Array.isArray(raw.items)) {
                raw.items.slice(0, MAX_PERSISTED_BREAKPOINTS).forEach((entry, index) => {
                    const normalized = normalizeEntry(entry, index);
                    if (normalized) byId.set(normalized.id, normalized);
                });
            }
        }

        return Array.from(byId.values()).slice(0, MAX_PERSISTED_BREAKPOINTS);
    }

    list(breakpoints) {
        return (Array.isArray(breakpoints) ? breakpoints : []).map(bp => Object.assign({}, bp, {
            grids: Array.isArray(bp.grids) ? this._cloneGrids(bp.grids) : null,
        }));
    }

    find(breakpoints, id) {
        return (Array.isArray(breakpoints) ? breakpoints : []).find(bp => bp.id === id) || null;
    }

    add(state, payload = {}, gridsSnapshot = null) {
        const breakpoints = Array.isArray(state && state.breakpoints) ? state.breakpoints : [];
        if (breakpoints.length >= MAX_BREAKPOINTS) return { ok: false, breakpoint: null };
        const used = new Set(breakpoints.map(bp => bp.id));
        const label = normalizeBreakpointLabel(payload.label || this._translate('bpCustomName'), this._translate('bpCustomName'));
        let id = this.normalizeId(payload.id || label, 'breakpoint');
        let suffix = 2;
        while (used.has(id)) {
            id = `${this.normalizeId(label, 'breakpoint')}-${suffix}`;
            suffix += 1;
        }
        const breakpoint = {
            id,
            label,
            width: Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(Number(payload.width) || this._resolveWidth() || FALLBACK_WIDTH))),
            grids: gridsSnapshot,
            updatedAt: new Date().toISOString(),
        };
        const minWidth = normalizeMinWidth(payload.minWidth);
        if (minWidth !== undefined) breakpoint.minWidth = minWidth;
        return {
            ok: true,
            breakpoint,
            breakpoints: breakpoints.concat(breakpoint),
            activeBreakpointId: breakpoint.id,
        };
    }

    save(state, id, payload = {}, gridsSnapshot = null) {
        const breakpoints = Array.isArray(state && state.breakpoints) ? state.breakpoints : [];
        const current = this.find(breakpoints, id);
        if (!current) return { ok: false, breakpoints, activeBreakpointId: state && state.activeBreakpointId };
        const bp = { ...current };
        if (payload.label !== undefined) {
            bp.label = normalizeBreakpointLabel(payload.label || bp.label, bp.label);
        }
        if (payload.width !== undefined) {
            const width = Math.round(Number(payload.width));
            if (Number.isFinite(width) && width > 0) bp.width = Math.min(MAX_WIDTH, width);
        }
        const minWidth = normalizeMinWidth(payload.minWidth);
        if (minWidth !== undefined) bp.minWidth = minWidth;
        bp.grids = gridsSnapshot;
        bp.updatedAt = new Date().toISOString();
        return { ok: true, breakpoint: bp, breakpoints: breakpoints.map(entry => entry === current ? bp : entry), activeBreakpointId: bp.id };
    }

    apply(state, id) {
        const breakpoints = Array.isArray(state && state.breakpoints) ? state.breakpoints : [];
        const bp = this.find(breakpoints, id);
        if (!bp || !Array.isArray(bp.grids)) {
            return { ok: false, breakpoints, activeBreakpointId: state && state.activeBreakpointId };
        }
        return {
            ok: true,
            breakpoint: bp,
            breakpoints,
            grids: bp.grids,
            activeBreakpointId: bp.id,
        };
    }

    remove(state, id) {
        const breakpoints = Array.isArray(state && state.breakpoints) ? state.breakpoints : [];
        const activeBreakpointId = state && state.activeBreakpointId;
        if (DEFAULT_BREAKPOINT_IDS.includes(id)) {
            return { ok: false, breakpoints, activeBreakpointId };
        }
        const filtered = breakpoints.filter(bp => bp.id !== id);
        return {
            ok: filtered.length !== breakpoints.length,
            breakpoints: filtered,
            activeBreakpointId: activeBreakpointId === id ? '' : activeBreakpointId,
        };
    }
}
