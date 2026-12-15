import { log } from './logger';
import { ERROR_CODES } from './errorCodes';
import { copyText } from '../utils/clipboard';

const MAX_STORED_JSON_CHARS = 524288;
export const MAX_USER_PRESETS = 64;
export const MAX_GRIDS = 64;

function parseStoredJson(raw, fallback, maxChars = MAX_STORED_JSON_CHARS) {
    if (!raw || raw.length > maxChars) return fallback;
    return JSON.parse(raw);
}

function saveStoredJson(key, value) {
    try {
        const json = JSON.stringify(value);
        if (typeof json !== 'string' || json.length > MAX_STORED_JSON_CHARS) {
            throw new Error('Stored JSON exceeds the readable size limit');
        }
        localStorage.setItem(key, json);
        return true;
    } catch (error) {
        log.warn(ERROR_CODES.E_STORAGE_SAVE, error);
        return false;
    }
}

// Storage both editions use. Lite imports StoreCore directly, so the Full-only
// methods that `Store` adds below stay out of its bundle.
export const StoreCore = {
    KEYS: {
        STATE: 'lgv_state',
        USER_PRESETS: 'lgv_user_presets',
        SHOW_PRESETS: 'lgv_show_presets',
        BREAKPOINTS: 'lgv_breakpoints',
        PANEL_POSITION: 'lgv_panel_position',
        PANEL_EXPANDED: 'lgv_panel_expanded',
        PANEL_COORDS: 'lgv_panel_coords',
        PANEL_SIZE: 'lgv_panel_size',
        THEME: 'lgv_theme',
        LOCALE: 'lgv_locale',
        VIEWPORT_SUITES: 'lgv_viewport_suites',
        LAYOUT_STYLE: 'lgv-layout-style',
        MINIMIZED_STYLE: 'lgv-minimized-style',
        ACCENT_COLOR: 'lgv-accent-color',
    },

    loadItem(key, fallback = null) {
        try {
            const value = localStorage.getItem(key);
            return value === null ? fallback : value;
        } catch (e) {
            log.warn(ERROR_CODES.E_STORAGE_LOAD, e);
            return fallback;
        }
    },

    saveItem(key, value) {
        try {
            if (value === null || value === undefined) {
                localStorage.removeItem(key);
                return true;
            }
            localStorage.setItem(key, String(value));
            return true;
        } catch (e) {
            log.warn(ERROR_CODES.E_STORAGE_SAVE, e);
            return false;
        }
    },

    loadState() {
        try {
            const raw = localStorage.getItem(this.KEYS.STATE);
            return parseStoredJson(raw, null);
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    saveState(state) {
        return saveStoredJson(this.KEYS.STATE, state);
    },

    loadBreakpoints() {
        try {
            const raw = localStorage.getItem(this.KEYS.BREAKPOINTS);
            return parseStoredJson(raw, null);
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return { mobile: null, tablet: null, desktop: null }; }
    },

    saveBreakpoints(breakpoints) {
        return saveStoredJson(this.KEYS.BREAKPOINTS, breakpoints);
    },

    loadPanelExpanded() {
        try {
            const v = localStorage.getItem(this.KEYS.PANEL_EXPANDED);
            return v === null ? null : v === 'true';
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    savePanelExpanded(expanded) {
        try { localStorage.setItem(this.KEYS.PANEL_EXPANDED, String(expanded)); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    loadTheme() {
        try { return localStorage.getItem(this.KEYS.THEME) || null; } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    loadLocale() {
        try { return localStorage.getItem(this.KEYS.LOCALE) || null; } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    }
};

// Full: StoreCore plus presets, panel layout, viewport suites and share links.
// Methods use `this`, so they work on either object.
export const Store = /*#__PURE__*/ Object.assign({}, StoreCore, {
    clearState() {
        try { localStorage.removeItem(this.KEYS.STATE); } catch (e) {}
    },

    loadUserPresets() {
        try {
            const raw = localStorage.getItem(this.KEYS.USER_PRESETS);
            const parsed = parseStoredJson(raw, []);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return []; }
    },

    saveUserPresets(presets) {
        try {
            const json = JSON.stringify(presets);
            // Never replace readable data with a payload the loader will reject.
            if (!Array.isArray(presets) || presets.length > MAX_USER_PRESETS || json.length > MAX_STORED_JSON_CHARS) return false;
            localStorage.setItem(this.KEYS.USER_PRESETS, json);
            return true;
        } catch (e) {
            log.warn(ERROR_CODES.E_STORAGE_SAVE, e);
            return false;
        }
    },

    loadShowPresets() {
        try {
            const v = localStorage.getItem(this.KEYS.SHOW_PRESETS);
            return v === null ? null : v === 'true';
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    saveShowPresets(show) {
        try { localStorage.setItem(this.KEYS.SHOW_PRESETS, String(show)); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    loadPanelPosition() {
        try { return localStorage.getItem(this.KEYS.PANEL_POSITION) || null; } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    savePanelPosition(position) {
        try { localStorage.setItem(this.KEYS.PANEL_POSITION, position); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    loadPanelCoords() {
        try {
            const raw = localStorage.getItem(this.KEYS.PANEL_COORDS);
            return parseStoredJson(raw, null);
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    savePanelCoords(x, y) {
        try { localStorage.setItem(this.KEYS.PANEL_COORDS, JSON.stringify({ x, y })); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    clearPanelCoords() {
        try { localStorage.removeItem(this.KEYS.PANEL_COORDS); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    saveTheme(theme) {
        try { localStorage.setItem(this.KEYS.THEME, theme); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    saveLocale(locale) {
        try { localStorage.setItem(this.KEYS.LOCALE, locale); } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); }
    },

    loadViewportSuites() {
        try {
            const raw = localStorage.getItem(this.KEYS.VIEWPORT_SUITES);
            return parseStoredJson(raw, null);
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_LOAD, e); return null; }
    },

    saveViewportSuites(state) {
        try {
            localStorage.setItem(this.KEYS.VIEWPORT_SUITES, JSON.stringify(state));
            return true;
        } catch (e) { log.warn(ERROR_CODES.E_STORAGE_SAVE, e); return false; }
    },

    clearViewportSuites() {
        try { localStorage.removeItem(this.KEYS.VIEWPORT_SUITES); } catch (e) {}
    },

    encodeToHash(state) {
        try {
            const json = JSON.stringify(state);
            return '#lgv=' + btoa(encodeURIComponent(json));
        } catch (e) { return ''; }
    },

    loadFromHash() {
        try {
            const hash = window.location.hash;
            if (!hash.startsWith('#lgv=')) return null;
            const encoded = hash.slice(5);
            if (!encoded || encoded.length > 262144) return null;
            const json = decodeURIComponent(atob(encoded));
            if (json.length > 524288) return null;
            return JSON.parse(json);
        } catch (e) { return null; }
    },

    copyShareUrl(state) {
        try {
            const hash = this.encodeToHash(state);
            if (!hash) return Promise.resolve(false);
            const url = new URL(window.location.href);
            url.username = '';
            url.password = '';
            url.hash = hash;
            return copyText(url.href);
        } catch (e) {
            log.warn(ERROR_CODES.E_SHARE_LINK, e);
            return Promise.resolve(false);
        }
    }
});

export function generateId() {
    return 'id_' + Math.random().toString(36).substring(2, 11);
}
