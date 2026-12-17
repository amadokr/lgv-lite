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

