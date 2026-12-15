// Webpack loader: keep only the locale keys an edition actually uses.
// `import { KO_STRINGS } from '../i18n/locales/ko?lite'` returns the subset
// listed in src/lite/string-keys.json, so Lite shares the Full translations
// (single source of truth) without shipping the whole table.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KEY_FILES = {
    lite: path.resolve(__dirname, '../src/lite/string-keys.json'),
};

module.exports = function pickLocaleKeys(source) {
    const edition = String(this.resourceQuery || '').replace(/^\?/, '');
    const keyFile = KEY_FILES[edition];
    if (!keyFile) return source;
    this.addDependency(keyFile);

    const keys = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
    const names = [];
    const commonJs = String(source)
        .replace(/export\s+const\s+(\w+)\s*=/g, (_, name) => {
            names.push(name);
            return `exports.${name} =`;
        })
        .replace(/export\s+default\s+\w+\s*;?/g, '');
    if (names.length !== 1) {
        throw new Error(`pick_locale_keys: expected one exported locale table in ${this.resourcePath}`);
    }
    const sandbox = { exports: {} };
    vm.runInNewContext(commonJs, sandbox, { filename: this.resourcePath });
    const table = sandbox.exports[names[0]] || {};
    const missing = keys.filter(key => !Object.prototype.hasOwnProperty.call(table, key));
    if (missing.length) {
        throw new Error(`pick_locale_keys: ${path.basename(this.resourcePath)} is missing ${missing.join(', ')}`);
    }
    // Each locale imports the same key list, so the bundle emits the keys only once.
    const keyImport = JSON.stringify(this.utils.contextify(this.context, keyFile));
    const values = JSON.stringify(keys.map(key => table[key]));
    return `import keys from ${keyImport};
const values = ${values};
export const ${names[0]} = Object.fromEntries(keys.map((key, index) => [key, values[index]]));
export default ${names[0]};
`;
};
