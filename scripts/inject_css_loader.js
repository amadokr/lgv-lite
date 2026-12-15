// Lite production builds: inject the compiled CSS with one <style> tag in <head>,
// the same result as style-loader + css-loader without their ~3 KB runtime.
// The CSS keeps external @import rules (Google Fonts) at the top, as before.
module.exports = function injectCssLoader(source) {
    const css = JSON.stringify(String(source || ''));
    return `var s=document.createElement("style");s.textContent=${css};document.head.appendChild(s);`;
};
