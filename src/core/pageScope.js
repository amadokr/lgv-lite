// Page-scoped grids, shared by Full and Lite.
//
// A grid with `pages` only renders on pages matching one of its rules; grids
// without `pages` apply to every page. Rules:
//   '/info/'          exact path (trailing slash optional)
//   '/projects/*'     path glob, `*` matches any characters, none included, so
//                     a trailing '/*' also matches the list page '/projects/'
//   '/projects/:slug' one path segment (also '/projects/(:slug)'), so not '/projects/a/b'
//   '.page-template-info', 'body.home', '#studio'   CSS selector present on the page
export const MAX_PAGE_RULES = 16;
const MAX_RULE_LENGTH = 200;

export function normalizePageRules(value) {
    const list = Array.isArray(value) ? value : (typeof value === 'string' ? [value] : []);
    const rules = [];
    list.forEach((entry) => {
        const rule = String(entry || '').trim().slice(0, MAX_RULE_LENGTH);
        if (rule && !rules.includes(rule) && rules.length < MAX_PAGE_RULES) rules.push(rule);
    });
    return rules;
}

function trimSlash(path) {
    return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

// A whole segment written `:name` or `(:name)` matches exactly one path segment.
const SEGMENT_PARAM = /^\(?:[A-Za-z_][\w-]*\)?$/;

function matchesPath(rule, pathname) {
    const path = trimSlash(pathname || '/');
    let decoded = path;
    // location.pathname is percent-encoded; rules are usually written as read ('/정보/').
    try { decoded = decodeURI(path); } catch (_) { /* malformed escape: keep the raw path */ }
    const pattern = trimSlash(rule)
        .split('/')
        .map(segment => (SEGMENT_PARAM.test(segment)
            ? '[^/]+'
            : segment.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')))
        .join('/')
        // '/projects/*' also matches '/projects' (the trailing slash of '/projects/' is trimmed).
        .replace(/\/\.\*$/, '(?:/.*)?');
    const regex = new RegExp(`^${pattern}$`);
    return regex.test(path) || regex.test(decoded);
}

function matchesSelector(rule, doc) {
    try {
        return !!doc.querySelector(rule);
    } catch (_) {
        return false;
    }
}

export function matchesPageRule(rule, { pathname = window.location.pathname, doc = document } = {}) {
    if (!rule) return false;
    return rule.charAt(0) === '/' ? matchesPath(rule, pathname) : matchesSelector(rule, doc);
}

export function isPageScoped(grid) {
    return !!(grid && Array.isArray(grid.pages) && grid.pages.length);
}

export function gridAppliesToPage(grid, context) {
    if (!isPageScoped(grid)) return true;
    return grid.pages.some(rule => matchesPageRule(rule, context));
}
