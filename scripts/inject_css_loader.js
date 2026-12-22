// Lite production builds: inject the compiled CSS with one <style> tag in <head>,
// the same result as style-loader + css-loader without their ~3 KB runtime.
// The CSS keeps external @import rules (Google Fonts) at the top, as before.

// The CSS minifier leaves colors inside custom properties as written: drop their
// spaces and leading zeros, and use #rgb where it is the same color.
function shortenColors(css) {
    return css
        .replace(/rgba?\([^()]*\)/g, color => color.replace(/,\s+/g, ',').replace(/([(,])0\./g, '$1.'))
        .replace(/#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3(?![0-9a-z_-])/gi, '#$1$2$3');
}

module.exports = function injectCssLoader(source) {
    const css = JSON.stringify(shortenColors(String(source || '')));
    return `var s=document.createElement("style");s.textContent=${css};document.head.appendChild(s);`;
};
