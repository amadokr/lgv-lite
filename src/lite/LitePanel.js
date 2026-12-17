// Lite UI: two view modes over the same app state.
//   panel — compact panel
//   dock  — bottom dock bar with an edit sheet
// Uses the shared tokens (src/styles/tokens.less).
import { breakpointRanges } from '../core/breakpointMatch';
import { isPageScoped } from '../core/pageScope';
import { createScrubField } from '../utils/scrubField';
import { copyForPrompt } from '../features/copyContext';

const FIELDS = {
    columns: [
        { key: 'count', labelKey: 'typeColumns', min: 1, max: 24, step: 1, unit: '' },
        { key: 'margin', labelKey: 'margin', min: 0, max: 400, step: 1, unit: 'px' },
        { key: 'gutter', labelKey: 'gutter', min: 0, max: 200, step: 1, unit: 'px' },
        { key: 'paddingLeft', labelKey: 'columnPaddingLeft', shortKey: 'columnPaddingLeftShort', min: 0, max: 200, step: 1, unit: 'px' },
        { key: 'paddingRight', labelKey: 'columnPaddingRight', shortKey: 'columnPaddingRightShort', min: 0, max: 200, step: 1, unit: 'px' },
    ],
    rows: [
        { key: 'height', labelKey: 'height', min: 4, max: 600, step: 1, unit: 'px' },
        { key: 'gutter', labelKey: 'gutter', min: 0, max: 200, step: 1, unit: 'px' },
        { key: 'offset', labelKey: 'offset', min: 0, max: 1000, step: 1, unit: 'px' },
    ],
};

const TYPE_LABEL_KEYS = {
    columns: 'typeColumns',
    rows: 'typeRows',
    line: 'typeLine',
    grid: 'typeGrid',
    'safe-area': 'typeSafeArea',
    element: 'typeElement',
};

const svg = (body, strokeWidth = 1.3, size = 16, viewSize = size) => {
    const stroke = strokeWidth ? ` stroke="currentColor" stroke-width="${strokeWidth}"` : '';
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${viewSize} ${viewSize}" fill="none" aria-hidden="true"${stroke}>${body}</svg>`;
};
const roundPath = (d, attrs = '') => `<path d="${d}" stroke-linecap="round"${attrs}/>`;
const panelOutline = '<rect x="1.5" y="2.5" width="13" height="11" rx="2"/>';
const ICON = {
    // Logo: column mark. Middle column = accent.
    grid: svg('<rect x="1.25" y="1.25" width="13.5" height="13.5" rx="3" stroke="currentColor" stroke-width="1.1"/><rect x="3.6" y="3.6" width="2.3" height="8.8" rx=".6" fill="currentColor" opacity=".35"/><rect class="lgv-lite-logo-accent" x="6.85" y="3.6" width="2.3" height="8.8" rx=".6"/><rect x="10.1" y="3.6" width="2.3" height="8.8" rx=".6" fill="currentColor" opacity=".35"/>', 0),
    eye: svg('<path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
    eyeOff: svg(roundPath('M2 2l12 12M6.5 3.7A7 7 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a12 12 0 0 1-1.8 2.3M4.2 4.9A12 12 0 0 0 1.5 8S4 12.5 8 12.5a6.6 6.6 0 0 0 3-.7')),
    measure: svg('<path d="M2 11.5L11.5 2l2.5 2.5L4.5 14z" stroke-linejoin="round"/>' + roundPath('M5 9.5l1.3 1.3M7 7.5l1.3 1.3M9 5.5l1.3 1.3')),
    close: svg(roundPath('M3 3l6 6M9 3L3 9'), 1.4, 12),
    collapse: svg(roundPath('M3 4.5L6 7.5L9 4.5', ' stroke-linejoin="round"'), 1.4, 12),
    sliders: svg(roundPath('M2 4h7M12 4h2M2 12h2M7 12h7M10.5 2.5v3M5.5 10.5v3')),
    toDock: svg(panelOutline + roundPath('M4 10.5h8', ' stroke-width="1.6"')),
    toPanel: svg(panelOutline + '<path d="M9.5 2.5v11"/>'),
    spacing: svg('<rect x="1.5" y="1.5" width="13" height="13" rx="2"/><rect x="5" y="5" width="6" height="6" stroke-width="1.1" stroke-dasharray="1.6 1.4"/>'),
    check: svg(roundPath('M2 5.2l2 2L8 3', ' stroke-linejoin="round"'), 1.5, 10),
    more: svg('<circle cx="3" cy="8" r="1.2" fill="currentColor"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/><circle cx="13" cy="8" r="1.2" fill="currentColor"/>', 0),
    help: svg('<circle cx="8" cy="8" r="6.5" stroke-width="1.2"/>' + roundPath('M6.3 6.2a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1M8 11.2v.1'), 1.3, 14, 16),
};

function el(tag, className, attrs = {}) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    Object.entries(attrs).forEach(([name, value]) => {
        if (value === undefined || value === null || value === false) return;
        if (name === 'text') node.textContent = value;
        else if (name === 'html') node.innerHTML = value;
        else node.setAttribute(name, value === true ? '' : String(value));
    });
    return node;
}

function iconButton(className, icon, label, onClick, pressed) {
    const button = el('button', `lgv-lite-ib ${className || ''}`.trim(), { type: 'button', 'aria-label': label, title: label, html: icon });
    if (pressed !== undefined) button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button.addEventListener('click', onClick);
    return button;
}

function brand(t, icon = ICON.grid) {
    const node = el('span', 'lgv-lite-brand');
    node.innerHTML = `${icon}<strong title="Layout Grid Viewer">LGV</strong><span class="lgv-lite-badge">Lite</span>`;
    node.setAttribute('aria-label', `${t('panelTitle')} Lite`);
    return node;
}

export function createLitePanel(app) {
    const t = (key) => app._t(key);
    const tf = (key, values) => app._tf(key, values);
    let expandedGridId = null;
    let sheetOpen = false;
    let sheetGridId = null;
    let moreOpen = false;
    let theme = 'dark';

    // Collapsed launcher: one pill holding the open button and a grid
    // visibility toggle (buttons can't nest, so the pill is a group).
    const launcher = el('div', 'lgv-toggle-btn lgv-lite-launcher', { role: 'group', 'aria-label': `${t('panelTitle')} Lite` });
    const openButton = el('button', 'lgv-lite-launcher-open', { type: 'button', 'aria-label': t('liteOpenPanel'), title: t('liteOpenPanel') });
    openButton.addEventListener('click', () => app.togglePanel(true));
    const eyeButton = iconButton('lgv-lite-launcher-eye', '', `${t('gridVisibility')} (H)`, () => app.setShowGrid(!app.options.show));
    launcher.append(openButton, eyeButton);

    // .lgv-panel keeps Measure from picking the viewer's own UI.
    const panel = el('section', 'lgv-panel lgv-lite-panel lgv-root', { role: 'dialog', 'aria-label': `${t('panelTitle')} Lite` });
    const dock = el('section', 'lgv-panel lgv-lite-dock lgv-root', { role: 'toolbar', 'aria-label': `${t('panelTitle')} Lite` });
    const sheet = el('section', 'lgv-panel lgv-lite-sheet lgv-root', { role: 'dialog', 'aria-label': t('liteEditGrids') });
    // Phone-width dock: secondary actions move into this menu.
    const moreMenu = el('div', 'lgv-panel lgv-lite-more-menu lgv-root', { role: 'menu', 'aria-label': t('liteMore') });
    app.panel = panel;
    document.body.append(launcher, panel, sheet, moreMenu, dock);
    // Arrow keys (and Home/End) move between menu items or tabs.
    const rove = (event, items, vertical) => {
        const keys = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
        const index = items.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
            : keys.indexOf(event.key) === 0 ? index - 1 : keys.indexOf(event.key) === 1 ? index + 1 : null;
        if (next === null || !items.length) return null;
        event.preventDefault();
        return items[(next + items.length) % items.length];
    };
    const closeMore = (focusTrigger) => {
        moreOpen = false;
        refresh();
        const trigger = dock.querySelector('.lgv-lite-dock-more');
        if (focusTrigger && trigger) trigger.focus();
    };
    moreMenu.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            closeMore(true);
            return;
        }
        const target = rove(event, Array.from(moreMenu.querySelectorAll('button')), true);
        if (target) target.focus();
    });
    // A click outside the open menu closes it.
    const onOutside = (event) => {
        if (moreOpen && !moreMenu.contains(event.target) && !event.target.closest?.('.lgv-lite-dock-more')) closeMore(false);
    };
    document.addEventListener('pointerdown', onOutside, true);

    // ----- shared pieces -----

    function pageGrids() {
        return app.getPageGrids();
    }

    function gridName(grid) {
        const index = app.grids.indexOf(grid);
        return grid.label || `${t(TYPE_LABEL_KEYS[grid.type] || 'typeColumns')} ${index + 1}`;
    }

    function gridMeta(grid) {
        // Name each value so "25 · 20" reads as margin and gutter.
        const px = (key, value) => `${t(key)} ${value}px`;
        if (grid.type === 'columns') return `${tf('gridSummaryColumns', { count: grid.count })} · ${px('margin', grid.margin)} · ${px('gutter', grid.gutter)}`;
        if (grid.type === 'rows') return `${t('typeRows')} · ${px('height', grid.height)} · ${px('gutter', grid.gutter)}`;
        if (grid.type === 'element') return `${t('typeElement')} · ${grid.selector}${grid.baseWidth ? ` · ≥${grid.baseWidth}px` : ''}`;
        return t(TYPE_LABEL_KEYS[grid.type] || 'typeGrid');
    }

    function breakpointItems() {
        return breakpointRanges(app.getBreakpoints())
            .map(range => ({ id: range.breakpoint.id, label: range.breakpoint.label, span: range.span }));
    }

    function activeCount() {
        const list = pageGrids();
        return { on: list.filter(grid => grid.enabled).length, total: list.length };
    }

    function toggleCheck(grid, extraClass = '') {
        const name = gridName(grid);
        const button = el('button', `lgv-lite-check ${extraClass}`.trim(), {
            type: 'button',
            role: 'checkbox',
            'aria-checked': grid.enabled ? 'true' : 'false',
            'aria-label': tf('liteGridToggle', { name }),
            title: tf('liteGridToggle', { name }),
        });
        button.style.setProperty('--lgv-lite-swatch', grid.color);
        button.setAttribute('data-swatch', grid.id);
        button.innerHTML = ICON.check;
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            app.updateGrid(grid.id, { enabled: !grid.enabled });
        });
        return button;
    }

    // Editor for one grid: Figma-style scrub fields + color/opacity.
    // Edits apply live without rebuilding the panel, so focus stays put.
    function gridEditor(grid, onMetaChange) {
        const box = el('div', 'lgv-lite-editor');
        const fields = FIELDS[grid.type];
        const live = (patch) => {
            app.updateGrid(grid.id, patch, { refresh: false, save: false });
            onMetaChange();
        };
        const commit = (patch) => {
            app.updateGrid(grid.id, patch, { refresh: false });
            onMetaChange();
        };
        if (fields) {
            const row = el('div', 'lgv-lite-fields');
            fields.forEach((field) => {
                // A CSS expression for a column padding comes from the config: show it read-only.
                if (typeof grid[field.key] === 'string') {
                    const text = grid[field.key];
                    const readonly = el('div', 'lgv-scrub lgv-scrub-readonly', { title: text });
                    readonly.append(
                        el('span', 'lgv-scrub-label', { text: t(field.shortKey || field.labelKey), 'aria-hidden': 'true' }),
                        el('span', 'lgv-scrub-input', { text, 'data-field': field.key, 'aria-label': `${t(field.labelKey)} ${text}` })
                    );
                    row.append(readonly);
                    return;
                }
                const scrub = createScrubField({
                    // A long name gets a short label (the field fits about two characters) and keeps the full one for screen readers.
                    label: t(field.shortKey || field.labelKey),
                    ariaLabel: field.shortKey ? t(field.labelKey) : undefined,
                    unit: field.unit,
                    value: grid[field.key],
                    min: field.min,
                    max: field.max,
                    step: field.step,
                    idPrefix: `lgv-lite-${grid.id}-${field.key}`,
                    onInput: value => live({ [field.key]: value }),
                    onCommit: value => commit({ [field.key]: value }),
                });
                scrub.input.setAttribute('data-field', field.key);
                row.append(scrub.root);
            });
            box.append(row);
        }

        const colorRow = el('div', 'lgv-lite-color-row');
        const swatch = el('label', 'lgv-lite-swatch-btn', { title: t('color') });
        swatch.style.background = grid.color;
        const picker = el('input', 'lgv-lite-color-input', { type: 'color', 'aria-label': t('color') });
        picker.value = grid.color.toLowerCase();
        swatch.append(picker);
        const hex = el('input', 'lgv-lite-hex', { type: 'text', 'aria-label': t('liteColorHex'), spellcheck: 'false', autocomplete: 'off', maxlength: '7' });
        hex.value = grid.color.replace('#', '');
        // The committed colour (the editor outlives commits; `grid` is the first render's copy).
        const savedHex = () => (app.grids.find(entry => entry.id === grid.id) || grid).color.replace('#', '');
        let cancelBlur = false;
        const applyColor = (value, commitIt) => {
            const color = `#${String(value).replace('#', '').trim()}`;
            if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) {
                hex.value = savedHex();
                return;
            }
            (commitIt ? commit : live)({ color });
            const current = app.grids.find(entry => entry.id === grid.id) || grid;
            swatch.style.background = current.color;
            // Checks, chips and tabs of this grid show the new colour without a rebuild.
            [panel, dock, sheet].forEach(root => root.querySelectorAll(`[data-swatch="${grid.id}"]`)
                .forEach(node => node.style.setProperty('--lgv-lite-swatch', current.color)));
            hex.value = current.color.replace('#', '');
            picker.value = current.color.toLowerCase();
        };
        picker.addEventListener('input', () => applyColor(picker.value, false));
        picker.addEventListener('change', () => applyColor(picker.value, true));
        hex.addEventListener('focus', () => hex.select());
        hex.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') { event.preventDefault(); applyColor(hex.value, true); hex.select(); }
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hex.value = savedHex(); cancelBlur = true; hex.blur(); }
        });
        hex.addEventListener('blur', () => {
            if (!cancelBlur) applyColor(hex.value, true);
            cancelBlur = false;
        });
        const opacity = createScrubField({
            label: t('opacity'),
            unit: '%',
            value: Math.round(grid.opacity * 100),
            min: 0,
            max: 100,
            step: 1,
            idPrefix: `lgv-lite-${grid.id}-opacity`,
            onInput: value => live({ opacity: value / 100 }),
            onCommit: value => commit({ opacity: value / 100 }),
        });
        opacity.root.classList.add('lgv-lite-opacity');
        opacity.input.setAttribute('data-field', 'opacity');
        colorRow.append(swatch, hex, opacity.root);
        box.append(colorRow);
        box.append(el('div', 'lgv-lite-hint', {
            html: `<span>${t('liteScrubHint')}</span><kbd>↔</kbd><span>·</span><kbd>↑↓</kbd><span>·</span><kbd>Shift</kbd><span>×10</span>`,
        }));
        if (!fields) box.append(el('p', 'lgv-lite-note', { text: t('liteEditInFull') }));
        return box;
    }

    function shortcutsHelp() {
        return el('span', 'lgv-lite-help', {
            tabindex: '0',
            role: 'note',
            'aria-label': `${t('liteShortcutHelp')}: ${t('liteShortcutList')}`,
            title: t('liteShortcutList'),
            html: `${ICON.help}<span>${t('liteShortcutHelp')}</span>`,
        });
    }

    function resetButton() {
        const button = el('button', 'lgv-lite-link', { type: 'button', title: t('resetTitle'), text: t('reset') });
        button.addEventListener('click', () => app.resetToDefaults());
        return button;
    }

    function renderFooter(open, leading) {
        const footer = el('footer', 'lgv-lite-footer');
        const details = el('details', 'lgv-lite-options', { open });
        const controls = el('div');
        const addOption = (key, text) => {
            const input = el('input', '', { type: 'checkbox', 'data-field': key });
            input.checked = app.options[key];
            input.addEventListener('change', () => app.setDisplayOption(key, input.checked));
            const label = el('label');
            label.append(input, text);
            controls.append(label);
        };
        addOption('guideLabels', t('litePositionLabels'));
        if (app.measureTool) addOption('viewportGaps', t('liteViewportGaps'));
        controls.append(el('a', 'lgv-lite-about', { href: 'https://amadokr.github.io/lgv-lite/', target: '_blank', rel: 'noopener', text: `${t('liteProjectPage')} ↗` }));
        details.append(el('summary', '', { text: t('liteDisplayOptions') }), controls);
        const copyGrid = el('button', 'lgv-lite-copy', { type: 'button', 'data-focus': 'copy-grid', title: t('promptCopyGrid'), 'aria-label': t('promptCopyGrid'), text: t('promptCopyGridShort') });
        copyGrid.addEventListener('click', () => copyForPrompt(app, 'grid'));
        const actions = el('span', 'lgv-lite-actions');
        actions.append(copyGrid, resetButton());
        footer.append(leading, details, actions);
        return footer;
    }

    // ----- launcher (collapsed, both views) -----

    function renderLauncher() {
        const active = app.getActiveBreakpoint();
        const counts = activeCount();
        openButton.innerHTML = '';
        launcher.classList.toggle('is-hidden-grids', !app.options.show);
        // Same launcher in both views; in dock view it sits at the bottom (or top) centre.
        launcher.classList.toggle('is-dock', app.getView() === 'dock');
        openButton.append(brand(t));
        openButton.append(el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }));
        if (!app.options.show) {
            openButton.append(el('span', 'lgv-lite-launcher-state', { text: `${t('liteGridsHidden')} · H` }));
        } else {
            if (active) openButton.append(el('span', 'lgv-lite-mono', { text: active.label }));
            openButton.append(el('span', 'lgv-lite-mono is-accent', { text: `${counts.on}/${counts.total}`, title: tf('liteGridsOn', counts) }));
        }
        // Rendered in place so keyboard focus stays on the toggle.
        eyeButton.innerHTML = app.options.show ? ICON.eye : ICON.eyeOff;
        eyeButton.classList.toggle('is-on', !!app.options.show);
        eyeButton.setAttribute('aria-pressed', app.options.show ? 'true' : 'false');
    }

    // ----- panel view -----

    function renderPanel() {
        const measuring = !!(app.measureTool && app.measureTool.measureMode);
        const spacing = app.isSpacingMode();
        const optionsOpen = panel.querySelector('.lgv-lite-options')?.open;
        panel.innerHTML = '';

        const header = el('header', 'lgv-lite-header');
        header.append(
            brand(t),
            el('span', 'lgv-lite-spacer'),
            iconButton(app.options.show ? 'is-on' : '', app.options.show ? ICON.eye : ICON.eyeOff, `${t('gridVisibility')} (H)`, () => app.setShowGrid(!app.options.show), app.options.show)
        );
        if (app.isFeatureEnabled('measure')) {
            header.append(iconButton(measuring ? 'is-on' : '', ICON.measure, t(measuring ? 'measureModeActive' : 'measureMode'), () => app.toggleMeasureMode(), measuring));
        }
        if (app.isFeatureEnabled('spacing')) {
            header.append(iconButton(spacing ? 'is-on' : '', ICON.spacing, `${t('liteSpacing')} (I)`, () => app.toggleSpacingMode(), spacing));
        }
        header.append(
            iconButton('', ICON.toDock, t('liteViewDock'), () => app.setView('dock')),
            iconButton('', ICON.close, t('closePanel'), () => { app.togglePanel(false); openButton.focus(); })
        );
        panel.append(header);

        if (measuring || spacing) {
            const status = el('div', 'lgv-lite-status', { html: '<span class="lgv-lite-dot"></span>' });
            status.append(el('span', '', { text: t(measuring ? 'liteMeasuring' : 'liteSpacingKeys') }), el('span', 'lgv-lite-spacer'), el('kbd', '', { text: 'Esc' }));
            panel.append(status);
        }

        const bps = breakpointItems();
        if (bps.length) {
            const row = el('div', 'lgv-lite-bp-row');
            const seg = el('div', 'lgv-lite-seg', { role: 'group', 'aria-label': t('liteBreakpoints') });
            const activeId = app.getActiveBreakpoint()?.id;
            bps.forEach((bp) => {
                const name = bp.label.replace(/\s*(?:[<>]=?|[≤≥])\s*\d+(?:\s*px)?\s*$/i, '') || bp.label;
                const button = el('button', `lgv-lite-seg-btn${bp.id === activeId ? ' is-on' : ''}`, {
                    type: 'button',
                    'aria-pressed': bp.id === activeId ? 'true' : 'false',
                    title: `${name} ${bp.span}px`,
                    text: name,
                });
                button.addEventListener('click', () => app.selectBreakpoint(bp.id));
                seg.append(button);
            });
            const auto = el('button', `lgv-lite-auto${app.isAutoBreakpoint() ? ' is-on' : ''}`, {
                type: 'button',
                'aria-pressed': app.isAutoBreakpoint() ? 'true' : 'false',
                title: t('liteAutoBreakpoint'),
                text: 'AUTO',
            });
            auto.addEventListener('click', () => app.setAutoBreakpoint(!app.isAutoBreakpoint()));
            row.append(seg, auto);
            panel.append(row);
        }

        const list = el('div', 'lgv-lite-list');
        const grids = pageGrids();
        let group = null;
        const hasScoped = grids.some(isPageScoped);
        grids.forEach((grid, index) => {
            const scoped = isPageScoped(grid);
            if (hasScoped && (scoped ? 'page' : 'all') !== group) {
                group = scoped ? 'page' : 'all';
                const head = el('div', 'lgv-lite-group', { text: t(scoped ? 'litePagesThis' : 'litePagesAll') });
                if (scoped) head.append(el('span', 'lgv-lite-rule', { text: grid.pages.join(', '), title: grid.pages.join(', ') }));
                list.append(head);
            }
            const open = expandedGridId === grid.id;
            const name = gridName(grid);
            const item = el('div', `lgv-lite-row${grid.enabled ? '' : ' is-off'}${open ? ' is-open' : ''}`, { 'data-grid-id': grid.id });
            // Open: the summary moves into the fields below, so the subtitle
            // says what kind of grid it is and where edits are saved.
            const active = app.getActiveBreakpoint();
            const openSubtitle = [
                tf('liteGridKind', { type: t(TYPE_LABEL_KEYS[grid.type] || 'typeGrid') }),
                active ? tf('liteSavedTo', { name: active.label }) : '',
            ].filter(Boolean).join(' · ');
            const meta = el('span', 'lgv-lite-meta', { text: open ? openSubtitle : gridMeta(grid) });
            const body = el('button', 'lgv-lite-row-body', {
                type: 'button',
                'aria-expanded': open ? 'true' : 'false',
                'aria-label': tf('liteEditGrid', { name }),
            });
            body.append(el('span', 'lgv-lite-name', { text: name }), meta);
            body.addEventListener('click', () => {
                expandedGridId = open ? null : grid.id;
                renderPanel();
                const again = panel.querySelector(`[data-grid-id="${grid.id}"] .lgv-lite-row-body`);
                if (again) again.focus();
            });
            item.append(toggleCheck(grid), body, el('kbd', 'lgv-lite-key', { text: index < 9 ? String(index + 1) : '', 'aria-hidden': 'true' }));
            if (!open) {
                list.append(item);
                return;
            }
            const collapse = iconButton('lgv-lite-collapse', ICON.collapse, tf('liteCloseEditor', { name }), () => {
                expandedGridId = null;
                renderPanel();
                const again = panel.querySelector(`[data-grid-id="${grid.id}"] .lgv-lite-row-body`);
                if (again) again.focus();
            });
            collapse.setAttribute('aria-expanded', 'true');
            item.append(collapse);
            const card = el('div', 'lgv-lite-card');
            card.append(item, gridEditor(grid, () => {}));
            list.append(card);
        });
        if (!grids.length) list.append(el('div', 'lgv-lite-empty', { text: t('gridsEmptyTitle') }));
        panel.append(list);

        panel.append(renderFooter(optionsOpen, shortcutsHelp()));
    }

    // ----- dock view: dock + sheet -----

    function renderDock() {
        const measuring = !!(app.measureTool && app.measureTool.measureMode);
        const spacing = app.isSpacingMode();
        dock.innerHTML = '';
        dock.classList.toggle('is-measuring', measuring || spacing);
        dock.append(brand(t), el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }));

        if (measuring) {
            dock.append(
                el('span', 'lgv-lite-dock-status', { html: `<span class="lgv-lite-dot"></span><span>${t('liteMeasuring')}</span>` }),
                el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }),
                el('span', 'lgv-lite-mono', { text: t('liteMeasureKeys') }),
                iconButton('is-on', ICON.measure, t('measureModeActive'), () => app.toggleMeasureMode(false), true)
            );
            return;
        }
        if (spacing) {
            dock.append(
                el('span', 'lgv-lite-dock-status', { html: `<span class="lgv-lite-dot"></span><span>${t('liteSpacing')}</span>` }),
                el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }),
                el('span', 'lgv-lite-mono', { text: t('liteSpacingKeys') }),
                iconButton('is-on', ICON.spacing, `${t('liteSpacing')} (I)`, () => app.toggleSpacingMode(false), true)
            );
            return;
        }

        const active = app.getActiveBreakpoint();
        const bps = breakpointItems();
        const editButton = iconButton(sheetOpen ? 'is-on' : '', ICON.sliders, t('liteEditGrids'), () => {
            sheetOpen = !sheetOpen;
            moreOpen = false;
            refresh();
        }, sheetOpen);
        editButton.setAttribute('aria-expanded', sheetOpen ? 'true' : 'false');

        // Editing: the bar shrinks to context while the
        // sheet above holds the grids.
        if (sheetOpen) {
            if (active) dock.append(el('span', 'lgv-lite-mono', { text: active.label }), el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }));
            dock.append(el('span', 'lgv-lite-mono is-accent', { text: t('liteEditing') }), el('span', 'lgv-lite-spacer'), editButton);
            return;
        }

        if (active && bps.length) {
            const current = bps.find(bp => bp.id === active.id);
            const bpButton = el('button', 'lgv-lite-dock-bp', {
                type: 'button',
                'data-focus': 'breakpoint',
                title: `${t('liteBreakpoints')} · ${bps.map(bp => `${bp.label} ${bp.span}`).join(' / ')}`,
                // The visible text is the state; the name also says what a press does.
                'aria-label': `${t('liteBreakpoints')}: ${(current || active).label}${app.isAutoBreakpoint() ? ` (${t('liteAutoBreakpoint')})` : ''}. ${t('liteBreakpointCycle')}`,
            });
            bpButton.append(el('span', '', { text: current ? current.label : active.label }));
            if (current) bpButton.append(el('span', 'lgv-lite-dock-bp-span', { text: current.span }));
            if (app.isAutoBreakpoint()) bpButton.append(el('span', 'lgv-lite-auto-tag', { text: 'AUTO' }));
            // Click cycles breakpoints (pins one); the last step returns to AUTO.
            bpButton.addEventListener('click', () => {
                const index = bps.findIndex(bp => bp.id === active.id);
                if (!app.isAutoBreakpoint() && index === bps.length - 1) app.setAutoBreakpoint(true);
                else app.selectBreakpoint(bps[(index + 1) % bps.length].id);
            });
            dock.append(bpButton, el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }));
        }

        const chips = el('div', 'lgv-lite-chips');
        pageGrids().forEach((grid, index) => {
            const name = gridName(grid);
            const chip = el('button', `lgv-lite-chip${grid.enabled ? ' is-on' : ''}`, {
                type: 'button',
                role: 'checkbox',
                'aria-checked': grid.enabled ? 'true' : 'false',
                'aria-label': tf('liteGridToggle', { name }),
                // A label like "4열" repeats the summary's first part: show it once.
                title: [name].concat(gridMeta(grid).split(' · ').filter(part => part !== name)).join(' · '),
            });
            chip.style.setProperty('--lgv-lite-swatch', grid.color);
            chip.setAttribute('data-swatch', grid.id);
            chip.append(el('span', 'lgv-lite-chip-key', { text: index < 9 ? String(index + 1) : '•' }), el('span', 'lgv-lite-chip-name', { text: name }));
            if (isPageScoped(grid)) chip.append(el('span', 'lgv-lite-chip-page', { text: t('litePageTag'), title: grid.pages.join(', ') }));
            chip.addEventListener('click', () => app.updateGrid(grid.id, { enabled: !grid.enabled }));
            chips.append(chip);
        });
        dock.append(chips, el('span', 'lgv-lite-divider', { 'aria-hidden': 'true' }));

        if (app.isFeatureEnabled('measure')) {
            dock.append(iconButton('', ICON.measure, t('measureMode'), () => app.toggleMeasureMode(), false));
        }
        if (app.isFeatureEnabled('spacing')) {
            dock.append(iconButton('', ICON.spacing, `${t('liteSpacing')} (I)`, () => app.toggleSpacingMode(), false));
        }
        editButton.classList.add('lgv-lite-dock-extra');
        dock.append(
            editButton,
            iconButton(`lgv-lite-dock-extra${app.options.show ? ' is-on' : ''}`, app.options.show ? ICON.eye : ICON.eyeOff, `${t('gridVisibility')} (H)`, () => app.setShowGrid(!app.options.show), app.options.show),
            iconButton('lgv-lite-dock-extra', ICON.toPanel, t('liteViewPanel'), () => app.setView('panel')),
            iconButton('lgv-lite-dock-extra', ICON.close, t('liteCollapse'), () => { app.togglePanel(false); openButton.focus(); })
        );
        const more = iconButton(`lgv-lite-dock-more${moreOpen ? ' is-on' : ''}`, ICON.more, t('liteMore'), () => {
            moreOpen = !moreOpen;
            refresh();
            if (moreOpen) {
                const first = moreMenu.querySelector('button');
                if (first) first.focus();
            }
        });
        more.setAttribute('aria-haspopup', 'menu');
        more.setAttribute('aria-expanded', moreOpen ? 'true' : 'false');
        dock.append(more);
    }

    function renderMoreMenu() {
        moreMenu.innerHTML = '';
        const item = (icon, label, action, pressed) => {
            const button = el('button', `lgv-lite-menu-item${pressed ? ' is-on' : ''}`, { type: 'button', role: 'menuitem', html: `${icon}<span>${label}</span>` });
            if (pressed !== undefined) {
                button.setAttribute('role', 'menuitemcheckbox');
                button.setAttribute('aria-checked', pressed ? 'true' : 'false');
            }
            button.addEventListener('click', () => {
                moreOpen = false;
                action();
                refresh();
            });
            return button;
        };
        moreMenu.append(
            item(ICON.sliders, t('liteEditGrids'), () => { sheetOpen = true; }),
            item(app.options.show ? ICON.eye : ICON.eyeOff, `${t('gridVisibility')} (H)`, () => app.setShowGrid(!app.options.show), app.options.show),
            item(ICON.toPanel, t('liteViewPanel'), () => app.setView('panel')),
            item(ICON.close, t('liteCollapse'), () => { app.togglePanel(false); openButton.focus(); })
        );
    }

    function renderSheet() {
        const optionsOpen = sheet.querySelector('.lgv-lite-options')?.open;
        sheet.innerHTML = '';
        const grids = pageGrids();
        if (!grids.length) {
            sheet.append(el('div', 'lgv-lite-empty', { text: t('gridsEmptyTitle') }));
            return;
        }
        if (!grids.some(grid => grid.id === sheetGridId)) sheetGridId = grids[0].id;
        const tabs = el('div', 'lgv-lite-tabs', { role: 'tablist', 'aria-label': t('liteEditGrids') });
        grids.forEach((grid) => {
            const selected = grid.id === sheetGridId;
            const tab = el('button', `lgv-lite-tab${selected ? ' is-on' : ''}`, {
                type: 'button',
                role: 'tab',
                id: `lgv-lite-tab-${grid.id}`,
                'aria-selected': selected ? 'true' : 'false',
                'aria-controls': 'lgv-lite-tabpanel',
                tabindex: selected ? '0' : '-1',
                'data-swatch': grid.id,
                title: gridName(grid),
            });
            tab.style.setProperty('--lgv-lite-swatch', grid.color);
            tab.append(el('span', 'lgv-lite-tab-dot', { 'aria-hidden': 'true' }), el('span', 'lgv-lite-tab-name', { text: gridName(grid) }));
            tab.addEventListener('click', () => {
                sheetGridId = grid.id;
                renderSheet();
                const again = sheet.querySelector('.lgv-lite-tab.is-on');
                if (again) again.focus();
            });
            tabs.append(tab);
        });
        tabs.addEventListener('keydown', (event) => {
            const target = rove(event, Array.from(tabs.children), false);
            if (target) target.click();
        });
        sheet.append(tabs);
        const grid = grids.find(entry => entry.id === sheetGridId);
        const meta = el('span', 'lgv-lite-meta', { text: gridMeta(grid) });
        const head = el('div', 'lgv-lite-sheet-head');
        head.append(toggleCheck(grid), el('span', 'lgv-lite-name', { text: gridName(grid) }), meta);
        const tabpanel = gridEditor(grid, () => {
            const current = app.grids.find(entry => entry.id === grid.id);
            if (current) meta.textContent = gridMeta(current);
        });
        tabpanel.id = 'lgv-lite-tabpanel';
        tabpanel.setAttribute('role', 'tabpanel');
        tabpanel.setAttribute('aria-labelledby', `lgv-lite-tab-${grid.id}`);
        sheet.append(head, tabpanel);
        const active = app.getActiveBreakpoint();
        const leading = active ? el('span', 'lgv-lite-saved', { text: tf('liteSavedTo', { name: active.label }) }) : shortcutsHelp();
        sheet.append(renderFooter(optionsOpen, leading));
    }

    // ----- refresh -----

    // refresh() rebuilds controls: focus returns to the same control (same name
    // and grid), else the one at the same place, else the first in the open view.
    const roots = [launcher, panel, dock, sheet, moreMenu];
    const focusables = root => Array.from(root.querySelectorAll('button, input, summary, [tabindex="0"]')).filter(node => node.getClientRects().length);
    const focusKey = (node) => {
        const row = node.closest('[data-grid-id]');
        return [node.tagName, node.getAttribute('data-focus') || node.getAttribute('aria-label') || node.title || node.textContent, row && row.getAttribute('data-grid-id'), node.getAttribute('data-field')].join('|');
    };

    function refresh() {
        const focused = document.activeElement;
        const home = roots.find(root => root.contains(focused));
        const key = home && focusKey(focused);
        const index = home ? focusables(home).indexOf(focused) : -1;
        render();
        if (!home || (focused.isConnected && !focused.closest('[hidden]'))) return;
        const all = roots.flatMap(focusables);
        const next = all.find(node => focusKey(node) === key) || focusables(home)[index] || all[0];
        if (next) next.focus();
    }

    function render() {
        const view = app.getView();
        const expanded = !!app.options.panelExpanded;
        launcher.hidden = expanded;
        panel.hidden = !expanded || view !== 'panel';
        dock.hidden = !expanded || view !== 'dock';
        const measuring = !!(app.measureTool && app.measureTool.measureMode) || app.isSpacingMode();
        sheet.hidden = dock.hidden || !sheetOpen || measuring;
        if (dock.hidden || sheetOpen || measuring) moreOpen = false;
        moreMenu.hidden = dock.hidden || !moreOpen;
        // Measure keeps its floating panel clear of the viewer's own UI: over
        // the dock, its inspector sits above (or below) it with a 12px gap.
        app.panel = view === 'dock' ? dock : panel;
        const rootStyle = document.documentElement.style;
        const edge = (dock.getAttribute('data-position') || '').split('-')[0];
        ['top', 'bottom'].forEach(side => rootStyle.setProperty(`--lgv-lite-mip-${side}`, !dock.hidden && edge === side ? `${16 + dock.offsetHeight + 12}px` : ''));
        renderLauncher();
        if (!panel.hidden) renderPanel();
        if (!dock.hidden) {
            const strip = dock.querySelector('.lgv-lite-chips');
            const scrolled = strip ? strip.scrollLeft : 0;
            renderDock();
            fitDock();
            // Keep the dragged strip where it was when a chip toggles.
            const next = dock.querySelector('.lgv-lite-chips');
            if (next && scrolled) next.scrollLeft = scrolled;
        }
        if (!moreMenu.hidden) {
            renderMoreMenu();
            moreMenu.style.setProperty('--lgv-lite-dock-h', `${dock.offsetHeight}px`);
        }
        if (!sheet.hidden) {
            renderSheet();
            // The sheet sits just above (or below) the dock, whose height wraps on phones.
            sheet.style.setProperty('--lgv-lite-dock-h', `${dock.offsetHeight}px`);
        }
    }

    function setExpanded() {
        refresh();
    }

    function applyTheme(nextTheme) {
        theme = nextTheme;
        [panel, dock, sheet, moreMenu, launcher].forEach((node) => {
            node.classList.toggle('lgv-theme-light', theme === 'light');
            node.classList.toggle('lgv-theme-dark', theme === 'dark');
        });
    }

    function applyPosition(position) {
        [panel, launcher, dock, sheet, moreMenu].forEach(node => node.setAttribute('data-position', position));
    }

    applyPosition(app.options.panelPosition);
    // ----- dock fit: compact first, then drag to scroll -----

    // When the dock runs out of width, chips drop their names (key + colour,
    // name in the tooltip). If it still overflows, the chip strip scrolls by
    // dragging with a grab cursor (wheel / trackpad scrolling keeps working).
    function fitDock() {
        const chips = dock.querySelector('.lgv-lite-chips');
        dock.classList.remove('is-compact');
        if (chips) chips.classList.remove('is-draggable');
        if (!chips || dock.hidden) return;
        const overflows = () => chips.scrollWidth > chips.clientWidth + 1;
        if (!overflows()) return;
        dock.classList.add('is-compact');
        if (overflows()) chips.classList.add('is-draggable');
    }

    let drag = null;
    let suppressClick = false;
    dock.addEventListener('pointerdown', (event) => {
        suppressClick = false;
        const strip = event.button === 0 && event.target.closest('.lgv-lite-chips.is-draggable');
        if (strip) drag = { strip, x: event.clientX, left: strip.scrollLeft, moved: false };
    });
    const onDragMove = (event) => {
        if (!drag) return;
        const dx = event.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 4) return;
        drag.moved = true;
        drag.strip.classList.add('is-dragging');
        drag.strip.scrollLeft = drag.left - dx;
        event.preventDefault();
    };
    const onDragEnd = (event) => {
        if (!drag) return;
        // A drag must not also toggle the chip it started on.
        suppressClick = drag.moved && event.type === 'pointerup';
        drag.strip.classList.remove('is-dragging');
        drag = null;
    };
    dock.addEventListener('click', (event) => {
        if (!suppressClick) return;
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
    }, true);
    let fitFrame = 0;
    const onResize = () => {
        if (fitFrame || dock.hidden) return;
        fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitDock(); });
    };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
    window.addEventListener('resize', onResize);
    // The dock also changes size when late styles (web fonts) apply.
    const dockObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
    if (dockObserver) dockObserver.observe(dock);

    refresh();

    return {
        refresh,
        setExpanded,
        applyTheme,
        destroy() {
            document.removeEventListener('pointerdown', onOutside, true);
            window.removeEventListener('pointermove', onDragMove);
            window.removeEventListener('pointerup', onDragEnd);
            window.removeEventListener('pointercancel', onDragEnd);
            window.removeEventListener('resize', onResize);
            if (dockObserver) dockObserver.disconnect();
            if (fitFrame) cancelAnimationFrame(fitFrame);
            [launcher, panel, dock, sheet, moreMenu].forEach(node => node.remove());
            ['top', 'bottom'].forEach(side => document.documentElement.style.removeProperty(`--lgv-lite-mip-${side}`));
        },
    };
}
