// Authored CSS values for the spacing view: getComputedStyle only reports px,
// so the stylesheet rules (and inline style) matching an element are looked up
// to show the value as written, e.g. "5%", "2rem" or "clamp(…)". Kept small for
// the Lite budget: cross-origin sheets, @import, @container, @scope,
// @starting-style and nested rules are skipped, @supports is evaluated, @layer
// order is ignored, specificity is approximated per selector of a list, and
// logical properties assume horizontal writing.

// Plain px (or 0 / keywords) adds nothing next to the measured number.
const PLAIN = /^(-?[\d.]+px|0|auto|normal|none)$/;
const count = (text, pattern) => (text.match(pattern) || []).length;

// Index of the ")" closing the "(" at `open` (the text length when unclosed).
function closing(text, open) {
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
        depth += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0;
        if (!depth) return i;
    }
    return text.length;
}

// Escaped characters (Tailwind's .md\:p-8, .p-\[0\.5rem\]) and quoted
// attribute values count as nothing; :where(…) adds no specificity.
function specificity(selector) {
    let text = selector.replace(/\\.|"(\\.|[^"\\])*"/g, 'x');
    for (let at; (at = text.indexOf(':where(')) >= 0;) text = text.slice(0, at) + text.slice(closing(text, at + 6) + 1);
    return count(text, /#/g) * 1e4 + count(text, /[.[:]/g) * 100 + count(text, /(^|[\s>+~])[a-z]/gi);
}

// Only @media (when it matches), @supports (when supported) and @layer blocks
// (which have a name) apply here; @container, @scope and @starting-style
// can't be judged cheaply and are skipped.
function collect(rules, out) {
    Array.from(rules).forEach((rule) => {
        if (rule.selectorText != null) out.push(rule);
        else if (rule.cssRules && (rule.media ? window.matchMedia(rule.media.mediaText).matches
            : rule instanceof CSSSupportsRule ? CSS.supports(rule.conditionText)
                : 'name' in rule)) collect(rule.cssRules, out);
    });
}

// The logical property for a physical one (horizontal writing; rtl swaps
// inline start/end): padding-left → padding-inline-start, width → inline-size,
// border-top-left-radius → border-start-start-radius.
function logical(cs, prop) {
    if (prop === 'width') return 'inline-size';
    if (prop === 'height') return 'block-size';
    const rtl = cs.direction === 'rtl';
    const side = { top: 'block-start', bottom: 'block-end', left: rtl ? 'inline-end' : 'inline-start', right: rtl ? 'inline-start' : 'inline-end' };
    const corner = prop.match(/^border-(top|bottom)-(left|right)-radius$/);
    if (corner) return `border-${side[corner[1]].split('-')[1]}-${side[corner[2]].split('-')[1]}-radius`;
    const pad = prop.match(/^padding-(\w+)$/);
    return pad ? `padding-${side[pad[1]]}` : '';
}

// A shorthand written with var() leaves its longhands empty in the CSSOM
// (pending substitution), so the side is read from the shorthand instead:
// [shorthand, index into its 4 box values (top right bottom left) or its
// 2 values (start end; gap: row column)].
function shorthand(prop) {
    const box = prop.match(/^padding-(top|right|bottom|left)$/);
    if (box) return ['padding', ['top', 'right', 'bottom', 'left'].indexOf(box[1]), 4];
    const pair = prop.match(/^padding-(inline|block)-(start|end)$/);
    if (pair) return [`padding-${pair[1]}`, pair[2] === 'end' ? 1 : 0, 2];
    const corner = prop.match(/^border-(top|bottom)-(left|right)-radius$/);
    if (corner) return ['border-radius', ['top-left', 'top-right', 'bottom-right', 'bottom-left'].indexOf(`${corner[1]}-${corner[2]}`), 4];
    return /^(row|column)-gap$/.test(prop) ? ['gap', prop[0] === 'c' ? 1 : 0, 2] : null;
}

// Splits at top-level characters matching `at`, outside (), [], strings and
// escapes, so calc(a + b), :is(.a, .b) and [data-x="1,2"] stay whole. With
// `slash`, a top-level "/" (border-radius vertical radii) ends the list.
function split(text, at, slash) {
    const out = [''];
    let depth = 0;
    let quote = '';
    let escape = false;
    for (const char of text) {
        if (escape || char === '\\') escape = !escape;
        else if (quote) quote = char === quote ? '' : quote;
        else if (char === '"' || char === "'") quote = char;
        else if (!depth && slash && char === '/') break;
        else if (!depth && at.test(char)) {
            out.push('');
            continue;
        } else depth += '(['.includes(char) ? 1 : ')]'.includes(char) ? -1 : 0;
        out[out.length - 1] += char;
    }
    return out.filter(Boolean);
}

// var(--name, fallback) → the element's computed --name, else its resolved
// fallback (which may hold var() or calc() itself); no fallback keeps var().
function resolve(cs, text) {
    const at = text.indexOf('var(');
    if (at < 0) return text;
    const end = closing(text, at + 3);
    const inner = text.slice(at + 4, end);
    const comma = inner.indexOf(',');
    const value = cs.getPropertyValue((comma < 0 ? inner : inner.slice(0, comma)).trim()).trim();
    return text.slice(0, at) + (value || (comma < 0 ? text.slice(at, end + 1) : resolve(cs, inner.slice(comma + 1)).trim())) + resolve(cs, text.slice(end + 1));
}

// Returns note(element, prop) → " (5%)" or '', and note.reset() for when the
// viewport (media queries) or stylesheets change.
// The bucket for a selector, from its rightmost compound (as browsers do):
// '#id', '.class', a tag, or '*' (any element) when the compound has none, is
// escaped in a way not read here, or holds :is()/:where()/:has() alternatives.
function bucket(selector) {
    const compound = split(selector, /[\s>+~]/).pop() || '';
    if (/\\[\da-f]|\||:(is|where|has|matches|any|-webkit-any)\(/i.test(compound)) return '*';
    // Arguments (:not(.a), :nth-child(… of .b)) and [attr…] only narrow the match; escapes become the character.
    const text = compound.replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/\\(.)/g, '\0$1');
    const pick = (mark) => {
        const found = text.match(new RegExp(`\\${mark}((?:\0.|[^.#:*()\\[\\]\0])+)`));
        return found ? mark + found[1].replace(/\0/g, '') : '';
    };
    return pick('#') || pick('.') || (/^[a-z][\w-]*/i.exec(text) || ['*'])[0].toLowerCase();
}

// Returns note(element, prop) → " (5%)" or '', and note.reset() for when the
// viewport (media queries) or stylesheets change.
export function authoredNotes() {
    let index = null;
    let cache = new WeakMap();

    // Each selector of each rule, filed under its bucket with its rule's order.
    function build() {
        const rules = [];
        Array.from(document.styleSheets).forEach((sheet) => {
            try {
                if (!sheet.disabled && window.matchMedia(sheet.media.mediaText || 'all').matches) collect(sheet.cssRules, rules);
            } catch (error) { /* cross-origin sheet */ }
        });
        index = new Map();
        rules.forEach((rule, order) => split(rule.selectorText, /,/).forEach((selector) => {
            const key = bucket(selector);
            if (!index.has(key)) index.set(key, []);
            index.get(key).push({ order, rule, selector, score: specificity(selector) });
        }));
    }

    function matched(element) {
        if (!index) build();
        // Keyed by class and id too: a class added later (state classes) changes the matching rules.
        const key = `${element.getAttribute('class')}#${element.id}`;
        const cached = cache.get(element);
        if (!cached || cached.key !== key) {
            const best = new Map();
            ['*', element.localName.toLowerCase(), element.id && `#${element.id}`].concat(Array.from(element.classList, name => `.${name}`))
                .forEach((name) => (index.get(name) || []).forEach((entry) => {
                    let hit = false;
                    try {
                        hit = element.matches(entry.selector);
                    } catch (error) { /* selector this browser doesn't know */ }
                    if (hit && !(best.get(entry.order)?.score >= entry.score)) best.set(entry.order, entry);
                }));
            cache.set(element, { key, list: Array.from(best.values()).sort((a, b) => a.order - b.order)
                .map(entry => ({ style: entry.rule.style, score: entry.score })) });
        }
        return cache.get(element).list;
    }

    function note(element, prop) {
        // Physical and logical forms compete in one cascade (padding-right vs
        // padding-inline-end), within a rule in declaration order. Inline beats
        // normal rules; !important (rule 2e7+, inline 3e7) beats both; on a tie
        // the later one wins.
        const cs = window.getComputedStyle(element);
        const props = [prop, logical(cs, prop)].filter(Boolean);
        let value = '';
        let score = -1;
        const consider = (style, base) => props.sort((a, b) => [].indexOf.call(style, a) - [].indexOf.call(style, b)).forEach((name) => {
            let found = style.getPropertyValue(name);
            let key = name;
            const short = !found && shorthand(name);
            if (short && style.getPropertyValue(short[0])) {
                key = short[0];
                const parts = split(resolve(cs, style.getPropertyValue(key)), /\s/, true);
                const n = parts.length || 1;
                const index = short[2] === 2 ? (n > 1 ? short[1] : 0) : [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]][Math.min(n, 4) - 1][short[1]];
                found = parts[index] || '';
            }
            const next = base + (style.getPropertyPriority(key) ? 2e7 : 0);
            if (found && next >= score) {
                value = found;
                score = next;
            }
        });
        consider(element.style, 1e7);
        matched(element).forEach(({ style, score: base }) => consider(style, base));
        value = resolve(cs, value).trim();
        if (!value || PLAIN.test(value)) return '';
        return ` (${value.length > 28 ? `${value.slice(0, 27)}…` : value})`;
    }

    note.reset = () => {
        index = null;
        cache = new WeakMap();
    };
    return note;
}
