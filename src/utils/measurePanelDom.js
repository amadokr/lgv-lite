export function createElement(tagName, options = {}, children = []) {
    const element = document.createElement(tagName);
    if (options.className) element.className = options.className;
    if (options.text !== undefined && options.text !== null) element.textContent = String(options.text);
    Object.entries(options.attributes || {}).forEach(([name, value]) => {
        if (value === undefined || value === null || value === false) return;
        element.setAttribute(name, value === true ? '' : String(value));
    });
    Object.entries(options.styles || {}).forEach(([name, value]) => {
        element.style[name] = value;
    });
    const childList = Array.isArray(children) ? children : [children];
    childList.forEach((child) => {
        if (child === undefined || child === null || child === false) return;
        element.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return element;
}

export function createFragment(...children) {
    const fragment = document.createDocumentFragment();
    children.flat().forEach((child) => {
        if (child) fragment.appendChild(child);
    });
    return fragment;
}

export function createSectionHeader(label, copyLabel = '', copyType = '') {
    const header = createElement('div', { className: 'lgv-mip-section-hdr' });
    header.appendChild(createElement('span', { className: 'lgv-mip-section-lbl', text: label }));
    if (copyLabel && copyType) {
        header.appendChild(createElement('span', {
            className: 'lgv-mip-inline-copy',
            text: copyLabel,
            attributes: { 'data-mip-copy': copyType },
        }));
    }
    return header;
}

export function createTextSection(rows, className = '') {
    const section = createElement('div', {
        className: `lgv-mip-text-section${className ? ` ${className}` : ''}`,
    });
    rows.forEach(([label, value, options = {}]) => {
        section.appendChild(createElement('span', { className: 'lgv-mip-lbl-t', text: label }));
        const valueNode = value instanceof Node
            ? value
            : createElement('span', { className: 'lgv-mip-val-t', text: value });
        if (options.valueClass) valueNode.classList.add(...options.valueClass.split(/\s+/).filter(Boolean));
        Object.entries(options.styles || {}).forEach(([name, styleValue]) => {
            valueNode.style[name] = styleValue;
        });
        section.appendChild(valueNode);
    });
    return section;
}

export function createStandardSection({ label, copyLabel, copyType, rows, className }) {
    return createFragment(
        createElement('div', { className: 'lgv-mip-sep' }),
        createSectionHeader(label, copyLabel, copyType),
        createTextSection(rows, className),
    );
}

export function createMeasureOverview({ selector, selectorTitle, dimensions }) {
    const selectorNode = createElement('div', {
        className: 'lgv-mip-selector',
        text: selector,
        attributes: { title: selectorTitle },
    });
    const grid = createElement('div', { className: 'lgv-mip-grid' });
    dimensions.forEach(([label, value]) => {
        grid.appendChild(createElement('div', { className: 'lgv-mip-cell' }, [
            createElement('span', { className: 'lgv-mip-lbl', text: label }),
            createElement('span', { className: 'lgv-mip-val', text: `${value}px` }),
        ]));
    });
    return createFragment(selectorNode, grid);
}

export function createTypographySection({ t, computedStyle, rgbToHex }) {
    const fontSizePx = parseFloat(computedStyle.fontSize);
    const fontSizeRem = (fontSizePx / 16).toFixed(3).replace(/\.?0+$/, '');
    const lineHeight = computedStyle.lineHeight === 'normal'
        ? '-'
        : (parseFloat(computedStyle.lineHeight) ? `${Math.round(parseFloat(computedStyle.lineHeight))}px` : computedStyle.lineHeight);
    const family = computedStyle.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
    const letterSpacing = computedStyle.letterSpacing === 'normal' || computedStyle.letterSpacing === '0px'
        ? '0'
        : computedStyle.letterSpacing;
    const color = createElement('span', {
        className: 'lgv-mip-val-t',
        styles: { display: 'flex', alignItems: 'center', gap: '4px' },
    }, [
        createElement('span', {
            className: 'lgv-mip-color-dot',
            styles: { background: computedStyle.color },
        }),
        rgbToHex(computedStyle.color),
    ]);
    const section = createStandardSection({
        label: t('mipFontSection'),
        copyLabel: t('copyCssFont'),
        copyType: 'font',
        rows: [
            [t('mipFontSize'), `${fontSizePx}px (${fontSizeRem}rem)`],
            [t('mipFontWeight'), computedStyle.fontWeight],
            [t('mipLineHeight'), lineHeight],
            [t('mipLetterSpacing'), letterSpacing],
            [t('mipColor'), color],
        ],
    });
    const grid = section.querySelector('.lgv-mip-text-section');
    grid.appendChild(createElement('span'));
    grid.appendChild(createElement('div', { className: 'lgv-mip-text-full' }, [
        createElement('span', { className: 'lgv-mip-lbl-t', text: t('mipFontFamily') }),
        createElement('span', {
            className: 'lgv-mip-val-t',
            text: family,
            attributes: { title: computedStyle.fontFamily },
        }),
    ]));
    return section;
}

const MEASURE_START_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.3 8.7 8.7 21.3a1 1 0 0 1-1.4 0L2.7 16.7a1 1 0 0 1 0-1.4L15.3 2.7a1 1 0 0 1 1.4 0l4.6 4.6a1 1 0 0 1 0 1.4z"/><path d="m7 14 2 2M10 11l1.5 1.5M13 8l2 2M16 5l1.5 1.5"/></svg>';

// Start card: icon, action title, how-to and the M shortcut.
export function createMeasureStartCta(t, onStart) {
    const cta = createElement('button', { className: 'lgv-mip-empty-cta' });
    cta.type = 'button';
    cta.setAttribute('data-role', 'measure-start-cta');
    cta.setAttribute('aria-keyshortcuts', 'M');
    const icon = createElement('span', { className: 'lgv-mip-empty-cta-icon' });
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = MEASURE_START_ICON;
    const body = createElement('span', { className: 'lgv-mip-empty-cta-body' }, [
        createElement('span', { className: 'lgv-mip-empty-cta-title', text: t('measureTabCta') }),
        createElement('span', { className: 'lgv-mip-empty-cta-desc', text: t('measurePaneStartHint') }),
    ]);
    const key = createElement('kbd', { className: 'lgv-mip-empty-cta-key', text: 'M' });
    key.setAttribute('aria-hidden', 'true');
    cta.append(icon, body, key);
    cta.addEventListener('click', onStart);
    return cta;
}
