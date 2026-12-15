import { gridAppliesToPage, isPageScoped } from './pageScope';

export class Renderer {
    constructor(app) {
        this.app = app;
        this._ownsBodyPosition = false;
        this._bodyPositionBeforeRows = '';
    }

    render() {
        if (this.app && this.app._destroyed) return;
        const hadContainer = !!this.app.gridContainer;
        if (!this.app.gridContainer || !this.app.gridContainer.isConnected) {
            if (this.app.gridContainer) {
                try { this.app.gridContainer.remove(); } catch (_) {}
            }
            this.app.gridContainer = document.createElement('div');
            this.app.gridContainer.className = 'layout-grid-container';
            this.app.gridContainer.setAttribute('data-lgv-container', 'true');
            this._baseStyle(this.app.gridContainer);
            document.body.appendChild(this.app.gridContainer);
            if (!hadContainer && typeof this.app.setShowGrid === 'function') {
                this.app.setShowGrid(this.app.options.show);
            } else {
                this.app.gridContainer.style.display = this.app.options && this.app.options.show === false ? 'none' : '';
            }
        }

        this._stopElementWatchers();
        this.app.gridContainer.innerHTML = '';
        Object.values(this._layers || {}).forEach((layer) => { layer.textContent = ''; });

        const hasRows = this.app.grids.some(g => g.enabled && g.type === 'rows' && g.count === 'auto' && gridAppliesToPage(g));

        if (hasRows) {
            this.app.gridContainer.style.position = 'absolute';
            // The overlay itself contributes to document.body.scrollHeight, so
            // reading it while the previous render's height is still applied
            // compounds the container on every render. Collapse it first.
            this.app.gridContainer.style.height = '0px';
            // Its layers (labels, blend) were sized like it by syncLayers(): collapse them too.
            Object.values(this._layers || {}).forEach((layer) => { layer.style.height = '0px'; });
            const pageScrollHeight = document.body.scrollHeight;
            this._hostPageHeight = pageScrollHeight;
            const maxH = this.app.grids
                .filter(g => g.enabled && g.type === 'rows' && g.count === 'auto' && gridAppliesToPage(g))
                .reduce((acc, cfg) => {
                    const needed = Math.ceil((pageScrollHeight - cfg.offset) / (cfg.height + cfg.gutter));
                    // Pre-generate slightly more rows to account for scrolling
                    const rows = Math.max(needed + 2, 20);
                    const h = cfg.offset + rows * cfg.height + (rows - 1) * cfg.gutter;
                    return Math.max(acc, h);
                }, pageScrollHeight);

            this.app.gridContainer.style.height = Math.max(maxH, pageScrollHeight) + 'px';
            if (!this._ownsBodyPosition && window.getComputedStyle(document.body).position === 'static') {
                this._bodyPositionBeforeRows = document.body.style.position;
                document.body.style.position = 'relative';
                this._ownsBodyPosition = true;
            }
        } else {
            this._restoreBodyPosition();
            this._hostPageHeight = 0;
            this.app.gridContainer.style.position = 'fixed';
            this.app.gridContainer.style.height = '100vh';
        }

        const usedLayers = new Set();
        this.app.grids.forEach(gridConfig => {
            if (!gridConfig.enabled || !gridAppliesToPage(gridConfig)) return;
            const firstNew = this.app.gridContainer.children.length;
            switch (gridConfig.type) {
                case 'columns': this.renderColumns(gridConfig); break;
                case 'rows':    this.renderRows(gridConfig); break;
                case 'line':
                    if (this.renderLine(gridConfig)) usedLayers.add('labels');
                    break;
                case 'grid':    this.renderGrid(gridConfig); break;
                case 'safe-area': this.renderSafeArea(gridConfig); break;
                case 'element': this.renderElement(gridConfig); break;
            }
            // Blended grids move to their own layer: the grid container is a stacking
            // context, so blending inside it would only see the other grids, not the page.
            if (gridConfig.blendMode) {
                const layer = this._layer(gridConfig.blendMode);
                Array.from(this.app.gridContainer.children).slice(firstNew).forEach(node => layer.appendChild(node));
                usedLayers.add(gridConfig.blendMode);
            }
        });
        Object.keys(this._layers || {}).forEach((name) => {
            if (!usedLayers.has(name)) this._removeLayer(name);
        });
        this.syncLayers();
        this._watchPage();
    }

    // SPA support: page rules and element grids are evaluated again when the path or
    // the DOM changes (route change, content added later), not only on resize.
    _pageKey() {
        const key = [window.location.pathname];
        this.app.grids.forEach((grid) => {
            if (isPageScoped(grid)) key.push(gridAppliesToPage(grid));
            if (grid.type === 'element') {
                let target = null;
                try { target = document.querySelector(grid.selector); } catch (_) { target = null; }
                key.push(target, target ? target.children.length : 0);
            }
        });
        return key;
    }

    _watchPage() {
        if (!this.app.grids.some(grid => isPageScoped(grid) || grid.type === 'element') || typeof MutationObserver !== 'function') {
            this._stopPageWatch();
            return;
        }
        this._lastPageKey = this._pageKey();
        if (this._stopPage) return;
        let timer = 0;
        const check = () => {
            timer = 0;
            if (this.app._destroyed) return;
            const key = this._pageKey();
            const last = this._lastPageKey || [];
            if (key.length === last.length && key.every((value, i) => value === last[i])) return;
            if (typeof this.app._onPageChange === 'function') this.app._onPageChange();
            else this.app.render();
        };
        const schedule = () => { if (!timer) timer = setTimeout(check, 200); };
        const observer = new MutationObserver(schedule);
        // class/id: body classes and ids used as page rules ('.page-template-info', '#studio').
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'id'] });
        const nav = window.navigation;
        window.addEventListener('popstate', schedule);
        if (nav && nav.addEventListener) nav.addEventListener('currententrychange', schedule);
        this._stopPage = () => {
            observer.disconnect();
            window.removeEventListener('popstate', schedule);
            if (nav && nav.removeEventListener) nav.removeEventListener('currententrychange', schedule);
            clearTimeout(timer);
            this._stopPage = null;
        };
    }

    _stopPageWatch() {
        if (this._stopPage) this._stopPage();
    }

    // Preview-only documents (device frames) skip the UI stylesheet. Match its overlay
    // base rules on the container and its layers before rendering or capturing any grid.
    _baseStyle(node) {
        if (typeof this.app._isViewportPreviewHidden === 'function' && this.app._isViewportPreviewHidden()) {
            node.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100vh;pointer-events:none;z-index:9999;display:flex;justify-content:center;overflow:hidden;';
        }
    }

    // The grid container and the blend layers grids may move to (Layout Debugger snapping).
    gridRoots() {
        const layers = Object.values(this._layers || {}).filter(layer => layer.hasAttribute('data-lgv-blend'));
        return [this.app.gridContainer].concat(layers).filter(Boolean);
    }

    _layer(name) {
        this._layers = this._layers || {};
        let layer = this._layers[name];
        if (!layer || !layer.isConnected) {
            layer = document.createElement('div');
            layer.className = 'layout-grid-container';
            this._baseStyle(layer);
            if (name === 'labels') {
                // Keep the labels over the measurement tooltip and other Lite overlays.
                layer.style.zIndex = '100003';
            } else {
                layer.classList.add('layout-grid-blend');
                layer.setAttribute('data-lgv-blend', name);
                layer.style.mixBlendMode = name;
            }
            document.body.appendChild(layer);
            this._layers[name] = layer;
        }
        return layer;
    }

    _removeLayer(name) {
        this._layers[name].remove();
        delete this._layers[name];
    }

    // Additional layers follow the grid container: shown/hidden with it (H) and
    // sized like it (fixed, or page-tall while Rows grids need it).
    syncLayers() {
        const container = this.app.gridContainer;
        Object.entries(this._layers || {}).forEach(([name, layer]) => {
            if (!container) { this._removeLayer(name); return; }
            layer.style.display = name === 'labels' && this.app.options?.guideLabels === false ? 'none' : container.style.display;
            layer.style.position = container.style.position;
            layer.style.height = container.style.height;
        });
    }

    // One column band. With inner padding (paddingLeft/paddingRight) the padded strips are hatched over the
    // fill, with a solid line where the content area starts, so the space inside the column reads as padding.
    _columnCell(config) {
        const col = document.createElement('div');
        col.style.height = '100%';
        // A padding is a px number or a CSS length expression (gridConfig.normalizeGridLength).
        const hasPadding = width => (typeof width === 'string' ? width !== '' : width > 0);
        const fill = hasPadding(config.paddingLeft) || hasPadding(config.paddingRight) ? document.createElement('div') : col;
        fill.style.backgroundColor = config.color;
        fill.style.opacity = config.opacity;
        if (fill === col) return col;
        col.style.position = 'relative';
        fill.style.cssText += 'position:absolute;inset:0;';
        col.appendChild(fill);
        const strength = Math.min(1, config.opacity * 3 + 0.25);
        [['left', config.paddingLeft], ['right', config.paddingRight]].forEach(([side, width]) => {
            if (!hasPadding(width)) return;
            const strip = document.createElement('div');
            const edge = side === 'left' ? 'right' : 'left';
            strip.style.cssText = `position:absolute;top:0;bottom:0;${side}:0;width:${typeof width === 'string' ? width : `${width}px`};max-width:100%;`
                + `background:repeating-linear-gradient(-45deg,${config.color} 0 1px,transparent 1px 6px);`
                + `border-${edge}:1px solid ${config.color};box-sizing:border-box;opacity:${strength};`;
            strip.dataset.lgvColumnPadding = side;
            col.appendChild(strip);
        });
        return col;
    }

    renderColumns(config) {
        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;display:flex;justify-content:center;';

        const hasGutterColor = config.gutter > 0 && config.gutterOpacity > 0;
        const count = config.count;

        if (!hasGutterColor) {
            const grid = document.createElement('div');
            grid.style.display = 'grid';
            grid.style.gridTemplateColumns = `repeat(${count}, 1fr)`;
            grid.style.gap = `0 ${config.gutter}px`;
            grid.style.margin = `0 ${config.margin}px`;
            grid.style.height = '100%';
            grid.style.width = '100%';
            
            if (config.maxWidthType === 'custom') {
                grid.style.maxWidth = `${config.maxWidth}px`;
                grid.style.marginLeft = 'auto';
                grid.style.marginRight = 'auto';
            }
            
            for (let i = 0; i < count; i++) {
                grid.appendChild(this._columnCell(config));
            }
            wrapper.appendChild(grid);

        } else {
            const marginPx = `${config.margin}px`;
            const gutterPx = `${config.gutter}px`;
            const gutterColor = config.gutterColor || '#000000';
            const gutterOpacity = config.gutterOpacity !== undefined ? config.gutterOpacity : 0;

            const grid = document.createElement('div');
            grid.style.display = 'grid';

            let tpl = '';
            if (config.margin > 0) tpl += `${marginPx} `;
            for (let i = 0; i < count; i++) {
                if (i > 0) tpl += `${gutterPx} `;
                tpl += '1fr ';
            }
            if (config.margin > 0) tpl += `${marginPx}`;
            
            grid.style.gridTemplateColumns = tpl.trim();
            grid.style.height = '100%';
            grid.style.width = '100%';

            if (config.maxWidthType === 'custom') {
                grid.style.maxWidth = `${config.maxWidth}px`;
                grid.style.marginLeft = 'auto';
                grid.style.marginRight = 'auto';
            }

            if (config.margin > 0) {
                const spacer = document.createElement('div');
                spacer.style.height = '100%';
                grid.appendChild(spacer);
            }

            for (let i = 0; i < count; i++) {
                if (i > 0) {
                    const gutter = document.createElement('div');
                    gutter.style.backgroundColor = gutterColor;
                    gutter.style.opacity = gutterOpacity;
                    gutter.style.height = '100%';
                    grid.appendChild(gutter);
                }
                grid.appendChild(this._columnCell(config));
            }

            if (config.margin > 0) {
                const spacer = document.createElement('div');
                spacer.style.height = '100%';
                grid.appendChild(spacer);
            }

            wrapper.appendChild(grid);
        }

        this.app.gridContainer.appendChild(wrapper);
    }

    renderRows(config) {
        const wrapper = document.createElement('div');
        wrapper.style.cssText = `position:absolute;top:${config.offset}px;left:0;width:100%;display:flex;justify-content:center;`;

        const grid = document.createElement('div');
        grid.style.display = 'grid';
        grid.style.gap = `${config.gutter}px 0`;
        grid.style.margin = `${config.margin}px 0`;
        grid.style.width = '100%';

        if (config.count === 'auto') {
            const pageH = Math.max(this._hostPageHeight || document.body.scrollHeight, window.innerHeight);
            const available = pageH - config.offset - config.margin;
            const rowsNeeded = Math.max(Math.ceil(available / (config.height + config.gutter)) + 2, 10);

            grid.style.height = `${rowsNeeded * config.height + (rowsNeeded - 1) * config.gutter}px`;
            // Keep fractional tracks on CSS grid: gradient edge rounding is
            // different at fractional coordinates and display scaling.
            const pixelAligned = [config.height, config.gutter, config.offset, config.margin, window.devicePixelRatio]
                .every(Number.isInteger);
            const bounds = pixelAligned ? this.app.gridContainer.getBoundingClientRect() : null;
            const unscaled = bounds && bounds.width > 0 && bounds.height > 0 &&
                bounds.width === this.app.gridContainer.offsetWidth &&
                bounds.height === this.app.gridContainer.offsetHeight &&
                Number.isInteger(bounds.top) && Number.isInteger(bounds.left);
            if (pixelAligned && unscaled) {
                // A tiled background keeps long documents and their viewport
                // clones constant in DOM size, including during PNG capture.
                grid.style.backgroundImage = `linear-gradient(${config.color} ${config.height}px, transparent ${config.height}px)`;
                grid.style.backgroundSize = `100% ${config.height + config.gutter}px`;
                grid.style.backgroundRepeat = 'repeat-y';
                grid.style.opacity = config.opacity;
                // Keep guide snapping independent of whether rows use DOM
                // tracks or a tiled background.
                grid.dataset.lgvRowHeight = String(config.height);
                grid.dataset.lgvRowStep = String(config.height + config.gutter);
            } else {
                grid.style.gridTemplateRows = `repeat(${rowsNeeded}, ${config.height}px)`;
                for (let i = 0; i < rowsNeeded; i++) {
                    const row = document.createElement('div');
                    row.style.background = config.color;
                    row.style.opacity = config.opacity;
                    row.style.width = '100%';
                    grid.appendChild(row);
                }
            }
        } else {
            grid.style.gridTemplateRows = `repeat(${config.count}, ${config.height}px)`;
            const totalHeight = config.height * config.count + config.gutter * (config.count - 1);
            grid.style.height = `${totalHeight}px`;
            for (let i = 0; i < config.count; i++) {
                const row = document.createElement('div');
                row.style.background = config.color;
                row.style.opacity = config.opacity;
                row.style.width = '100%';
                grid.appendChild(row);
            }
        }

        wrapper.appendChild(grid);
        this.app.gridContainer.appendChild(wrapper);
    }

    renderLine(config) {
        const line = document.createElement('div');
        line.style.position = 'fixed';
        line.style.pointerEvents = 'none';
        line.style.zIndex = '9999';

        const vertical = config.direction === 'vertical';
        const offset = `${config.position}${config.unit}`;
        if (vertical) {
            line.style.width = '1px';
            line.style.height = '100vh';
            line.style.top = '0';
        } else {
            line.style.height = '1px';
            line.style.width = '100%';
            line.style.left = '0';
        }
        line.style[config.anchor] = offset;

        const hasLabel = !!config.positionLabel && config.opacity !== 0;
        if (hasLabel) {
            // Copy the line geometry so only the label is drawn above the grid layer.
            const anchor = line.cloneNode(false);
            anchor.appendChild(this.createLinePositionLabel(config, vertical));
            this._layer('labels').appendChild(anchor);
        }
        line.style.backgroundColor = config.color;
        line.style.opacity = config.opacity !== undefined ? config.opacity : 1;
        this.app.gridContainer.appendChild(line);
        return hasLabel;
    }

    createLinePositionLabel(config, vertical) {
        const viewport = vertical ? document.documentElement.clientWidth : window.innerHeight;
        const fromStart = config.anchor === 'top' || config.anchor === 'left';
        const extent = config.unit === '%' ? 100 : viewport;
        const coordinate = fromStart ? config.position : extent - config.position;
        const pixels = coordinate * viewport / extent;
        const label = document.createElement('span');
        label.dataset.lgvLineLabel = config.id;
        label.textContent = config.positionLabel === true
            ? `${vertical ? 'X' : 'Y'} : ${Number(coordinate.toFixed(2))}${config.unit}`
            : config.positionLabel;
        label.style.cssText = 'position:absolute;box-sizing:border-box;max-width:min(260px,calc(100vw - 16px));padding:2px 6px;border-radius:var(--lgv-radius-xs,4px);background:#202124;color:#fff;font:600 11px/16px var(--lgv-font-mono,monospace);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        if (vertical) {
            label.style.top = '8px';
            label.style[pixels < viewport / 2 ? 'left' : 'right'] = '5px';
        } else {
            label.style.left = '8px';
            label.style[pixels >= 25 ? 'bottom' : 'top'] = '5px';
        }
        return label;
    }

    renderGrid(config) {
        const origin = config.origin || 'top-left';
        const originMap = {
            'top-left':      '0 0',
            'top-center':    '50% 0',
            'top-right':     '100% 0',
            'center':        '50% 50%',
            'bottom-left':   '0 100%',
            'bottom-center': '50% 100%',
            'bottom-right':  '100% 100%',
        };
        const bgPos = originMap[origin] || '0 0';

        const gridPattern = document.createElement('div');
        gridPattern.style.position = 'fixed';
        gridPattern.style.top = '0';
        gridPattern.style.left = '0';
        gridPattern.style.width = '100%';
        gridPattern.style.height = '100vh';
        gridPattern.style.pointerEvents = 'none';
        gridPattern.style.zIndex = '9999';
        gridPattern.style.backgroundImage = `linear-gradient(${config.color} 1px, transparent 1px), linear-gradient(90deg, ${config.color} 1px, transparent 1px)`;
        gridPattern.style.backgroundSize = `${config.size}px ${config.size}px`;
        gridPattern.style.backgroundPosition = bgPos;
        gridPattern.style.opacity = config.opacity !== undefined ? config.opacity : 0.1;
        this.app.gridContainer.appendChild(gridPattern);
    }

    renderSafeArea(config) {
        const wrapper = document.createElement('div');
        wrapper.dataset.gridType = 'safe-area';
        wrapper.style.position = 'fixed';
        wrapper.style.inset = '0';
        wrapper.style.pointerEvents = 'none';
        wrapper.style.zIndex = '9999';

        const viewportWidth = Math.max(0, window.innerWidth || document.documentElement.clientWidth || 0);
        const viewportHeight = Math.max(0, window.innerHeight || document.documentElement.clientHeight || 0);
        const top = Math.min(config.top, viewportHeight);
        const left = Math.min(config.left, viewportWidth);
        const insets = {
            top,
            right: Math.min(config.right, Math.max(0, viewportWidth - left)),
            bottom: Math.min(config.bottom, Math.max(0, viewportHeight - top)),
            left,
        };
        const edgeStyles = {
            top: { top: '0', left: '0', right: '0', height: `${insets.top}px` },
            right: { top: `${insets.top}px`, right: '0', bottom: `${insets.bottom}px`, width: `${insets.right}px` },
            bottom: { right: '0', bottom: '0', left: '0', height: `${insets.bottom}px` },
            left: { top: `${insets.top}px`, bottom: `${insets.bottom}px`, left: '0', width: `${insets.left}px` },
        };

        Object.entries(edgeStyles).forEach(([edge, styles]) => {
            // Opacity 0 = lines only, so the transparent fills are not created.
            if (insets[edge] <= 0 || config.opacity <= 0) return;
            const region = document.createElement('div');
            region.dataset.safeEdge = edge;
            region.style.position = 'absolute';
            region.style.backgroundColor = config.color;
            region.style.opacity = config.opacity;
            Object.assign(region.style, styles);
            wrapper.appendChild(region);
        });

        const boundary = document.createElement('div');
        boundary.dataset.safeBoundary = 'true';
        boundary.style.position = 'absolute';
        boundary.style.top = `${insets.top}px`;
        boundary.style.right = `${insets.right}px`;
        boundary.style.bottom = `${insets.bottom}px`;
        boundary.style.left = `${insets.left}px`;
        boundary.style.border = `1px solid ${config.color}`;
        // A side with no inset has no boundary line (it would sit on the viewport edge).
        if (!insets.top) boundary.style.borderTopWidth = '0';
        if (!insets.right) boundary.style.borderRightWidth = '0';
        if (!insets.bottom) boundary.style.borderBottomWidth = '0';
        if (!insets.left) boundary.style.borderLeftWidth = '0';
        boundary.style.boxSizing = 'border-box';
        boundary.style.opacity = String(config.lineOpacity !== undefined ? config.lineOpacity : Math.min(1, config.opacity + 0.35));
        wrapper.appendChild(boundary);

        this.app.gridContainer.appendChild(wrapper);
    }

    _restoreBodyPosition() {
        if (!this._ownsBodyPosition) return;
        document.body.style.position = this._bodyPositionBeforeRows;
        this._bodyPositionBeforeRows = '';
        this._ownsBodyPosition = false;
    }

    // Element-aligned columns: a full-height band over each visible child of the
    // first element matching `selector`. Redrawn when that element or the window resizes.
    renderElement(config) {
        const wrapper = document.createElement('div');
        wrapper.dataset.gridType = 'element';
        wrapper.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;';
        this.app.gridContainer.appendChild(wrapper);

        let target = null;
        const paint = () => {
            wrapper.textContent = '';
            try { target = document.querySelector(config.selector); } catch (_) { target = null; }
            if (!target) return;
            Array.from(target.children).forEach((child) => {
                const rect = child.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                // With baseWidth, the part a column grew past it (to fit content) is hatched.
                const base = config.baseWidth > 0 && rect.width > config.baseWidth + 0.5 ? config.baseWidth : rect.width;
                const band = document.createElement('div');
                band.dataset.elementColumn = 'true';
                band.style.cssText = `position:absolute;top:0;bottom:0;left:${rect.left}px;width:${base}px;`;
                band.style.backgroundColor = config.color;
                band.style.opacity = config.opacity;
                wrapper.appendChild(band);
                if (base < rect.width) {
                    const extra = document.createElement('div');
                    extra.dataset.elementOverflow = 'true';
                    extra.style.cssText = `position:absolute;top:0;bottom:0;left:${rect.left + base}px;width:${rect.width - base}px;`;
                    extra.style.backgroundImage = `repeating-linear-gradient(-45deg, ${config.color} 0 1.5px, transparent 1.5px 7px)`;
                    extra.style.borderLeft = `1px dashed ${config.color}`;
                    extra.style.boxSizing = 'border-box';
                    extra.style.opacity = String(Math.min(1, config.opacity * 3));
                    wrapper.appendChild(extra);
                }
            });
        };
        paint();

        let frame = 0;
        const schedule = () => {
            if (frame) return;
            frame = requestAnimationFrame(() => { frame = 0; paint(); });
        };
        window.addEventListener('resize', schedule);
        const observer = target && typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
        if (observer) [target, ...target.children].forEach(node => observer.observe(node));
        this._elementWatchers = (this._elementWatchers || []).concat(() => {
            window.removeEventListener('resize', schedule);
            if (observer) observer.disconnect();
            if (frame) cancelAnimationFrame(frame);
        });
    }

    _stopElementWatchers() {
        (this._elementWatchers || []).forEach(stop => stop());
        this._elementWatchers = [];
    }

    destroy() {
        this._stopElementWatchers();
        this._stopPageWatch();
        Object.keys(this._layers || {}).forEach(name => this._removeLayer(name));
        this._restoreBodyPosition();
    }
}
