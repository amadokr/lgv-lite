(() => {
    const GRID_ID = 'page-columns';
    const $ = selector => document.querySelector(selector);
    const texts = [...document.querySelectorAll('[data-ko]')];
    const labels = [...document.querySelectorAll('[data-ko-label]')];
    const status = $('#status');
    const lang = new URLSearchParams(location.search).get('lang') === 'ko' ? 'ko' : 'en';
    const t = (en, ko) => (lang === 'ko' ? ko : en);
    let viewer = null;
    let columnCount = null;
    let frame = 0;

    // The grid drawn over this page: the same columns as the CSS layout (--cols, --gut).
    function pageGrid() {
        const narrow = matchMedia('(max-width: 720px)').matches;
        return {
            id: GRID_ID,
            type: 'columns',
            label: t('Page columns', '페이지 그리드'),
            count: narrow ? 4 : 12,
            gutter: narrow ? 16 : 24,
            margin: 0,
            maxWidthType: 'custom',
            maxWidth: $('main.wrap').getBoundingClientRect().width,
            color: '#3154EF',
            opacity: 0.08,
        };
    }

    function startViewer() {
        if (viewer) return;
        if (typeof LayoutGridViewer !== 'function') {
            status.textContent = t('The grid could not be loaded.', '그리드를 불러오지 못했습니다.');
            return;
        }
        const grid = pageGrid();
        // An open panel would cover most of a phone screen; it stays one tap away.
        const narrow = matchMedia('(max-width: 720px)').matches;
        viewer = new LayoutGridViewer(document.body, {
            locale: lang,
            theme: 'light',
            view: 'panel',
            panelPosition: 'bottom-right',
            panelExpanded: !narrow,
            autoBreakpoint: false,
            grids: [grid],
        });
        viewer.setShowGrid(true);
        // Grids saved by another page on the same origin would cover this one.
        viewer.getGrids().forEach((saved) => {
            if (saved.id !== GRID_ID && saved.enabled) {
                viewer.updateGrid(saved.id, { enabled: false }, { save: false, refresh: false });
            }
        });
        viewer.updateGrid(GRID_ID, { ...grid, enabled: true }, { save: false });
        columnCount = grid.count;
        viewer.setView('panel');
        viewer.togglePanel(!narrow);
    }

    if (lang === 'ko') {
        document.documentElement.lang = 'ko';
        texts.forEach((el) => { el.textContent = el.dataset.ko; });
        labels.forEach((el) => { el.setAttribute('aria-label', el.dataset.koLabel); });
        document.querySelectorAll('[data-ko-content]').forEach((el) => { el.setAttribute('content', el.dataset.koContent); });
        const link = $('#lang');
        link.textContent = 'English';
        link.lang = 'en';
        link.hreflang = 'en';
        link.href = './';
    }

    $('#try').addEventListener('click', () => {
        startViewer();
        if (!viewer) return;
        viewer.setShowGrid(true);
        viewer.togglePanel(true);
        status.textContent = t('The grid panel is open in the lower right.', '오른쪽 아래에 그리드 패널이 열렸습니다.');
    });

    // Measure and the spacing view keep links inert; leave them so the download works.
    document.addEventListener('click', (event) => {
        if (!viewer || !event.target.closest?.('a[href$=".zip"]')) return;
        viewer.toggleMeasureMode(false);
        viewer.toggleSpacingMode(false);
    }, true);

    window.addEventListener('resize', () => {
        if (!viewer || frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            const { maxWidth, count, gutter } = pageGrid();
            const patch = { maxWidth };
            // Keep a count edited in the panel until the layout itself changes.
            if (count !== columnCount) {
                Object.assign(patch, { count, gutter });
                columnCount = count;
            }
            viewer.updateGrid(GRID_ID, patch, { save: false });
        });
    });

    // Touch has no hover: a tap moves the measured element instead.
    $('main').addEventListener('pointerup', (event) => {
        if (!viewer || event.pointerType !== 'touch' || event.target.closest('button, a')) return;
        if (viewer.isSpacingMode() || viewer.measureTool?.measureMode) {
            event.target.dispatchEvent(new MouseEvent('mousemove', {
                bubbles: true, clientX: event.clientX, clientY: event.clientY,
            }));
        }
    });

    startViewer();
})();
