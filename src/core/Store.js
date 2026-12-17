import { log } from './logger';
import { ERROR_CODES } from './errorCodes';

const MAX_STORED_JSON_CHARS = 524288;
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

