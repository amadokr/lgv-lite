// Figma-style number field: drag the label or unit left/right to change the
// value, type a number or simple math (`20*2`, `+8` adds 8), Arrow keys step by 1
// (Shift ×10, Alt ×0.1 when the step allows), Enter commits, Escape reverts.
// Styles: .lgv-scrub* in src/lite/lite.less.

function decimalsOf(step) {
    const text = String(step);
    return text.includes('.') ? text.split('.')[1].length : 0;
}

// Accepts a number (`-8` is the value -8), `a op b` (op: + - * /), or a value
// relative to the current one: `+n`, `*n`, `/n`. Non-finite results are rejected.
export function parseScrubInput(text, current) {
    const raw = String(text || '').trim().replace(/,/g, '.').replace(/(px|%|°)$/i, '').trim();
    let result = null;
    const relative = raw.match(/^([+*/])\s*(-?\d*\.?\d+)$/);
    const binary = raw.match(/^(-?\d*\.?\d+)\s*([+\-*/])\s*(-?\d*\.?\d+)$/);
    if (/^-?\d*\.?\d+$/.test(raw)) result = Number(raw);
    else if (relative) result = applyOperator(current, relative[1], Number(relative[2]));
    else if (binary) result = applyOperator(Number(binary[1]), binary[2], Number(binary[3]));
    return Number.isFinite(result) ? result : null;
}

function applyOperator(left, operator, right) {
    if (operator === '+') return left + right;
    if (operator === '-') return left - right;
    if (operator === '*') return left * right;
    if (operator === '/') return right === 0 ? null : left / right;
    return null;
}

export function createScrubField({
    label,
    ariaLabel,
    unit = '',
    value,
    min = -Infinity,
    max = Infinity,
    step = 1,
    pixelsPerStep = 2,
    onInput,
    onCommit,
    idPrefix = 'lgv-scrub',
}) {
    let current = Number(value);
    const decimals = decimalsOf(step);
    const clamp = number => Math.min(max, Math.max(min, number));
    const round = number => Number((Math.round(number / step) * step).toFixed(decimals));
    const normalize = number => clamp(round(number));
    const format = number => String(Number(number.toFixed(decimals)));

    const root = document.createElement('div');
    root.className = 'lgv-scrub';

    const handle = document.createElement('span');
    handle.className = 'lgv-scrub-label';
    handle.textContent = label;
    handle.setAttribute('aria-hidden', 'true');
    handle.title = '';

    const input = document.createElement('input');
    input.className = 'lgv-scrub-input';
    input.type = 'text';
    input.inputMode = decimals ? 'decimal' : 'numeric';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.id = `${idPrefix}-${Math.random().toString(36).slice(2, 8)}`;
    input.setAttribute('role', 'spinbutton');
    input.setAttribute('aria-label', ariaLabel || label);
    if (Number.isFinite(min)) input.setAttribute('aria-valuemin', String(min));
    if (Number.isFinite(max)) input.setAttribute('aria-valuemax', String(max));

    const unitEl = document.createElement('span');
    unitEl.className = 'lgv-scrub-unit';
    unitEl.textContent = unit;
    unitEl.setAttribute('aria-hidden', 'true');

    root.append(handle, input);
    if (unit) root.append(unitEl);

    const show = () => {
        input.value = format(current);
        input.setAttribute('aria-valuenow', String(current));
    };
    const set = (next, commit) => {
        const normalized = normalize(next);
        const changed = normalized !== current;
        current = normalized;
        show();
        if (changed && typeof onInput === 'function') onInput(current);
        if (commit && typeof onCommit === 'function') onCommit(current);
    };
    show();

    // Drag to scrub (label and unit). Pointer capture keeps the drag alive
    // outside the field; movement is accumulated so slow drags still step.
    const startDrag = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const target = event.currentTarget;
        const startX = event.clientX;
        const startValue = current;
        let moved = false;
        root.classList.add('is-scrubbing');
        try { target.setPointerCapture(event.pointerId); } catch (_) {}
        const onMove = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            if (!moved && Math.abs(dx) < 2) return;
            moved = true;
            const factor = moveEvent.shiftKey ? 10 : (moveEvent.altKey && step < 1 ? 0.1 : 1);
            set(startValue + Math.trunc(dx / pixelsPerStep) * step * factor, false);
        };
        const onEnd = () => {
            target.removeEventListener('pointermove', onMove);
            target.removeEventListener('pointerup', onEnd);
            target.removeEventListener('pointercancel', onEnd);
            root.classList.remove('is-scrubbing');
            if (moved) {
                if (typeof onCommit === 'function') onCommit(current);
            } else {
                input.focus();
                input.select();
            }
        };
        target.addEventListener('pointermove', onMove);
        target.addEventListener('pointerup', onEnd);
        target.addEventListener('pointercancel', onEnd);
    };
    handle.addEventListener('pointerdown', startDrag);
    if (unit) unitEl.addEventListener('pointerdown', startDrag);

    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const factor = event.shiftKey ? 10 : (event.altKey && step < 1 ? 0.1 : 1);
            const typed = parseScrubInput(input.value, current);
            const base = typed === null ? current : typed;
            set(base + (event.key === 'ArrowUp' ? 1 : -1) * step * factor, true);
            input.select();
        } else if (event.key === 'Enter') {
            event.preventDefault();
            const typed = parseScrubInput(input.value, current);
            set(typed === null ? current : typed, true);
            input.select();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            show();
            input.blur();
        }
    });
    input.addEventListener('blur', () => {
        const typed = parseScrubInput(input.value, current);
        if (typed === null) {
            show();
            return;
        }
        if (normalize(typed) !== current) set(typed, true);
        else show();
    });

    return {
        root,
        input,
        getValue: () => current,
        setValue(next) {
            current = normalize(Number(next));
            show();
        },
    };
}
