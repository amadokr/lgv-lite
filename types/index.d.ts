export type LayoutGridViewerPlan = 'basic' | 'pro';
export type LayoutGridViewerLocale = 'system' | 'en' | 'ko';
export type LayoutGridViewerTheme = 'system' | 'light' | 'dark';
export type PanelPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type PanelDensity = 'comfort' | 'compact';
export type GridType = 'columns' | 'rows' | 'line' | 'grid' | 'safe-area' | 'element';
export type GridColor = `#${string}`;

export interface BaseGridConfig {
    id?: string;
    label?: string;
    type: GridType;
    color?: GridColor;
    opacity?: number;
    enabled?: boolean;
    /**
     * Show this grid only on matching pages: a path ('/info/', '/projects/*',
     * '/projects/:slug' = one segment) or a CSS selector present on the page ('.page-template-info').
     * Omit for every page.
     */
    pages?: string[];
    /** CSS mix-blend-mode against the page, e.g. 'difference' to stay visible on light and dark areas. */
    blendMode?: GridBlendMode;
}

export type GridBlendMode = 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn'
    | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';

export interface ColumnsGridConfig extends BaseGridConfig {
    type: 'columns';
    count?: number;
    margin?: number;
    gutter?: number;
    maxWidthType?: 'none' | 'custom';
    maxWidth?: number;
    /** Padding inside each column from its left edge: px, or a CSS length expression such as 'min(32px, 1.67vw)'. Drawn hatched. */
    paddingLeft?: number | string;
    /** Padding inside each column from its right edge: px, or a CSS length expression such as 'min(32px, 1.67vw)'. Drawn hatched. */
    paddingRight?: number | string;
}

export interface RowsGridConfig extends BaseGridConfig {
    type: 'rows';
    count?: number | 'auto';
    margin?: number;
    height?: number;
    gutter?: number;
    offset?: number;
}

export interface LineGridConfig extends BaseGridConfig {
    type: 'line';
    direction?: 'vertical' | 'horizontal';
    position?: number;
    unit?: 'px' | '%';
    anchor?: 'left' | 'right' | 'top' | 'bottom';
    /** Show the viewport coordinate (`true`) or custom text on the guide. */
    positionLabel?: boolean | string;
}

export interface PatternGridConfig extends BaseGridConfig {
    type: 'grid';
    size?: number;
    origin?: 'top-left' | 'top-center' | 'top-right' | 'center' | 'bottom-left' | 'bottom-center' | 'bottom-right';
}

export interface SafeAreaGridConfig extends BaseGridConfig {
    type: 'safe-area';
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
    /** Boundary line opacity 0–1. Default: fill opacity + 0.35. With `opacity: 0` only the line shows. A side set to 0 has no line. */
    lineOpacity?: number;
}

/** Element-aligned columns: a full-height band over each visible child of the first `selector` match. */
export interface ElementGridConfig extends BaseGridConfig {
    type: 'element';
    selector: string;
    /** Base column width in px. The part a column grew past it (to fit content) is drawn hatched. */
    baseWidth?: number;
}

export type LayoutGridConfig = ColumnsGridConfig | RowsGridConfig | LineGridConfig | PatternGridConfig | SafeAreaGridConfig | ElementGridConfig;

export interface BreakpointConfig {
    id: string;
    label: string;
    width: number;
    /**
     * Lower viewport bound for `autoBreakpoint`, e.g. desktop `810`. Omitted or
     * `null`: halfway from the next smaller breakpoint (`null` also overrides an
     * option value, as when the field is cleared in the Full settings).
     */
    minWidth?: number | null;
    grids?: LayoutGridConfig[] | null;
    updatedAt?: string | null;
}

export interface BreakpointInput {
    id?: string;
    label?: string;
    width?: number;
    /** Number, or `null`/`''` for automatic. Invalid values keep the current value. */
    minWidth?: number | string | null;
    grids?: LayoutGridConfig[] | null;
}

export interface ScenarioPreset {
    id?: string;
    presetId?: string;
    name?: string;
    description?: string;
    desc?: string;
    group?: string;
    tags?: string[];
    grids?: LayoutGridConfig[];
}

export interface PresetRoleRule {
    allowGroups?: string[];
    denyGroups?: string[];
    allowPresetIds?: string[];
    denyPresetIds?: string[];
}

export interface PresetVisibilityConfig {
    role?: string;
    roles?: Record<string, PresetRoleRule>;
    allowUngrouped?: boolean;
}


export interface LayoutGridViewerFeatures {
    measure?: boolean;
    layoutDebug?: boolean;
    /** Spacing view (I): sizes, padding, radius and child gaps of a hovered element. Default true (Pro/Full and Lite; not in the Basic build). */
    spacing?: boolean;
    viewport?: boolean;
}

export interface LayoutGridViewerOptions {
    grids?: LayoutGridConfig[];
    show?: boolean;
    locale?: LayoutGridViewerLocale;
    theme?: LayoutGridViewerTheme;
    panelPosition?: PanelPosition;
    panelExpanded?: boolean;
    panelDensity?: PanelDensity;
    panelTabDensity?: Partial<Record<'scenarios' | 'grids' | 'measure' | 'settings' | 'about', PanelDensity>>;
    panelWidth?: number;
    panelHeight?: number;
    /** Six-digit hex accent colour override, e.g. `'#4F5BD5'`. */
    accentColor?: string;
    showPresets?: boolean;
    showDefaultPresets?: boolean;
    presets?: Array<string | ScenarioPreset>;
    presetVisibility?: PresetVisibilityConfig;
    breakpoints?: BreakpointConfig[] | {
        mobile?: Partial<BreakpointConfig> | LayoutGridConfig[];
        tablet?: Partial<BreakpointConfig> | LayoutGridConfig[];
        desktop?: Partial<BreakpointConfig> | LayoutGridConfig[];
        items?: BreakpointConfig[];
    };
    activeBreakpointId?: string;
    /**
     * Apply the breakpoint matching the viewport width on load and resize.
     * Uses `minWidth`, or the midpoint between breakpoint widths. Full: opt in.
     */
    autoBreakpoint?: boolean;
    features?: LayoutGridViewerFeatures;
    logLevel?: 'silent' | 'error' | 'warn' | 'info';

    /** @deprecated Use `grids` instead. */
    type?: GridType;
    /** @deprecated Use `grids` instead. */
    count?: number | 'auto';
    /** @deprecated Use `grids` instead. */
    margin?: number;
    /** @deprecated Use `grids` instead. */
    gutter?: number;
    /** @deprecated Use `grids` instead. */
    color?: GridColor;
    /** @deprecated Use `grids` instead. */
    opacity?: number;
}

export interface LayoutGridViewerStateSnapshot {
    grids: LayoutGridConfig[];
    options: { show: boolean };
}

export interface CapturePageOptions {
    mode?: 'viewport' | 'full';
    includeGrid?: boolean;
    targetWidth?: number;
}

export class LayoutGridViewer {
    constructor(container: string | HTMLElement, options?: LayoutGridViewerOptions);

    readonly version: string;
    readonly plan: LayoutGridViewerPlan;
    readonly edition: LayoutGridViewerPlan;
    grids: LayoutGridConfig[];
    options: {
        show: boolean;
        panelPosition: PanelPosition;
        panelExpanded: boolean;
        theme: LayoutGridViewerTheme;
        panelDensity: PanelDensity;
        panelTabDensity: Record<string, PanelDensity>;
        panelWidth: number;
        panelHeight: number;
    };

    setLocalePreference(locale: LayoutGridViewerLocale): void;
    getCurrentPanelDensity(tabId?: string): PanelDensity;
    getPanelMinHeight(): number;
    getPanelMinWidth(): number;
    getDefaultPanelSize(): { width: number; height: number };
    setPanelDensity(density: PanelDensity): void;
    getAccentColor(): string;
    setAccentColor(color: string): string;
    applyAccentColor(): void;
    openCommandPalette(): boolean;
    closeCommandPalette(): boolean;
    toggleCommandPalette(force?: boolean): boolean;
    isCommandPaletteOpen(): boolean;
    focusPanelSearch(): boolean;
    toggleMeasureMode(force?: boolean): boolean;
    /** Spacing view (I key). Measure, Layout Debug and the spacing view turn each other off. */
    toggleSpacingMode(force?: boolean): boolean;
    isSpacingMode(): boolean;
    toggleLayoutDebugMode(force?: boolean): boolean;
    toggleViewportPreview(force?: boolean): boolean;
    isFeatureEnabled(featureName: keyof LayoutGridViewerFeatures): boolean;
    getBuildPlan(): LayoutGridViewerPlan;
    beginHistoryCapture(): LayoutGridViewerStateSnapshot;
    commitHistoryCapture(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    undo(): boolean;
    redo(): boolean;
    getBreakpoints(): BreakpointConfig[];
    getActiveBreakpoint(): BreakpointConfig | null;
    addBreakpoint(payload?: BreakpointInput): BreakpointConfig | null;
    saveBreakpoint(id: string, payload?: BreakpointInput): boolean;
    applyBreakpoint(id: string): boolean;
    /** Applies a breakpoint picked by the user and turns automatic switching off. */
    selectBreakpoint(id: string): boolean;
    isAutoBreakpoint(): boolean;
    /** Turning it on applies the breakpoint for the current viewport width. Not persisted. */
    setAutoBreakpoint(on: boolean): boolean;
    removeBreakpoint(id: string): boolean;
    rebuildPanel(): void;
    applyTheme(): void;
    togglePanel(): void;
    updatePanelPosition(): void;
    /** Element grids are configured through options only. */
    addGrid(type: Exclude<GridType, 'element'>): LayoutGridConfig | null;
    removeGrid(gridId: string): void;
    moveGrid(fromId: string, toId: string): void;
    duplicateGrid(gridId: string): void;
    /** Toggles the grid at a zero-based index (backs the 1–9 shortcut). */
    toggleGridAt(index: number): boolean;
    refreshPanel(): void;
    render(): void;
    toggleGridVisibility(show: boolean): void;
    setShowGrid(show: boolean): void;
    capturePagePng(options?: CapturePageOptions): Promise<Blob>;
    destroy(): void;
}

export default LayoutGridViewer;
