import { escapeHtml, rafThrottle } from '../utils/dom';
import { copyText } from '../utils/clipboard';
import {
    createElement,
    createFragment,
    createMeasureOverview,
    createStandardSection,
    createTypographySection,
    createMeasureStartCta,
} from '../utils/measurePanelDom';
import { layoutSize } from '../utils/overlayFrame.js';

// Lite never docks the info panel (Full's Measure tab only), so its build drops that code.
const DOCKING = typeof __LGV_PLAN__ === 'undefined' || __LGV_PLAN__ !== 'lite';
// Measure marks: --lgv-measure (palette) or the accent.
const MEASURE_COLOR = 'var(--lgv-measure,var(--lgv-accent,#3B5BDB))';
const MEASURE_FG = 'var(--lgv-measure-fg,#fff)';

const OVERLAY_IDENTITY = Object.freeze({ identity: true, x: 0, y: 0, sx: 1, sy: 1 });
const VIEWPORT_GAPS_CLASS = 'lgv-viewport-gaps';

function distanceLabel(distance, placement) {
    return `<span style="position:absolute;${placement}background:${MEASURE_COLOR};color:${MEASURE_FG};padding:2px 4px;border-radius:2px;font-size:11px;white-space:nowrap;">${distance}px</span>`;
}

function distanceLine(box, distance, horizontal, labelPlacement) {
    const size = horizontal ? `width:${box.width}px;height:1px;` : `width:1px;height:${box.height}px;`;
    const placement = labelPlacement || (horizontal
        ? 'top:-20px;left:50%;transform:translateX(-50%);'
        : 'left:10px;top:50%;transform:translateY(-50%);');
    return `<div style="position:absolute;top:${box.top}px;left:${box.left}px;${size}background:${MEASURE_COLOR};transform:translate${horizontal ? 'Y' : 'X'}(-0.5px);">${distanceLabel(distance, placement)}</div>`;
}

export class MeasureTool {
    constructor(app) {
        this.app = app;
        this.measureMode = false;
        this.measureOverlay = null;
        this.measureTooltip = null;
        this.selectedElement = null;
        this.selectedOverlay = null;
        this.measureInfoPanel = null;
        this.pinnedOverlays = [];
        this.boxModelOverlay = null;
        this.dockedPanel = null;
        this._dockedContent = null;
        this._mipCurrentData = null;
        this._mipLastContent = null;
        this._mipDragState = null;
        this._mipViewportPos = null;
        this._mipPlaced = false;
        this._boundMipContentClick = this._handleMipContentClick.bind(this);
        this._boundMipContentKeydown = this._handleMipContentKeydown.bind(this);
        this._boundInfoPanelDragMove = this._handleInfoPanelDragMove.bind(this);
        this._boundInfoPanelDragEnd = this._handleInfoPanelDragEnd.bind(this);
        this._measureListenerTimer = null;
    }

    toggle() {
        this.measureMode = !this.measureMode;
        if (this.measureMode) {
            this._previousBodyCursor = document.body.style.cursor;
            document.body.style.cursor = 'crosshair';
            this.initialize();
        } else {
            if (document.body.style.cursor === 'crosshair') {
                document.body.style.cursor = this._previousBodyCursor || '';
            }
            this._previousBodyCursor = '';
            this.cleanup();
        }
    }

    initialize() {
        this.measureOverlay = document.createElement('div');
        this.measureOverlay.className = 'lgv-measure-overlay';
        this.measureOverlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:10003;pointer-events:none;';
        document.body.appendChild(this.measureOverlay);

        this.measureTooltip = document.createElement('div');
        this.measureTooltip.className = 'lgv-measure-tooltip';
        this.measureTooltip.style.display = 'none';
        document.body.appendChild(this.measureTooltip);

        this._measureMouseMove = rafThrottle(this.onMouseMove.bind(this));
        this._measureClick = this.onClick.bind(this);
        const updateOnScroll = rafThrottle(() => this._updateOverlayPositions());
        this._measureScrollUpdate = updateOnScroll;
        this._measureScroll = (event) => {
            // Scrolling the inspector doesn't move the measured page element.
            // Rebuilding its details here would detach the focused copy action.
            if (event.target instanceof Element && event.target.closest('.lgv-panel, .lgv-measure-info-panel')) return;
            updateOnScroll();
        };

        this._measureListenerTimer = window.setTimeout(() => {
            this._measureListenerTimer = null;
            if (!this.measureMode || !this.measureOverlay) return;
            document.addEventListener('mousemove', this._measureMouseMove);
            document.addEventListener('click', this._measureClick);
            window.addEventListener('scroll', this._measureScroll, true);
            window.addEventListener('resize', this._measureScrollUpdate);
        }, 0);

        if (this.dockedPanel && !this._mipLastContent) this._renderDockedEmpty();
    }

    cleanup() {
        if (this._measureListenerTimer) {
            window.clearTimeout(this._measureListenerTimer);
            this._measureListenerTimer = null;
        }
        if (this.measureOverlay) { this.measureOverlay.remove(); this.measureOverlay = null; }
        if (this.measureTooltip) { this.measureTooltip.remove(); this.measureTooltip = null; }
        if (this.selectedOverlay) { this.selectedOverlay.remove(); this.selectedOverlay = null; }
        if (this.measureInfoPanel) { this.measureInfoPanel.remove(); this.measureInfoPanel = null; }
        if (this.boxModelOverlay) { this.boxModelOverlay.remove(); this.boxModelOverlay = null; }
        this.pinnedOverlays.forEach(el => el.remove());
        this.pinnedOverlays = [];

        if (this._measureMouseMove) {
            document.removeEventListener('mousemove', this._measureMouseMove);
            if (typeof this._measureMouseMove.cancel === 'function') this._measureMouseMove.cancel();
        }
        if (this._measureClick) document.removeEventListener('click', this._measureClick);
        if (this._measureScroll) window.removeEventListener('scroll', this._measureScroll, true);
        // A pending scroll frame would redraw the box model after cleanup.
        if (this._measureScrollUpdate) {
            window.removeEventListener('resize', this._measureScrollUpdate);
            this._measureScrollUpdate.cancel();
        }
        window.removeEventListener('pointermove', this._boundInfoPanelDragMove);
        window.removeEventListener('pointerup', this._boundInfoPanelDragEnd);
        window.removeEventListener('pointercancel', this._boundInfoPanelDragEnd);

        this._measureMouseMove = null;
        this._measureClick = null;
        this._measureScroll = null;
        this._measureScrollUpdate = null;
        this.selectedElement = null;
        this._mipMoveBtn = null;
        this._updateMipMoveBtn = null;
        this._mipDragState = null;
        this._mipViewportPos = null;
        this._mipPlaced = false;
        this._mipLastContent = null;
        this._mipCurrentData = null;
        this._setMeasureSelection(null);
        if (this.dockedPanel) this._renderDockedEmpty();
    }

    attachDockedPanel(panel) {
        if (!DOCKING) return;
        this.dockedPanel = panel || null;
        this._dockedContent = null;
        if (!this.dockedPanel) {
            this._updateFloatingPanelVisibility();
            return;
        }
        if (this._mipLastContent) {
            this._syncDockedPanel();
            return;
        }
        this._renderDockedEmpty();
        this._updateFloatingPanelVisibility();
    }

    addPin() {
        if (!this.measureOverlay) return;

        const frozen = document.createElement('div');
        frozen.className = 'lgv-measure-pin';
        frozen.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:10002;pointer-events:none;';
        frozen.innerHTML = this.measureOverlay.innerHTML;

        const closeBtn = document.createElement('button');
        closeBtn.className = 'lgv-measure-pin-close';
        closeBtn.textContent = this.app._t('pinCloseLabel');
        closeBtn.title = this.app._t('removePinTitle');
        closeBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            frozen.remove();
            const index = this.pinnedOverlays.indexOf(frozen);
            if (index > -1) this.pinnedOverlays.splice(index, 1);
        });

        frozen.appendChild(closeBtn);
        document.body.appendChild(frozen);
        this.pinnedOverlays.push(frozen);
    }

    togglePin() {
        this.addPin();
    }

    onMouseMove(event) {
        if (!this.measureMode) return;

        const target = document.elementFromPoint(event.clientX, event.clientY);
        if (!target || this.isPanelElement(target)) {
            const existingHighlight = this.measureOverlay && this.measureOverlay.querySelector('.lgv-hl');
            if (existingHighlight) existingHighlight.remove();
            if (this.measureTooltip) this.measureTooltip.style.display = 'none';
            return;
        }

        const rect = target.getBoundingClientRect();
        if (this.selectedElement === target) {
            this.showViewportGaps(rect);
        } else if (this.selectedElement) {
            this.calculateAndShowDistance(this.selectedElement, target);
        } else {
            this.highlightElement(target);
        }

        if (!this.measureTooltip) return;
        this.measureTooltip.textContent = `${Math.round(rect.width)} x ${Math.round(rect.height)} px`;
        this.measureTooltip.style.display = 'block';

        const frame = this._overlayFrame();
        const tx = event.clientX + 14;
        const ty = event.clientY + 14;
        const tw = this.measureTooltip.offsetWidth * frame.sx;
        const th = this.measureTooltip.offsetHeight * frame.sy;
        const tooltip = this._toOverlayRect({
            left: tx + tw > window.innerWidth - 10 ? event.clientX - tw - 10 : tx,
            top: ty + th > window.innerHeight - 10 ? event.clientY - th - 10 : ty,
            width: 0,
            height: 0,
        }, frame);
        this.measureTooltip.style.left = tooltip.left + 'px';
        this.measureTooltip.style.top = tooltip.top + 'px';
    }

    onClick(event) {
        if (!this.measureMode) return;

        const target = document.elementFromPoint(event.clientX, event.clientY);
        // Viewer controls (color pickers, links) keep their default action.
        // Keyboard-activated clicks report 0,0, so check the event target too.
        if (this.isPanelElement(event.target) || (target && this.isPanelElement(target))) return;
        event.preventDefault();
        if (!target) return;

        if (this.selectedElement) {
            if (this.selectedOverlay) this.selectedOverlay.remove();
            if (this.measureOverlay) this.measureOverlay.innerHTML = '';
        }

        this.selectedElement = target;
        const rect = target.getBoundingClientRect();
        const box = this._toOverlayRect(rect);

        this.selectedOverlay = document.createElement('div');
        this.selectedOverlay.className = 'lgv-measure-selection';
        this.selectedOverlay.style.cssText = `position:fixed;top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px;border:1px solid ${MEASURE_COLOR};pointer-events:none;z-index:10004;box-sizing:border-box;`;

        const dimBadge = document.createElement('div');
        dimBadge.className = 'lgv-measure-dim-badge';
        dimBadge.style.cssText = 'position:absolute;bottom:calc(100% + 4px);left:0;';
        dimBadge.textContent = `${Math.round(rect.width)} x ${Math.round(rect.height)}`;
        this.selectedOverlay.appendChild(dimBadge);
        document.body.appendChild(this.selectedOverlay);

        this.showViewportGaps(rect);
        this.showBoxModel(target, rect);
        this.showMeasureInfoPanel(target, rect);
    }

    showMeasureInfoPanel(element, rect) {
        if (!this.measureInfoPanel) {
            this.measureInfoPanel = document.createElement('div');
            this.measureInfoPanel.className = 'lgv-measure-info-panel';
            this.measureInfoPanel.style.position = 'fixed';

            const moveBtn = document.createElement('div');
            moveBtn.className = 'lgv-mip-move-btn';
            moveBtn.title = this.app._t('mipMovePanel');
            moveBtn.setAttribute('role', 'button');
            moveBtn.setAttribute('aria-label', moveBtn.title);
            moveBtn.tabIndex = 0;
            this._mipMoveBtn = moveBtn;
            this._updateMipMoveBtn = () => {
                const isTop = this.measureInfoPanel.classList.contains('lgv-mip-top');
                moveBtn.innerHTML = isTop
                    ? '<svg viewBox="0 0 12 12" fill="none"><path d="M2 4l4 4 4-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
                    : '<svg viewBox="0 0 12 12" fill="none"><path d="M2 8l4-4 4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            };
            moveBtn.addEventListener('pointerdown', (event) => this._startInfoPanelDrag(event));
            moveBtn.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                event.stopPropagation();
                const isTop = this.measureInfoPanel.classList.contains('lgv-mip-top');
                this._resetInfoPanelDockPosition(!isTop);
                if (this._updateMipMoveBtn) this._updateMipMoveBtn();
            });
            this._updateMipMoveBtn();

            const contentDiv = document.createElement('div');
            contentDiv.className = 'lgv-mip-content';
            this._mipContent = contentDiv;
            contentDiv.addEventListener('click', this._boundMipContentClick);
            contentDiv.addEventListener('keydown', this._boundMipContentKeydown);

            this.measureInfoPanel.appendChild(moveBtn);
            this.measureInfoPanel.appendChild(contentDiv);
            document.body.appendChild(this.measureInfoPanel);
        }

        const tag = element.tagName.toLowerCase();
        const selector = this._getElementSelector(element);
        const id = element.id ? `#${element.id}` : '';
        const cls = element.className && typeof element.className === 'string'
            ? '.' + element.className.trim().split(/\s+/).slice(0, 2).join('.')
            : '';
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        const x = Math.round(rect.left);
        const y = Math.round(rect.top);

        const textTags = new Set(['p', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'li', 'td', 'th', 'label', 'button', 'strong', 'em', 'b', 'i', 'blockquote', 'caption', 'dt', 'dd', 'figcaption', 'small', 'sub', 'sup', 'mark']);
        const isTextEl = textTags.has(tag);

        this._mipCurrentData = { tag, selector, w, h, x, y, isTextEl };
        this._setMeasureSelection({ tag, selector, w, h, x, y, element });
        const computedStyle = isTextEl ? window.getComputedStyle(element) : null;
        if (computedStyle) {
            this._mipCurrentData.cs = {
                fontSize: computedStyle.fontSize,
                fontWeight: computedStyle.fontWeight,
                lineHeight: computedStyle.lineHeight,
                letterSpacing: computedStyle.letterSpacing,
                color: computedStyle.color,
                fontFamily: computedStyle.fontFamily,
            };
        }

        if (!this._mipContent) {
            this._mipContent = this.measureInfoPanel.querySelector('.lgv-mip-content');
        }

        const content = createFragment(createMeasureOverview({
            selector,
            selectorTitle: element.tagName.toLowerCase() + id + cls,
            dimensions: [['W', w], ['H', h], ['X', x], ['Y', y]],
        }));
        if (computedStyle) {
            content.appendChild(createTypographySection({
                t: key => this.app._t(key),
                computedStyle,
                rgbToHex: value => this._rgbToHex(value),
            }));
        }
        [
            this._buildBoxModelSection(element),
            this._buildBackgroundSection(element),
            this._buildLayoutSection(element),
        ].filter(Boolean).forEach(section => content.appendChild(section));
        content.appendChild(createElement('div', { className: 'lgv-mip-hint', text: this.app._t('measureHint') }));

        this._mipLastContent = content.cloneNode(true);
        this._mipContent.replaceChildren(content);
        this._prepareMipActions(this._mipContent);
        this._syncDockedPanel();
        this._placeInfoPanel();
    }

    // The floating inspector docks with CSS (centered, 20px from the bottom or
    // top). A transformed or zoomed <html>/<body> moves that fixed box off the
    // viewport, so place it explicitly in viewport pixels there; a dragged
    // panel keeps its viewport position the same way. Plain pages keep the CSS.
    _placeInfoPanel() {
        const panel = this.measureInfoPanel;
        if (!panel || this._mipDragState || panel.classList.contains('lgv-measure-info-panel-docked')) return;
        const frame = this._overlayFrame();
        if (frame.identity) {
            if (!this._mipPlaced) return;
            this._mipPlaced = false;
            const position = this._mipViewportPos;
            panel.style.left = position ? `${position.left}px` : '';
            panel.style.top = position ? `${position.top}px` : '';
            panel.style.right = position ? 'auto' : '';
            panel.style.bottom = position ? 'auto' : '';
            panel.style.transform = position ? 'none' : '';
            panel.style.transition = '';
            return;
        }
        if (panel.style.display === 'none' || !panel.offsetWidth) return;
        const width = panel.offsetWidth * frame.sx;
        const height = panel.offsetHeight * frame.sy;
        const margin = 20;
        const target = this._mipViewportPos || {
            left: (window.innerWidth - width) / 2,
            top: panel.classList.contains('lgv-mip-top') ? margin : window.innerHeight - margin - height,
        };
        const box = this._toOverlayRect({ left: target.left, top: target.top, width: 0, height: 0 }, frame);
        panel.style.left = `${box.left}px`;
        panel.style.top = `${box.top}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
        panel.style.transform = 'none';
        // Scrolling re-places the panel; animating top/bottom would lag behind.
        panel.style.transition = 'opacity 0.2s ease';
        this._mipPlaced = true;
    }

    _startInfoPanelDrag(event) {
        if (!this.measureInfoPanel || this.measureInfoPanel.classList.contains('lgv-measure-info-panel-docked')) return;
        if (event.button !== undefined && event.button !== 0) return;

        event.preventDefault();
        event.stopPropagation();

        const rect = this.measureInfoPanel.getBoundingClientRect();
        // The panel is fixed in <body> like the overlays; drag math stays in
        // viewport pixels and is mapped when written to the inline style.
        const frame = this._overlayFrame();
        const start = this._toOverlayRect(rect, frame);
        this._mipDragState = {
            frame,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            wasTop: this.measureInfoPanel.classList.contains('lgv-mip-top'),
            dragged: false,
        };

        this.measureInfoPanel.classList.add('lgv-mip-dragging');
        this.measureInfoPanel.style.left = `${start.left}px`;
        this.measureInfoPanel.style.top = `${start.top}px`;
        this.measureInfoPanel.style.right = 'auto';
        this.measureInfoPanel.style.bottom = 'auto';
        this.measureInfoPanel.style.transform = 'none';

        window.addEventListener('pointermove', this._boundInfoPanelDragMove);
        window.addEventListener('pointerup', this._boundInfoPanelDragEnd);
        window.addEventListener('pointercancel', this._boundInfoPanelDragEnd);
    }

    _handleInfoPanelDragMove(event) {
        const state = this._mipDragState;
        if (!state || !this.measureInfoPanel) return;
        if (state.pointerId !== undefined && event.pointerId !== state.pointerId) return;

        event.preventDefault();
        const dx = event.clientX - state.startX;
        const dy = event.clientY - state.startY;
        if (!state.dragged && Math.hypot(dx, dy) > 3) state.dragged = true;

        const margin = 8;
        const maxLeft = Math.max(margin, window.innerWidth - state.width - margin);
        const maxTop = Math.max(margin, window.innerHeight - state.height - margin);
        const left = Math.min(Math.max(margin, state.left + dx), maxLeft);
        const top = Math.min(Math.max(margin, state.top + dy), maxTop);

        state.lastPosition = { left: Math.round(left), top: Math.round(top) };
        const position = this._toOverlayRect({ ...state.lastPosition, width: 0, height: 0 }, state.frame || OVERLAY_IDENTITY);
        this.measureInfoPanel.style.left = `${position.left}px`;
        this.measureInfoPanel.style.top = `${position.top}px`;
        this.measureInfoPanel.style.right = 'auto';
        this.measureInfoPanel.style.bottom = 'auto';
        this.measureInfoPanel.style.transform = 'none';
    }

    _handleInfoPanelDragEnd(event) {
        const state = this._mipDragState;
        if (!state) return;
        if (state.pointerId !== undefined && event.pointerId !== state.pointerId) return;

        window.removeEventListener('pointermove', this._boundInfoPanelDragMove);
        window.removeEventListener('pointerup', this._boundInfoPanelDragEnd);
        window.removeEventListener('pointercancel', this._boundInfoPanelDragEnd);

        if (this.measureInfoPanel) {
            this.measureInfoPanel.classList.remove('lgv-mip-dragging');
            if (!state.dragged) {
                this._resetInfoPanelDockPosition(!state.wasTop);
            } else {
                this.measureInfoPanel.classList.remove('lgv-mip-top');
                if (state.lastPosition) this._mipViewportPos = state.lastPosition;
            }
        }

        this._mipDragState = null;
        this._placeInfoPanel();
        if (this._updateMipMoveBtn) this._updateMipMoveBtn();
    }

    _resetInfoPanelDockPosition(isTop) {
        if (!this.measureInfoPanel) return;
        this.measureInfoPanel.classList.toggle('lgv-mip-top', !!isTop);
        this.measureInfoPanel.style.left = '';
        this.measureInfoPanel.style.top = '';
        this.measureInfoPanel.style.right = '';
        this.measureInfoPanel.style.bottom = '';
        this.measureInfoPanel.style.transform = '';
        this.measureInfoPanel.style.transition = '';
        this._mipViewportPos = null;
        this._mipPlaced = false;
        this._placeInfoPanel();
    }

    _handleMipContentClick(event) {
        const copyBtn = event.target.closest('[data-mip-copy]');
        if (!copyBtn || !this._mipCurrentData) return;
        event.stopPropagation();
        const css = this.buildCssSnippet(this._mipCurrentData, copyBtn.dataset.mipCopy);
        if (!css) return;
        this._copyText(css).then(() => this._flashInlineButton(copyBtn)).catch(() => {
            this._flashInlineButton(copyBtn, this.app._t('statusFailed'), false);
            if (typeof this.app.announceStatus === 'function') this.app.announceStatus(this.app._t('clipboardCopyFailed'));
        });
    }

    _prepareMipActions(root) {
        if (!root || !root.querySelectorAll) return;
        root.querySelectorAll('.lgv-mip-inline-copy').forEach((action) => {
            action.setAttribute('role', 'button');
            action.tabIndex = 0;
            if (!action.getAttribute('aria-label')) {
                action.setAttribute('aria-label', String(action.textContent || '').trim());
            }
        });
    }

    _handleMipContentKeydown(event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const action = event.target.closest('.lgv-mip-inline-copy[role="button"]');
        if (!action || !event.currentTarget.contains(action)) return;
        event.preventDefault();
        event.stopPropagation();
        action.click();
    }

    _renderDockedEmpty() {
        if (!DOCKING || !this.dockedPanel) return;
        this._dockedContent = null;
        this.dockedPanel.innerHTML = '';
        this.dockedPanel.classList.add('lgv-measure-info-panel-empty');

        const state = document.createElement('div');
        state.className = 'lgv-mip-empty-state';

        if (this.measureMode) {
            const ready = document.createElement('div');
            ready.className = 'lgv-mip-empty-ready';
            ready.setAttribute('role', 'status');
            ready.textContent = this.app._t('measurePaneReady');
            state.appendChild(ready);
        } else {
            state.appendChild(createMeasureStartCta((key) => this.app._t(key), () => {
                if (this.app && typeof this.app.toggleMeasureMode === 'function') {
                    this.app.toggleMeasureMode(true);
                } else if (!this.measureMode) {
                    this.toggle();
                }
            }));
        }
        this.dockedPanel.appendChild(state);

        // The start card already explains how to begin; keys matter once active.
        if (this.measureMode) {
            const hint = document.createElement('div');
            hint.className = 'lgv-mip-empty';
            hint.textContent = this.app._t('measureHint');
            this.dockedPanel.appendChild(hint);
        }
    }

    _syncDockedPanel() {
        if (!DOCKING || !this.dockedPanel || !this._mipLastContent) return;
        this.dockedPanel.innerHTML = '';
        this.dockedPanel.classList.remove('lgv-measure-info-panel-empty');

        const content = document.createElement('div');
        content.className = 'lgv-mip-content';
        content.appendChild(this._mipLastContent.cloneNode(true));
        this._prepareMipActions(content);
        content.addEventListener('click', this._boundMipContentClick);
        content.addEventListener('keydown', this._boundMipContentKeydown);
        this.dockedPanel.appendChild(content);
        this._dockedContent = content;
        this._updateFloatingPanelVisibility();
    }

    _isDockedPanelVisible() {
        if (!DOCKING || !this.dockedPanel || !this.dockedPanel.isConnected) return false;
        const style = window.getComputedStyle(this.dockedPanel);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = this.dockedPanel.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    _updateFloatingPanelVisibility() {
        if (!this.measureInfoPanel) return;
        const viewerPanelOpen = !!(
            this.app
            && this.app.panel
            && this.app.options
            && this.app.options.panelExpanded
            && !this.app.panel.classList.contains('lgv-hidden')
        );
        const hasDockedPanel = !!(this.dockedPanel && this.dockedPanel.isConnected);
        this.measureInfoPanel.style.display = (
            this._isDockedPanelVisible()
            || (viewerPanelOpen && hasDockedPanel)
        ) ? 'none' : '';
        this._placeInfoPanel();
    }

    _setMeasureSelection(selection) {
        if (!this.app) return;
        this.app._measureSelection = selection;
        if (typeof this.app._updateMeasureHeroStrip === 'function') {
            this.app._updateMeasureHeroStrip(selection);
        }
    }

    buildCssSnippet(data, type) {
        const lines = [`/* ${data.selector} */`];
        if (type === 'size') {
            lines.push(`width: ${data.w}px;`);
            lines.push(`height: ${data.h}px;`);
        } else if (type === 'font') {
            if (!data.isTextEl || !data.cs) return '';
            const cs = data.cs;
            const fsPx = parseFloat(cs.fontSize);
            const fsRem = (fsPx / 16).toFixed(3).replace(/\.?0+$/, '');
            lines.push(`font-size: ${fsPx}px; /* ${fsRem}rem */`);
            lines.push(`font-weight: ${cs.fontWeight};`);
            if (cs.lineHeight && cs.lineHeight !== 'normal') lines.push(`line-height: ${Math.round(parseFloat(cs.lineHeight))}px;`);
            if (cs.letterSpacing && cs.letterSpacing !== 'normal' && cs.letterSpacing !== '0px') lines.push(`letter-spacing: ${cs.letterSpacing};`);
            lines.push(`color: ${this._rgbToHex(cs.color)};`);
            const family = cs.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
            lines.push(`font-family: '${family}';`);
        } else if (type === 'box') {
            if (!data.boxCs) return '';
            lines.push(`padding: ${data.boxCs.padding};`);
            lines.push(`margin: ${data.boxCs.margin};`);
            if (data.boxCs.borderRadius && data.boxCs.borderRadius !== '0px') lines.push(`border-radius: ${data.boxCs.borderRadius};`);
            if (data.boxCs.borderWidth && data.boxCs.borderWidth !== '0px') {
                lines.push(`border: ${data.boxCs.borderWidth} ${data.boxCs.borderStyle} ${data.boxCs.borderColor};`);
            }
        } else if (type === 'bg') {
            if (!data.bgCs) return '';
            if (data.bgCs.backgroundColor && data.bgCs.backgroundColor !== 'rgba(0, 0, 0, 0)') {
                lines.push(`background-color: ${this._rgbToHex(data.bgCs.backgroundColor)};`);
            }
            if (data.bgCs.backgroundImage && data.bgCs.backgroundImage !== 'none') {
                lines.push(`background-image: ${data.bgCs.backgroundImage};`);
            }
        } else if (type === 'layout') {
            if (!data.layoutCs) return '';
            const layout = data.layoutCs;
            lines.push(`display: ${layout.display};`);
            if (layout.display === 'flex' || layout.display === 'inline-flex') {
                lines.push(`flex-direction: ${layout.flexDirection};`);
                lines.push(`justify-content: ${layout.justifyContent};`);
                lines.push(`align-items: ${layout.alignItems};`);
                if (layout.gap && layout.gap !== 'normal') lines.push(`gap: ${layout.gap};`);
            } else if (layout.display === 'grid' || layout.display === 'inline-grid') {
                if (layout.gridTemplateColumns !== 'none') lines.push(`grid-template-columns: ${layout.gridTemplateColumns};`);
                if (layout.gridTemplateRows !== 'none') lines.push(`grid-template-rows: ${layout.gridTemplateRows};`);
                if (layout.gap && layout.gap !== 'normal') lines.push(`gap: ${layout.gap};`);
            }
        }
        return lines.join('\n');
    }

    _updateOverlayPositions() {
        if (!this.selectedElement) return;
        const rect = this.selectedElement.getBoundingClientRect();

        if (this.selectedOverlay) {
            const box = this._toOverlayRect(rect);
            this.selectedOverlay.style.top = box.top + 'px';
            this.selectedOverlay.style.left = box.left + 'px';
            this.selectedOverlay.style.width = box.width + 'px';
            this.selectedOverlay.style.height = box.height + 'px';
        }

        if (this.measureOverlay?.firstElementChild?.className === VIEWPORT_GAPS_CLASS) this.showViewportGaps(rect);
        this.showBoxModel(this.selectedElement, rect);
        if (this.measureInfoPanel) {
            this.showMeasureInfoPanel(this.selectedElement, rect);
        }
    }

    showBoxModel(element, rect) {
        if (this.boxModelOverlay) { this.boxModelOverlay.remove(); this.boxModelOverlay = null; }

        const cs = window.getComputedStyle(element);
        const margin = this._parseBoxValues(`${cs.marginTop} ${cs.marginRight} ${cs.marginBottom} ${cs.marginLeft}`);
        const padding = this._parseBoxValues(`${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`);
        const borderW = this._parseBoxValues(`${cs.borderTopWidth} ${cs.borderRightWidth} ${cs.borderBottomWidth} ${cs.borderLeftWidth}`);
        const hasBox = (margin.top + margin.right + margin.bottom + margin.left + padding.top + padding.right + padding.bottom + padding.left) > 0;
        if (!hasBox) return;
        // Computed edges are layout pixels; the rect is on-screen. Scale the
        // bands to the element's visual size. Rotated or skewed boxes have no
        // axis-aligned bands, so only the selection outline remains.
        const scale = this._elementVisualScale(element, rect);
        if (!scale) return;
        const sides = (values) => ({
            top: values.top * scale.y, right: values.right * scale.x,
            bottom: values.bottom * scale.y, left: values.left * scale.x,
        });
        const m = sides(margin);
        const p = sides(padding);
        const b = sides(borderW);
        const fmt = (value) => this._formatBoxNumber(value);
        const frame = this._overlayFrame();
        const bands = [];
        const band = (className, left, top, width, height, label) => {
            const box = this._toOverlayRect({ left, top, width, height }, frame);
            bands.push(`<div class="${className}" style="top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px;">${label === undefined ? '' : `<span>${label}</span>`}</div>`);
        };

        const overlay = document.createElement('div');
        overlay.className = 'lgv-boxmodel-overlay';
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:10003;pointer-events:none;';

        const contentX = rect.left + b.left + p.left;
        const contentY = rect.top + b.top + p.top;
        const contentW = rect.width - b.left - b.right - p.left - p.right;
        const contentH = rect.height - b.top - b.bottom - p.top - p.bottom;

        if (margin.top > 0) band('lgv-bm-margin', rect.left, rect.top - m.top, rect.width, m.top, fmt(margin.top));
        if (margin.bottom > 0) band('lgv-bm-margin', rect.left, rect.bottom, rect.width, m.bottom, fmt(margin.bottom));
        if (margin.left > 0) band('lgv-bm-margin', rect.left - m.left, rect.top, m.left, rect.height, fmt(margin.left));
        if (margin.right > 0) band('lgv-bm-margin', rect.right, rect.top, m.right, rect.height, fmt(margin.right));

        if (padding.top > 0) band('lgv-bm-padding', rect.left + b.left, rect.top + b.top, rect.width - b.left - b.right, p.top, fmt(padding.top));
        if (padding.bottom > 0) band('lgv-bm-padding', rect.left + b.left, rect.bottom - b.bottom - p.bottom, rect.width - b.left - b.right, p.bottom, fmt(padding.bottom));
        if (padding.left > 0) band('lgv-bm-padding', rect.left + b.left, contentY, p.left, contentH, fmt(padding.left));
        if (padding.right > 0) band('lgv-bm-padding', rect.right - b.right - p.right, contentY, p.right, contentH, fmt(padding.right));

        if (contentW > 0 && contentH > 0) {
            band('lgv-bm-content', contentX, contentY, contentW, contentH);
        }
        overlay.innerHTML = bands.join('');

        document.body.appendChild(overlay);
        this.boxModelOverlay = overlay;
    }

    _buildBoxModelSection(element) {
        const cs = window.getComputedStyle(element);
        // Panel values and copied CSS are the authored (computed) lengths,
        // including fractions; they are not scaled by transforms or zoom.
        const length = (value) => this._formatBoxNumber(parseFloat(value) || 0);
        const pt = length(cs.paddingTop);
        const pr = length(cs.paddingRight);
        const pb = length(cs.paddingBottom);
        const pl = length(cs.paddingLeft);
        const mt = length(cs.marginTop);
        const mr = length(cs.marginRight);
        const mb = length(cs.marginBottom);
        const ml = length(cs.marginLeft);
        const borderRadius = cs.borderRadius === '0px' ? '0' : cs.borderRadius;
        const borderWidth = cs.borderTopWidth === '0px' ? '0' : cs.borderTopWidth;
        const paddingText = pt === pr && pr === pb && pb === pl ? `${pt}` : `${pt} ${pr} ${pb} ${pl}`;
        const marginText = mt === mr && mr === mb && mb === ml ? `${mt}` : `${mt} ${mr} ${mb} ${ml}`;

        this._mipCurrentData.boxCs = {
            padding: `${pt}px ${pr}px ${pb}px ${pl}px`,
            margin: `${mt}px ${mr}px ${mb}px ${ml}px`,
            borderRadius: cs.borderRadius,
            borderWidth: cs.borderTopWidth,
            borderStyle: cs.borderStyle,
            borderColor: cs.borderColor,
        };

        return createStandardSection({
            label: this.app._t('mipBoxSection'),
            copyLabel: this.app._t('copyCssBox'),
            copyType: 'box',
            rows: [
                [this.app._t('mipPadding'), `${paddingText}px`],
                [this.app._t('mipMargin'), `${marginText}px`],
                [this.app._t('mipBorderRadius'), borderRadius],
                [this.app._t('mipBorder'), borderWidth],
            ],
        });
    }

    _buildBackgroundSection(element) {
        const cs = window.getComputedStyle(element);
        const bgColor = cs.backgroundColor;
        const bgImage = cs.backgroundImage;
        const hasBg = bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent';
        const hasGradient = bgImage && bgImage !== 'none';
        if (!hasBg && !hasGradient) return null;

        const colorValue = createElement('span', {
            className: 'lgv-mip-val-t',
            styles: { display: 'flex', alignItems: 'center', gap: '4px' },
        });
        if (hasBg) {
            colorValue.appendChild(createElement('span', {
                className: 'lgv-mip-color-dot',
                styles: { background: bgColor },
            }));
        }
        colorValue.appendChild(document.createTextNode(hasBg ? this._rgbToHex(bgColor) : '-'));
        this._mipCurrentData.bgCs = { backgroundColor: bgColor, backgroundImage: bgImage };
        const rows = [[this.app._t('mipBgColor'), colorValue]];
        if (hasGradient) {
            rows.push([this.app._t('mipGradient'), 'yes', { styles: { fontSize: '9px', opacity: '0.7' } }]);
        }
        return createStandardSection({
            label: this.app._t('mipBgSection'),
            copyLabel: this.app._t('copyCssBg'),
            copyType: 'bg',
            rows,
        });
    }

    _buildLayoutSection(element) {
        const cs = window.getComputedStyle(element);
        const display = cs.display;
        const isFlex = display === 'flex' || display === 'inline-flex';
        const isGrid = display === 'grid' || display === 'inline-grid';
        if (!isFlex && !isGrid) return null;

        const rows = isFlex
            ? [
                [this.app._t('mipDisplay'), display],
                [this.app._t('mipFlexDir'), cs.flexDirection],
                [this.app._t('mipJustify'), cs.justifyContent],
                [this.app._t('mipAlign'), cs.alignItems],
                [this.app._t('mipGap'), cs.gap || '0'],
            ]
            : [
                [this.app._t('mipDisplay'), display],
                [this.app._t('typeColumns'), cs.gridTemplateColumns === 'none' ? '-' : cs.gridTemplateColumns, { styles: { fontSize: '9px' } }],
                [this.app._t('typeRows'), cs.gridTemplateRows === 'none' ? '-' : cs.gridTemplateRows, { styles: { fontSize: '9px' } }],
                [this.app._t('mipGap'), cs.gap || '0'],
            ];
        this._mipCurrentData.layoutCs = {
            display,
            flexDirection: cs.flexDirection,
            justifyContent: cs.justifyContent,
            alignItems: cs.alignItems,
            gap: cs.gap,
            gridTemplateColumns: cs.gridTemplateColumns,
            gridTemplateRows: cs.gridTemplateRows,
        };
        return createStandardSection({
            label: this.app._t('mipLayoutSection'),
            copyLabel: this.app._t('copyCssLayout'),
            copyType: 'layout',
            rows,
        });
    }

    highlightElement(element) {
        if (!element || this.isPanelElement(element) || !this.measureOverlay) return;

        const rect = this._toOverlayRect(element.getBoundingClientRect());
        const existingHighlight = this.measureOverlay.querySelector('.lgv-hl');
        if (existingHighlight) existingHighlight.remove();

        const highlightEl = document.createElement('div');
        highlightEl.className = 'lgv-hl';
        highlightEl.style.cssText = `position:absolute;top:${rect.top}px;left:${rect.left}px;width:${rect.width}px;height:${rect.height}px;border:1px dotted rgba(255,0,255,0.7);pointer-events:none;z-index:9998;box-sizing:border-box;`;
        this.measureOverlay.appendChild(highlightEl);
    }

    showViewportGaps(rect) {
        const { innerHeight, innerWidth } = window;
        const visible = rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
        const frame = this._overlayFrame();
        const left = Math.max(0, Math.min(rect.left + Math.min(rect.width / 2, 12), innerWidth - 60));
        const gap = (start, height, edge) => {
            if (!visible || height <= 0) return '';
            const box = this._toOverlayRect({ left, top: start, width: 1, height }, frame);
            const placement = height < 24 ? `left:10px;${edge}:0;` : undefined;
            return distanceLine(box, Math.round(height), false, placement);
        };
        this.measureOverlay.innerHTML = `<div class="${VIEWPORT_GAPS_CLASS}">${gap(0, rect.top, 'top')}${gap(rect.bottom, innerHeight - rect.bottom, 'bottom')}</div>`;
        this.syncViewportGapsVisibility();
    }

    syncViewportGapsVisibility() {
        const gaps = this.measureOverlay?.firstElementChild;
        if (gaps?.className === VIEWPORT_GAPS_CLASS) gaps.hidden = this.app.options?.viewportGaps === false;
    }

    calculateAndShowDistance(element1, element2) {
        if (!this.measureOverlay) return;
        this.clearMeasurements();

        const isParentChild = element2.contains(element1) || element1.contains(element2);
        const rect1 = element1.getBoundingClientRect();
        const rect2 = element2.getBoundingClientRect();
        // Distances are measured in viewport pixels; only the drawn geometry is
        // mapped into the overlay's containing block (identity on plain pages).
        const frame = this._overlayFrame();
        const toBox = (left, top, width, height) => this._toOverlayRect({ left, top, width, height }, frame);
        const hl = toBox(Math.round(rect2.left), Math.round(rect2.top), Math.round(rect2.width), Math.round(rect2.height));

        const highlightEl = document.createElement('div');
        highlightEl.className = 'lgv-hl';
        highlightEl.style.cssText = `position:absolute;top:${hl.top}px;left:${hl.left}px;width:${hl.width}px;height:${hl.height}px;border:1px dotted rgba(255,0,255,0.7);pointer-events:none;z-index:9998;box-sizing:border-box;`;

        if (isParentChild) {
            const container = element2.contains(element1) ? element2 : element1;
            const child = element2.contains(element1) ? element1 : element2;
            const containerRect = container.getBoundingClientRect();
            const childRect = child.getBoundingClientRect();

            const ml = Math.round(childRect.left - containerRect.left);
            const mr = Math.round(containerRect.right - childRect.right);
            const mt = Math.round(childRect.top - containerRect.top);
            const mb = Math.round(containerRect.bottom - childRect.bottom);
            const fill = 'var(--lgv-measure-fill,rgba(59,91,219,0.08))';
            const border = 'var(--lgv-measure-border,rgba(59,91,219,0.4))';
            const box = toBox(containerRect.left, containerRect.top, containerRect.width, containerRect.height);
            const x = (value) => value / frame.sx;
            const y = (value) => value / frame.sy;
            const childTop = y(childRect.top - containerRect.top);
            const childLeft = x(childRect.left - containerRect.left);
            const childHeight = y(childRect.height);
            const childWidth = x(childRect.width);
            const marginBand = (distance, bounds, rule) => distance > 0
                ? `<div style="position:absolute;${bounds}background:${fill};"><div style="position:absolute;${rule}background:${MEASURE_COLOR};"></div>${distanceLabel(distance, 'left:50%;top:50%;transform:translate(-50%,-50%);')}</div>`
                : '';
            const horizontalRule = 'left:0;right:0;top:50%;height:1px;';
            const verticalRule = 'top:0;bottom:0;left:50%;width:1px;';

            this.measureOverlay.innerHTML = `
                <div style="position:absolute;top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px;border:1px dotted ${border};box-sizing:border-box;">
                    ${marginBand(ml, `left:0;width:${x(ml)}px;top:${childTop}px;height:${childHeight}px;`, horizontalRule)}
                    ${marginBand(mr, `right:0;width:${x(mr)}px;top:${childTop}px;height:${childHeight}px;`, horizontalRule)}
                    ${marginBand(mt, `top:0;height:${y(mt)}px;left:${childLeft}px;width:${childWidth}px;`, verticalRule)}
                    ${marginBand(mb, `bottom:0;height:${y(mb)}px;left:${childLeft}px;width:${childWidth}px;`, verticalRule)}
                </div>`;
            this.measureOverlay.appendChild(highlightEl);
            return;
        }

        const points = this.findClosestPoints(rect1, rect2);
        const distanceX = Math.round(Math.abs(points.p2.x - points.p1.x));
        const distanceY = Math.round(Math.abs(points.p2.y - points.p1.y));
        let distanceHtml = '';

        if (distanceX >= distanceY) {
            const left = Math.round(Math.min(points.p1.x, points.p2.x));
            const centerY = Math.round((Math.min(rect1.bottom, rect2.bottom) + Math.max(rect1.top, rect2.top)) / 2);
            const line = toBox(left, centerY, distanceX, 1);
            distanceHtml = distanceLine(line, distanceX, true);
        } else {
            const top = Math.round(Math.min(points.p1.y, points.p2.y)) + 1;
            const centerX = Math.round((Math.min(rect1.right, rect2.right) + Math.max(rect1.left, rect2.left)) / 2);
            const line = toBox(centerX, top, 1, distanceY);
            distanceHtml = distanceLine(line, distanceY, false);
        }

        this.measureOverlay.innerHTML = distanceHtml;
        this.measureOverlay.appendChild(highlightEl);
    }

    findClosestPoints(rect1, rect2) {
        const p1 = { x: 0, y: 0 };
        const p2 = { x: 0, y: 0 };

        if (rect1.right < rect2.left) {
            p1.x = Math.round(rect1.right);
            p2.x = Math.round(rect2.left);
            p1.y = p2.y = Math.round(rect1.top + rect1.height / 2);
        } else if (rect2.right < rect1.left) {
            p1.x = Math.round(rect1.left);
            p2.x = Math.round(rect2.right);
            p1.y = p2.y = Math.round(rect1.top + rect1.height / 2);
        } else {
            p1.x = p2.x = Math.round(rect1.left + rect1.width / 2);
        }

        if (rect1.bottom < rect2.top) {
            p1.y = Math.round(rect1.bottom);
            p2.y = Math.round(rect2.top);
            if (p1.x === p2.x) {
                p1.x = p2.x = Math.round(Math.max(rect1.left, rect2.left) + (Math.min(rect1.right, rect2.right) - Math.max(rect1.left, rect2.left)) / 2);
            }
        } else if (rect2.bottom < rect1.top) {
            p1.y = Math.round(rect1.top);
            p2.y = Math.round(rect2.bottom);
            if (p1.x === p2.x) {
                p1.x = p2.x = Math.round(Math.max(rect1.left, rect2.left) + (Math.min(rect1.right, rect2.right) - Math.max(rect1.left, rect2.left)) / 2);
            }
        }

        return { p1, p2 };
    }

    // Measure overlays are position:fixed children of <body>. A transform,
    // filter or CSS zoom on <html>/<body> moves their containing block away
    // from the viewport, while getBoundingClientRect() keeps reporting viewport
    // pixels. The full-size measure overlay reveals that box: its rect gives the
    // origin and its rect/offset ratio the scale. Plain pages map as identity,
    // so existing coordinates and inline styles stay byte-for-byte the same.
    _overlayFrame() {
        const probe = this.measureOverlay;
        if (!probe || !probe.isConnected) return OVERLAY_IDENTITY;
        const rect = probe.getBoundingClientRect();
        const { width, height } = layoutSize(probe);
        const sx = width > 0 && rect.width > 0 ? rect.width / width : 1;
        const sy = height > 0 && rect.height > 0 ? rect.height / height : sx;
        if (Math.abs(rect.left) < 0.01 && Math.abs(rect.top) < 0.01
            && Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001) {
            return OVERLAY_IDENTITY;
        }
        return { identity: false, x: rect.left, y: rect.top, sx, sy };
    }

    _toOverlayRect(rect, frame = this._overlayFrame()) {
        if (frame.identity) return rect;
        const left = (rect.left - frame.x) / frame.sx;
        const top = (rect.top - frame.y) / frame.sy;
        const width = rect.width / frame.sx;
        const height = rect.height / frame.sy;
        return { left, top, width, height, right: left + width, bottom: top + height };
    }

    // Visual scale of an element (transforms and zoom on it or its ancestors)
    // relative to its layout box, or null when it is rotated or skewed and
    // computed box edges cannot be drawn as axis-aligned bands.
    _elementVisualScale(element, rect) {
        for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
            const cs = window.getComputedStyle(node);
            if (cs.rotate && cs.rotate !== 'none' && parseFloat(cs.rotate.split(' ').pop()) !== 0) return null;
            const matrix = cs.transform;
            if (matrix && matrix !== 'none') {
                const values = matrix.slice(matrix.indexOf('(') + 1, -1).split(',').map(parseFloat);
                const [b, c] = matrix.startsWith('matrix3d') ? [values[1], values[4]] : [values[1], values[2]];
                if (Math.abs(b) > 1e-6 || Math.abs(c) > 1e-6) return null;
            }
        }
        // Use the fractional used size (offsetWidth/Height are rounded). Boxes
        // without a px size, such as non-replaced inlines, cannot be
        // transformed themselves, so the nearest sized ancestor's scale applies.
        const usedBorderBox = (node) => {
            const cs = window.getComputedStyle(node);
            const size = (value, edges) => {
                if (!/px$/.test(value)) return NaN;
                const used = parseFloat(value);
                if (cs.boxSizing === 'border-box') return used;
                return used + edges.reduce((sum, edge) => sum + (parseFloat(cs[edge]) || 0), 0);
            };
            return {
                width: size(cs.width, ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']),
                height: size(cs.height, ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']),
            };
        };
        const ratio = (visual, layout) => {
            if (!(layout > 0) || !(visual > 0)) return null;
            const value = visual / layout;
            return Math.abs(visual - layout) <= 0.05 || Math.abs(value - 1) < 1e-3 ? 1 : value;
        };
        let source = element;
        let sourceRect = rect;
        let layout = usedBorderBox(element);
        while (!(layout.width > 0 && layout.height > 0) && source.parentElement) {
            source = source.parentElement;
            layout = usedBorderBox(source);
            sourceRect = source.getBoundingClientRect();
        }
        const x = ratio(sourceRect.width, layout.width) || 1;
        const y = ratio(sourceRect.height, layout.height) || x;
        return { x, y };
    }

    _formatBoxNumber(value) {
        return String(Math.round(value * 100) / 100);
    }

    isPanelElement(element) {
        let current = element;
        while (current) {
            if (current.classList && (
                current.classList.contains('lgv-panel') ||
                current.classList.contains('lgv-toggle-btn') ||
                current.classList.contains('lgv-mode-status') ||
                current.classList.contains('lgv-measure-tooltip') ||
                current.classList.contains('lgv-measure-info-panel') ||
                current.classList.contains('lgv-export-toolbar')
            )) {
                return true;
            }
            current = current.parentElement;
        }
        return false;
    }

    clearMeasurements() {
        if (!this.measureOverlay) return;
        this.measureOverlay.innerHTML = '';
    }

    _getElementSelector(element) {
        if (!element || !element.tagName) return 'element';
        const tag = element.tagName.toLowerCase();
        const id = element.id ? `#${element.id}` : '';
        const cls = element.className && typeof element.className === 'string'
            ? '.' + element.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
            : '';
        return `${tag}${id || cls}` || tag;
    }

    _parseBoxValues(str) {
        const parts = str.split(' ').map(value => parseFloat(value) || 0);
        if (parts.length === 1) return { top: parts[0], right: parts[0], bottom: parts[0], left: parts[0] };
        if (parts.length === 2) return { top: parts[0], right: parts[1], bottom: parts[0], left: parts[1] };
        if (parts.length === 3) return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[1] };
        return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] };
    }

    _rgbToHex(colorStr) {
        const rgbMatch = String(colorStr || '').match(/\d+/g);
        if (rgbMatch && rgbMatch.length >= 3) {
            return '#' + rgbMatch.slice(0, 3).map(value => parseInt(value, 10).toString(16).padStart(2, '0')).join('').toUpperCase();
        }
        return colorStr;
    }

    async _copyText(text) {
        if (!await copyText(text)) throw new Error('copy failed');
    }

    _flashInlineButton(btn, replacement = 'ok', success = true) {
        if (!btn) return;
        if (btn.dataset.lgvOriginalText === undefined) {
            btn.dataset.lgvOriginalText = btn.textContent;
        }
        const original = btn.dataset.lgvOriginalText;
        btn.textContent = replacement;
        btn.classList.toggle('lgv-mip-copy-ok', success);
        window.clearTimeout(btn._lgvFlashTimer);
        btn._lgvFlashTimer = window.setTimeout(() => {
            btn.textContent = original;
            btn.classList.remove('lgv-mip-copy-ok');
            delete btn.dataset.lgvOriginalText;
            btn._lgvFlashTimer = null;
        }, 1500);
    }

    _escapeHtml(value) {
        return escapeHtml(value);
    }

}
