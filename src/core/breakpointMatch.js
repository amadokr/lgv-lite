// Viewport-width → breakpoint matching shared by Full and Lite (`autoBreakpoint`).
//
// Only breakpoints that carry their own grids take part. A breakpoint's range
// starts at `minWidth` when set (e.g. desktop `minWidth: 810`). Without it (or
// with `minWidth: null`, "automatic") the range starts halfway between its
// `width` and the next smaller breakpoint, so the default 390/768/1440 set
// still splits sensibly.

function finiteMin(value) {
    const number = value == null || value === '' ? NaN : Number(value);
    return number >= 0 && number < Infinity ? Math.round(number) : null;
}

// Each range also gets `span`, the widths it applies to (`810~1439`, `~809`,
// `1440~`), ending where the next higher start begins. A range whose start
// another breakpoint repeats never applies and gets `–`.
export function breakpointRanges(breakpoints) {
    const candidates = (Array.isArray(breakpoints) ? breakpoints : [])
        .filter(bp => bp && Array.isArray(bp.grids))
        .slice()
        .sort((a, b) => (Number(a.width) || 0) - (Number(b.width) || 0));
    const ranges = candidates.map((bp, index) => {
        const explicit = finiteMin(bp.minWidth);
        if (explicit !== null) return { breakpoint: bp, minWidth: explicit };
        if (index === 0) return { breakpoint: bp, minWidth: 0 };
        const previous = Number(candidates[index - 1].width) || 0;
        const current = Number(bp.width) || 0;
        return { breakpoint: bp, minWidth: Math.floor((previous + current) / 2) + 1 };
    });
    const starts = ranges.map(range => range.minWidth);
    ranges.forEach((range, index) => {
        const end = Math.min(...starts.filter(start => start > range.minWidth)) - 1;
        // Ties go to the wider breakpoint (see resolveAutoBreakpoint).
        range.span = starts.indexOf(range.minWidth, index + 1) > -1 ? '–'
            : end === Infinity ? `${range.minWidth}~` : `${range.minWidth || ''}~${end}`;
    });
    return ranges;
}

export function resolveAutoBreakpoint(breakpoints, viewportWidth) {
    const ranges = breakpointRanges(breakpoints);
    if (!ranges.length) return null;
    const width = Number(viewportWidth) || 0;
    let match = null;
    ranges.forEach((range) => {
        if (range.minWidth <= width && (!match || range.minWidth >= match.minWidth)) match = range;
    });
    if (!match) {
        match = ranges.reduce((lowest, range) => (range.minWidth < lowest.minWidth ? range : lowest), ranges[0]);
    }
    return match.breakpoint;
}

// Stored entries the user saved (they carry `updatedAt`) win over integrator
// options by id. A stored copy never saved by the user (both editions persist
// the whole list) follows the current option, so later option changes apply.
// An option `minWidth` survives so auto switching keeps the site's real
// breakpoints even when the stored entry predates `minWidth`. A stored
// `minWidth: null` (cleared in the UI) stays automatic.
export function mergeBreakpointSources(optionEntries, storedEntries) {
    const merged = new Map();
    (Array.isArray(optionEntries) ? optionEntries : []).forEach((bp) => {
        if (bp && bp.id) merged.set(String(bp.id), bp);
    });
    (Array.isArray(storedEntries) ? storedEntries : []).forEach((entry) => {
        if (!entry || typeof entry !== 'object' || !entry.id) return;
        const id = String(entry.id);
        const base = merged.get(id);
        if (base && !entry.updatedAt) return;
        const carried = base && base.minWidth !== undefined && entry.minWidth === undefined
            ? { minWidth: base.minWidth }
            : {};
        merged.set(id, Object.assign({}, entry, carried));
    });
    return Array.from(merged.values());
}
