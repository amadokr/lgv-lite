// Layout Grid Viewer — Lite edition.
//
// Minimal build for checking layouts while a site is in development: grid overlay, a small panel, viewport-width breakpoint switching and Measure.
// It shares the renderer, grid/breakpoint rules, storage keys, translations and
// design tokens with the Full edition, so a page can move between Lite and Full
// without losing its grids.
import './lite.less';
import { Renderer } from '../core/Renderer';
import { StoreCore as Store } from '../core/Store';
import { APP_VERSION } from '../core/version';
import { BreakpointController } from '../core/BreakpointController';
import { addMissingGrids, cloneGrids, normalizeGridConfigs } from '../core/gridConfig';
import { gridAppliesToPage, isPageScoped } from '../core/pageScope';
import { mergeBreakpointSources, resolveAutoBreakpoint } from '../core/breakpointMatch';
import { MeasureTool } from '../features/CoreMeasureTool';
import { SpacingInspector } from '../features/SpacingInspector';
import { copyForPrompt } from '../features/copyContext';
import { installConsoleApi } from '../features/consoleApi';
import { EN_STRINGS } from '../i18n/locales/en?lite';
import { KO_STRINGS } from '../i18n/locales/ko?lite';
import { createLitePanel } from './LitePanel';

const STRINGS = { en: EN_STRINGS, ko: KO_STRINGS };
const PANEL_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
// View modes: 'panel' = compact panel, 'dock' = bottom dock bar.
export const LITE_VIEWS = Object.freeze(['panel', 'dock']);
const VIEW_STORAGE_KEY = 'lgv-lite-view';
// One viewer per page: a second one (script run again by hot reload or SPA
// navigation) replaces it instead of doubling the panel and shortcuts.
let currentViewer = null;
export const LITE_FEATURES = Object.freeze({ measure: true, spacing: true, layoutDebug: false, viewport: false });

function isTypingTarget(event) {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
    return path.some((node) => {
        if (!node || node.nodeType !== 1) return false;
        if (node.isContentEditable) return true;
        const tag = node.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    });
}

class LayoutGridViewer {
    constructor(container, options = {}) {
        if (currentViewer) currentViewer.destroy();
        currentViewer = this;
        this.version = APP_VERSION;
        this.plan = 'lite';
        this.edition = 'lite';
        this._destroyed = false;
        this.container = typeof container === 'string' ? document.querySelector(container) : container;
        this.container = this.container || document.body;

        this._initialGrids = normalizeGridConfigs(options.grids);
        this._initialShow = options.show !== undefined ? !!options.show : true;
        this._initialGuideLabels = options.showGuideLabels !== false;

        // Same precedence as Full: grids saved on this site win over integrator options.
        const savedState = Store.loadState();
        this.grids = savedState && Array.isArray(savedState.grids)
            ? normalizeGridConfigs(savedState.grids)
            : cloneGrids(this._initialGrids);

        const savedExpanded = Store.loadPanelExpanded();
        this.options = {
            show: savedState && typeof savedState.show === 'boolean' ? savedState.show : this._initialShow,
            panelPosition: PANEL_POSITIONS.includes(options.panelPosition) ? options.panelPosition : 'bottom-right',
            // Option sets the first state; opening or collapsing in the UI is remembered across pages.
            panelExpanded: savedExpanded !== null ? savedExpanded : !!options.panelExpanded,
            theme: ['light', 'dark', 'system'].includes(options.theme) ? options.theme : (Store.loadTheme() || 'system'),
            guideLabels: Store.loadItem('lgv-lite-guideLabels', this._initialGuideLabels ? null : 'off') !== 'off',
            viewportGaps: Store.loadItem('lgv-lite-viewportGaps') !== 'off',
        };
        // Option sets the first view; a view picked in the UI is remembered per site.
        const savedView = Store.loadItem(VIEW_STORAGE_KEY, '');
        this._view = LITE_VIEWS.includes(savedView) ? savedView : (LITE_VIEWS.includes(options.view) ? options.view : 'panel');

        const localePreference = ['en', 'ko', 'system'].includes(options.locale) ? options.locale : (Store.loadLocale() || 'system');
        this._locale = localePreference === 'system' ? this._browserLocale() : localePreference;

        const features = options.features || {};
        this._features = { measure: features.measure !== false, spacing: features.spacing !== false };

        this._breakpointController = new BreakpointController({
            translate: (key) => this._t(key),
            normalizeGrids: (grids) => normalizeGridConfigs(grids),
            cloneGrids,
            resolveWidth: () => window.innerWidth,
        });
        // Integrator breakpoints, kept for Reset.
        this._optionBreakpoints = options.breakpoints ? this._breakpointController.normalizeList(options.breakpoints) : [];
        const storedBreakpoints = Store.loadBreakpoints();
        this._breakpoints = options.breakpoints
            ? this._breakpointController.normalizeList(mergeBreakpointSources(this._optionBreakpoints, storedBreakpoints))
            : this._breakpointController.normalizeList(storedBreakpoints);
        this._activeBreakpointId = String(options.activeBreakpointId || (savedState && savedState.activeBreakpointId) || '');
        // Lite switches breakpoints by viewport width when the integrator passes
        // breakpoints (opt out with autoBreakpoint: false); Full opts in.
        this._autoBreakpoint = options.autoBreakpoint === true
            || (options.autoBreakpoint !== false && !!options.breakpoints);

        // Grids added to the options later (e.g. a new page-only grid) also show
        // up on sites that already saved settings.
        this._breakpoints = this._breakpoints.map((bp) => {
            const optionBp = this._optionBreakpoints.find(entry => entry.id === bp.id);
            if (!optionBp || !Array.isArray(optionBp.grids) || !Array.isArray(bp.grids)) return bp;
            return Object.assign({}, bp, { grids: addMissingGrids(bp.grids, optionBp.grids) });
        });
        // An option `activeBreakpointId` other than the saved one: the saved grids
        // belong to another breakpoint, so start from this one's grids.
        const startBp = savedState && savedState.activeBreakpointId && savedState.activeBreakpointId !== this._activeBreakpointId
            && this._breakpoints.find(bp => bp.id === this._activeBreakpointId && Array.isArray(bp.grids));
        if (startBp) this.grids = normalizeGridConfigs(startBp.grids);
        const activeOptionBp = this._autoBreakpoint
            ? this._optionBreakpoints.find(bp => bp.id === this._activeBreakpointId && Array.isArray(bp.grids))
            : null;
        this.grids = addMissingGrids(this.grids, activeOptionBp ? activeOptionBp.grids : this._initialGrids);

        this.renderer = new Renderer(this);
        this.measureTool = this._features.measure ? new MeasureTool(this) : null;
        this.spacingInspector = this._features.spacing ? new SpacingInspector(this) : null;
        this.panel = null;

        this._boundKeyDown = this._onKeyDown.bind(this);
        this._boundResize = this._onResize.bind(this);
        document.addEventListener('keydown', this._boundKeyDown);
        window.addEventListener('resize', this._boundResize);
        if (this.options.theme === 'system' && window.matchMedia) {
            this._themeQuery = window.matchMedia('(prefers-color-scheme: light)');
            this._boundThemeChange = () => this.applyTheme();
            this._themeQuery.addEventListener('change', this._boundThemeChange);
        }

        this._statusEl = document.createElement('div');
        this._statusEl.className = 'lgv-lite-sr-only';
        this._statusEl.setAttribute('role', 'status');
        this._statusEl.setAttribute('aria-live', 'polite');
        document.body.appendChild(this._statusEl);

        this._litePanel = createLitePanel(this);
        this.applyTheme();
        if (!this._syncAutoBreakpoint()) this.render();
        if (options.consoleApi) this._removeConsoleApi = installConsoleApi(this);
    }

    // ===== i18n / status =====

    _browserLocale() {
        const lang = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
        return lang.startsWith('ko') ? 'ko' : 'en';
    }

    _t(key) {
        if (!key || typeof key !== 'string') return '';
        const strings = STRINGS[this._locale] || STRINGS.en;
        return (strings && strings[key]) || STRINGS.en[key] || key;
    }

    _tf(key, values = {}) {
        return this._t(key).replace(/\{(\w+)\}/g, (match, name) => (values[name] !== undefined ? String(values[name]) : match));
    }

    announceStatus(message) {
        if (!message || !this._statusEl) return;
        this._statusEl.textContent = '';
        window.setTimeout(() => {
            if (this._statusEl) this._statusEl.textContent = String(message);
        }, 0);
    }

    // ===== Plan =====

    getBuildPlan() {
        return 'lite';
    }

    isFeatureEnabled(featureName) {
        if (!LITE_FEATURES[featureName]) return false;
        return this._features[featureName] !== false;
    }

    // ===== Theme =====

    _resolvedTheme() {
        if (this.options.theme === 'light' || this.options.theme === 'dark') return this.options.theme;
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }

    applyTheme() {
        const theme = this._resolvedTheme();
        const root = document.documentElement;
        root.classList.toggle('lgv-theme-light', theme === 'light');
        root.classList.toggle('lgv-theme-dark', theme === 'dark');
        if (this._litePanel) this._litePanel.applyTheme(theme);
    }

    // ===== Grids =====

    render() {
        if (this._destroyed) return;
        this.renderer.render();
    }

    toggleGridVisibility(show) {
        if (this.gridContainer) this.gridContainer.style.display = show ? '' : 'none';
        if (this.renderer) this.renderer.syncLayers();
    }

    setShowGrid(show) {
        this.options.show = !!show;
        this.toggleGridVisibility(this.options.show);
        this._save();
        if (this._litePanel) this._litePanel.refresh();
        this.announceStatus(this._t(this.options.show ? 'statusGridShown' : 'statusGridHidden'));
    }

    // Called by the renderer when the path or DOM changed which grids apply (SPA).
    _onPageChange() {
        this.render();
        if (this._litePanel) this._litePanel.refresh();
    }

    // Grids shown on this page, in panel order: every-page grids first, then
    // grids scoped to this page. Grids for other pages stay saved but hidden.
    getPageGrids() {
        const applies = this.grids.filter(grid => gridAppliesToPage(grid));
        return applies.filter(grid => !isPageScoped(grid)).concat(applies.filter(grid => isPageScoped(grid)));
    }

    /** Toggles the grid at a zero-based index of getPageGrids() (the 1–9 shortcut). */
    toggleGridAt(index) {
        const grid = this.getPageGrids()[Number(index)];
        if (!grid) return false;
        return this.updateGrid(grid.id, { enabled: !grid.enabled });
    }

    getGrids() {
        return cloneGrids(this.grids);
    }

    // `refresh: false` keeps the panel DOM (and focus) while a field edits in place;
    // `save: false` skips storage during a drag, the field commits at the end.
    updateGrid(gridId, patch = {}, { refresh = true, save = true } = {}) {
        const index = this.grids.findIndex(grid => grid.id === gridId);
        if (index === -1) return false;
        const [next] = normalizeGridConfigs([Object.assign({}, this.grids[index], patch, { id: gridId })]);
        if (!next) return false;
        this.grids[index] = next;
        this.render();
        if (save) this._save({ toBreakpoint: true });
        if (refresh && this._litePanel) this._litePanel.refresh();
        return true;
    }

    // ===== View mode =====

    getView() {
        return this._view;
    }

    setView(view) {
        if (!LITE_VIEWS.includes(view)) return false;
        this._view = view;
        Store.saveItem(VIEW_STORAGE_KEY, view);
        if (this._litePanel) this._litePanel.refresh();
        return true;
    }

    setDisplayOption(key, show) {
        this.options[key] = show;
        const defaultValue = key === 'guideLabels' ? this._initialGuideLabels : true;
        Store.saveItem(`lgv-lite-${key}`, show === defaultValue ? null : show ? 'on' : 'off');
        this.renderer.syncLayers();
        this.measureTool?.syncViewportGapsVisibility();
    }

    resetToDefaults() {
        // Back to the integrator's grids: the active breakpoint's option grids
        // when it has some, otherwise options.grids.
        const optionBreakpoint = this._activeBreakpointId
            ? this._optionBreakpoints.find(bp => bp.id === this._activeBreakpointId && Array.isArray(bp.grids))
            : null;
        this.grids = cloneGrids(optionBreakpoint ? optionBreakpoint.grids : this._initialGrids);
        this.options.show = this._initialShow;
        this.setDisplayOption('guideLabels', this._initialGuideLabels);
        this.setDisplayOption('viewportGaps', true);
        this.toggleGridVisibility(this.options.show);
        this.render();
        this._save({ toBreakpoint: true });
        if (this._litePanel) this._litePanel.refresh();
        this.announceStatus(this._t('resetFeedback'));
    }

    // ===== Breakpoints (same storage and rules as Full) =====

    getBreakpoints() {
        return this._breakpointController.list(this._breakpoints);
    }

    getActiveBreakpoint() {
        const bp = this._breakpointController.find(this._breakpoints, this._activeBreakpointId);
        return bp ? this._breakpointController.list([bp])[0] : null;
    }

    isAutoBreakpoint() {
        return this._autoBreakpoint;
    }

    // Turning auto back on jumps to the breakpoint for the current width.
    setAutoBreakpoint(on) {
        this._autoBreakpoint = !!on;
        if (!this._syncAutoBreakpoint() && this._litePanel) this._litePanel.refresh();
        return this._autoBreakpoint;
    }

    // A breakpoint picked in the UI pins it until auto is turned back on.
    selectBreakpoint(id) {
        this._autoBreakpoint = false;
        if (id === this._activeBreakpointId) {
            if (this._litePanel) this._litePanel.refresh();
            return true;
        }
        return this.applyBreakpoint(id);
    }

    applyBreakpoint(id) {
        const result = this._breakpointController.apply({
            breakpoints: this._breakpoints,
            activeBreakpointId: this._activeBreakpointId,
        }, id);
        if (!result.ok) return false;
        this.grids = normalizeGridConfigs(result.grids);
        this._activeBreakpointId = result.activeBreakpointId;
        this.render();
        this._save();
        if (this._litePanel) this._litePanel.refresh();
        this.announceStatus(this._t('statusBreakpointApplied'));
        return true;
    }

    _syncAutoBreakpoint() {
        if (!this._autoBreakpoint || this._destroyed) return false;
        const match = resolveAutoBreakpoint(this._breakpoints, window.innerWidth);
        if (!match || match.id === this._activeBreakpointId) return false;
        return this.applyBreakpoint(match.id);
    }

    // ===== Panel =====

    togglePanel(force) {
        const next = typeof force === 'boolean' ? force : !this.options.panelExpanded;
        this.options.panelExpanded = next;
        Store.savePanelExpanded(next);
        if (this._litePanel) this._litePanel.setExpanded(next);
        this.announceStatus(this._t(next ? 'statusPanelOpened' : 'statusPanelClosed'));
        return next;
    }

    // ===== Measure =====

    toggleMeasureMode(force) {
        if (!this.isFeatureEnabled('measure') || !this.measureTool) return false;
        const next = typeof force === 'boolean' ? force : !this.measureTool.measureMode;
        if (next) this.toggleSpacingMode(false);
        if (next !== this.measureTool.measureMode) {
            this.measureTool.toggle();
            this.announceStatus(this._t(this.measureTool.measureMode ? 'statusMeasureOn' : 'statusMeasureOff'));
        }
        if (this._litePanel) this._litePanel.refresh();
        return !!this.measureTool.measureMode;
    }

    // ===== Spacing view =====

    isSpacingMode() {
        return !!(this.spacingInspector && this.spacingInspector.active);
    }

    toggleSpacingMode(force) {
        if (!this.isFeatureEnabled('spacing') || !this.spacingInspector) return false;
        const next = typeof force === 'boolean' ? force : !this.spacingInspector.active;
        if (next === this.spacingInspector.active) return next;
        if (next) this.toggleMeasureMode(false);
        this.spacingInspector.toggle(next);
        this.announceStatus(this._t(next ? 'liteSpacingOn' : 'liteSpacingOff'));
        if (this._litePanel) this._litePanel.refresh();
        return next;
    }

    // ===== Persistence =====

    _save({ toBreakpoint = false } = {}) {
        // Merge into the shared state so Full-only fields (panel size, density…)
        // survive a Lite session on the same site.
        const previous = Store.loadState();
        const state = Object.assign({}, previous && typeof previous === 'object' ? previous : {}, {
            grids: cloneGrids(this.grids),
            show: this.options.show,
            activeBreakpointId: this._activeBreakpointId || '',
        });
        Store.saveState(state);
        const activeBp = this._activeBreakpointId && this._breakpoints.find(bp => bp.id === this._activeBreakpointId);
        if (toBreakpoint && activeBp && Array.isArray(activeBp.grids)) {
            const result = this._breakpointController.save({
                breakpoints: this._breakpoints,
                activeBreakpointId: this._activeBreakpointId,
            }, this._activeBreakpointId, {}, cloneGrids(this.grids));
            if (result.ok) {
                this._breakpoints = result.breakpoints;
                Store.saveBreakpoints(this._breakpoints);
            }
        }
    }

    // ===== Events =====

    _onResize() {
        if (this._destroyed) return;
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => {
            if (this._destroyed) return;
            if (!this._syncAutoBreakpoint()) this.render();
        }, 150);
    }

    _onKeyDown(event) {
        if (this._destroyed || event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === 'Escape') {
            if (this.measureTool && this.measureTool.measureMode) {
                this.toggleMeasureMode(false);
                event.preventDefault();
            } else if (this.isSpacingMode()) {
                this.toggleSpacingMode(false);
                event.preventDefault();
            }
            return;
        }
        if (event.repeat || isTypingTarget(event)) return;
        const key = { 'ㅎ': 'g', 'ㅗ': 'h', 'ㅡ': 'm', 'ㅑ': 'i', 'ㅔ': 'p', 'ㅊ': 'c' }[event.key] || String(event.key || '').toLowerCase();
        if (key === 'g') {
            this.togglePanel();
        } else if (key === 'h') {
            this.setShowGrid(!this.options.show);
        } else if (key === 'm' && this.isFeatureEnabled('measure')) {
            this.toggleMeasureMode();
        } else if (key === 'i' && this.isFeatureEnabled('spacing')) {
            this.toggleSpacingMode();
        } else if (key === 'p' && this.measureTool && this.measureTool.measureMode) {
            this.measureTool.addPin();
        } else if (key === 'c' && (this.measureTool?.measureMode || this.isSpacingMode())) {
            copyForPrompt(this, 'element');
        } else if (/^[1-9]$/.test(key) && this.getPageGrids()[Number(key) - 1]) {
            this.toggleGridAt(Number(key) - 1);
        } else {
            return;
        }
        event.preventDefault();
    }

    destroy() {
        if (this._destroyed) return;
        if (this.measureTool && this.measureTool.measureMode) this.measureTool.toggle();
        if (this.spacingInspector) this.spacingInspector.toggle(false);
        this._destroyed = true;
        if (currentViewer === this) currentViewer = null;
        if (this._removeConsoleApi) this._removeConsoleApi();
        document.removeEventListener('keydown', this._boundKeyDown);
        window.removeEventListener('resize', this._boundResize);
        if (this._themeQuery) this._themeQuery.removeEventListener('change', this._boundThemeChange);
        clearTimeout(this._resizeTimer);
        if (this._litePanel) this._litePanel.destroy();
        this._litePanel = null;
        this.panel = null;
        if (this._statusEl) this._statusEl.remove();
        this._statusEl = null;
        if (this.gridContainer) this.gridContainer.remove();
        this.gridContainer = null;
        this.renderer.destroy();
        document.documentElement.classList.remove('lgv-theme-light', 'lgv-theme-dark');
    }
}

export { LayoutGridViewer };
export default LayoutGridViewer;
