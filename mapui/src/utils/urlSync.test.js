import { describe, expect, test } from 'vitest';
import { createUrlSync, URL_SYNC_DELAY_MS } from './urlSync';

function fakeEnvironment(initialHash = '') {
    const location = {
        origin: 'https://saricicekibrahim.github.io',
        pathname: '/haritaankara/',
        search: '',
        hash: initialHash
    };
    location.href = `${location.origin}${location.pathname}${location.search}${location.hash}`;
    const calls = [];
    const history = {
        state: { fromRouter: true },
        replaceState(state, title, url) {
            calls.push({ method: 'replaceState', state, title, url });
            const hashIndex = url.indexOf('#');
            location.hash = hashIndex === -1 ? '' : url.slice(hashIndex);
            location.pathname = url.split('#')[0].split('?')[0] || location.pathname;
        },
        pushState(state, title, url) {
            calls.push({ method: 'pushState', state, title, url });
        }
    };
    return { location, history, calls };
}

function fakeTimers() {
    let nextId = 1;
    const pending = new Map();
    const cleared = [];
    return {
        pending,
        cleared,
        setTimeoutFn(fn, ms) {
            const id = nextId;
            nextId += 1;
            pending.set(id, { fn, ms });
            return id;
        },
        clearTimeoutFn(id) {
            cleared.push(id);
            pending.delete(id);
        },
        runAll() {
            const entries = Array.from(pending.entries());
            pending.clear();
            entries.forEach(([, entry]) => entry.fn());
        }
    };
}

describe('createUrlSync', () => {
    test('debounces state changes ~300ms and only writes once', () => {
        const env = fakeEnvironment();
        const timers = fakeTimers();
        let hash = '#v=1&m=12.4/39.9307/32.85439';
        const sync = createUrlSync({
            readHash: () => hash,
            getLocation: () => env.location,
            getHistory: () => env.history,
            setTimeoutFn: timers.setTimeoutFn,
            clearTimeoutFn: timers.clearTimeoutFn
        });
        expect(URL_SYNC_DELAY_MS).toBe(300);

        sync.schedule();
        expect(sync.isScheduled()).toBe(true);
        expect(timers.pending.size).toBe(1);
        expect(Array.from(timers.pending.values())[0].ms).toBe(300);

        sync.schedule();
        sync.schedule();
        expect(timers.pending.size).toBe(1);
        expect(timers.cleared).toHaveLength(2);
        expect(env.calls).toHaveLength(0);

        hash = '#v=1&m=15/39.92155/32.85172&l=layerA*80';
        timers.runAll();
        expect(env.calls).toEqual([{
            method: 'replaceState',
            state: { fromRouter: true },
            title: '',
            url: '/haritaankara/#v=1&m=15/39.92155/32.85172&l=layerA*80'
        }]);
        expect(env.location.pathname).toBe('/haritaankara/');
        expect(env.location.hash).toBe('#v=1&m=15/39.92155/32.85172&l=layerA*80');
        expect(sync.isScheduled()).toBe(false);
    });

    test('never uses pushState and skips identical hashes', () => {
        const env = fakeEnvironment('#v=1&m=15/39.92155/32.85172');
        const sync = createUrlSync({
            readHash: () => '#v=1&m=15/39.92155/32.85172',
            getLocation: () => env.location,
            getHistory: () => env.history
        });
        expect(sync.flush()).toBe(false);
        expect(env.calls).toHaveLength(0);

        const next = createUrlSync({
            readHash: () => '#v=1&m=16/39.92155/32.85172',
            getLocation: () => env.location,
            getHistory: () => env.history
        });
        expect(next.flush()).toBe(true);
        expect(env.calls.map(call => call.method)).toEqual(['replaceState']);
        expect(env.calls.some(call => call.method === 'pushState')).toBe(false);
    });

    test('keeps the query string and pathname of a shared link', () => {
        const env = fakeEnvironment();
        env.location.pathname = '/haritaankara/';
        env.location.search = '?ref=test';
        const sync = createUrlSync({
            readHash: () => 'v=1&m=15/39.92155/32.85172',
            getLocation: () => env.location,
            getHistory: () => env.history
        });
        expect(sync.flush()).toBe(true);
        expect(env.calls[0].url).toBe('/haritaankara/?ref=test#v=1&m=15/39.92155/32.85172');
    });

    test('dispose clears the pending timer and blocks further writes', () => {
        const env = fakeEnvironment();
        const timers = fakeTimers();
        const sync = createUrlSync({
            readHash: () => '#v=1&m=15/39.92155/32.85172',
            getLocation: () => env.location,
            getHistory: () => env.history,
            setTimeoutFn: timers.setTimeoutFn,
            clearTimeoutFn: timers.clearTimeoutFn
        });
        sync.schedule();
        expect(timers.pending.size).toBe(1);
        sync.dispose();
        expect(timers.pending.size).toBe(0);
        expect(timers.cleared).toHaveLength(1);
        sync.schedule();
        expect(timers.pending.size).toBe(0);
        expect(sync.flush()).toBe(false);
        expect(env.calls).toHaveLength(0);
    });

    test('survives a throwing hash reader or history without replaceState', () => {
        const env = fakeEnvironment();
        const broken = createUrlSync({
            readHash: () => { throw new Error('broken'); },
            getLocation: () => env.location,
            getHistory: () => env.history
        });
        expect(broken.flush()).toBe(false);

        const throwing = createUrlSync({
            readHash: () => '#v=1&m=15/39.92155/32.85172',
            getLocation: () => env.location,
            getHistory: () => ({ state: null, replaceState: () => { throw new Error('blocked'); } })
        });
        expect(throwing.flush()).toBe(false);

        const missing = createUrlSync({
            readHash: () => '#v=1&m=15/39.92155/32.85172',
            getLocation: () => null,
            getHistory: () => null
        });
        expect(missing.flush()).toBe(false);
    });
});
