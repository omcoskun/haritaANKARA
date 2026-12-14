// Sharing a map view: Web Share on touch devices where it exists, otherwise copy the URL to
// the clipboard (with the old hidden-textarea fallback for browsers without the async API).

export const SHARE_TITLE = 'Harita Ankara';
export const SHARE_LABEL = 'Paylaş';
export const SHARE_ARIA_LABEL = 'Bu görünümün bağlantısını paylaş';
export const SHARE_COPIED_MESSAGE = 'Bağlantı kopyalandı';
export const SHARE_COPY_ERROR_MESSAGE = 'Bağlantı kopyalanamadı';

export const SHARE_RESULT = Object.freeze({
    SHARED: 'shared',
    COPIED: 'copied',
    CANCELLED: 'cancelled',
    FAILED: 'failed'
});

function resolveEnv(env = {}) {
    const source = env && typeof env === 'object' ? env : {};
    return {
        navigator: source.navigator !== undefined
            ? source.navigator
            : (typeof navigator !== 'undefined' ? navigator : null),
        window: source.window !== undefined
            ? source.window
            : (typeof window !== 'undefined' ? window : null),
        document: source.document !== undefined
            ? source.document
            : (typeof document !== 'undefined' ? document : null)
    };
}

export function isTouchDevice(env = {}) {
    const { navigator: nav, window: win } = resolveEnv(env);
    if (nav && Number(nav.maxTouchPoints) > 0) return true;
    if (win) {
        if (typeof win.matchMedia === 'function') {
            try {
                if (win.matchMedia('(pointer: coarse)').matches) return true;
            } catch (error) {
                // matchMedia can fail in unusual embeds; fall through to the feature checks.
            }
        }
        if ('ontouchstart' in win) return true;
    }
    return false;
}

export function isAbortError(error) {
    return Boolean(error && (error.name === 'AbortError' || error.name === 'ShareCanceledError'));
}

// Hidden textarea + execCommand('copy'): still the only option in older browsers and some
// in-app webviews where navigator.clipboard is missing or rejects. Always removes the textarea.
export function legacyCopy(text, doc) {
    if (!doc || typeof doc.createElement !== 'function' || !doc.body
        || typeof doc.body.appendChild !== 'function') return false;
    let textarea = null;
    try {
        textarea = doc.createElement('textarea');
        textarea.value = String(text);
        if (typeof textarea.setAttribute === 'function') {
            textarea.setAttribute('readonly', '');
            textarea.setAttribute('aria-hidden', 'true');
        }
        if (textarea.style) {
            textarea.style.position = 'fixed';
            textarea.style.top = '0';
            textarea.style.left = '-9999px';
            textarea.style.opacity = '0';
        }
        doc.body.appendChild(textarea);
        if (typeof textarea.focus === 'function') textarea.focus();
        if (typeof textarea.select === 'function') textarea.select();
        if (typeof textarea.setSelectionRange === 'function') {
            textarea.setSelectionRange(0, String(text).length);
        }
        if (typeof doc.execCommand !== 'function') return false;
        return Boolean(doc.execCommand('copy'));
    } catch (error) {
        return false;
    } finally {
        if (textarea) {
            try {
                if (textarea.parentNode && typeof textarea.parentNode.removeChild === 'function') {
                    textarea.parentNode.removeChild(textarea);
                } else if (typeof doc.body.removeChild === 'function') {
                    doc.body.removeChild(textarea);
                }
            } catch (error) {
                // Already detached.
            }
        }
    }
}

export async function copyTextToClipboard(text, env = {}) {
    const value = typeof text === 'string' ? text : '';
    if (!value) return false;
    const { navigator: nav, document: doc } = resolveEnv(env);
    const clipboard = nav && nav.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
        try {
            await clipboard.writeText(value);
            return true;
        } catch (error) {
            // Permission denied or insecure context: try the legacy path below.
        }
    }
    return legacyCopy(value, doc);
}

// Returns one of SHARE_RESULT. A cancelled native share sheet is not an error.
export async function shareOrCopyUrl(url, env = {}) {
    if (typeof url !== 'string' || !url) return SHARE_RESULT.FAILED;
    const { navigator: nav } = resolveEnv(env);
    const touch = env && env.touch !== undefined ? Boolean(env.touch) : isTouchDevice(env);
    if (touch && nav && typeof nav.share === 'function') {
        try {
            await nav.share({ title: SHARE_TITLE, url });
            return SHARE_RESULT.SHARED;
        } catch (error) {
            if (isAbortError(error)) return SHARE_RESULT.CANCELLED;
            // The share sheet failed (not a cancellation): copying the link is still useful.
        }
    }
    const copied = await copyTextToClipboard(url, env);
    return copied ? SHARE_RESULT.COPIED : SHARE_RESULT.FAILED;
}

export function toastMessageForShareResult(result) {
    if (result === SHARE_RESULT.COPIED) return SHARE_COPIED_MESSAGE;
    if (result === SHARE_RESULT.FAILED) return SHARE_COPY_ERROR_MESSAGE;
    return null;
}
