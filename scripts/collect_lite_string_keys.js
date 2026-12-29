// Lists the translation keys the Lite bundle needs (Lite UI + shared modules).
// `node scripts/collect_lite_string_keys.js --write` refreshes src/lite/string-keys.json;
// test/run_lite_tests.js fails when the file is out of date.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCES = [
    'src/lite/index.js',
    'src/lite/LitePanel.js',
    'src/features/CoreMeasureTool.js',
    'src/utils/measurePanelDom.js',
    'src/core/BreakpointController.js',
    'src/features/copyContext.js',
];
const PATTERNS = [
    /\b_?t[f]?\(\s*'([A-Za-z0-9_]+)'/g,
    /_?translate\(\s*'([A-Za-z0-9_]+)'/g,
    /\b(?:labelKey|shortKey):\s*'([A-Za-z0-9_]+)'/g,
    /^\s+(?:columns|rows|line|grid|element|'safe-area'):\s*'(type[A-Za-z]+)'/gm,
];

// Ternaries inside a t() call, nested ones too: a quoted name right after `?` or `:`
// counts as a key, as in _t(copied ? 'clipboardCopied' : copied === null ? 'promptCopyEmpty' : 'clipboardCopyFailed').
// Strings are skipped while matching the call's parentheses, so a '(' or ')' inside one
// does not move the end of the call. A key missed here is silently left out of the
// bundle, so the UI would show its name. test/run_lite_tests.js checks this with fixed answers.
function ternaryKeys(source) {
    const keys = [];
    for (const call of source.matchAll(/\b_?tf?\(/g)) {
        let depth = 1;
        let previous = '';
        for (let i = call.index + call[0].length; i < source.length && depth; i += 1) {
            const char = source[i];
            if (char === "'" || char === '"' || char === '`') {
                let end = i + 1;
                while (end < source.length && source[end] !== char) end += source[end] === '\\' ? 2 : 1;
                const text = source.slice(i + 1, end);
                if (char === "'" && (previous === '?' || previous === ':') && /^[A-Za-z0-9_]+$/.test(text)) keys.push(text);
                previous = char;
                i = end;
            } else if (!/\s/.test(char)) {
                if (char === '(') depth += 1;
                if (char === ')') depth -= 1;
                previous = char;
            }
        }
    }
    return keys;
}

// Keys used only by code the Lite build drops: Measure's docked empty state
// (CoreMeasureTool DOCKING = false and its createMeasureStartCta call) and the
// default name of an added breakpoint (BreakpointController; Lite uses BreakpointCore).
const FULL_ONLY_KEYS = new Set(['measurePaneReady', 'measurePaneStartHint', 'measureTabCta', 'bpCustomName']);

function collectLiteStringKeys() {
    const keys = new Set();
    SOURCES.forEach((file) => {
        const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
        PATTERNS.forEach((pattern) => {
            for (const match of source.matchAll(pattern)) keys.add(match[1]);
        });
        ternaryKeys(source).forEach(key => keys.add(key));
    });
    return Array.from(keys).filter(key => !FULL_ONLY_KEYS.has(key)).sort();
}

module.exports = { collectLiteStringKeys, ternaryKeys, KEY_FILE: path.join(ROOT, 'src/lite/string-keys.json') };

if (require.main === module) {
    const keys = collectLiteStringKeys();
    if (process.argv.includes('--write')) {
        fs.writeFileSync(module.exports.KEY_FILE, `${JSON.stringify(keys, null, 2)}\n`);
    }
    console.log(`${keys.length} keys`);
}
