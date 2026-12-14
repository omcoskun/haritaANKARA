// Keeps the URL hash in sync with the map state. Debounced (~300ms) and always replaceState,
// never pushState: browser history is not filled with camera moves, and the pathname (with
// react-router's /haritaankara basename) is never touched.
export const URL_SYNC_DELAY_MS = 300;

export function createUrlSync({
    readHash,
    delay = URL_SYNC_DELAY_MS,
    setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutFn = id => clearTimeout(id),
    getLocation = () => (typeof window !== 'undefined' ? window.location : null),
    getHistory = () => (typeof window !== 'undefined' ? window.history : null)
} = {}) {
    let timer = null;
    let disposed = false;

    function clear() {
        if (timer !== null) {
            clearTimeoutFn(timer);
            timer = null;
        }
    }

    function write() {
        if (disposed || typeof readHash !== 'function') return false;
        let raw;
        try {
            raw = readHash();
        } catch (error) {
            return false;
        }
        if (typeof raw !== 'string' || !raw) return false;
        const hash = raw.startsWith('#') ? raw : `#${raw}`;
        if (hash === '#') return false;

        const location = getLocation();
        const history = getHistory();
        if (!location || !history || typeof history.replaceState !== 'function') return false;
        if (location.hash === hash) return false;

        const pathname = typeof location.pathname === 'string' && location.pathname ? location.pathname : '/';
        const search = typeof location.search === 'string' ? location.search : '';
        const target = `${pathname}${search}${hash}`;
        try {
            // Preserve the router's history state object; only the hash part of the URL changes.
            history.replaceState(history.state, '', target);
            return true;
        } catch (error) {
            return false;
        }
    }

    function flush() {
        clear();
        return write();
    }

    function schedule() {
        if (disposed) return;
        clear();
        timer = setTimeoutFn(() => {
            timer = null;
            write();
        }, delay);
    }

    function dispose() {
        disposed = true;
        clear();
    }

    return {
        schedule,
        flush,
        dispose,
        isScheduled: () => timer !== null
    };
}
