import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    stopPositions,
    fitPositions,
    shortYear,
    createCetvel,
    hitHandle,
    handleDirection,
    canRepeat,
    isDragMove,
    dragPosition,
    wheelTurn
} from './cetvelCizimi';
import { STOPS } from './katalog';

describe('stopPositions', () => {
    it('keeps the ends inside the track and every gap wide enough to hit', () => {
        [320, 390, 768, 1440].forEach(width => {
            const pos = stopPositions(STOPS, width, 2026);
            expect(pos).toHaveLength(STOPS.length);
            expect(pos[0]).toBe(16);
            expect(pos[pos.length - 1]).toBeCloseTo(width - 16, 6);
            for (let i = 1; i < pos.length; i++) expect(pos[i] - pos[i - 1]).toBeGreaterThan(5);
        });
    });

    it('gives long stretches of time more room on a wide ruler', () => {
        const pos = stopPositions(STOPS, 1440, 2026);
        const gap = (a, b) => pos[STOPS.findIndex(s => s.key === b)] - pos[STOPS.findIndex(s => s.key === a)];
        expect(gap('1982', '1998')).toBeGreaterThan(gap('1928', '1929'));
    });

    it('fitPositions gives every gap its room and the rest by the years, or null', () => {
        const stops = [1920, 1921, 1960].map(year => ({ kind: 'year', year }));
        const pos = fitPositions(stops, 232, 2026, [40, 40]);
        expect(pos[0]).toBe(16);
        expect(pos[2]).toBeCloseTo(216, 6);
        expect(pos[1] - pos[0]).toBeCloseTo(40 + 120 / 40, 6);
        expect(fitPositions(stops, 90, 2026, [40, 40])).toBeNull();
    });

    it('shortYear writes the last two digits', () => {
        expect(['1936', '~1930', 'Bugün', '?'].map(shortYear)).toEqual(['’36', '~’30', 'Bugün', '?']);
    });

    it('centres a single stop', () => {
        expect(stopPositions([{ kind: 'today' }], 200, 2026)).toEqual([100]);
    });
});

describe('ruler handle helpers', () => {
    const handle = { left: 100, right: 164, top: 40, bottom: 64 };

    it('hit-tests the handle rectangle and splits it at the visual midpoint', () => {
        expect(hitHandle(110, 50, handle)).toBe(true);
        expect(handleDirection(110, handle)).toBe(-1);
        expect(hitHandle(150, 50, handle)).toBe(true);
        expect(handleDirection(150, handle)).toBe(1);
        expect(hitHandle(110, 20, handle)).toBe(false);
        expect(handleDirection(132, handle)).toBe(1);
        expect(handleDirection(131.99, handle)).toBe(-1);
    });

    it('uses the actual handle rectangle when clamped at the first or last stop', () => {
        const first = { left: 0, right: 64, top: 40, bottom: 64 };
        const last = { left: 336, right: 400, top: 40, bottom: 64 };
        expect(hitHandle(40, 50, first)).toBe(true);
        expect(handleDirection(40, first)).toBe(1);
        expect(handleDirection(10, first)).toBe(-1);
        expect(hitHandle(340, 50, last)).toBe(true);
        expect(handleDirection(340, last)).toBe(-1);
        expect(handleDirection(380, last)).toBe(1);
    });

    it('accepts repeats up to exactly 900 ms and 16 px, but not at 901 ms or 17 px', () => {
        const last = { x: 150, y: 50, time: 1000, direction: 1 };
        expect(canRepeat(last, 150, 50, 1900)).toBe(true);
        expect(canRepeat(last, 150, 50, 1901)).toBe(false);
        expect(canRepeat(last, 166, 50, 1400)).toBe(true);
        expect(canRepeat(last, 167, 50, 1400)).toBe(false);
        expect(canRepeat(null, 150, 50, 1000)).toBe(false);
    });

    it('turns a handle press into a drag at exactly 5 px, not at 4.99 px', () => {
        expect(isDragMove(140, 50, 144.99, 50)).toBe(false);
        expect(isDragMove(140, 50, 145, 50)).toBe(true);
        expect(isDragMove(0, 0, 3, 4)).toBe(true);
    });

    it('moves the needle by pointer travel from the grab point, clamped at both ends', () => {
        expect(dragPosition(120, 140, 146, 0, 16, 384)).toBe(126);
        expect(dragPosition(120, 140, 146, 0, 16, 384)).not.toBe(146);
        expect(dragPosition(16, 140, 100, 0, 16, 384)).toBe(16);
        expect(dragPosition(384, 140, 200, 0, 16, 384)).toBe(384);
        const trackLeft = 37;
        expect(dragPosition(120, 140, 146, trackLeft, 16, 384)).toBe(trackLeft + 126);
        expect(dragPosition(16, 140, 100, trackLeft, 16, 384)).toBe(trackLeft + 16);
        expect(dragPosition(384, 140, 200, trackLeft, 16, 384)).toBe(trackLeft + 384);
    });
});

function makeStops(years = 6) {
    const stops = [{ key: 'tarihsiz', kind: 'undated', label: 'Tarihsiz', tick: '?', year: null, count: 1 }];
    for (let i = 0; i < years; i++) {
        const year = 1920 + i;
        stops.push({ key: String(year), kind: 'year', label: String(year), year, count: 1 });
    }
    stops.push({ key: 'bugun', kind: 'today', label: 'Bugün', year: null, count: 0 });
    return stops;
}

const DEFAULT_HANDLE_RECT = { left: 100, right: 164, top: 40, bottom: 64, width: 64, height: 24 };

function makeElement(tag) {
    const listeners = new Map();
    let classes = new Set();
    return {
        tag,
        children: [],
        attributes: {},
        style: { setProperty: vi.fn() },
        textContent: '',
        parent: null,
        _rect: { ...DEFAULT_HANDLE_RECT },
        get className() { return [...classes].join(' '); },
        set className(value) { classes = new Set(String(value).split(/\s+/).filter(Boolean)); },
        classList: {
            add: (...names) => names.forEach(name => classes.add(name)),
            remove: (...names) => names.forEach(name => classes.delete(name)),
            toggle: (name, force) => {
                const on = force === undefined ? !classes.has(name) : Boolean(force);
                if (on) classes.add(name); else classes.delete(name);
                return on;
            },
            contains: name => classes.has(name)
        },
        setAttribute(name, value) { this.attributes[name] = String(value); },
        appendChild(child) { child.parent = this; this.children.push(child); return child; },
        insertBefore(child, before) {
            child.parent = this;
            const at = this.children.indexOf(before);
            if (at === -1) this.children.push(child);
            else this.children.splice(at, 0, child);
            return child;
        },
        removeChild(child) {
            const at = this.children.indexOf(child);
            if (at !== -1) this.children.splice(at, 1);
            child.parent = null;
            return child;
        },
        remove() { if (this.parent) this.parent.removeChild(this); },
        get firstChild() { return this.children[0] || null; },
        addEventListener(type, handler) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(handler);
        },
        removeEventListener(type, handler) {
            const list = listeners.get(type) || [];
            const at = list.indexOf(handler);
            if (at !== -1) list.splice(at, 1);
        },
        dispatch(type, event = {}) {
            for (const handler of (listeners.get(type) || []).slice()) handler(event);
        },
        listenerCount(type) { return (listeners.get(type) || []).length; },
        getBoundingClientRect() { return this._rect; },
        focus: vi.fn(),
        setPointerCapture: vi.fn(),
        releasePointerCapture: vi.fn()
    };
}

function mountRuler({
    stops = makeStops(),
    index = 3,
    width = 400,
    height = 100,
    trackLeft = 0,
    onPreview,
    onCommit,
    onEngage,
    onOpen
} = {}) {
    const root = makeElement('div');
    const track = makeElement('div');
    const input = makeElement('input');
    const drawing = makeElement('svg');
    root.className = 'cetvel';
    root.querySelector = selector => ({
        '.cetvel__iz': track,
        '.cetvel__girdi': input,
        '.cetvel__cizim': drawing
    }[selector] || null);
    track._rect = { left: trackLeft, top: 0, right: trackLeft + width, bottom: height, width, height };
    // About 7 px a character at 15 px, less in a smaller hand.
    const context = {
        font: '',
        measureText: text => ({ width: (String(text).length * 7 * (parseFloat(/(\d+)px/.exec(context.font)?.[1]) || 15)) / 15 })
    };
    const document = {
        activeElement: null,
        createElement: tag => {
            if (tag === 'canvas') return { getContext: () => context };
            return makeElement(tag);
        },
        createElementNS: (namespace, tag) => makeElement(tag)
    };
    vi.stubGlobal('document', document);
    const api = createCetvel(root, { stops, thisYear: 2026, index, onPreview, onCommit, onEngage, onOpen });
    const handle = track.children.find(child => child.classList.contains('cetvel__tutamak'));
    const needle = track.children.find(child => child.classList.contains('cetvel__igne'));
    const handleText = handle.children.find(child => child.classList.contains('cetvel__tutamak-yazi'));
    const setHandleRect = ({ left, right, top, bottom }) => {
        handle._rect = { left, right, top, bottom, width: right - left, height: bottom - top };
    };
    const setTrackLeft = left => {
        track._rect = { ...track._rect, left, right: left + track._rect.width };
    };
    const send = (type, { x, y, time = 0, id = 1, pointerType = 'touch', button = 0 } = {}) => {
        track.dispatch(type, {
            pointerId: id,
            pointerType,
            button,
            clientX: x,
            clientY: y,
            timeStamp: time,
            preventDefault: vi.fn()
        });
    };
    return { root, track, input, drawing, handle, needle, handleText, api, stops, setHandleRect, setTrackLeft, send };
}

describe('ruler pointer interaction', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', globalThis);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('steps one stop on a handle tap, previewing before a single final commit', () => {
        const calls = [];
        const env = mountRuler({
            index: 5,
            onEngage: vi.fn(() => calls.push('engage')),
            onPreview: vi.fn(i => calls.push(`preview:${i}`)),
            onCommit: vi.fn((i, info) => calls.push(`commit:${i}:${info.final}`))
        });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        expect(env.api.index).toBe(5);
        expect(env.api.dragging).toBe(false);
        expect(env.root.classList.contains('suruklenirken')).toBe(false);
        env.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(calls).toEqual(['engage', 'preview:6', 'commit:6:true']);
        expect(env.api.index).toBe(6);
        expect(env.track.releasePointerCapture).toHaveBeenCalledWith(1);
        vi.advanceTimersByTime(1000);
        expect(calls).toEqual(['engage', 'preview:6', 'commit:6:true']);
    });

    it('steps backward on a left-half handle tap', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 5, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 110, y: 50, time: 1000 });
        env.send('pointerup', { x: 110, y: 50, time: 1000 });
        expect(env.api.index).toBe(4);
        expect(onPreview).toHaveBeenCalledWith(4);
        expect(onCommit).toHaveBeenCalledWith(4, { final: true });
    });

    it('does nothing at the ends without wraparound, preview or commit', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const first = mountRuler({ index: 0, onPreview, onCommit });
        first.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        first.send('pointerdown', { x: 110, y: 50, time: 1000 });
        first.send('pointerup', { x: 110, y: 50, time: 1000 });
        expect(first.api.index).toBe(0);

        const last = mountRuler({ index: 7, onPreview, onCommit });
        last.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        last.send('pointerdown', { x: 150, y: 50, time: 1000 });
        last.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(last.api.index).toBe(7);
        expect(onPreview).not.toHaveBeenCalled();
        expect(onCommit).not.toHaveBeenCalled();
    });

    it('reads direction from the clamped handle rectangle at the first and last stops', () => {
        const next = mountRuler({ index: 0 });
        next.setHandleRect({ left: 0, right: 64, top: 40, bottom: 64 });
        next.send('pointerdown', { x: 40, y: 50, time: 1000 });
        next.send('pointerup', { x: 40, y: 50, time: 1000 });
        expect(next.api.index).toBe(1);

        const prev = mountRuler({ index: 7 });
        prev.setHandleRect({ left: 336, right: 400, top: 40, bottom: 64 });
        prev.send('pointerdown', { x: 340, y: 50, time: 1000 });
        prev.send('pointerup', { x: 340, y: 50, time: 1000 });
        expect(prev.api.index).toBe(6);
    });

    it('keeps repeating the last handle direction within 900 ms and 16 px', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 3, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(env.api.index).toBe(4);

        env.setHandleRect({ left: 140, right: 204, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1500 });
        env.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(env.api.index).toBe(5);

        env.setHandleRect({ left: 170, right: 234, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 2400 });
        env.send('pointerup', { x: 150, y: 50, time: 2400 });
        expect(env.api.index).toBe(6);
        expect(onPreview.mock.calls.map(call => call[0])).toEqual([4, 5, 6]);
        expect(onCommit.mock.calls).toEqual([
            [4, { final: true }],
            [5, { final: true }],
            [6, { final: true }]
        ]);
    });

    it('falls back to ordinary hit testing at 901 ms or 17 px', () => {
        const late = mountRuler({ index: 3 });
        late.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        late.send('pointerdown', { x: 150, y: 50, time: 1000 });
        late.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(late.api.index).toBe(4);
        late.setHandleRect({ left: 140, right: 204, top: 40, bottom: 64 });
        late.send('pointerdown', { x: 150, y: 50, time: 1901 });
        late.send('pointerup', { x: 150, y: 50, time: 1901 });
        expect(late.api.index).toBe(3);

        const far = mountRuler({ index: 3 });
        far.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        far.send('pointerdown', { x: 150, y: 50, time: 1000 });
        far.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(far.api.index).toBe(4);
        far.setHandleRect({ left: 150, right: 220, top: 40, bottom: 64 });
        far.send('pointerdown', { x: 167, y: 50, time: 1500 });
        far.send('pointerup', { x: 167, y: 50, time: 1500 });
        expect(far.api.index).toBe(3);
    });

    it('drags from the original grab offset instead of jumping to the pointer', () => {
        const env = mountRuler({ index: 4, width: 400 });
        const positions = env.api.positions();
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.setTrackLeft(37);
        env.send('pointerdown', { x: 140, y: 50, time: 1000 });
        expect(env.api.index).toBe(4);
        env.send('pointermove', { x: 146, y: 50, time: 1100 });
        expect(env.api.dragging).toBe(true);
        const moved = Number(/translate3d\(([-\d.]+)px/.exec(env.needle.style.transform)[1]);
        expect(moved).toBeCloseTo(positions[4] + 6, 6);
        expect(env.api.index).toBe(4);
        env.send('pointerup', { x: 146, y: 50, time: 1200 });
    });

    it('stays a tap below 5 px and becomes a drag at exactly 5 px', () => {
        const previews = vi.fn();
        const commits = vi.fn();
        const tapEnv = mountRuler({ index: 4, onPreview: previews, onCommit: commits });
        tapEnv.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        tapEnv.send('pointerdown', { x: 150, y: 50, time: 1000 });
        tapEnv.send('pointermove', { x: 154.99, y: 50, time: 1050 });
        expect(tapEnv.api.dragging).toBe(false);
        expect(tapEnv.root.classList.contains('suruklenirken')).toBe(false);
        expect(tapEnv.api.index).toBe(4);
        tapEnv.send('pointerup', { x: 154.99, y: 50, time: 1100 });
        expect(tapEnv.api.index).toBe(5);
        expect(previews).toHaveBeenCalledWith(5);
        expect(commits).toHaveBeenCalledWith(5, { final: true });

        const dragEnv = mountRuler({ index: 4 });
        dragEnv.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        dragEnv.send('pointerdown', { x: 150, y: 50, time: 1000 });
        dragEnv.send('pointermove', { x: 155, y: 50, time: 1050 });
        expect(dragEnv.api.dragging).toBe(true);
        expect(dragEnv.root.classList.contains('suruklenirken')).toBe(true);
        dragEnv.send('pointerup', { x: 155, y: 50, time: 1100 });
        expect(dragEnv.api.index).toBe(4);
    });

    it('keeps an active drag when the pointer returns to its starting point', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 4, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointermove', { x: 156, y: 50, time: 1050 });
        expect(env.api.dragging).toBe(true);
        env.send('pointermove', { x: 150, y: 50, time: 1100 });
        env.send('pointerup', { x: 150, y: 50, time: 1150 });
        expect(env.api.index).toBe(4);
        expect(onPreview).not.toHaveBeenCalled();
        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(onCommit).toHaveBeenCalledWith(4, { final: true });
        expect(env.root.classList.contains('suruklenirken')).toBe(false);
        expect(env.api.dragging).toBe(false);
    });

    it('commits the handle release position when the final pointermove is missing', () => {
        const calls = [];
        const env = mountRuler({
            index: 4,
            onPreview: vi.fn(i => calls.push(`preview:${i}`)),
            onCommit: vi.fn((i, info) => calls.push(`commit:${i}:${info.final}`))
        });
        const positions = env.api.positions();
        const delta = positions[5] - positions[4];
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointermove', { x: 156, y: 50, time: 1050 });
        env.send('pointerup', { x: 150 + delta, y: 50, time: 1100 });
        expect(env.api.index).toBe(5);
        expect(calls).toEqual(['preview:5', 'commit:5:true']);
        vi.advanceTimersByTime(500);
        expect(calls).toEqual(['preview:5', 'commit:5:true']);
    });

    it('returns an active drag to its starting stop when the release omits the final move', () => {
        const calls = [];
        const env = mountRuler({
            index: 4,
            onPreview: vi.fn(i => calls.push(`preview:${i}`)),
            onCommit: vi.fn((i, info) => calls.push(`commit:${i}:${info.final}`))
        });
        const positions = env.api.positions();
        const delta = positions[5] - positions[4];
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointermove', { x: 150 + delta, y: 50, time: 1050 });
        expect(env.api.dragging).toBe(true);
        env.send('pointerup', { x: 150, y: 50, time: 1100 });
        expect(env.api.index).toBe(4);
        expect(env.api.dragging).toBe(false);
        expect(env.root.classList.contains('suruklenirken')).toBe(false);
        expect(calls).toEqual(['preview:5', 'preview:4', 'commit:4:true']);
        vi.advanceTimersByTime(500);
        expect(calls).toEqual(['preview:5', 'preview:4', 'commit:4:true']);
    });

    it('drags to the release position when a handle is released without any move', () => {
        const previews = [];
        const commits = [];
        const env = mountRuler({
            index: 4,
            onPreview: vi.fn(i => previews.push(i)),
            onCommit: vi.fn((i, info) => commits.push([i, info]))
        });
        const positions = env.api.positions();
        const delta = positions[5] - positions[4];
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointerup', { x: 150 + delta, y: 50, time: 1100 });
        expect(env.api.index).toBe(5);
        expect(env.api.dragging).toBe(false);
        expect(previews).toEqual([5]);
        expect(commits).toEqual([[5, { final: true }]]);
        vi.advanceTimersByTime(500);
        expect(commits).toEqual([[5, { final: true }]]);
    });

    it('cancels a pending handle press without stepping or committing', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 5, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointermove', { x: 153, y: 50, time: 1050 });
        env.send('pointercancel', { x: 153, y: 50, time: 1100 });
        expect(env.api.index).toBe(5);
        expect(onPreview).not.toHaveBeenCalled();
        expect(onCommit).not.toHaveBeenCalled();
        expect(env.track.releasePointerCapture).toHaveBeenCalledWith(1);
        expect(env.api.dragging).toBe(false);
        vi.advanceTimersByTime(1000);
        expect(onCommit).not.toHaveBeenCalled();
    });

    it('finishes an already started drag on pointercancel', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 4, onPreview, onCommit });
        const positions = env.api.positions();
        const delta = positions[5] - positions[4];
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointermove', { x: 150 + delta, y: 50, time: 1100 });
        expect(env.api.dragging).toBe(true);
        expect(env.api.index).toBe(5);
        env.send('pointercancel', { x: 150 + delta, y: 50, time: 1200 });
        expect(env.api.dragging).toBe(false);
        expect(env.api.index).toBe(5);
        expect(env.root.classList.contains('suruklenirken')).toBe(false);
        expect(onCommit).toHaveBeenCalledWith(5, { final: true });
        expect(env.needle.style.transform).toBe(`translate3d(${positions[5]}px, 0, 0)`);
        vi.advanceTimersByTime(300);
        expect(onCommit).toHaveBeenCalledTimes(1);
    });

    it('keeps the dwell preview and final commit while dragging', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 4, onPreview, onCommit });
        const positions = env.api.positions();
        const delta = positions[5] - positions[4];
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointermove', { x: 150 + delta, y: 50, time: 1100 });
        expect(env.root.classList.contains('suruklenirken')).toBe(true);
        expect(onPreview).toHaveBeenCalledWith(5);
        expect(onCommit).not.toHaveBeenCalled();
        vi.advanceTimersByTime(140);
        expect(onCommit).toHaveBeenCalledWith(5, { final: false });
        env.send('pointerup', { x: 150 + delta, y: 50, time: 1300 });
        expect(onCommit).toHaveBeenLastCalledWith(5, { final: true });
        expect(onCommit).toHaveBeenCalledTimes(2);
        vi.advanceTimersByTime(500);
        expect(onCommit).toHaveBeenCalledTimes(2);
    });

    it('ignores other pointer ids during a gesture', () => {
        const onEngage = vi.fn();
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 5, onEngage, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000, id: 1 });
        env.send('pointerdown', { x: 110, y: 50, time: 1050, id: 2 });
        env.send('pointermove', { x: 60, y: 50, time: 1100, id: 2 });
        env.send('pointerup', { x: 60, y: 50, time: 1150, id: 2 });
        expect(env.api.dragging).toBe(false);
        expect(env.api.index).toBe(5);
        expect(onCommit).not.toHaveBeenCalled();
        env.send('pointerup', { x: 150, y: 50, time: 1200, id: 1 });
        expect(env.api.index).toBe(6);
        expect(onCommit).toHaveBeenCalledWith(6, { final: true });
        expect(onEngage).toHaveBeenCalledTimes(1);
    });

    it('clears gesture state and listeners on destroy', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 5, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.api.destroy();
        expect(env.track.listenerCount('pointerdown')).toBe(0);
        expect(env.track.listenerCount('pointerup')).toBe(0);
        env.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(env.api.index).toBe(5);
        expect(onPreview).not.toHaveBeenCalled();
        expect(onCommit).not.toHaveBeenCalled();
    });

    it('marks only the first stop as ilk and only the last as son, including undated and Today', () => {
        const stops = makeStops();
        const env = mountRuler({ stops, index: 0 });
        expect(env.handle.classList.contains('cetvel__tutamak')).toBe(true);
        expect(env.handle.classList.contains('ilk')).toBe(true);
        expect(env.handle.classList.contains('son')).toBe(false);
        expect(env.handleText.textContent).toBe('Tarihsiz');

        env.api.set(3);
        expect(env.handle.classList.contains('ilk')).toBe(false);
        expect(env.handle.classList.contains('son')).toBe(false);

        env.api.set(stops.length - 1);
        expect(env.handle.classList.contains('ilk')).toBe(false);
        expect(env.handle.classList.contains('son')).toBe(true);
        expect(env.handleText.textContent).toBe('Bugün');
    });

    function repeatReady() {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ index: 3, onPreview, onCommit });
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(env.api.index).toBe(4);
        env.setHandleRect({ left: 140, right: 204, top: 40, bottom: 64 });
        return env;
    }

    it('keeps repeat history through paint, setPicks, setValueText and a same-index api.set', () => {
        const env = repeatReady();
        env.api.setPicks(4, [0]);
        env.api.setValueText('1924');
        env.api.layout();
        env.api.set(4);
        env.send('pointerdown', { x: 150, y: 50, time: 1500 });
        env.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(env.api.index).toBe(5);
    });

    it('clears repeat history after an ordinary track press', () => {
        const env = repeatReady();
        const positions = env.api.positions();
        env.send('pointerdown', { x: positions[4], y: 20, time: 1200 });
        env.send('pointerup', { x: positions[4], y: 20, time: 1200 });
        expect(env.api.index).toBe(4);
        env.send('pointerdown', { x: 150, y: 50, time: 1500 });
        env.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(env.api.index).toBe(3);
    });

    it('clears repeat history after a drag', () => {
        const env = repeatReady();
        env.send('pointerdown', { x: 150, y: 50, time: 1200 });
        env.send('pointermove', { x: 156, y: 50, time: 1250 });
        expect(env.api.dragging).toBe(true);
        env.send('pointerup', { x: 156, y: 50, time: 1300 });
        expect(env.api.index).toBe(4);
        env.setHandleRect({ left: 140, right: 204, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1500 });
        env.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(env.api.index).toBe(3);
    });

    it('clears repeat history after cancellation', () => {
        const env = repeatReady();
        env.send('pointerdown', { x: 150, y: 50, time: 1200 });
        env.send('pointercancel', { x: 150, y: 50, time: 1250 });
        expect(env.api.index).toBe(4);
        env.send('pointerdown', { x: 150, y: 50, time: 1500 });
        env.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(env.api.index).toBe(3);
    });

    it('clears repeat history after keyboard, native-range or external index navigation', () => {
        const keyEnv = repeatReady();
        keyEnv.input.dispatch('keydown', { key: 'ArrowLeft', preventDefault: vi.fn() });
        vi.advanceTimersByTime(220);
        expect(keyEnv.api.index).toBe(3);
        keyEnv.send('pointerdown', { x: 150, y: 50, time: 1500 });
        keyEnv.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(keyEnv.api.index).toBe(2);

        const inputEnv = repeatReady();
        inputEnv.input.value = '3';
        inputEnv.input.dispatch('input', {});
        vi.advanceTimersByTime(220);
        expect(inputEnv.api.index).toBe(3);
        inputEnv.send('pointerdown', { x: 150, y: 50, time: 1500 });
        inputEnv.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(inputEnv.api.index).toBe(2);

        const apiEnv = repeatReady();
        apiEnv.api.set(3);
        expect(apiEnv.api.index).toBe(3);
        apiEnv.send('pointerdown', { x: 150, y: 50, time: 1500 });
        apiEnv.send('pointerup', { x: 150, y: 50, time: 1500 });
        expect(apiEnv.api.index).toBe(2);
    });

    it('names every year, in a smaller hand or as ’21 when the track is narrow (r10, r12)', () => {
        const texts = env => env.drawing.children.filter(child => child.tag === 'g')
            .map(g => g.children.find(child => child.tag === 'text'));
        const widths = [[400, '15px', '20px'], [330, '13px', '18px'], [280, '13px', '17px'], [260, '12px', '16px'], [230, '12px', '14px'], [210, '11px', '13px']];
        widths.forEach(([width, size, active]) => {
            const env = mountRuler({ index: 4, width });
            const labels = texts(env);
            // Only the active year's small label gives way: the handle prints it in its place.
            labels.forEach((text, i) => expect(text.classList.contains('gizli')).toBe(i === 4));
            expect(env.root.style.setProperty).toHaveBeenCalledWith('--etiket', size);
            expect(env.root.style.setProperty).toHaveBeenCalledWith('--etkin', active);
            env.api.set(5);
            texts(env).forEach((text, i) => expect(text.classList.contains('gizli')).toBe(i === 5));
            vi.unstubAllGlobals();
            vi.stubGlobal('window', globalThis);
        });
        const env = mountRuler({ index: 4, width: 220 });
        expect(texts(env).map(text => text.textContent)).toEqual(['?', '1920', '’21', '’22', '’23', '’24', '’25', 'Bugün']);
        // The handle writes the active year as the row does; the first year stays whole.
        expect(env.handleText.textContent).toBe('’23');
        env.api.set(1);
        expect(env.handleText.textContent).toBe('1920');
        env.api.set(0);
        expect(env.handleText.textContent).toBe('Tarihsiz');
    });

    it('r14: writes the next maps of a year as small numbers, and leaves them their room', () => {
        const year = (label, sira) => ({
            key: label, kind: 'year', label, year: Number(label.slice(0, 4)), count: 1, ...(sira ? { sira } : {})
        });
        const stops = [
            year('1924', 1), year('1924-2', 2), year('1928', 1), year('1928-2', 2), year('1928-3', 3), year('1929'),
            { key: 'today', kind: 'today', label: 'Bugün', year: 2026, count: 0 }
        ];
        const env = mountRuler({ stops, index: 4, width: 300 });
        const texts = env.drawing.children.filter(child => child.tag === 'g')
            .map(g => g.children.find(child => child.tag === 'text'));
        expect(texts.map(text => text.textContent)).toEqual(['1924', '2', '1928', '2', '3', '1929', 'Bugün']);
        expect(texts.map(text => text.attributes.class.includes('cetvel__etiket--ek')))
            .toEqual([false, true, false, true, true, false, false]);
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etiket', '14px');
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--ek', '11px');
        // The active one is written whole by the handle, and only its small number gives way.
        expect(env.handleText.textContent).toBe('1928-3');
        texts.forEach((text, i) => expect(text.classList.contains('gizli')).toBe(i === 4));
        // No two names of the row meet: each is measured at the size it is printed at.
        const xs = env.api.positions();
        const half = (text, i) => (text.textContent.length * 7 * (stops[i].sira > 1 ? 11 : 14)) / 15 / 2;
        for (let i = 1; i < xs.length; i++) {
            const space = xs[i] - half(texts[i], i) - (xs[i - 1] + half(texts[i - 1], i - 1));
            expect(space).toBeGreaterThanOrEqual(6 - 1e-6);
        }
    });

    it('r12: leaves every year room to be the active one, in the row, larger', () => {
        // The mock measures 7 px a character at 15 px: the active year is 4 x 7 x 20 / 15 wide.
        const env = mountRuler({ index: 4, width: 440 });
        const xs = env.api.positions();
        const half = text => (text.length * 7) / 2;
        const tick = i => (env.stops[i].tick === undefined ? env.stops[i].label : env.stops[i].tick);
        for (let i = 1; i < xs.length - 2; i++) {
            const active = Math.ceil((env.stops[i].label.length * 7 * 20) / 15) / 2;
            expect(xs[i] - active - (xs[i - 1] + half(tick(i - 1)))).toBeGreaterThanOrEqual(6);
            expect(xs[i + 1] - half(tick(i + 1)) - (xs[i] + active)).toBeGreaterThanOrEqual(6);
        }
        // The scale does not move with the needle.
        env.api.set(2);
        expect(env.api.positions()).toEqual(xs);
    });

    it('r12: while dragged the needle follows the hand and the year keeps its place in the row', () => {
        const env = mountRuler({ index: 3, width: 440 });
        const xs = env.api.positions();
        const between = (xs[4] + xs[5]) / 2 + 3; // nearer 1923 (5) than 1922 (4)
        env.send('pointerdown', { x: xs[4], y: 20, time: 1000 });
        env.send('pointermove', { x: between, y: 20, time: 1050 });
        expect(env.api.index).toBe(5);
        expect(env.needle.style.transform).toBe(`translate3d(${between}px, 0, 0)`);
        expect(env.handle.style.transform).toBe(`translate3d(${xs[5] - 32}px, 0, 0)`);
        env.send('pointerup', { x: between, y: 20, time: 1100 });
        expect(env.needle.style.transform).toBe(`translate3d(${xs[5]}px, 0, 0)`);
    });

    it('outlines and names the years that lie under the active one', () => {
        const env = mountRuler({ index: 6, width: 120 });
        const group = i => env.drawing.children.filter(child => child.tag === 'g')[i];
        const hidden = i => group(i).children.find(child => child.tag === 'text').classList.contains('gizli');
        // The active year stands in the row: 30 px of it, here.
        env.setHandleRect({ left: 0, right: 30, top: 40, bottom: 64 });
        env.api.layout();
        const unnamed = [2, 3, 4].find(hidden);
        expect(unnamed).toBeDefined();
        env.api.setAltta([{ index: unnamed, picks: [0] }]);
        expect(hidden(unnamed)).toBe(false);
        expect(group(unnamed).classList.contains('altta')).toBe(true);
        expect(group(unnamed).children.find(child => child.tag === 'rect').classList.contains('altta')).toBe(true);
        // The active year is never also a lower one.
        env.api.set(unnamed);
        expect(group(unnamed).classList.contains('altta')).toBe(false);
        env.api.setAltta([]);
        env.api.set(6);
        expect(group(unnamed).classList.contains('altta')).toBe(false);
    });
});

describe('R3: a year with several images', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', globalThis);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    // Stop 3 (1922) has two images, the others one.
    const multiStops = () => makeStops().map((stop, i) => (i === 3 ? { ...stop, count: 2 } : stop));

    it('opens the selector on a tap on the active handle, without stepping', () => {
        const onOpen = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ stops: multiStops(), index: 3, onOpen, onCommit });
        expect(env.handle.classList.contains('cetvel__tutamak--secilebilir')).toBe(true);
        env.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        env.send('pointerdown', { x: 150, y: 50, time: 1000 });
        env.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(onOpen).toHaveBeenCalledTimes(1);
        expect(onCommit).not.toHaveBeenCalled();
        expect(env.api.index).toBe(3);
    });

    it('never opens it during a drag or while quick taps step through the years', () => {
        const onOpen = vi.fn();
        const drag = mountRuler({ stops: multiStops(), index: 1, onOpen });
        drag.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        drag.send('pointerdown', { x: 150, y: 50, time: 1000 });
        [170, 220, 260, 300, 340].forEach((x, i) => drag.send('pointermove', { x, y: 50, time: 1010 + i * 10 }));
        drag.send('pointerup', { x: 340, y: 50, time: 1100 });
        expect(onOpen).not.toHaveBeenCalled();

        // Stepping right from 1921 lands on 1922; the next quick tap keeps stepping.
        const steps = mountRuler({ stops: multiStops(), index: 2, onOpen });
        steps.setHandleRect({ left: 100, right: 164, top: 40, bottom: 64 });
        steps.send('pointerdown', { x: 150, y: 50, time: 1000 });
        steps.send('pointerup', { x: 150, y: 50, time: 1000 });
        expect(steps.api.index).toBe(3);
        steps.send('pointerdown', { x: 150, y: 50, time: 1300 });
        steps.send('pointerup', { x: 150, y: 50, time: 1300 });
        expect(steps.api.index).toBe(4);
        expect(onOpen).not.toHaveBeenCalled();
    });

    it('opens on Enter or Space only where there is something to choose', () => {
        const onOpen = vi.fn();
        const env = mountRuler({ stops: multiStops(), index: 3, onOpen });
        env.input.dispatch('keydown', { key: 'Enter', preventDefault: vi.fn() });
        env.input.dispatch('keydown', { key: ' ', preventDefault: vi.fn() });
        expect(onOpen).toHaveBeenCalledTimes(2);
        const single = mountRuler({ stops: multiStops(), index: 4, onOpen: vi.fn() });
        single.input.dispatch('keydown', { key: 'Enter', preventDefault: vi.fn() });
        expect(single.api.index).toBe(4);
        expect(single.handle.classList.contains('cetvel__tutamak--secilebilir')).toBe(false);
    });

    it('r5: the handle prints only the year, never a count or an arrow', () => {
        const env = mountRuler({ stops: multiStops(), index: 3 });
        expect(env.handle.children).toHaveLength(1);
        expect(env.handleText.textContent).toBe(env.stops[3].label);
        expect(env.handle.children.some(child => /sayi|secici-ok/.test(child.className || ''))).toBe(false);
    });

    it('r12: the years stand over a baseline 19 px above the bottom, each on a rising tick', () => {
        const env = mountRuler({ stops: multiStops(), index: 3, height: 62 });
        const base = 62 - 19 + 0.5;
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--taban', `${base}px`);
        const groups = env.drawing.children.filter(child => child.tag === 'g');
        groups.forEach(group => {
            const tick = group.children.find(child => child.tag === 'line');
            expect(Number(tick.attributes.y1)).toBe(base - 5);
            expect(Number(tick.attributes.y2)).toBe(base);
            const label = group.children.find(child => child.tag === 'text');
            expect(Number(label.attributes.y)).toBeLessThan(base);
        });
        expect(groups.some(group => group.children.some(child => child.tag === 'circle'))).toBe(false);
    });

    it('takes the range name it is given', () => {
        const env = mountRuler({ stops: multiStops(), index: 3 });
        env.api.setLabel('Zaman cetveli, sağ taraf');
        expect(env.input.attributes['aria-label']).toBe('Zaman cetveli, sağ taraf');
    });

    it('r9: a notch of a mouse wheel steps one year, and the year comes onto the map once it is still', () => {
        const onPreview = vi.fn();
        const onCommit = vi.fn();
        const env = mountRuler({ stops: multiStops(), index: 3, onPreview, onCommit });
        const wheel = (deltaY, time, extra = {}) => {
            const event = { deltaX: 0, deltaY, deltaMode: 0, timeStamp: time, preventDefault: vi.fn(), ...extra };
            env.track.dispatch('wheel', event);
            return event;
        };
        expect(wheel(100, 1000).preventDefault).toHaveBeenCalled(); // the page never scrolls
        expect(env.api.index).toBe(4);
        wheel(100, 1100);
        expect(env.api.index).toBe(5);
        expect(onPreview).toHaveBeenLastCalledWith(5);
        expect(onCommit).not.toHaveBeenCalled(); // not a year per notch: only where it rests
        vi.advanceTimersByTime(500);
        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(onCommit).toHaveBeenCalledWith(5, { final: true });
        wheel(-120, 3000);
        expect(env.api.index).toBe(4);
        // A pinch is left to the browser.
        const pinch = wheel(100, 6000, { ctrlKey: true });
        expect(pinch.preventDefault).not.toHaveBeenCalled();
        expect(env.api.index).toBe(4);
    });

    it('r9: a trackpad moves the needle a year for every 60 px, either way', () => {
        const env = mountRuler({ stops: multiStops(), index: 3 });
        for (let i = 0; i < 14; i++) {
            env.track.dispatch('wheel', { deltaX: 0, deltaY: 4, deltaMode: 0, timeStamp: 1000 + i * 16, preventDefault: vi.fn() });
        }
        expect(env.api.index).toBe(3); // 56 px so far
        env.track.dispatch('wheel', { deltaX: 0, deltaY: 4, deltaMode: 0, timeStamp: 1240, preventDefault: vi.fn() });
        expect(env.api.index).toBe(4);
        for (let i = 0; i < 10; i++) {
            env.track.dispatch('wheel', { deltaX: -12, deltaY: 1, deltaMode: 0, timeStamp: 3000 + i * 16, preventDefault: vi.fn() });
        }
        expect(env.api.index).toBe(2); // 120 px sideways the other way
    });
});

describe('wheelTurn', () => {
    it('takes a turn that starts big, or in lines, for the notches of a mouse wheel', () => {
        let r = wheelTurn(null, 0, 100, 1000);
        expect(r.step).toBe(1);
        expect(r.turn).toEqual({ px: 0, time: 1000, notch: true });
        r = wheelTurn(r.turn, 0, 300, 1050); // however far one event says: one year
        expect(r.step).toBe(1);
        expect(wheelTurn(null, 1, -3, 0).step).toBe(-1); // three lines
        // Small steps of the same turn add up to a notch.
        r = wheelTurn({ px: 0, time: 1000, notch: true }, 0, 30, 1010);
        expect(r.step).toBe(0);
        expect(wheelTurn(r.turn, 0, 30, 1020).step).toBe(1);
    });

    it('adds the small steps of a trackpad up, keeps what is left over and forgets after a pause', () => {
        let r = wheelTurn(null, 0, 25, 1000);
        expect(r).toEqual({ turn: { px: 25, time: 1000, notch: false }, step: 0 });
        r = wheelTurn(r.turn, 0, 40, 1016);
        expect(r).toEqual({ turn: { px: 5, time: 1016, notch: false }, step: 1 });
        r = wheelTurn(r.turn, 0, -40, 1032);
        expect(r.step).toBe(0);
        expect(r.turn.px).toBe(-35);
        r = wheelTurn(r.turn, 0, -10, 2000); // a new turn
        expect(r.turn).toEqual({ px: -10, time: 2000, notch: false });
        // A fast stream stays a trackpad's: only how a turn starts tells them apart.
        expect(wheelTurn({ px: 0, time: 0, notch: false }, 0, 80, 16)).toEqual({ turn: { px: 20, time: 16, notch: false }, step: 1 });
    });
});
