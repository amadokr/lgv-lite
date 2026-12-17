// Layout Grid Viewer Lite (`layout-grid-viewer/lite`).
// Options and grid/breakpoint shapes are the Full types, so a Lite config can be
// passed to Full unchanged.
import type {
    BreakpointConfig,
    LayoutGridConfig,
    LayoutGridViewerLocale,
    LayoutGridViewerTheme,
    PanelPosition,
} from './index';

export type {
    BreakpointConfig,
    LayoutGridConfig,
    LayoutGridElementMeasurements,
    LayoutGridSpec,
    LayoutGridSpecGrid,
    LayoutGridViewerConsoleApi,
    LayoutGridViewerLocale,
    LayoutGridViewerTheme,
    PanelPosition,
} from './index';

export interface LayoutGridViewerLiteFeatures {
    measure?: boolean;
    /** Spacing view (I): sizes, padding, radius and child gaps of a hovered element. Default true. */
    spacing?: boolean;
}

/** 'panel' = compact panel, 'dock' = bottom dock bar. */
export type LayoutGridViewerLiteView = 'panel' | 'dock';

export interface LayoutGridViewerLiteOptions {
    grids?: LayoutGridConfig[];
    show?: boolean;
    locale?: LayoutGridViewerLocale;
    theme?: LayoutGridViewerTheme;
    panelPosition?: PanelPosition;
    /** First state on a site (default false); opening or collapsing in the UI is remembered. */
    panelExpanded?: boolean;
    breakpoints?: BreakpointConfig[] | {
        mobile?: Partial<BreakpointConfig> | LayoutGridConfig[];
        tablet?: Partial<BreakpointConfig> | LayoutGridConfig[];
        desktop?: Partial<BreakpointConfig> | LayoutGridConfig[];
        items?: BreakpointConfig[];
    };
    activeBreakpointId?: string;
    /** Default `true` when `breakpoints` is given. */
    autoBreakpoint?: boolean;
    /** First view on a site (default 'panel'); a view picked in the UI is remembered. */
    view?: LayoutGridViewerLiteView;
    /** First visibility of configured guide labels (default true). The display option is remembered. */
    showGuideLabels?: boolean;
    features?: LayoutGridViewerLiteFeatures;
    /**
     * Installs `window.__LGV__` with `inspect()` and `grid()` for test runners and the
     * browser console. Default false; any script on the page can call it, so leave it
     * off on production sites.
     */
    consoleApi?: boolean;
}

export class LayoutGridViewer {
    constructor(container: string | HTMLElement, options?: LayoutGridViewerLiteOptions);

    readonly version: string;
    readonly plan: 'lite';
    readonly edition: 'lite';
    grids: LayoutGridConfig[];
    options: {
        show: boolean;
        panelPosition: PanelPosition;
        panelExpanded: boolean;
        theme: LayoutGridViewerTheme;
    };

    getBuildPlan(): 'lite';
    isFeatureEnabled(featureName: 'measure' | 'spacing' | 'layoutDebug' | 'viewport'): boolean;
    applyTheme(): void;
    render(): void;
    toggleGridVisibility(show: boolean): void;
    setShowGrid(show: boolean): void;
    /** Grids shown on this page: every-page grids, then grids scoped to this page. */
    getPageGrids(): LayoutGridConfig[];
    /** Toggles the grid at a zero-based index of getPageGrids() (backs the 1–9 shortcut). */
    toggleGridAt(index: number): boolean;
    getGrids(): LayoutGridConfig[];
    updateGrid(gridId: string, patch: Partial<LayoutGridConfig>, options?: { refresh?: boolean; save?: boolean }): boolean;
    getView(): LayoutGridViewerLiteView;
    setView(view: LayoutGridViewerLiteView): boolean;
    resetToDefaults(): void;
    getBreakpoints(): BreakpointConfig[];
    getActiveBreakpoint(): BreakpointConfig | null;
    isAutoBreakpoint(): boolean;
    setAutoBreakpoint(on: boolean): boolean;
    /** Applies a breakpoint and pins it until auto is turned back on. */
    selectBreakpoint(id: string): boolean;
    applyBreakpoint(id: string): boolean;
    togglePanel(force?: boolean): boolean;
    toggleMeasureMode(force?: boolean): boolean;
    /** Spacing view (I key). Turning it on stops Measure, and the reverse. */
    toggleSpacingMode(force?: boolean): boolean;
    isSpacingMode(): boolean;
    destroy(): void;
}

export default LayoutGridViewer;
