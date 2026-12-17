export type LayoutGridViewerPlan = 'basic' | 'pro';
export type LayoutGridViewerLocale = 'system' | 'en' | 'ko';
export type LayoutGridViewerTheme = 'system' | 'light' | 'dark';
export type PanelPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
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

/** Measurements of one element, as copied by C and returned by `window.__LGV__.inspect()`. Never includes the element's text. */
export interface LayoutGridElementMeasurements {
    selector: string;
    page: string;
    /** `'1280x800@2x'`: innerWidth x innerHeight @ devicePixelRatio. */
    viewport: string;
    breakpoint: string | null;
    box: { x: number; y: number; width: number; height: number };
    /** [top, right, bottom, left] in px. */
    padding: [number, number, number, number];
    margin: [number, number, number, number];
    border: [number, number, number, number];
    radius: string;
    /** Only for an element that holds text itself. */
    font?: { size: number; lineHeight: string; weight: string; family: string; color: string };
    /** Only for flex and grid containers. */
    layout?: { display: string; flow: string; gap: string; justify: string; align: string };
    /** `'WxH'` of up to 40 visible children. */
    children?: string[];
    /** Gaps between consecutive children in px. */
    gaps?: number[];
}

export interface LayoutGridSpecGrid {
    id: string;
    label: string | null;
    type: GridType;
    enabled: boolean;
    pages?: string[];
    /** Column edges [left, right] in viewport px, for `columns` grids. */
    columns?: Array<[number, number]>;
    /** Layout fields of the grid (count, margin, gutter, ...). */
    [field: string]: unknown;
}

export interface LayoutGridSpec {
    page: string;
    viewport: number;
    breakpoints: Array<{
        id: string | null;
        label: string | null;
        /** Widths it applies to, e.g. `'810~'`. */
        span: string | null;
        /** The applied breakpoint: its live grids at the current width. Others are at their design width. */
        current: boolean;
        width: number;
        grids: LayoutGridSpecGrid[];
    }>;
}

/** `window.__LGV__` when the `consoleApi` option is on (Lite has `inspect` and `grid` only). */
export interface LayoutGridViewerConsoleApi {
    readonly version: string;
    readonly edition: LayoutGridViewerPlan | 'lite';
    /** A selector or element; no argument = the element Measure or the spacing view has selected. */
    inspect(target?: string | Element): LayoutGridElementMeasurements | null;
    grid(): LayoutGridSpec;
}

declare global {
    interface Window {
        __LGV__?: LayoutGridViewerConsoleApi;
    }
}
