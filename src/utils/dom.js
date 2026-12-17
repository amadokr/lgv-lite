export function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Coalesces rapid-fire calls into one per animation frame, with a background-tab fallback.
export function rafThrottle(fn) {
    let frameId = null;
    let fallbackTimer = null;
    let lastArgs = [];
    let lastContext;

    function flush() {
        if (frameId === null && fallbackTimer === null) return;
        if (frameId !== null) cancelAnimationFrame(frameId);
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        frameId = null;
        fallbackTimer = null;
        const argsToUse = lastArgs;
        const contextToUse = lastContext;
        lastArgs = [];
        lastContext = undefined;
        fn.apply(contextToUse, argsToUse);
    }

    function throttled(...args) {
        lastArgs = args;
        lastContext = this;
        if (frameId !== null || fallbackTimer !== null) return;
        frameId = requestAnimationFrame(flush);
        fallbackTimer = setTimeout(flush, 100);
    }

    throttled.cancel = () => {
        if (frameId !== null) cancelAnimationFrame(frameId);
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        frameId = null;
        fallbackTimer = null;
        lastArgs = [];
        lastContext = undefined;
    };

    return throttled;
}

