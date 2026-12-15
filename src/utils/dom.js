// Attach drag-to-scrub behaviour to a text input used as a number field.
// min/max/step may be functions so they can track a live unit (e.g. px ↔ rem).
export function attachScrub(input, min, max, step, getValue, setValue) {
    let dragStartX = null;
    let dragStartVal = null;
    let didDrag = false;
    let editing = false;

    const bound = v => (typeof v === 'function' ? v() : v);
    const clamp = v => Math.min(bound(max), Math.max(bound(min), v));
    const snap = v => {
        const s = bound(step);
        if (s >= 1) return Math.round(v / s) * s;
        const dec = String(s).split('.')[1]?.length || 0;
        return parseFloat((Math.round(v / s) * s).toFixed(dec));
    };
    const startEdit = () => {
        if (editing) return;
        editing = true;
        input.classList.add('lgv-number-editing');
        input.focus();
        input.select();
    };

    input.inputMode = bound(step) < 1 ? 'decimal' : 'numeric';

    input.addEventListener('mousedown', (e) => {
        if (editing || e.button !== 0) return;
        e.preventDefault();
        dragStartX = e.clientX;
        dragStartVal = getValue();
        didDrag = false;

        const onMove = (me) => {
            if (!input.isConnected || !(me.buttons & 1)) {
                stopDrag();
                return;
            }
            const dx = me.clientX - dragStartX;
            if (Math.abs(dx) > 2) didDrag = true;
            if (!didDrag) return;
            const mult = me.shiftKey ? 10 : (me.altKey ? 0.1 : 1);
            const newVal = clamp(snap(dragStartVal + dx * bound(step) * mult));
            setValue(newVal);
            input.value = newVal;
        };

        const stopDrag = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            window.removeEventListener('blur', stopDrag);
        };

        const onUp = () => {
            stopDrag();
            if (!didDrag && input.isConnected) {
                startEdit();
            }
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        window.addEventListener('blur', stopDrag);
    });

    const finishEdit = () => {
        if (!editing) return;
        editing = false;
        const raw = parseFloat(input.value);
        const newVal = clamp(snap(isNaN(raw) ? getValue() : raw));
        setValue(newVal);
        input.value = newVal;
        input.classList.remove('lgv-number-editing');
    };

    input.addEventListener('focus', startEdit);
    input.addEventListener('blur', finishEdit);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            finishEdit();
            startEdit();
            e.preventDefault();
        }
        if (e.key === 'Escape') {
            editing = false;
            input.value = getValue();
            input.classList.remove('lgv-number-editing');
            input.blur();
        }
    });
}

export function makeToggle(checked, onChange, ariaLabel = '') {
    const label = document.createElement('label');
    label.className = 'lgv-toggle';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    if (ariaLabel) input.setAttribute('aria-label', String(ariaLabel));

    const track = document.createElement('div');
    track.className = 'lgv-toggle-track';

    const thumb = document.createElement('div');
    thumb.className = 'lgv-toggle-thumb';

    input.addEventListener('change', (e) => {
        e.stopPropagation();
        onChange(input.checked);
    });

    label.appendChild(input);
    label.appendChild(track);
    label.appendChild(thumb);
    label.addEventListener('click', (e) => e.stopPropagation());

    return label;
}

export function makeSelect(options, value, onChange, ariaLabel = '') {
    const select = document.createElement('select');
    select.className = 'lgv-select';
    if (ariaLabel) select.setAttribute('aria-label', String(ariaLabel));

    options.forEach(opt => {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (String(opt.value) === String(value)) o.selected = true;
        select.appendChild(o);
    });

    select.addEventListener('change', () => {
        const v = select.value;
        onChange(isNaN(v) || v === '' ? v : (v === String(parseInt(v)) ? parseInt(v) : parseFloat(v)));
    });

    return select;
}

export function makeNumberSlider(app, config, key, min, max, step, label, opts = {}) {
    const row = document.createElement('div');
    row.className = 'lgv-ctrl-row lgv-ctrl-row-field';

    const labelEl = document.createElement('span');
    labelEl.className = 'lgv-ctrl-label';
    labelEl.textContent = label;

    const right = document.createElement('div');
    right.className = 'lgv-ctrl-right';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'lgv-slider';
    slider.min = min;
    slider.max = max;
    slider.step = step;
    slider.value = config[key];
    slider.setAttribute('aria-label', String(label));

    let unitToggle = null;

    const numInput = document.createElement('input');
    numInput.type = 'text';
    numInput.className = 'lgv-number';
    numInput.value = config[key];
    numInput.setAttribute('aria-label', String(label));

    slider.addEventListener('input', () => {
        const v = parseFloat(slider.value);
        config[key] = v;
        numInput.value = (unitToggle && unitToggle._isRem) ? parseFloat((v / 16).toFixed(4)) : v;
        if (opts.onUpdate) opts.onUpdate(v);
        scheduleRender(app);
    });

    attachScrub(
        numInput,
        () => (unitToggle && unitToggle._isRem) ? min / 16 : min,
        () => (unitToggle && unitToggle._isRem) ? max / 16 : max,
        () => (unitToggle && unitToggle._isRem) ? step / 16 : step,
        () => (unitToggle && unitToggle._isRem) ? config[key] / 16 : config[key],
        (newVal) => {
            const px = (unitToggle && unitToggle._isRem) ? newVal * 16 : newVal;
            config[key] = px;
            slider.value = px;
            if (opts.onUpdate) opts.onUpdate(px);
            scheduleRender(app);
        }
    );

    right.appendChild(slider);
    right.appendChild(numInput);

    if (opts.remToggle !== false) {
        unitToggle = document.createElement('span');
        unitToggle.className = 'lgv-unit-toggle';
        unitToggle.textContent = 'px';
        unitToggle._isRem = false;
        unitToggle.title = app._t('unitToggleLabel');
        unitToggle.setAttribute('role', 'button');
        unitToggle.setAttribute('aria-label', unitToggle.title);
        unitToggle.setAttribute('aria-pressed', 'false');
        unitToggle.tabIndex = 0;
        const toggleUnit = () => {
            unitToggle._isRem = !unitToggle._isRem;
            unitToggle.textContent = unitToggle._isRem ? 'rem' : 'px';
            unitToggle.classList.toggle('lgv-unit-rem', unitToggle._isRem);
            unitToggle.setAttribute('aria-pressed', unitToggle._isRem ? 'true' : 'false');
            const pxVal = config[key];
            numInput.value = unitToggle._isRem ? parseFloat((pxVal / 16).toFixed(4)) : pxVal;
            // rem values need a decimal point on mobile keyboards.
            numInput.inputMode = (unitToggle._isRem || step < 1) ? 'decimal' : 'numeric';
        };
        unitToggle.addEventListener('click', toggleUnit);
        unitToggle.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            toggleUnit();
        });
        right.appendChild(unitToggle);
    }

    row.appendChild(labelEl);
    row.appendChild(right);
    return row;
}

export function makeOpacityRow(app, config, label) {
    const row = document.createElement('div');
    row.className = 'lgv-ctrl-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'lgv-ctrl-label';
    labelEl.textContent = label;

    const right = document.createElement('div');
    right.className = 'lgv-ctrl-right';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'lgv-slider';
    slider.min = 0;
    slider.max = 100;
    slider.step = 1;
    slider.value = Math.round((config.opacity || 0) * 100);
    slider.setAttribute('aria-label', String(label));

    const pctWrap = document.createElement('div');
    pctWrap.className = 'lgv-number-pct-wrap';
    const numInput = document.createElement('input');
    numInput.type = 'text';
    numInput.className = 'lgv-number-pct';
    numInput.value = Math.round((config.opacity || 0) * 100);
    numInput.setAttribute('aria-label', String(label));
    const pctLabel = document.createElement('span');
    pctLabel.className = 'lgv-pct-label';
    pctLabel.textContent = '%';
    pctWrap.appendChild(numInput);
    pctWrap.appendChild(pctLabel);

    slider.addEventListener('input', () => {
        const v = parseInt(slider.value);
        config.opacity = v / 100;
        numInput.value = v;
        scheduleRender(app);
    });

    attachScrub(
        numInput, 0, 100, 1,
        () => Math.round((config.opacity || 0) * 100),
        (newVal) => {
            config.opacity = newVal / 100;
            slider.value = newVal;
            scheduleRender(app);
        }
    );

    right.appendChild(slider);
    right.appendChild(pctWrap);
    row.appendChild(labelEl);
    row.appendChild(right);
    return row;
}

export function makeColorRow(app, config, key, label) {
    const row = document.createElement('div');
    row.className = 'lgv-ctrl-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'lgv-ctrl-label';
    labelEl.textContent = label;

    const right = document.createElement('div');
    right.className = 'lgv-ctrl-right lgv-color-row';

    const wrap = document.createElement('div');
    wrap.className = 'lgv-color-wrap';

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = config[key];
    colorInput.setAttribute('aria-label', app._t('colorFieldLabel').replace('{label}', label));

    const preview = document.createElement('div');
    preview.className = 'lgv-color-preview';
    preview.style.background = config[key];

    wrap.appendChild(colorInput);
    wrap.appendChild(preview);

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.className = 'lgv-color-hex';
    hexInput.value = config[key].toUpperCase();
    hexInput.maxLength = 7;
    hexInput.setAttribute('aria-label', app._t('hexFieldLabel').replace('{label}', label));

    colorInput.addEventListener('input', () => {
        config[key] = colorInput.value;
        preview.style.background = colorInput.value;
        hexInput.value = colorInput.value.toUpperCase();
        scheduleRender(app);
    });

    const applyHexInput = () => {
        let v = hexInput.value.trim();
        if (!v.startsWith('#')) v = '#' + v;
        if (/^#[0-9A-Fa-f]{3}$/.test(v)) {
            v = '#' + v.slice(1).split('').map(c => c + c).join('');
        }
        if (/^#[0-9A-Fa-f]{6}$/.test(v)) {
            config[key] = v;
            colorInput.value = v;
            preview.style.background = v;
            hexInput.value = v.toUpperCase();
            app.render();
        }
    };
    hexInput.addEventListener('change', applyHexInput);
    hexInput.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        applyHexInput();
        event.preventDefault();
    });

    right.appendChild(wrap);
    right.appendChild(hexInput);
    row.appendChild(labelEl);
    row.appendChild(right);
    return row;
}

export function makeColorOpacityRow(app, config, colorKey, opacityGetter, opacitySetter, label, opts = {}) {
    const row = document.createElement('div');
    row.className = 'lgv-ctrl-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'lgv-ctrl-label';
    labelEl.textContent = label;

    const right = document.createElement('div');
    right.className = 'lgv-ctrl-right lgv-color-row';

    const wrap = document.createElement('div');
    wrap.className = 'lgv-color-wrap';
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = config[colorKey];
    colorInput.setAttribute('aria-label', app._t('colorFieldLabel').replace('{label}', label));
    const preview = document.createElement('div');
    preview.className = 'lgv-color-preview';
    preview.style.background = config[colorKey];
    wrap.appendChild(colorInput);
    wrap.appendChild(preview);

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.className = 'lgv-color-hex lgv-color-hex-inline';
    hexInput.value = config[colorKey].replace('#','').toUpperCase();
    hexInput.maxLength = 6;
    hexInput.setAttribute('aria-label', app._t('hexFieldLabel').replace('{label}', label));

    const opacityInput = document.createElement('input');
    opacityInput.type = 'text';
    opacityInput.className = 'lgv-number-pct lgv-opacity-inline';
    opacityInput.value = Math.round(opacityGetter() * 100);
    opacityInput.setAttribute('aria-label', app._t('opacityFieldLabel').replace('{label}', label));

    const pctLabel = document.createElement('span');
    pctLabel.className = 'lgv-pct-label';
    pctLabel.textContent = '%';

    colorInput.addEventListener('input', () => {
        config[colorKey] = colorInput.value;
        preview.style.background = colorInput.value;
        hexInput.value = colorInput.value.replace('#','').toUpperCase();
        if (opts.onUpdate) opts.onUpdate();
        scheduleRender(app);
    });
    
    const applyHexInput = () => {
        let v = hexInput.value.trim().replace('#','');
        if (/^[0-9A-Fa-f]{3}$/.test(v)) {
            v = v.split('').map(c => c + c).join('');
        }
        if (/^[0-9A-Fa-f]{6}$/.test(v)) {
            const hex = '#' + v;
            config[colorKey] = hex;
            colorInput.value = hex;
            preview.style.background = hex;
            hexInput.value = v.toUpperCase();
            if (opts.onUpdate) opts.onUpdate();
            app.render();
        }
    };
    hexInput.addEventListener('change', applyHexInput);
    hexInput.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        applyHexInput();
        event.preventDefault();
    });

    attachScrub(
        opacityInput, 0, 100, 1,
        () => Math.round(opacityGetter() * 100),
        (newVal) => {
            opacitySetter(newVal / 100);
            if (opts.onUpdate) opts.onUpdate();
            scheduleRender(app);
        }
    );

    right.appendChild(wrap);
    right.appendChild(hexInput);
    right.appendChild(opacityInput);
    right.appendChild(pctLabel);
    row.appendChild(labelEl);
    row.appendChild(right);
    return row;
}

export function makeSelectRow(app, config, key, label, options, onChange) {
    const row = document.createElement('div');
    row.className = 'lgv-ctrl-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'lgv-ctrl-label';
    labelEl.textContent = label;

    const right = document.createElement('div');
    right.className = 'lgv-ctrl-right';

    const select = makeSelect(options, config[key], (v) => {
        config[key] = v;
        app.render();
        if (onChange) onChange(v, select);
    }, label);

    right.appendChild(select);
    row.appendChild(labelEl);
    row.appendChild(right);
    return { row, select };
}

export function makeSep() {
    const sep = document.createElement('div');
    sep.className = 'lgv-sep';
    return sep;
}

export function makeDangerButton(onClick, options = {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = ['lgv-danger-button', options.className || ''].filter(Boolean).join(' ');
    button.textContent = options.text || '×';
    if (options.ariaLabel) button.setAttribute('aria-label', options.ariaLabel);
    if (options.title) button.title = options.title;
    if (typeof onClick === 'function') button.addEventListener('click', onClick);
    return button;
}

export function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Coalesces rapid-fire calls into one per animation frame, with a background-tab fallback.
export function rafThrottle(fn) {
    let frameId = null;
    let fallbackTimer = null;
    let lastArgs = [];
    let lastContext;

    function flush() {
        if (frameId === null && fallbackTimer === null) return;
        if (frameId !== null) cancelAnimationFrame(frameId);
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        frameId = null;
        fallbackTimer = null;
        const argsToUse = lastArgs;
        const contextToUse = lastContext;
        lastArgs = [];
        lastContext = undefined;
        fn.apply(contextToUse, argsToUse);
    }

    function throttled(...args) {
        lastArgs = args;
        lastContext = this;
        if (frameId !== null || fallbackTimer !== null) return;
        frameId = requestAnimationFrame(flush);
        fallbackTimer = setTimeout(flush, 100);
    }

    throttled.cancel = () => {
        if (frameId !== null) cancelAnimationFrame(frameId);
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        frameId = null;
        fallbackTimer = null;
        lastArgs = [];
        lastContext = undefined;
    };

    return throttled;
}

// Batches app.render() calls triggered by slider/scrub drags into one per animation frame.
function scheduleRender(app) {
    if (app._destroyed) return;
    if (!app.__lgvScheduleRender) {
        app.__lgvScheduleRender = rafThrottle(() => app.render());
    }
    app.__lgvScheduleRender();
}

export function showPrompt(app, title, fields, primaryText, onConfirm) {
    const overlay = document.createElement('div');
    overlay.className = 'lgv-prompt-overlay';

    const box = document.createElement('div');
    box.className = 'lgv-prompt-box';
    
    const titleEl = document.createElement('div');
    titleEl.className = 'lgv-prompt-title';
    titleEl.textContent = title;
    box.appendChild(titleEl);

    const inputs = {};
    fields.forEach((f, i) => {
        const fieldEl = document.createElement('div');
        fieldEl.className = 'lgv-prompt-field';
        
        const label = document.createElement('label');
        label.className = 'lgv-prompt-label';
        label.textContent = f.label;
        
        const input = document.createElement('input');
        input.type = f.type || 'text';
        input.className = 'lgv-prompt-input';
        input.value = f.value || '';
        if (f.placeholder) input.placeholder = f.placeholder;
        
        fieldEl.appendChild(label);
        fieldEl.appendChild(input);
        box.appendChild(fieldEl);
        inputs[f.id] = input;
        
        if (i === 0) {
            setTimeout(() => { input.focus(); input.select(); }, 10);
        }

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') confirmAction();
            if (e.key === 'Escape') close();
            e.stopPropagation();
        });
    });

    const actions = document.createElement('div');
    actions.className = 'lgv-prompt-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'lgv-prompt-btn';
    cancelBtn.textContent = (typeof app._t === 'function' ? app._t('vpCaptureCancel') : '') || 'Cancel';
    cancelBtn.addEventListener('click', close);

    const submitBtn = document.createElement('button');
    submitBtn.className = 'lgv-prompt-btn primary';
    submitBtn.textContent = primaryText;
    
    const confirmAction = () => {
        const result = {};
        for (const [id, input] of Object.entries(inputs)) {
            result[id] = input.value.trim();
        }
        close();
        onConfirm(result);
    };
    submitBtn.addEventListener('click', confirmAction);

    function close() {
        if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
    }

    actions.appendChild(cancelBtn);
    actions.appendChild(submitBtn);
    box.appendChild(actions);
    
    // Close on overlay click
    overlay.addEventListener('mousedown', (e) => {
        if (e.target === overlay) close();
    });

    overlay.appendChild(box);
    const host = app.container || document.body;
    host.appendChild(overlay);
}
