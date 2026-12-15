export async function copyText(text) {
    try {
        const value = String(text == null ? '' : text);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            try {
                await navigator.clipboard.writeText(value);
                return true;
            } catch (error) {
                // Older browsers and denied permissions can still allow copy.
            }
        }
        const previousFocus = document.activeElement;
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.style.cssText = 'position:fixed;left:-9999px;top:0;';
        try {
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();
            return document.execCommand('copy') === true;
        } finally {
            textarea.remove();
            if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
        }
    } catch (error) {
        return false;
    }
}
