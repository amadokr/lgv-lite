// Lite edition contracts (`npm test`): single small bundle, grid
// geometry, viewport-width breakpoints, panel editing, shortcuts, Measure, and
// storage shared with Full (Full's `autoBreakpoint` uses the same rule).
// Needs the dist/lite build; the Full check runs when dist/pro exists too.
// Engine: LITE_BROWSER (default chromium).
const fs = require('fs');
const http = require('http');
const path = require('path');
const playwright = require('playwright');
const { PNG } = require('pngjs');
const { collectLiteStringKeys, ternaryKeys, KEY_FILE } = require('../scripts/collect_lite_string_keys');

const ROOT = path.join(__dirname, '..');
const LITE_ENTRY = path.join(ROOT, 'dist/lite/layout-grid-viewer.lite.min.js');
const PRO_ENTRY = path.join(ROOT, 'dist/pro/layout-grid-viewer.pro.min.js');
const LITE_BUDGET_BYTES = 148 * 1024;
const BROWSER = process.env.LITE_BROWSER || 'chromium';

const DESKTOP = [
    { id: 'cols', label: '4 Columns', type: 'columns', count: 4, margin: 20, gutter: 20, color: '#E5484D', opacity: 0.12 },
];
const MOBILE = [
    { id: 'cols', label: '2 Columns', type: 'columns', count: 2, margin: 25, gutter: 25, color: '#E5484D', opacity: 0.12 },
];
const BREAKPOINTS = {
    mobile: { label: 'Mobile ≤809', width: 390, minWidth: 0, grids: MOBILE },
    desktop: { label: 'Desktop ≥810', width: 1440, minWidth: 810, grids: DESKTOP },
};

function fixture(script, options, bodyClass = '') {
    return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0}body{font:15px/1.5 sans-serif}
main{padding:0 20px}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
.card{height:120px;background:#ddd}#field{margin:20px}
</style></head><body class="${bodyClass}"><main><input id="field" aria-label="field"><div class="cards">
<div class="card" id="c1"></div><div class="card"></div><div class="card"></div><div class="card"></div>
</div><div style="height:1500px"></div></main>
<script src="${script}"></script>
<script>window.viewer = new LayoutGridViewer(document.body, ${JSON.stringify(options)});</script>
</body></html>`;
}

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

function near(actual, expected, label) {
    assert(Math.abs(actual - expected) <= 1, `${label}: expected ${expected}, got ${actual}`);
}

function serve() {
    const pages = new Map();
    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost');
        if (pages.has(url.pathname)) {
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            return response.end(pages.get(url.pathname));
        }
        const file = path.resolve(ROOT, '.' + decodeURIComponent(url.pathname));
        if (!file.startsWith(path.join(ROOT, 'dist') + path.sep) || !fs.existsSync(file)) {
            response.statusCode = 404;
            return response.end('not found');
        }
        response.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        return fs.createReadStream(file).pipe(response);
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, pages })));
}

async function columnRects(page) {
    return page.evaluate(() => {
        const grid = document.querySelector('.layout-grid-container > div > div');
        if (!grid) return [];
        return Array.from(grid.children).map((col) => {
            const rect = col.getBoundingClientRect();
            return [Math.round(rect.left), Math.round(rect.right)];
        });
    });
}

function expectedColumns(width, count, margin, gutter) {
    const columnWidth = (width - margin * 2 - gutter * (count - 1)) / count;
    return Array.from({ length: count }, (_, index) => {
        const left = margin + index * (columnWidth + gutter);
        return [Math.round(left), Math.round(left + columnWidth)];
    });
}

function assertColumns(actual, expected, label) {
    assert(actual.length === expected.length, `${label}: expected ${expected.length} columns, got ${actual.length}`);
    expected.forEach(([left, right], index) => {
        near(actual[index][0], left, `${label} column ${index + 1} left`);
        near(actual[index][1], right, `${label} column ${index + 1} right`);
    });
}

async function settle(page) {
    await page.waitForTimeout(250);
}

// Auto switching runs after a resize debounce; wait for its result instead of a
// fixed delay so slow CI machines do not fail.
async function waitForBreakpoint(page, id) {
    await page.waitForFunction(expected => window.viewer.getActiveBreakpoint()?.id === expected, id, { timeout: 5000 })
        .catch(async () => {
            throw new Error(`Expected ${id} breakpoint, got ${await page.evaluate(() => window.viewer.getActiveBreakpoint()?.id)}`);
        });
}

async function run() {
    assert(fs.existsSync(LITE_ENTRY), 'dist/lite build missing — run npm run build');
    const hasFull = fs.existsSync(PRO_ENTRY);
    if (!hasFull && process.env.LITE_REQUIRE_FULL) throw new Error('dist/pro build missing — run npm run build:pro');

    // 1. Bundle shape and translation subset.
    const liteFiles = fs.readdirSync(path.dirname(LITE_ENTRY)).filter(name => name.endsWith('.js'));
    assert(liteFiles.length === 1, `Lite must ship one script, found ${liteFiles.join(', ')}`);
    const liteSize = fs.statSync(LITE_ENTRY).size;
    assert(liteSize <= LITE_BUDGET_BYTES, `Lite bundle ${liteSize} B exceeds ${LITE_BUDGET_BYTES} B`);
    const listed = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'));
    const collected = collectLiteStringKeys();
    assert(
        JSON.stringify(listed) === JSON.stringify(collected),
        'src/lite/string-keys.json is stale — run node scripts/collect_lite_string_keys.js --write'
    );
    // The list comes from the collector, so the check above cannot catch a collector
    // mistake. Its ternary scan is checked against fixed answers instead: nested
    // branches, a parenthesized condition, parentheses inside strings, an escaped quote.
    [
        ["_t(copied ? 'a' : copied === null ? 'b' : 'c')", 'a,b,c'],
        ["t((on || hover) ? 'a' : 'b')", 'a,b'],
        ["tf('x', { s: ')', n: on ? 'a' : 'b' })", 'a,b'],
        ["tf('x', { s: '(' }) + other(on ? 'c' : 'd')", ''],
        ["t(on ? 'a' : 'b', { s: 'it\\'s (' }) + other(x ? 'c' : 'd')", 'a,b'],
    ].forEach(([code, expected]) => {
        const found = ternaryKeys(code).join();
        assert(found === expected, `Key collector: ${code} should give [${expected}], got [${found}]`);
    });
    const liteSource = fs.readFileSync(LITE_ENTRY, 'utf8');
    assert(!liteSource.includes('shortcutCommandPaletteSpoken'), 'Lite bundle must not include the full translation table');

    const { server, pages } = await serve();
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await playwright[BROWSER].launch();
    const errors = [];
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        // Keep tests offline: the shared tokens import web fonts.
        await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, route => route.abort());

        // 2. Load, auto breakpoint and geometry.
        pages.set('/lite', fixture('/dist/lite/layout-grid-viewer.lite.min.js', {
            locale: 'ko', panelExpanded: true, grids: DESKTOP, breakpoints: BREAKPOINTS,
        }));
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(`lite: ${error.message}`));
        const scriptRequests = [];
        page.on('request', (request) => {
            if (request.resourceType() === 'script') scriptRequests.push(request.url());
        });
        await page.goto(`${origin}/lite`, { waitUntil: 'load' });
        await settle(page);
        assert(scriptRequests.length === 1, `Lite should load one script, loaded ${scriptRequests.length}`);
        const info = await page.evaluate(() => ({
            plan: viewer.getBuildPlan(),
            edition: viewer.edition,
            auto: viewer.isAutoBreakpoint(),
            active: viewer.getActiveBreakpoint() && viewer.getActiveBreakpoint().id,
            layoutDebug: viewer.isFeatureEnabled('layoutDebug'),
            viewport: viewer.isFeatureEnabled('viewport'),
            measure: viewer.isFeatureEnabled('measure'),
        }));
        assert(info.plan === 'lite' && info.edition === 'lite', 'Lite should report plan/edition lite');
        assert(info.auto && info.active === 'desktop', `Expected auto desktop breakpoint, got ${JSON.stringify(info)}`);
        assert(info.measure && !info.layoutDebug && !info.viewport, 'Lite feature boundary mismatch');
        const breakpointButtons = page.locator('.lgv-lite-seg-btn');
        assert((await breakpointButtons.allTextContents()).join(',') === 'Mobile,Desktop', 'Breakpoint buttons should show just their names');
        assert((await breakpointButtons.last().getAttribute('title')).includes('810'), 'The breakpoint range should still be available on hover');
        assert(await breakpointButtons.last().evaluate(button => getComputedStyle(button).textAlign) === 'center', 'Breakpoint labels should be centered');
        assertColumns(await columnRects(page), expectedColumns(1280, 4, 20, 20), 'desktop');
        const card = await page.evaluate(() => {
            const rect = document.getElementById('c1').getBoundingClientRect();
            return [Math.round(rect.left), Math.round(rect.right)];
        });
        assertColumns([card], [expectedColumns(1280, 4, 20, 20)[0]], 'card vs first column');

        await page.setViewportSize({ width: 400, height: 800 });
        await waitForBreakpoint(page, 'mobile');
        assertColumns(await columnRects(page), expectedColumns(400, 2, 25, 25), 'mobile');
        await page.setViewportSize({ width: 1280, height: 800 });
        await waitForBreakpoint(page, 'desktop');

        // 3. Panel editing persists into shared state and the active breakpoint.
        await page.click('.lgv-lite-row[data-grid-id="cols"] .lgv-lite-row-body');
        const countField = '.lgv-lite-panel .lgv-lite-editor input[data-field="count"]';
        await page.fill(countField, '3');
        await page.press(countField, 'Enter');
        await settle(page);
        assert(await page.evaluate(sel => document.activeElement === document.querySelector(sel), countField), 'Committing a field should keep focus in it');
        assertColumns(await columnRects(page), expectedColumns(1280, 3, 20, 20), 'edited desktop');
        const stored = await page.evaluate(() => ({
            state: JSON.parse(localStorage.getItem('lgv_state')),
            breakpoints: JSON.parse(localStorage.getItem('lgv_breakpoints')),
        }));
        assert(stored.state.grids[0].count === 3, 'Edited grid should be saved to lgv_state');

        // 3b. Figma-style fields: math input, Arrow/Shift steps, label drag.
        const marginField = '.lgv-lite-panel .lgv-lite-editor input[data-field="margin"]';
        await page.fill(marginField, '20*2');
        await page.press(marginField, 'Enter');
        assert(await page.evaluate(() => viewer.grids[0].margin) === 40, 'Math input 20*2 should set margin 40');
        await page.press(marginField, 'Shift+ArrowUp');
        assert(await page.evaluate(() => viewer.grids[0].margin) === 50, 'Shift+ArrowUp should add 10');
        await page.press(marginField, 'ArrowDown');
        assert(await page.evaluate(() => viewer.grids[0].margin) === 49, 'ArrowDown should subtract 1');
        await page.press(marginField, 'Escape');
        const label = await page.locator('.lgv-lite-panel .lgv-lite-editor .lgv-scrub:has(input[data-field="gutter"]) .lgv-scrub-label').boundingBox();
        await page.mouse.move(label.x + label.width / 2, label.y + label.height / 2);
        await page.mouse.down();
        await page.mouse.move(label.x + label.width / 2 + 20, label.y + label.height / 2, { steps: 5 });
        await page.mouse.up();
        await settle(page);
        const dragged = await page.evaluate(() => ({ gutter: viewer.grids[0].gutter, saved: JSON.parse(localStorage.getItem('lgv_state')).grids[0].gutter }));
        assert(dragged.gutter === 30 && dragged.saved === 30, `Dragging the label 20px right should add 10 (got ${JSON.stringify(dragged)})`);
        await page.evaluate(() => viewer.updateGrid('cols', { margin: 20, gutter: 20 }));
        const savedDesktop = stored.breakpoints.find(bp => bp.id === 'desktop');
        assert(savedDesktop && savedDesktop.grids[0].count === 3 && savedDesktop.minWidth === 810,
            'Edit should be saved into the desktop breakpoint with its minWidth');

        // 4. Shortcuts (ignored while typing).
        await page.focus('#field');
        await page.keyboard.press('h');
        assert(await page.evaluate(() => viewer.options.show), 'Typing in a field must not toggle grids');
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('h');
        assert(await page.evaluate(() => getComputedStyle(document.querySelector('.layout-grid-container')).display === 'none'), 'H should hide grids');
        await page.keyboard.press('h');
        await page.keyboard.press('1');
        assert(await page.evaluate(() => viewer.grids[0].enabled === false), '1 should toggle the first grid');
        await page.keyboard.press('1');
        await page.keyboard.press('g');
        assert(await page.evaluate(() => document.querySelector('.lgv-lite-panel').hidden), 'G should close the panel');
        // The collapsed state outlives page navigation even though the option says expanded.
        await page.reload({ waitUntil: 'load' });
        await settle(page);
        assert(await page.evaluate(() => !viewer.options.panelExpanded && document.querySelector('.lgv-lite-panel').hidden
            && !document.querySelector('.lgv-lite-launcher').hidden), 'Collapsed panel should stay collapsed after navigation');
        await page.keyboard.press('g');
        await page.reload({ waitUntil: 'load' });
        await settle(page);
        assert(await page.evaluate(() => viewer.options.panelExpanded && !document.querySelector('.lgv-lite-panel').hidden),
            'Expanded panel should stay expanded after navigation');

        // 5. Measure.
        await page.keyboard.press('m');
        assert(await page.evaluate(() => viewer.measureTool.measureMode && !!document.querySelector('.lgv-measure-overlay')), 'M should start Measure');
        // Measure registers its click listener on the next task.
        await settle(page);
        // C before anything is selected copies nothing and says so in words, not with the string's key.
        await page.keyboard.press('c');
        await page.waitForFunction(() => viewer._t('promptCopyEmpty') !== 'promptCopyEmpty'
            && viewer._statusEl.textContent === viewer._t('promptCopyEmpty'), null, { timeout: 2000 })
            .catch(() => { throw new Error('C without a selection should announce that there is nothing to copy'); });
        const cardBox = await page.locator('#c1').boundingBox();
        const cardCenter = { x: cardBox.x + cardBox.width / 2, y: cardBox.y + cardBox.height / 2 };
        await page.mouse.click(cardCenter.x, cardCenter.y);
        await settle(page);
        assert(await page.evaluate(() => !!document.querySelector('.lgv-measure-info-panel')), 'Clicking an element should show measure info');
        const readViewportGaps = () => page.evaluate(() => {
            const card = document.getElementById('c1').getBoundingClientRect();
            const labels = [...document.querySelectorAll('.lgv-viewport-gaps span')].map(node => node.textContent);
            return { labels, expected: [card.top, window.innerHeight - card.bottom].map(gap => `${Math.round(gap)}px`) };
        });
        const checkViewportGaps = async () => {
            const { labels, expected } = await readViewportGaps();
            assert(labels.join(',') === expected.join(','), `Viewport gaps should measure both edges, got ${labels}, expected ${expected}`);
        };
        await checkViewportGaps();
        // 5a. Prompt copy: C and the info panel button copy the selected element's
        //     measurements (never its text); the footer button copies the grid spec.
        await page.evaluate(() => {
            window.__copied = [];
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => { window.__copied.push(value); } } });
            document.getElementById('c1').textContent = 'Private card text';
        });
        await page.keyboard.press('c');
        await page.waitForFunction(() => window.__copied.length === 1);
        const promptText = await page.evaluate(() => window.__copied[0]);
        const cardRect = await page.evaluate(() => document.getElementById('c1').getBoundingClientRect().toJSON());
        assert(promptText.includes('selector: div#c1') && promptText.includes('page: /lite') && promptText.includes('breakpoint: Desktop ≥810')
            && promptText.includes(`width ${Math.round(cardRect.width * 10) / 10}`) && promptText.includes('padding: 0 0 0 0') && /^font: size 15/m.test(promptText),
            `C should copy the selected element's measurements, got ${promptText}`);
        assert(!promptText.includes('Private card text'), 'Prompt copy must not include the page text');
        await page.waitForFunction(() => viewer._statusEl.textContent === viewer._t('clipboardCopied'), null, { timeout: 2000 })
            .catch(() => { throw new Error('Copying should be announced'); });
        const mipCopy = page.locator('.lgv-measure-info-panel [data-mip-copy="prompt"]');
        assert(await mipCopy.count() === 1 && await page.locator('.lgv-measure-info-panel [data-mip-copy="json"]').count() === 0,
            'Lite info panel should offer the text copy without the JSON copy');
        await mipCopy.click();
        await page.waitForFunction(() => window.__copied.length === 2);
        assert(await page.evaluate(() => window.__copied[1] === window.__copied[0]), 'The info panel button should copy the same text as C');
        await page.evaluate(() => { document.getElementById('c1').textContent = ''; });
        await page.click('.lgv-lite-panel .lgv-lite-footer [data-focus="copy-grid"]');
        await page.waitForFunction(() => window.__copied.length === 3);
        const gridSpec = await page.evaluate(() => window.__copied[2]);
        const specColumns = section => section.match(/x ([\d.\- ]+)/)[1].trim().split(' ').map(pair => pair.split('-').map(Number));
        const currentSection = gridSpec.split('\n\n').find(s => s.includes('(current'));
        const mobileSection = gridSpec.split('\n\n').find(s => s.startsWith('Mobile'));
        assert(currentSection && currentSection.startsWith('Desktop ≥810') && currentSection.includes(`count ${await page.evaluate(() => viewer.grids[0].count)}, margin 20, gutter 20`),
            `Grid spec should list the current breakpoint's grid, got ${gridSpec}`);
        assertColumns(specColumns(currentSection).map(([l, r]) => [Math.round(l), Math.round(r)]), await columnRects(page), 'grid spec vs drawn columns');
        assertColumns(specColumns(mobileSection).map(([l, r]) => [Math.round(l), Math.round(r)]), expectedColumns(390, 2, 25, 25), 'grid spec mobile at its design width');
        const displayOptions = page.locator('.lgv-lite-panel .lgv-lite-options');
        await displayOptions.locator('summary').click();
        const aboutLink = displayOptions.getByRole('link', { name: '소개 페이지 ↗' });
        assert(await aboutLink.isVisible(), 'Display options should show the project page link');
        assert(await aboutLink.evaluate(a => a.href === 'https://amadokr.github.io/lgv-lite/' && a.target === '_blank' && a.rel === 'noopener'),
            'The project page link should open the project page in a new tab with rel="noopener"');
        const gapsOption = displayOptions.getByRole('checkbox', { name: '화면 상하 여백' });
        await gapsOption.uncheck();
        await page.mouse.move(cardCenter.x, cardCenter.y);
        assert(!await page.locator('.lgv-viewport-gaps span').first().isVisible(), 'Turning off viewport gaps should hide their markers while measuring');
        assert(await page.locator('.lgv-measure-selection').isVisible(), 'The selected element should stay visible');
        const neighbor = await page.locator('.card').nth(1).boundingBox();
        await page.mouse.move(neighbor.x + neighbor.width / 2, cardCenter.y);
        await page.waitForFunction(() => document.querySelector('.lgv-measure-overlay span')?.textContent === '20px');
        assert(await page.locator('.lgv-viewport-gaps').count() === 0, 'Hovering another element should show its distance instead');
        await gapsOption.check();
        await displayOptions.locator('summary').click();
        await page.mouse.move(cardCenter.x, cardCenter.y);
        await page.locator('.lgv-viewport-gaps').waitFor({ state: 'attached' });
        await page.evaluate(() => window.scrollTo(0, 12));
        await settle(page);
        await checkViewportGaps();
        const measureViewport = page.viewportSize();
        await page.setViewportSize({ ...measureViewport, height: measureViewport.height + 50 });
        await settle(page);
        await checkViewportGaps();
        await page.setViewportSize(measureViewport);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.keyboard.press('Escape');
        assert(await page.evaluate(() => !viewer.measureTool.measureMode), 'Esc should stop Measure');
        assert(await page.locator('.lgv-viewport-gaps').count() === 0, 'Esc should remove the viewport markers');

        // 5b. Spacing view: I toggles it, hover shows sizes and gaps, click pins,
        //     ArrowUp moves to the parent, Measure and Spacing exclude each other.
        await page.keyboard.press('i');
        assert(await page.evaluate(() => viewer.isSpacingMode() && !!document.querySelector('.lgv-spacing-root')), 'I should start the spacing view');
        const firstCard = await page.evaluate(() => {
            const rect = document.querySelector('#c1').getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: Math.round(rect.width), h: Math.round(rect.height) };
        });
        await page.evaluate(() => {
            window.__presses = 0;
            ['pointerdown', 'mousedown'].forEach(type => document.querySelector('#c1').addEventListener(type, () => { window.__presses += 1; }));
        });
        await page.mouse.move(firstCard.x, firstCard.y);
        // The hovered element moves (hover transition): moving over it again redraws its box.
        await page.evaluate(() => { document.querySelector('#c1').style.transform = 'translateY(6px)'; });
        await page.mouse.move(firstCard.x + 1, firstCard.y + 1);
        await page.waitForTimeout(100);
        const movedBox = await page.evaluate(() => Math.round(document.querySelector('.lgv-spacing-root .lgv-sp-box').getBoundingClientRect().top)
            - Math.round(document.querySelector('#c1').getBoundingClientRect().top));
        await page.evaluate(() => { document.querySelector('#c1').style.transform = ''; });
        assert(movedBox === 0, `Spacing box should follow a moved hovered element, off by ${movedBox}px`);
        await page.mouse.click(firstCard.x, firstCard.y);
        assert(await page.evaluate(() => window.__presses) === 0, 'Spacing view should keep pointerdown/mousedown from the page');
        await page.keyboard.press('ArrowUp');
        const spacing = await page.evaluate(() => ({
            pinned: document.querySelector('.lgv-spacing-root').classList.contains('is-pinned'),
            labels: Array.from(document.querySelectorAll('.lgv-spacing-root span')).map(node => node.textContent),
            children: document.querySelectorAll('.lgv-spacing-root .lgv-sp-child').length,
            fieldUntouched: document.activeElement !== document.querySelector('#field'),
        }));
        assert(spacing.pinned && spacing.children === 4 && spacing.labels.filter(text => text === '20').length >= 3
            && spacing.labels.some(text => text.startsWith(`${firstCard.w} × ${firstCard.h}`)),
            `Spacing view on .cards should show 4 child sizes and 20px gaps, got ${JSON.stringify(spacing)}`);
        await page.keyboard.press('c');
        await page.waitForFunction(() => window.__copied.length === 4);
        const spacingCopy = await page.evaluate(() => window.__copied[3]);
        assert(spacingCopy.startsWith('selector: main > div.cards') && /^children: (\S+x120 ){3}\S+x120$/m.test(spacingCopy) && /^gaps: 20 20 20$/m.test(spacingCopy)
            && /^layout: display grid, flow /m.test(spacingCopy), `C in the spacing view should copy the pinned element with its children, got ${spacingCopy}`);
        // An element taller than the screen keeps its size badge inside the viewport.
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        const tallBadge = await page.evaluate(() => {
            const badges = Array.from(document.querySelectorAll('.lgv-spacing-root .lgv-sp-size'));
            const own = badges[badges.length - 1];
            const rect = own.getBoundingClientRect();
            const target = viewer.spacingInspector.target.getBoundingClientRect();
            return { text: own.textContent, bottom: Math.round(rect.bottom), viewport: innerHeight, targetBottom: Math.round(target.bottom) };
        });
        assert(tallBadge.targetBottom > tallBadge.viewport && tallBadge.bottom <= tallBadge.viewport - 3,
            `Size badge of a tall element should stay on screen, got ${JSON.stringify(tallBadge)}`);
        await page.keyboard.press('m');
        assert(await page.evaluate(() => viewer.measureTool.measureMode && !viewer.isSpacingMode() && !document.querySelector('.lgv-spacing-root')),
            'Starting Measure should stop the spacing view');
        await page.keyboard.press('i');
        assert(await page.evaluate(() => viewer.isSpacingMode() && !viewer.measureTool.measureMode), 'Starting the spacing view should stop Measure');
        await page.keyboard.press('Escape');
        assert(await page.evaluate(() => !viewer.isSpacingMode() && !document.querySelector('.lgv-spacing-root')), 'Esc should stop the spacing view');

        // 6. Reset restores the integrator's breakpoint grids.
        await page.click('.lgv-lite-panel .lgv-lite-footer .lgv-lite-link');
        await settle(page);
        assertColumns(await columnRects(page), expectedColumns(1280, 4, 20, 20), 'reset desktop');

        // 7. Full-only state survives Lite saves; Full-only grid types still render.
        const shared = await context.newPage();
        shared.on('pageerror', error => errors.push(`shared: ${error.message}`));
        pages.set('/lite-plain', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: DESKTOP }));
        await shared.goto(`${origin}/lite-plain`, { waitUntil: 'domcontentloaded' });
        await shared.evaluate(() => {
            localStorage.clear();
            localStorage.setItem('lgv_state', JSON.stringify({
                grids: [
                    { id: 'cols', type: 'columns', count: 6, margin: 10, gutter: 10, color: '#000000', opacity: 0.1 },
                    { id: 'mid', type: 'line', direction: 'vertical', position: 50, unit: '%', color: '#0000FF', opacity: 1 },
                ],
                show: true,
                panelWidth: 520,
                panelDensity: 'compact',
            }));
        });
        await shared.reload({ waitUntil: 'load' });
        await settle(shared);
        const sharedInfo = await shared.evaluate(() => ({
            auto: viewer.isAutoBreakpoint(),
            types: viewer.grids.map(grid => grid.type),
        }));
        assert(!sharedInfo.auto, 'Lite without breakpoints should not auto switch');
        assert(sharedInfo.types.join(',') === 'columns,line', 'Lite should keep grids saved by Full, including line grids');
        await shared.evaluate(() => viewer.setShowGrid(false));
        const afterSave = await shared.evaluate(() => JSON.parse(localStorage.getItem('lgv_state')));
        assert(afterSave.panelWidth === 520 && afterSave.panelDensity === 'compact' && afterSave.show === false,
            'Lite must keep Full-only state fields when saving');
        await shared.close();

        // 8. Page-scoped grids: only on matching pages, grouped in the panel,
        //    and grids added to options later join saved settings.
        const scopedGrids = [
            { id: 'cols', label: 'All pages', type: 'columns', count: 4, margin: 20, gutter: 20, color: '#E5484D', opacity: 0.12 },
            { id: 'info', label: 'Info only', type: 'columns', count: 2, margin: 110, gutter: 120, color: '#4F5BD5', opacity: 0.1, pages: ['.page-template-info'] },
            { id: 'projects', label: 'Projects only', type: 'columns', count: 6, margin: 0, gutter: 0, color: '#10B981', opacity: 0.1, pages: ['/projects/*'] },
        ];
        const scoped = await context.newPage();
        scoped.on('pageerror', error => errors.push(`scoped: ${error.message}`));
        pages.set('/info/', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { panelExpanded: true, grids: scopedGrids.slice(0, 1) }, 'page page-template-info'));
        await scoped.goto(`${origin}/info/`, { waitUntil: 'domcontentloaded' });
        await scoped.evaluate(() => localStorage.clear());
        await scoped.reload({ waitUntil: 'load' });
        await settle(scoped);
        // Settings saved before the page-only grids existed in the options.
        assert(await scoped.evaluate(() => JSON.parse(localStorage.getItem('lgv_state')).grids.length) === 1, 'Expected one saved grid before adding page grids');
        pages.set('/info/', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { panelExpanded: true, grids: scopedGrids }, 'page page-template-info'));
        await scoped.reload({ waitUntil: 'load' });
        await settle(scoped);
        const infoPage = await scoped.evaluate(() => ({
            all: viewer.grids.map(grid => grid.id),
            page: viewer.getPageGrids().map(grid => grid.id),
            items: Array.from(document.querySelectorAll('.lgv-lite-row')).map(item => item.getAttribute('data-grid-id')),
            groups: Array.from(document.querySelectorAll('.lgv-lite-group')).map(item => item.textContent),
            rendered: document.querySelectorAll('.layout-grid-container > div').length,
        }));
        assert(infoPage.all.join(',') === 'cols,info,projects', `New option grids should join saved grids, got ${infoPage.all}`);
        assert(infoPage.page.join(',') === 'cols,info', `Info page should list cols and info, got ${infoPage.page}`);
        assert(infoPage.items.join(',') === 'cols,info', 'Panel should hide grids for other pages');
        assert(infoPage.groups.length === 2, 'Panel should group every-page and this-page grids');
        assert(infoPage.rendered === 2, `Info page should render 2 grids, rendered ${infoPage.rendered}`);
        await scoped.keyboard.press('2');
        assert(await scoped.evaluate(() => viewer.grids.find(grid => grid.id === 'info').enabled === false), '2 should toggle the page grid on Info');
        await scoped.keyboard.press('2');

        pages.set('/projects/heart/', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: scopedGrids }));
        await scoped.goto(`${origin}/projects/heart/`, { waitUntil: 'load' });
        await settle(scoped);
        const projectPage = await scoped.evaluate(() => ({
            page: viewer.getPageGrids().map(grid => grid.id),
            rendered: document.querySelectorAll('.layout-grid-container > div').length,
        }));
        assert(projectPage.page.join(',') === 'cols,projects', `Projects page should list cols and projects, got ${projectPage.page}`);
        // A saved grid follows the option's page rules when the integrator adds them later.
        const rescoped = scopedGrids.map(grid => (grid.id === 'cols' ? Object.assign({}, grid, { pages: ['/projects/*'] }) : grid));
        pages.set('/info/', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { panelExpanded: true, grids: rescoped }, 'page page-template-info'));
        await scoped.goto(`${origin}/info/`, { waitUntil: 'load' });
        await settle(scoped);
        const rescopedInfo = await scoped.evaluate(() => ({
            pages: (viewer.grids.find(grid => grid.id === 'cols') || {}).pages,
            page: viewer.getPageGrids().map(grid => grid.id),
        }));
        assert(JSON.stringify(rescopedInfo.pages) === '["/projects/*"]' && rescopedInfo.page.join(',') === 'info',
            `Saved grid should take the option's new page rules, got ${JSON.stringify(rescopedInfo)}`);
        // SPA: a route change (path + DOM) is evaluated again without a resize; '/projects/*' takes the list page.
        await scoped.evaluate(() => {
            history.pushState(null, '', '/projects/');
            document.body.classList.remove('page-template-info');
        });
        await scoped.waitForTimeout(500);
        const spaRoute = await scoped.evaluate(() => ({
            page: viewer.getPageGrids().map(grid => grid.id),
            items: Array.from(document.querySelectorAll('.lgv-lite-row')).map(item => item.getAttribute('data-grid-id')),
            rendered: document.querySelectorAll('.layout-grid-container > div').length,
        }));
        assert(spaRoute.page.join(',') === 'cols,projects' && spaRoute.items.join(',') === 'cols,projects' && spaRoute.rendered === 2,
            `A SPA route change should re-evaluate page grids, got ${JSON.stringify(spaRoute)}`);

        // 9. Element grid + one-segment page rule: bands follow `.cards` children on
        //    /projects/:slug pages only, and are redrawn when the layout resizes.
        // baseWidth 200: each card is wider, so the part past 200px is a hatched overflow band.
        const elementGrids = [{ id: 'detail', label: 'Detail', type: 'element', selector: '.cards', baseWidth: 200, color: '#E5484D', opacity: 0.2, pages: ['/projects/:slug'] }];
        const bandsVsCards = () => {
            const box = node => node.getBoundingClientRect();
            const overflow = Array.from(document.querySelectorAll('[data-grid-type="element"] [data-element-overflow]'));
            return {
                // base band + its overflow band, joined back into one column
                bands: Array.from(document.querySelectorAll('[data-grid-type="element"] [data-element-column]')).map((band, index) => {
                    const extra = overflow[index];
                    const right = extra ? box(extra).right : box(band).right;
                    return [Math.round(box(band).left), Math.round(right - box(band).left)];
                }),
                base: Array.from(document.querySelectorAll('[data-grid-type="element"] [data-element-column]')).map(band => Math.round(box(band).width)),
                overflow: overflow.map(extra => Math.round(box(extra).width)),
                cards: Array.from(document.querySelectorAll('.cards > *')).map(card => [Math.round(box(card).left), Math.round(box(card).width)]),
            };
        };
        pages.set('/projects/slug-a/', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: elementGrids }));
        // Saved first without baseWidth: the option's baseWidth must still apply later.
        const elementGridsBefore = elementGrids.map(grid => Object.assign({}, grid, { baseWidth: undefined, label: 'Old detail label' }));
        pages.set('/projects/category/a/', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: elementGridsBefore }));
        await scoped.goto(`${origin}/projects/category/a/`, { waitUntil: 'load' });
        await scoped.evaluate(() => localStorage.clear());
        await scoped.reload({ waitUntil: 'load' });
        await settle(scoped);
        assert(await scoped.evaluate(() => viewer.getPageGrids().length === 0 && !document.querySelector('[data-grid-type="element"]')),
            '/projects/:slug must not match a two-segment path');
        await scoped.goto(`${origin}/projects/slug-a/`, { waitUntil: 'load' });
        await settle(scoped);
        const elementWide = await scoped.evaluate(bandsVsCards);
        assert(elementWide.bands.length === 4 && JSON.stringify(elementWide.bands) === JSON.stringify(elementWide.cards),
            `Element bands should cover each child, got ${JSON.stringify(elementWide)}`);
        // Content replaced later (SPA): bands follow the new target without a resize.
        await scoped.evaluate(() => {
            const cards = document.querySelector('.cards');
            window.__cards = cards;
            cards.remove();
        });
        await scoped.waitForTimeout(500);
        assert(await scoped.evaluate(() => document.querySelectorAll('[data-element-column]').length) === 0, 'Bands should go when the target is removed');
        await scoped.evaluate(() => document.querySelector('main').appendChild(window.__cards));
        await scoped.waitForTimeout(500);
        const elementLater = await scoped.evaluate(bandsVsCards);
        assert(elementLater.bands.length === 4 && JSON.stringify(elementLater.bands) === JSON.stringify(elementLater.cards),
            `Bands should follow a target added later, got ${JSON.stringify(elementLater)}`);
        assert(await scoped.evaluate(() => viewer.grids.find(grid => grid.id === 'detail').label === 'Detail'),
            'A saved grid should take the option label (Lite cannot rename)');
        assert(elementWide.base.every(width => width === 200) && elementWide.overflow.length === 4
            && elementWide.overflow.every((width, index) => width === elementWide.cards[index][1] - 200),
            `Width past baseWidth should be a separate overflow band, got ${JSON.stringify(elementWide)}`);
        await scoped.setViewportSize({ width: 1000, height: 800 });
        await scoped.waitForTimeout(400);
        const elementNarrow = await scoped.evaluate(bandsVsCards);
        assert(JSON.stringify(elementNarrow.bands) === JSON.stringify(elementNarrow.cards) && elementNarrow.cards[0][1] !== elementWide.cards[0][1],
            `Element bands should follow a resized layout, got ${JSON.stringify(elementNarrow)}`);
        await scoped.setViewportSize({ width: 1280, height: 800 });

        // Position badges are opt-in and use the current line position, including saved grids.
        const guideContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await guideContext.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, route => route.abort());
        const guidePage = await guideContext.newPage();
        const guidePath = '/dist/lite/layout-grid-viewer.lite.min.js';
        const guide = { id: 'detail-start', type: 'line', direction: 'horizontal', position: 131, unit: 'px', anchor: 'top' };
        pages.set('/guides-before', fixture(guidePath, { grids: [guide] }));
        pages.set('/guides', fixture(guidePath, { locale: 'en', panelExpanded: true, grids: [
            { ...guide, positionLabel: true },
            { ...guide, id: 'header', position: 112 },
            { ...guide, id: 'note', position: 240, positionLabel: '<b>Gallery</b>' },
            { id: 'vertical', type: 'line', anchor: 'right', position: 25, unit: '%', positionLabel: true },
        ] }));
        await guidePage.goto(`${origin}/guides-before`);
        await guidePage.evaluate(() => viewer.updateGrid('detail-start', { color: '#4F5BD5' }));
        await guidePage.goto(`${origin}/guides`);
        const positionBadge = guidePage.locator('[data-lgv-line-label="detail-start"]');
        assert(await positionBadge.textContent() === 'Y : 131px', 'The configured label should appear on a previously saved line');
        const badgeBottom = await positionBadge.evaluate(node => node.getBoundingClientRect().bottom);
        assert(badgeBottom < 131, 'The horizontal label should sit above its guide');
        // Check the painted pixels: hit testing differs by browser (Firefox skips elements whose
        // ancestors have pointer-events: none), and the label is meant to let clicks through.
        await guidePage.evaluate(() => {
            const overlay = document.createElement('div');
            overlay.id = 'lgv-test-overlay';
            overlay.style.cssText = 'position:fixed;inset:0;z-index:100002;background:#ff0000';
            document.body.appendChild(overlay);
        });
        const labelShot = PNG.sync.read(await positionBadge.screenshot());
        await guidePage.evaluate(() => document.getElementById('lgv-test-overlay').remove());
        let redPixels = 0;
        for (let i = 0; i < labelShot.data.length; i += 4) {
            if (labelShot.data[i] > 200 && labelShot.data[i + 1] < 60 && labelShot.data[i + 2] < 60) redPixels += 1;
        }
        const labelInFront = redPixels / (labelShot.width * labelShot.height) < 0.1;
        assert(labelInFront, 'The position label should paint above the measuring overlays');
        await guidePage.keyboard.press('h');
        assert(!await positionBadge.isVisible(), 'H should also hide the label layer');
        await guidePage.keyboard.press('h');
        assert(await positionBadge.isVisible(), 'H should restore the label layer');
        assert(await guidePage.locator('[data-lgv-line-label="header"]').count() === 0, 'A plain guide should stay unlabeled');
        const noteBadge = guidePage.locator('[data-lgv-line-label="note"]');
        assert(await noteBadge.textContent() === '<b>Gallery</b>' && await noteBadge.locator('b').count() === 0, 'Custom guide text should remain plain text');
        assert(await guidePage.locator('[data-lgv-line-label="vertical"]').textContent() === 'X : 75%', 'Right-anchored labels should report the viewport X coordinate');
        const guideOptions = guidePage.locator('.lgv-lite-panel .lgv-lite-options');
        const guideLabels = guideOptions.getByRole('checkbox', { name: 'Guide labels' });
        const guideGaps = guideOptions.getByRole('checkbox', { name: 'Viewport top and bottom gaps' });
        await guideOptions.locator('summary').click();
        await guideLabels.uncheck();
        await guideGaps.uncheck();
        assert(!await positionBadge.isVisible() && !await noteBadge.isVisible(), 'The guide option should hide both coordinate and custom labels');
        assert(await guidePage.evaluate(() => viewer.options.show && viewer.getGrids().find(grid => grid.id === 'detail-start').enabled), 'Label visibility should keep the guide enabled');
        await guidePage.reload();
        await guideOptions.locator('summary').click();
        assert(!await guideLabels.isChecked() && !await guideGaps.isChecked() && !await positionBadge.isVisible(), 'Both display preferences should survive reload');
        await guidePage.locator('.lgv-lite-panel .lgv-lite-footer .lgv-lite-link').click();
        assert(await guideLabels.isChecked() && await guideGaps.isChecked() && await positionBadge.isVisible(), 'Reset should restore both display defaults');
        await guidePage.evaluate(() => viewer.updateGrid('detail-start', { position: 156 }, { save: false }));
        assert(await positionBadge.textContent() === 'Y : 156px', 'The text should follow a guide after updateGrid');
        await guidePage.evaluate(() => viewer.updateGrid('detail-start', { opacity: 0 }, { save: false }));
        assert(await positionBadge.count() === 0, 'A transparent guide should hide its label');
        await guidePage.evaluate(() => viewer.destroy());
        assert(await guidePage.locator('[data-lgv-line-label]').count() === 0, 'Destroying the viewer should also remove labels');

        // Rows (count: 'auto') with a labelled guide: the label layer takes the page height, and
        // must not count toward the next measurement (the overlay would grow on every render).
        pages.set('/guides-rows', fixture(guidePath, {
            locale: 'en',
            grids: [{ id: 'rows', type: 'rows', count: 'auto', height: 24, gutter: 8, offset: 0, color: '#3154EF', opacity: 0.1 }, { ...guide, positionLabel: true }],
        }));
        await guidePage.goto(`${origin}/guides-rows`);
        await guidePage.evaluate(() => localStorage.clear());
        await guidePage.reload();
        await settle(guidePage);
        const rowHeights = await guidePage.evaluate(() => {
            const heights = [];
            for (let i = 0; i < 4; i += 1) {
                viewer.render();
                heights.push(document.body.scrollHeight);
            }
            return heights;
        });
        assert(new Set(rowHeights).size === 1, `Re-rendering Rows with a guide label should keep the page height, got ${rowHeights}`);

        pages.set('/guides-hidden', fixture(guidePath, {
            locale: 'en', panelExpanded: true, showGuideLabels: false,
            grids: [{ ...guide, positionLabel: true }],
        }));
        await guidePage.goto(`${origin}/guides-hidden`);
        await guideOptions.locator('summary').click();
        assert(!await guideLabels.isChecked() && !await positionBadge.isVisible(), 'A site can start with labels hidden and the control available');
        await guideLabels.check();
        await guidePage.reload();
        await guideOptions.locator('summary').click();
        assert(await guideLabels.isChecked() && await positionBadge.isVisible(), 'Turning on labels should persist over the site default');
        await guidePage.locator('.lgv-lite-panel .lgv-lite-footer .lgv-lite-link').click();
        assert(!await guideLabels.isChecked() && !await positionBadge.isVisible(), 'Reset should restore the site default');
        await guideContext.close();

        // 10. blendMode: a blended grid renders in its own body-level layer (the grid
        //     container is a stacking context) and hides/shows with H like the rest.
        const blendGrids = [
            { id: 'cols', label: 'Cols', type: 'columns', count: 4, margin: 20, gutter: 20, color: '#E5484D', opacity: 0.12 },
            { id: 'edge', label: 'Edge', type: 'safe-area', top: 20, right: 20, bottom: 0, left: 20, color: '#3EE6C1', opacity: 0, lineOpacity: 0.85, blendMode: 'difference' },
        ];
        pages.set('/blend', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: blendGrids }));
        await scoped.goto(`${origin}/blend`, { waitUntil: 'load' });
        await scoped.evaluate(() => localStorage.clear());
        await scoped.reload({ waitUntil: 'load' });
        await settle(scoped);
        const blend = await scoped.evaluate(() => {
            const layer = document.querySelector('[data-lgv-blend="difference"]');
            return {
                layer: !!layer && layer.parentElement === document.body && getComputedStyle(layer).mixBlendMode === 'difference',
                edgeInLayer: !!(layer && layer.querySelector('[data-safe-boundary]')),
                colsInMain: !!document.querySelector('.layout-grid-container:not(.layout-grid-blend) .layout-grid'),
            };
        });
        assert(blend.layer && blend.edgeInLayer, `Blended grid should render in a difference layer, got ${JSON.stringify(blend)}`);
        await scoped.keyboard.press('h');
        assert(await scoped.evaluate(() => getComputedStyle(document.querySelector('[data-lgv-blend]')).display === 'none'), 'H should hide blend layers too');
        await scoped.keyboard.press('h');

        // 11. Dock without enough width: chips drop their names first, then the
        //     strip drags (grab cursor) without toggling the chip under the pointer.
        const manyGrids = Array.from({ length: 14 }, (_, index) => ({
            id: `g${index}`, label: `A rather long grid name ${index}`, type: 'columns', count: 2, margin: 20, gutter: 20, color: '#4F5BD5', opacity: 0.02,
        }));
        pages.set('/dock-fit', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { view: 'dock', panelExpanded: true, grids: manyGrids.slice(0, 5) }));
        await scoped.setViewportSize({ width: 900, height: 800 });
        await scoped.goto(`${origin}/dock-fit`, { waitUntil: 'load' });
        await scoped.evaluate(() => localStorage.clear());
        await scoped.reload({ waitUntil: 'load' });
        await settle(scoped);
        const compact = await scoped.evaluate(() => {
            const dock = document.querySelector('.lgv-lite-dock');
            const strip = dock.querySelector('.lgv-lite-chips');
            return { compact: dock.classList.contains('is-compact'), draggable: strip.classList.contains('is-draggable'), names: getComputedStyle(dock.querySelector('.lgv-lite-chip-name')).display };
        });
        assert(compact.compact && !compact.draggable && compact.names === 'none', `Crowded dock should hide chip names first, got ${JSON.stringify(compact)}`);
        pages.set('/dock-fit', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { view: 'dock', panelExpanded: true, grids: manyGrids }));
        await scoped.setViewportSize({ width: 700, height: 800 });
        await scoped.evaluate(() => localStorage.clear());
        await scoped.reload({ waitUntil: 'load' });
        await settle(scoped);
        const strip = await scoped.evaluate(() => {
            const node = document.querySelector('.lgv-lite-chips');
            const rect = node.getBoundingClientRect();
            return { draggable: node.classList.contains('is-draggable'), cursor: getComputedStyle(node.querySelector('.lgv-lite-chip')).cursor, x: rect.left + rect.width - 30, y: rect.top + rect.height / 2 };
        });
        assert(strip.draggable && strip.cursor === 'grab', `Overflowing chips should drag with a grab cursor, got ${JSON.stringify(strip)}`);
        const enabledBefore = await scoped.evaluate(() => viewer.grids.map(grid => grid.enabled).join());
        await scoped.mouse.move(strip.x, strip.y);
        await scoped.mouse.down();
        await scoped.mouse.move(strip.x - 120, strip.y, { steps: 6 });
        await scoped.mouse.up();
        const chipDrag = await scoped.evaluate(() => ({ left: document.querySelector('.lgv-lite-chips').scrollLeft, enabled: viewer.grids.map(grid => grid.enabled).join() }));
        assert(chipDrag.left > 60 && chipDrag.enabled === enabledBefore, `Dragging should scroll the chips without toggling one, got ${JSON.stringify(chipDrag)}`);
        await scoped.setViewportSize({ width: 1280, height: 800 });
        assert(projectPage.rendered === 2, 'Projects page should not render the Info grid');
        await scoped.close();

        // 9. View modes: dock view, LITE label, chips, edit sheet, remembered choice,
        //    and the `view` option for the first visit.
        const dockPage = await context.newPage();
        dockPage.on('pageerror', error => errors.push(`dock: ${error.message}`));
        pages.set('/dock', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { panelExpanded: true, view: 'dock', grids: DESKTOP, breakpoints: BREAKPOINTS }));
        await dockPage.goto(`${origin}/dock`, { waitUntil: 'domcontentloaded' });
        await dockPage.evaluate(() => localStorage.clear());
        await dockPage.reload({ waitUntil: 'load' });
        await settle(dockPage);
        const dockInfo = await dockPage.evaluate(() => ({
            view: viewer.getView(),
            dockVisible: !document.querySelector('.lgv-lite-dock').hidden,
            panelVisible: !document.querySelector('.lgv-lite-panel').hidden,
            badge: document.querySelector('.lgv-lite-dock .lgv-lite-brand .lgv-lite-badge') && document.querySelector('.lgv-lite-dock .lgv-lite-brand').textContent,
            chips: document.querySelectorAll('.lgv-lite-dock .lgv-lite-chip').length,
        }));
        assert(dockInfo.view === 'dock' && dockInfo.dockVisible && !dockInfo.panelVisible, `view: 'dock' should open the dock first, got ${JSON.stringify(dockInfo)}`);
        assert(dockInfo.badge === 'LGVLite', `Dock should show LGV with the LITE badge, got ${dockInfo.badge}`);
        assert(dockInfo.chips === 1, 'Dock should show one chip per page grid');
        // The locale follows the browser here (WebKit may run in Korean), so compare with the strings.
        assert(await dockPage.evaluate(() => {
            const label = document.querySelector('.lgv-lite-dock-bp').getAttribute('aria-label');
            return label.startsWith(`${viewer._t('liteBreakpoints')}: Desktop`) && label.includes(`(${viewer._t('liteAutoBreakpoint')}).`)
                && label.endsWith(viewer._t('liteBreakpointCycle'));
        }),
            'The dock breakpoint button should name its state and what a press does');
        await dockPage.click('.lgv-lite-dock .lgv-lite-chip');
        assert(await dockPage.evaluate(() => viewer.grids[0].enabled === false), 'Clicking a chip should toggle its grid');
        await dockPage.click('.lgv-lite-dock .lgv-lite-chip');
        await dockPage.click('.lgv-lite-dock [aria-expanded]');
        assert(await dockPage.evaluate(() => !document.querySelector('.lgv-lite-sheet').hidden && document.querySelectorAll('.lgv-lite-sheet .lgv-lite-tab').length === 1), 'Edit button should open the sheet with a tab per grid');
        assert(await dockPage.evaluate(() => document.querySelectorAll('.lgv-lite-dock .lgv-lite-chip').length === 0 && document.querySelector('.lgv-lite-dock .lgv-lite-mono.is-accent')),
            'While the sheet is open the dock should shrink to its editing state');
        const sheetA11y = await dockPage.evaluate(() => {
            const tab = document.querySelector('.lgv-lite-sheet [role="tab"]');
            const tabpanel = document.getElementById(tab.getAttribute('aria-controls'));
            return !!tabpanel && tabpanel.getAttribute('role') === 'tabpanel' && tabpanel.getAttribute('aria-labelledby') === tab.id
                && tab.getAttribute('tabindex') === '0';
        });
        assert(sheetA11y, 'Sheet tabs should control a labelled tabpanel with a roving tabindex');
        await dockPage.click('.lgv-lite-sheet .lgv-lite-options summary');
        assert(await dockPage.locator('.lgv-lite-sheet .lgv-lite-options a[href="https://amadokr.github.io/lgv-lite/"]').isVisible(),
            'The dock edit sheet should show the project page link in its display options');
        await dockPage.click('.lgv-lite-sheet .lgv-lite-options summary');
        await dockPage.evaluate(() => {
            window.__copied = [];
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => { window.__copied.push(value); } } });
        });
        await dockPage.focus('.lgv-lite-sheet [data-focus="copy-grid"]');
        await dockPage.keyboard.press('Enter');
        await dockPage.waitForFunction(() => window.__copied.length === 1 && window.__copied[0].startsWith('Layout grid, /dock'));
        // A colour typed in the sheet shows on its tab right away (no rebuild).
        await dockPage.fill('.lgv-lite-sheet .lgv-lite-hex', '00AA55');
        await dockPage.press('.lgv-lite-sheet .lgv-lite-hex', 'Enter');
        assert(await dockPage.evaluate(() => document.querySelector('.lgv-lite-sheet .lgv-lite-tab').style.getPropertyValue('--lgv-lite-swatch').toUpperCase() === '#00AA55'),
            'A colour change should update the tab swatch');
        const sheetField = '.lgv-lite-sheet input[data-field="count"]';
        await dockPage.fill(sheetField, '6');
        await dockPage.press(sheetField, 'Enter');
        assert(await dockPage.evaluate(() => viewer.grids[0].count) === 6, 'Sheet fields should edit the grid');
        await dockPage.click('.lgv-lite-dock [aria-expanded]');
        // Phone width: secondary actions move into the More menu.
        await dockPage.setViewportSize({ width: 400, height: 800 });
        await dockPage.waitForTimeout(400);
        await dockPage.click('.lgv-lite-dock .lgv-lite-dock-more');
        const moreInfo = await dockPage.evaluate(() => {
            const menu = document.querySelector('.lgv-lite-more-menu');
            const dockRect = document.querySelector('.lgv-lite-dock').getBoundingClientRect();
            return {
                open: !menu.hidden,
                items: menu.querySelectorAll('.lgv-lite-menu-item').length,
                above: menu.getBoundingClientRect().bottom <= dockRect.top,
                oneRow: dockRect.height < 60,
            };
        });
        assert(moreInfo.open && moreInfo.items === 4 && moreInfo.above && moreInfo.oneRow, `Phone dock should be one row with a More menu above it, got ${JSON.stringify(moreInfo)}`);
        // Menu keys: arrows and End move between items; the visibility item is a checkable item.
        await dockPage.keyboard.press('ArrowDown');
        await dockPage.keyboard.press('End');
        await dockPage.keyboard.press('ArrowDown');
        const menuKeys = await dockPage.evaluate(() => {
            const items = Array.from(document.querySelectorAll('.lgv-lite-more-menu .lgv-lite-menu-item'));
            const checkable = items.filter(item => item.getAttribute('role') === 'menuitemcheckbox');
            return { index: items.indexOf(document.activeElement), checkable: checkable.length, checked: checkable[0] && checkable[0].getAttribute('aria-checked') };
        });
        assert(menuKeys.index === 0 && menuKeys.checkable === 1 && menuKeys.checked === 'true', `More menu keys/roles, got ${JSON.stringify(menuKeys)}`);
        await dockPage.keyboard.press('Escape');
        assert(await dockPage.evaluate(() => document.querySelector('.lgv-lite-more-menu').hidden), 'Esc should close the More menu');
        await dockPage.click('.lgv-lite-dock .lgv-lite-dock-more');
        await dockPage.mouse.click(200, 200);
        assert(await dockPage.evaluate(() => document.querySelector('.lgv-lite-more-menu').hidden), 'A click outside should close the More menu');
        await dockPage.setViewportSize({ width: 1280, height: 800 });
        await dockPage.waitForTimeout(400);
        // Collapsed dock: the same launcher as the panel view, centred at the bottom.
        await dockPage.evaluate(() => viewer.togglePanel(false));
        const dockLauncher = await dockPage.evaluate(() => {
            const launcher = document.querySelector('.lgv-lite-launcher');
            const rect = launcher.getBoundingClientRect();
            return { text: launcher.textContent, height: Math.round(rect.height), centre: Math.round(rect.left + rect.width / 2), bottom: Math.round(innerHeight - rect.bottom) };
        });
        assert(dockLauncher.text.includes('Desktop') && /\d+\/\d+/.test(dockLauncher.text) && dockLauncher.height === 36
            && Math.abs(dockLauncher.centre - 640) <= 1 && dockLauncher.bottom === 16,
            `Collapsed dock launcher should match the panel launcher, centred, got ${JSON.stringify(dockLauncher)}`);
        await dockPage.evaluate(() => viewer.togglePanel(true));
        // Switching views is remembered over the option.
        await dockPage.evaluate(() => viewer.setView('panel'));
        await dockPage.reload({ waitUntil: 'load' });
        await settle(dockPage);
        assert(await dockPage.evaluate(() => viewer.getView() === 'panel' && !document.querySelector('.lgv-lite-panel').hidden), 'A view picked in the UI should survive reloads');
        // Picking a breakpoint pins it; AUTO resumes width matching.
        await dockPage.click('.lgv-lite-panel .lgv-lite-seg-btn:not(.is-on)');
        const pinned = await dockPage.evaluate(() => ({ active: viewer.getActiveBreakpoint().id, auto: viewer.isAutoBreakpoint() }));
        assert(pinned.active === 'mobile' && !pinned.auto, `Picking Mobile should pin it, got ${JSON.stringify(pinned)}`);
        await dockPage.click('.lgv-lite-panel .lgv-lite-auto');
        const resumed = await dockPage.evaluate(() => ({ active: viewer.getActiveBreakpoint().id, auto: viewer.isAutoBreakpoint() }));
        assert(resumed.active === 'desktop' && resumed.auto, `AUTO should return to desktop at 1280px, got ${JSON.stringify(resumed)}`);
        await dockPage.close();

        // 12. Keyboard and input fixes: focus survives re-renders, HEX Esc keeps the
        //     committed colour, P pins, Korean-layout keys, arrows typed in a field
        //     while the spacing view is pinned, spacing closes the dock sheet, and an
        //     option activeBreakpointId starts on that breakpoint's grids.
        const keys = await context.newPage();
        keys.on('pageerror', error => errors.push(`keys: ${error.message}`));
        pages.set('/keys', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { locale: 'en', panelExpanded: true, view: 'panel', grids: DESKTOP, breakpoints: BREAKPOINTS }));
        await keys.goto(`${origin}/keys`, { waitUntil: 'domcontentloaded' });
        await keys.evaluate(() => localStorage.clear());
        await keys.reload({ waitUntil: 'load' });
        await settle(keys);
        const focusedLabel = () => keys.evaluate(() => {
            const node = document.activeElement;
            return node && node.closest('.lgv-panel, .lgv-lite-launcher') ? (node.getAttribute('aria-label') || node.title) : `outside:${node && node.tagName}`;
        });
        await keys.focus('.lgv-lite-panel .lgv-lite-check');
        const checkLabel = await focusedLabel();
        await keys.keyboard.press('Space');
        assert(await keys.evaluate(() => viewer.grids[0].enabled === false) && await focusedLabel() === checkLabel,
            `Toggling a grid by keyboard should keep focus on its check, got ${await focusedLabel()}`);
        await keys.keyboard.press('Space');
        await keys.focus('.lgv-lite-panel .lgv-lite-seg-btn:not(.is-on)');
        const segLabel = await focusedLabel();
        await keys.keyboard.press('Enter');
        assert(await keys.evaluate(() => viewer.getActiveBreakpoint().id === 'mobile') && await focusedLabel() === segLabel,
            `Picking a breakpoint by keyboard should keep focus on it, got ${await focusedLabel()}`);
        await keys.focus('.lgv-lite-panel .lgv-lite-auto');
        await keys.keyboard.press('Enter');
        await keys.evaluate(() => viewer.togglePanel(false));
        await keys.focus('.lgv-lite-launcher-open');
        await keys.keyboard.press('Enter');
        assert(await keys.evaluate(() => !document.querySelector('.lgv-lite-panel').hidden && document.querySelector('.lgv-lite-panel').contains(document.activeElement)),
            'Opening the panel from the launcher should move focus into the panel');
        // HEX: Esc after a committed colour keeps that colour.
        await keys.click('.lgv-lite-row[data-grid-id="cols"] .lgv-lite-row-body');
        const hexField = '.lgv-lite-panel .lgv-lite-hex';
        await keys.fill(hexField, '00FF00');
        await keys.press(hexField, 'Enter');
        await keys.fill(hexField, 'ABCDEF');
        await keys.press(hexField, 'Escape');
        const hexState = await keys.evaluate(sel => ({ color: viewer.grids[0].color, saved: JSON.parse(localStorage.getItem('lgv_state')).grids[0].color, field: document.querySelector(sel).value }), hexField);
        assert(hexState.color === '#00FF00' && hexState.saved === '#00FF00' && hexState.field === '00FF00',
            `HEX Esc should keep the committed colour, got ${JSON.stringify(hexState)}`);
        // Spacing view pinned: arrows typed in a number field edit the field.
        await keys.evaluate(() => document.activeElement.blur());
        await keys.keyboard.press('i');
        const keysCard = await keys.evaluate(() => {
            const rect = document.querySelector('#c1').getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        });
        await keys.mouse.move(keysCard.x, keysCard.y);
        await keys.mouse.click(keysCard.x, keysCard.y);
        const marginBefore = await keys.evaluate(() => viewer.grids[0].margin);
        await keys.focus('.lgv-lite-panel input[data-field="margin"]');
        await keys.keyboard.press('ArrowUp');
        const arrow = await keys.evaluate(() => ({ margin: viewer.grids[0].margin, target: viewer.spacingInspector.target && viewer.spacingInspector.target.id }));
        assert(arrow.margin === marginBefore + 1 && arrow.target === 'c1', `ArrowUp in a field should step it, not move the spacing target, got ${JSON.stringify(arrow)}`);
        await keys.evaluate(() => document.activeElement.blur());
        await keys.keyboard.press('Escape');
        // P pins a measurement; Korean 2-set keys work like their letters.
        await keys.keyboard.press('m');
        await settle(keys);
        await keys.mouse.move(keysCard.x, keysCard.y);
        await keys.keyboard.press('p');
        assert(await keys.evaluate(() => document.querySelectorAll('.lgv-measure-pin').length === 1), 'P should pin the current measurement');
        await keys.keyboard.press('Escape');
        await keys.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㅗ', bubbles: true, cancelable: true })));
        assert(await keys.evaluate(() => viewer.options.show === false), 'ㅗ (H on a Korean layout) should hide the grids');
        await keys.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㅗ', bubbles: true, cancelable: true })));
        // Dock: the spacing view closes the edit sheet.
        await keys.evaluate(() => viewer.setView('dock'));
        await keys.click('.lgv-lite-dock [aria-expanded]');
        await keys.evaluate(() => viewer.toggleSpacingMode(true));
        assert(await keys.evaluate(() => document.querySelector('.lgv-lite-sheet').hidden), 'The spacing view should close the dock edit sheet');
        await keys.evaluate(() => viewer.toggleSpacingMode(false));
        // Option activeBreakpointId other than the saved one: start on its grids.
        pages.set('/keys-active', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { panelExpanded: false, grids: DESKTOP, breakpoints: BREAKPOINTS, activeBreakpointId: 'desktop' }));
        await keys.evaluate(() => {
            const state = JSON.parse(localStorage.getItem('lgv_state'));
            state.activeBreakpointId = 'mobile';
            state.grids = [{ id: 'cols', type: 'columns', count: 2, margin: 25, gutter: 25 }];
            localStorage.setItem('lgv_state', JSON.stringify(state));
        });
        await keys.goto(`${origin}/keys-active`, { waitUntil: 'load' });
        await settle(keys);
        const startActive = await keys.evaluate(() => ({ active: viewer.getActiveBreakpoint().id, count: viewer.grids[0].count }));
        assert(startActive.active === 'desktop' && startActive.count !== 2, `activeBreakpointId option should start on desktop grids, got ${JSON.stringify(startActive)}`);
        await keys.close();

        // 13. A second viewer on the same page replaces the first (a script that runs
        //     again after a hot reload or an SPA navigation), and a held key toggles once.
        const twice = await context.newPage();
        twice.on('pageerror', error => errors.push(`twice: ${error.message}`));
        pages.set('/twice', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { locale: 'en', panelExpanded: true, view: 'panel', grids: DESKTOP }));
        await twice.goto(`${origin}/twice`, { waitUntil: 'domcontentloaded' });
        await twice.evaluate(() => localStorage.clear());
        await twice.reload({ waitUntil: 'load' });
        await settle(twice);
        await twice.evaluate((grids) => {
            window.firstViewer = viewer;
            window.viewer = new LayoutGridViewer(document.body, { locale: 'en', panelExpanded: true, view: 'panel', grids });
        }, DESKTOP);
        await settle(twice);
        const countUi = () => twice.evaluate(() => ({
            panels: document.querySelectorAll('.lgv-lite-panel').length,
            launchers: document.querySelectorAll('.lgv-lite-launcher').length,
            grids: document.querySelectorAll('.layout-grid-container').length,
            status: document.querySelectorAll('.lgv-lite-sr-only[role="status"]').length,
            theme: document.documentElement.classList.contains('lgv-theme-light') || document.documentElement.classList.contains('lgv-theme-dark'),
        }));
        const afterSecond = await countUi();
        assert(afterSecond.panels === 1 && afterSecond.launchers === 1 && afterSecond.grids === 1 && afterSecond.status === 1 && afterSecond.theme,
            `A second viewer should replace the first, got ${JSON.stringify(afterSecond)}`);
        await twice.keyboard.press('g');
        assert(await twice.evaluate(() => viewer.options.panelExpanded === false && document.querySelector('.lgv-lite-panel').hidden),
            'G should toggle the panel once after a second viewer was created');
        await twice.evaluate(() => window.firstViewer.destroy());
        const afterOldDestroy = await countUi();
        assert(afterOldDestroy.panels === 1 && afterOldDestroy.grids === 1 && afterOldDestroy.theme,
            `Destroying the replaced viewer again must not touch the new one, got ${JSON.stringify(afterOldDestroy)}`);
        await twice.keyboard.down('h');
        await twice.keyboard.down('h');
        await twice.keyboard.down('h');
        await twice.keyboard.up('h');
        assert(await twice.evaluate(() => viewer.options.show === false), 'Holding H should hide the grids once, not flicker with key repeat');
        await twice.keyboard.press('h');
        assert(await twice.evaluate(() => viewer.options.show === true), 'A new H press should show the grids again');
        await twice.close();

        // 14. Display options open upward: with one grid the list is shorter than they are,
        //     and they must not cover the header or breakpoint row, or the dock sheet's tabs.
        const optionsPage = await context.newPage();
        const optionLayouts = [
            ['panel', 'bottom-right', 1440, 900, 'ko'], ['panel', 'bottom-right', 390, 844, 'en'],
            ['panel', 'top-right', 1440, 900, 'en'], ['panel', 'top-right', 390, 844, 'ko'],
            ['panel', 'bottom-right', 1440, 260, 'en'],
            ['dock', 'bottom-right', 1440, 900, 'ko'], ['dock', 'bottom-right', 390, 844, 'en'],
        ];
        for (const [view, panelPosition, width, height, locale] of optionLayouts) {
            for (const breakpoints of [undefined, BREAKPOINTS]) {
                const where = `${view} ${panelPosition} ${width}x${height} ${locale}${breakpoints ? ' with breakpoints' : ''}`;
                await optionsPage.setViewportSize({ width, height });
                pages.set('/options', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { locale, view, panelPosition, panelExpanded: true, grids: DESKTOP.slice(0, 1), breakpoints }));
                await optionsPage.goto(`${origin}/options`);
                await optionsPage.evaluate(() => localStorage.clear());
                await optionsPage.reload();
                if (view === 'dock' && width < 641) {
                    await optionsPage.click('.lgv-lite-dock-more');
                    await optionsPage.click('.lgv-lite-more-menu button >> nth=0');
                } else if (view === 'dock') await optionsPage.click('.lgv-lite-dock [aria-expanded]');
                const root = view === 'dock' ? '.lgv-lite-sheet' : '.lgv-lite-panel';
                const summary = optionsPage.locator(`${root} .lgv-lite-options summary`);
                const closed = await summary.boundingBox();
                await summary.click();
                const open = await summary.boundingBox();
                near(open.y, closed.y, `Opening the options must not move their button (${where})`);
                const covered = await optionsPage.evaluate((selector) => {
                    const box = document.querySelector(`${selector} .lgv-lite-options > div`).getBoundingClientRect();
                    return ['.lgv-lite-header', '.lgv-lite-bp-row', '.lgv-lite-tabs', '.lgv-lite-sheet-head']
                        .filter((row) => {
                            const node = document.querySelector(`${selector} ${row}`);
                            return node && node.getBoundingClientRect().bottom > box.top + 0.5;
                        }).join(', ');
                }, root);
                assert(!covered, `The open display options cover ${covered} (${where})`);
                await optionsPage.locator(`${root} .lgv-lite-options input`).first().uncheck();
                await optionsPage.locator(`${root} .lgv-lite-about`).click({ trial: true });
            }
        }
        await optionsPage.close();

        // 15. Console API: off by default; with consoleApi, window.__LGV__ reads the
        //     same measurements as the copy (no page text), is read-only, and goes away
        //     with its viewer.
        const api = await context.newPage();
        api.on('pageerror', error => errors.push(`api: ${error.message}`));
        pages.set('/api-off', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: DESKTOP }));
        await api.goto(`${origin}/api-off`, { waitUntil: 'load' });
        assert(await api.evaluate(() => !('__LGV__' in window)), 'window.__LGV__ must not exist without the consoleApi option');
        pages.set('/api', fixture('/dist/lite/layout-grid-viewer.lite.min.js', { grids: DESKTOP, breakpoints: BREAKPOINTS, consoleApi: true }));
        await api.goto(`${origin}/api`, { waitUntil: 'domcontentloaded' });
        await api.evaluate(() => localStorage.clear());
        await api.reload({ waitUntil: 'load' });
        await settle(api);
        const liteApi = await api.evaluate(() => {
            document.getElementById('c1').textContent = 'Private card text';
            const card = document.getElementById('c1').getBoundingClientRect();
            const info = __LGV__.inspect('#c1');
            let frozen = false;
            try { __LGV__.inspect = null; } catch (error) { frozen = true; }
            return {
                keys: Object.keys(__LGV__).sort().join(),
                edition: __LGV__.edition,
                info,
                json: JSON.stringify(info),
                sameElement: JSON.stringify(__LGV__.inspect(document.getElementById('c1'))) === JSON.stringify(info),
                card: [card.width, card.height],
                missing: __LGV__.inspect('#nope'),
                noSelection: __LGV__.inspect(),
                frozen: frozen || Object.isFrozen(__LGV__),
                spec: __LGV__.grid(),
            };
        });
        assert(liteApi.keys === 'edition,grid,inspect,version' && liteApi.edition === 'lite', `Lite console API should offer inspect and grid only, got ${liteApi.keys}`);
        assert(liteApi.info.selector === 'div#c1' && liteApi.info.breakpoint === 'Desktop ≥810' && Math.abs(liteApi.info.box.width - liteApi.card[0]) <= 0.1
            && liteApi.info.box.height === 120 && liteApi.info.padding.join() === '0,0,0,0' && liteApi.sameElement,
            `inspect('#c1') should measure the card, got ${liteApi.json}`);
        assert(!liteApi.json.includes('Private card text'), 'inspect() must not return the page text');
        assert(liteApi.missing === null && liteApi.noSelection === null && liteApi.frozen, 'inspect() returns null without a match or selection, and the API is read-only');
        const desktopSpec = liteApi.spec.breakpoints.find(bp => bp.current);
        const mobileSpec = liteApi.spec.breakpoints.find(bp => bp.id === 'mobile');
        assert(liteApi.spec.page === '/api' && liteApi.spec.viewport === 1280 && desktopSpec.id === 'desktop' && desktopSpec.width === 1280
            && desktopSpec.grids[0].id === 'cols' && desktopSpec.grids[0].count === 4 && mobileSpec.width === 390 && !mobileSpec.current,
            `grid() should describe every breakpoint, got ${JSON.stringify(liteApi.spec)}`);
        assertColumns(desktopSpec.grids[0].columns.map(edges => edges.map(Math.round)), await columnRects(api), 'grid() vs drawn columns');
        assertColumns(mobileSpec.grids[0].columns.map(edges => edges.map(Math.round)), expectedColumns(390, 2, 25, 25), 'grid() mobile at its design width');
        // The current selection: Measure's selected element.
        await api.keyboard.press('m');
        await settle(api);
        const apiCard = await api.locator('#c1').boundingBox();
        await api.mouse.click(apiCard.x + 10, apiCard.y + 10);
        await settle(api);
        assert(await api.evaluate(() => __LGV__.inspect()?.selector === 'div#c1'), 'inspect() without a target should return the Measure selection');
        await api.keyboard.press('Escape');
        // A new viewer installs its own API; destroying the old one leaves it alone.
        await api.evaluate((grids) => {
            window.firstApi = window.__LGV__;
            window.firstViewer = viewer;
            window.viewer = new LayoutGridViewer(document.body, { grids, consoleApi: true });
        }, DESKTOP);
        assert(await api.evaluate(() => window.__LGV__ && window.__LGV__ !== window.firstApi && (window.firstViewer.destroy(), !!window.__LGV__)),
            'A replacing viewer should install its own API and keep it when the old viewer is destroyed again');
        assert(await api.evaluate(() => (viewer.destroy(), !('__LGV__' in window))), 'destroy() should remove window.__LGV__');
        await api.close();

        await page.evaluate(() => viewer.destroy());
        const leftovers = await page.evaluate(() => document.querySelectorAll('.lgv-lite-panel, .lgv-lite-dock, .lgv-lite-sheet, .lgv-lite-launcher, .layout-grid-container').length);
        assert(leftovers === 0, 'destroy() should remove Lite DOM');
        assert(errors.length === 0, `Page errors: ${errors.join(' | ')}`);
    } finally {
        await browser.close();
        server.close();
    }
    console.log(`Lite tests passed (${BROWSER}, bundle ${(liteSize / 1024).toFixed(1)} KiB, ${listed.length} strings)`);
}

run().catch((error) => {
    console.error(error);
    process.exit(1);
});
