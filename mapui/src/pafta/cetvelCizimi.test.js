import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    stopPositions,
    fitPositions,
    tightPositions,
    shortYear,
    ekBoyu,
    createCetvel,
    hitHandle,
    handleDirection,
    canRepeat,
    isDragMove,
    dragPosition,
    wheelTurn,
    kisaltmali
} from './cetvelCizimi';
import { STOPS } from './katalog';
import { ROMEN, siraliAd } from './romen';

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

    it('tightPositions gives every gap its room as far as the track goes, the widest giving way first', () => {
        // 50 px for 10 + 30 + 30: the narrow gap keeps its 10, the two wide ones share the rest.
        expect(tightPositions([10, 30, 30], 82)).toEqual([16, 26, 46, 66]);
        // Not even the narrowest fits: all the gaps come down to one width.
        expect(tightPositions([20, 30, 40], 62)).toEqual([16, 26, 36, 46]);
        // Room to spare is not shared out: that is fitPositions' work.
        expect(tightPositions([10, 12], 200)).toEqual([16, 26, 38]);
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
    onOpen,
    yilSatiri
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
    const api = createCetvel(root, { stops, thisYear: 2026, index, onPreview, onCommit, onEngage, onOpen, yilSatiri });
    const handle = track.children.find(child => child.classList.contains('cetvel__tutamak'));
    const needle = track.children.find(child => child.classList.contains('cetvel__igne'));
    const bar = track.children.find(child => child.classList.contains('cetvel__cubuk'));
    const handleText = handle.children.find(child => child.classList.contains('cetvel__tutamak-yazi'));
    const handleEk = handle.children.find(child => child.classList.contains('cetvel__tutamak-ek'));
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
    return { root, track, input, drawing, handle, needle, bar, handleText, handleEk, api, stops, setHandleRect, setTrackLeft, send };
}

// r13 stops as katalog.js builds them, every map a stop of its own: sayili([1924, 2], [1929, 1])
// is 1924, 1924 II, 1929 and Bugün. The key counts on with a hyphen, the label in Roman (r15).
function sayili(...years) {
    const stops = [];
    years.forEach(([year, maps]) => {
        for (let n = 1; n <= maps; n++) {
            stops.push({
                key: n === 1 ? String(year) : `${year}-${n}`,
                kind: 'year',
                label: siraliAd(year, n),
                year,
                count: 1,
                ...(maps > 1 ? { sira: n } : {})
            });
        }
    });
    stops.push({ key: 'bugun', kind: 'today', label: 'Bugün', year: null, count: 0 });
    return stops;
}

const rowTexts = env => env.drawing.children.filter(child => child.tag === 'g')
    .map(g => g.children.find(child => child.tag === 'text'));

// What the canvas of mountRuler measures: 7 px a character at 15 px. The letters of a numeral
// stand ROMEN.aralik apart on top of that.
const genislik = (text, px) => (text.length * 7 * px) / 15;
const ekGenislik = (text, px) => genislik(text, px) + (text.length - 1) * ROMEN.aralik * px;

// The numeral a name of the row ends in where it is written after its year ("’28 III"): a tspan.
const rowEk = text => text.children.find(child => child.tag === 'tspan');
// What the row reads at every stop: "1928", "III", "’28 III".
const rowNames = env => rowTexts(env).map(text => (rowEk(text) ? `${text.textContent} ${rowEk(text).textContent}` : text.textContent));

// Where every name of the row stands, read from the drawing: a year about its middle at `size`,
// a numeral from its left edge at the small capital of that size, and a year with its numeral
// from its left edge too, a thin space between the two.
const boxes = (env, size) => rowTexts(env).map(text => {
    const x = Number(text.attributes.x);
    const kucuk = ekBoyu(size);
    if (rowEk(text)) {
        return { left: x, right: x + genislik(text.textContent, size) + ROMEN.ara * kucuk + ekGenislik(rowEk(text).textContent, kucuk) };
    }
    if (text.attributes.class.includes('cetvel__etiket--ek')) return { left: x, right: x + ekGenislik(text.textContent, kucuk) };
    const half = genislik(text.textContent, size) / 2;
    return { left: x - half, right: x + half };
});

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

    // r15. The stops of these tests: 1924 II, 1928 II III IV V, 1929, 1933, Bugün (index 4 is 1928 III).
    const HARITALAR = [[1924, 2], [1928, 5], [1929, 1], [1933, 1]];
    const hidden = env => rowTexts(env).map(text => text.classList.contains('gizli'));
    const hiddenAt = (env, at) => {
        env.api.set(at);
        return hidden(env).map((gizli, i) => (gizli ? i : -1)).filter(i => i !== -1);
    };
    // A handle about as wide as the name it prints, as the browser lays it out (4 px on either
    // side), not the 64 px of the fake element.
    const narrowHandle = (env, px = 34) => {
        env.setHandleRect({ left: 0, right: px, top: 40, bottom: 64 });
        env.api.layout();
    };

    it('r15: writes the next maps of a year as small Roman numerals, and leaves them their room', () => {
        const env = mountRuler({ stops: sayili(...HARITALAR), index: 4, width: 440 });
        const texts = rowTexts(env);
        expect(texts.map(text => text.textContent)).toEqual(['1924', 'II', '1928', 'II', 'III', 'IV', 'V', '1929', '1933', 'Bugün']);
        const ek = [false, true, false, true, true, true, true, false, false, false];
        expect(texts.map(text => text.attributes.class.includes('cetvel__etiket--ek'))).toEqual(ek);
        // A numeral is set from its left edge, so the space after its last letter is not its own.
        expect(texts.map(text => text.attributes['text-anchor'])).toEqual(ek.map(e => (e ? 'start' : 'middle')));
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etiket', '15px');
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etkin', '20px');
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--ek', `${ekBoyu(15)}px`);
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etkin-ek', `${ekBoyu(20)}px`);
        // The handle writes the active one with its year, the numeral in its own span; only its
        // small numeral in the row gives way.
        expect(env.handleText.textContent).toBe('1928');
        expect(env.handleEk.textContent).toBe('III');
        expect(env.handleEk.hidden).toBe(false);
        expect(hidden(env)).toEqual(ek.map((e, i) => i === 4));
        // No two names of the row meet: each is measured at the size it is printed at, a
        // numeral with the space between its letters.
        const xs = env.api.positions();
        const kutular = boxes(env, 15);
        expect(kutular[4].left).toBeCloseTo(xs[4] - ekGenislik('III', 11) / 2, 6);
        for (let i = 1; i < kutular.length; i++) {
            expect(kutular[i].left - kutular[i - 1].right).toBeGreaterThanOrEqual(8 - 1e-6);
        }
        // And "1928 III" has room where its III stands: the year at 20 px, a thin space, the
        // numeral at its small capital.
        const half = (genislik('1928', 20) + ROMEN.ara * ekBoyu(20) + ekGenislik('III', ekBoyu(20))) / 2;
        expect(xs[4] - half - kutular[3].right).toBeGreaterThanOrEqual(6 - 1e-6);
        expect(kutular[5].left - (xs[4] + half)).toBeGreaterThanOrEqual(6 - 1e-6);
        // A year's first map has no numeral.
        env.api.set(2);
        expect(env.handleText.textContent).toBe('1928');
        expect(env.handleEk.textContent).toBe('');
        expect(env.handleEk.hidden).toBe(true);
    });

    it('r15: writes ’28 III where the row is short, and names every stop down to its tightest size', () => {
        const env = mountRuler({ stops: sayili(...HARITALAR), index: 4, width: 300 });
        expect(rowTexts(env).map(text => text.textContent)).toEqual(['1924', 'II', '’28', 'II', 'III', 'IV', 'V', '’29', '’33', 'Bugün']);
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etiket', '12px');
        // No numeral goes under 10 px.
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--ek', '10px');
        expect([env.handleText.textContent, env.handleEk.textContent]).toEqual(['’28', 'III']);
        env.api.set(5);
        expect([env.handleText.textContent, env.handleEk.textContent]).toEqual(['’28', 'IV']);
        env.api.set(0);
        expect([env.handleText.textContent, env.handleEk.hidden]).toEqual(['1924', true]);
        vi.unstubAllGlobals();
        vi.stubGlobal('window', globalThis);

        const tight = mountRuler({ stops: sayili(...HARITALAR), index: 4, width: 240 });
        expect(tight.root.style.setProperty).toHaveBeenCalledWith('--etiket', '11px');
        expect(tight.root.style.setProperty).toHaveBeenCalledWith('--etkin', '12px');
        tight.stops.forEach((stop, at) => expect(hiddenAt(tight, at), stop.label).toEqual([at]));
    });

    it('r15: sets a track too narrow for that for the names at rest, the active one no larger than they', () => {
        const env = mountRuler({ stops: sayili(...HARITALAR), index: 9, width: 200 });
        narrowHandle(env);
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etiket', '11px');
        // The active year is told by its weight and ink alone: it takes no room from the others.
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etkin', '11px');
        expect(env.root.style.setProperty).toHaveBeenCalledWith('--etkin-ek', '10px');
        expect(env.root.style.setProperty).not.toHaveBeenCalledWith('--etkin', '12px');
        expect(rowTexts(env).map(text => text.textContent)).toEqual(['1924', 'II', '’28', 'II', 'III', 'IV', 'V', '’29', '’33', 'Bugün']);
        // The names stand 3 px apart at the least, two numerals 5: nearer, II III reads as IIIII.
        const kutular = boxes(env, 11);
        const numerals = i => env.stops[i].sira > 1 && env.stops[i - 1].sira > 1;
        for (let i = 1; i < kutular.length; i++) {
            expect(kutular[i].left - kutular[i - 1].right, i).toBeGreaterThanOrEqual((numerals(i) ? 5 : 3) - 0.011);
        }
        // A year on the handle stands where it stood: every other stop keeps its name. A next
        // map is written with its year ("’28 III"), far wider than its numeral: it takes the
        // names beside it, and nothing else.
        [0, 2, 7, 8, 9].forEach(at => expect(hiddenAt(env, at), env.stops[at].label).toEqual([at]));
        expect(hiddenAt(env, 4)).toEqual([3, 4, 5]);
        expect(hiddenAt(env, 5)).toEqual([4, 5, 6]);
        expect(hiddenAt(env, 6)).toEqual([5, 6, 7]);
        // The scale does not move with the needle.
        expect(env.api.positions().map(x => Math.round(x))).toEqual(boxes(env, 11).map((box, i) => (
            env.stops[i].sira > 1 ? Math.round(box.left + ekGenislik(rowTexts(env)[i].textContent, 10) / 2) : Math.round((box.left + box.right) / 2)
        )));
    });

    it('r15: a numeral stands only by a year that has its name, in the row or on the handle', () => {
        const env = mountRuler({ stops: sayili(...HARITALAR), index: 9, width: 200 });
        narrowHandle(env);
        // 1924 II covers 1924 and ’28: the II III IV V after it would read as maps of 1924.
        expect(hiddenAt(env, 1)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect([env.handleText.textContent, env.handleEk.textContent]).toEqual(['’24', 'II']);
        // ’28 itself, or one of its maps, on the handle: the others keep their numerals.
        expect(hiddenAt(env, 2)).toEqual([2]);
        expect(hiddenAt(env, 3)).toEqual([2, 3, 4]);
        // A map that lies under the active one keeps its name whatever happens.
        env.api.setAltta([{ index: 5, picks: [0] }]);
        expect(hiddenAt(env, 1)).toEqual([0, 1, 2, 3, 4, 6]);
        // Whatever the width and the stop: no numeral without its year.
        [150, 160, 170, 180, 200, 240].forEach(width => {
            vi.unstubAllGlobals();
            vi.stubGlobal('window', globalThis);
            const dar = mountRuler({ stops: sayili(...HARITALAR), index: 9, width });
            narrowHandle(dar);
            dar.stops.forEach((stop, at) => {
                const gizli = hiddenAt(dar, at);
                dar.stops.forEach((other, i) => {
                    if (!(other.sira > 1) || gizli.includes(i)) return;
                    const yil = dar.stops.findIndex(s => s.year === other.year);
                    expect(!gizli.includes(yil) || stop.year === other.year, `${width}: ${other.label} beside ${stop.label}`).toBe(true);
                });
            });
        });
    });

    it('r15: where the row has no room for all, the numerals give way, the highest first', () => {
        const names = env => rowTexts(env).map((text, i) => (hidden(env)[i] ? '' : text.textContent));
        // V and IV at 170 px, III too at 160: their ticks stay, 10 px from the next.
        const env = mountRuler({ stops: sayili(...HARITALAR), index: 9, width: 170 });
        narrowHandle(env);
        expect(names(env)).toEqual(['1924', 'II', '’28', 'II', 'III', '', '', '’29', '’33', '']);
        const xs = env.api.positions();
        for (let i = 5; i <= 7; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(10 - 1e-6);
        expect(xs[9]).toBeCloseTo(170 - 16, 6);
        // The handle still names the map the needle is on …
        env.api.set(6);
        expect([env.handleText.textContent, env.handleEk.textContent]).toEqual(['’28', 'V']);
        // … and a numeral that has no room at rest is not brought in beside it.
        expect(hidden(env)[5]).toBe(true);
        env.api.set(8);
        expect(names(env)).toEqual(['1924', 'II', '’28', 'II', 'III', '', '', '’29', '', 'Bugün']);
        vi.unstubAllGlobals();
        vi.stubGlobal('window', globalThis);

        const dar = mountRuler({ stops: sayili(...HARITALAR), index: 9, width: 160 });
        narrowHandle(dar);
        expect(names(dar)).toEqual(['1924', 'II', '’28', 'II', '', '', '', '’29', '’33', '']);
        vi.unstubAllGlobals();
        vi.stubGlobal('window', globalThis);

        // Narrower still, as many years as fit, and a numeral only after the one before it.
        const dip = mountRuler({ stops: sayili(...HARITALAR), index: 9, width: 150 });
        narrowHandle(dip);
        dip.stops.forEach((stop, at) => {
            const gizli = hiddenAt(dip, at);
            expect(gizli.length, stop.label).toBeLessThan(dip.stops.length);
            dip.stops.forEach((other, i) => {
                if (other.sira > 2 && !gizli.includes(i)) expect(gizli.includes(i - 1) && i - 1 !== at, other.label).toBe(false);
            });
        });
    });

    it('r15: a next map with no map of its year before it is written with its year', () => {
        // The ruler of one point's maps (NoktaSorgu.js) keeps only the stops that cover it:
        // here 1924 II, 1928, 1928 III, 1928 V, 1933 and Bugün.
        const stops = sayili(...HARITALAR).filter((stop, i) => [1, 2, 4, 6, 8, 9].includes(i));
        const env = mountRuler({ stops, index: 5, width: 440 });
        expect(rowNames(env)).toEqual(['1924 II', '1928', 'III', 'V', '1933', 'Bugün']);
        const texts = rowTexts(env);
        // The year in the hand of the years, its numeral after it in the hand of the numerals.
        expect(texts[0].textContent).toBe('1924');
        expect(texts[0].attributes.class).toBe('cetvel__etiket');
        expect(texts[0].attributes['text-anchor']).toBe('start');
        expect(rowEk(texts[0]).attributes.class).toBe('cetvel__etiket--ek');
        expect(Number(rowEk(texts[0]).attributes.dx)).toBeCloseTo(ROMEN.ara * ekBoyu(15), 6);
        // III and V follow a map of their own year, 1928 itself: the numeral alone, as ever.
        expect(texts.map(text => text.attributes.class.includes('cetvel__etiket--ek'))).toEqual([false, false, true, true, false, false]);
        expect(texts.map(text => Boolean(rowEk(text)))).toEqual([true, false, false, false, false, false]);
        // The whole name has its room: nothing meets, at rest or beside the active one.
        const kutular = boxes(env, 15);
        expect(kutular[0].left).toBeCloseTo(1, 6);
        expect(kutular[0].right - kutular[0].left).toBeCloseTo(genislik('1924', 15) + ROMEN.ara * 11 + ekGenislik('II', 11), 6);
        for (let i = 1; i < kutular.length; i++) {
            expect(kutular[i].left - kutular[i - 1].right, i).toBeGreaterThanOrEqual(8 - 1e-6);
        }
        stops.forEach((stop, at) => expect(hiddenAt(env, at), stop.label).toEqual([at]));
        env.api.set(0);
        expect([env.handleText.textContent, env.handleEk.textContent]).toEqual(['1924', 'II']);
        vi.unstubAllGlobals();
        vi.stubGlobal('window', globalThis);

        // A year that begins at its third map, in a short row: ’28 III, and V after it.
        const dar = mountRuler({ stops: sayili([1924, 1], ...HARITALAR.slice(1)).filter((stop, i) => [0, 3, 5, 6, 7, 8].includes(i)), index: 5, width: 200 });
        expect(dar.root.style.setProperty).toHaveBeenCalledWith('--etiket', '12px');
        expect(rowNames(dar)).toEqual(['1924', '’28 III', 'V', '’29', '’33', 'Bugün']);
        const dizi = boxes(dar, 12);
        // The two numerals keep the space of numerals, the others that of the row.
        expect(dizi[2].left - dizi[1].right).toBeGreaterThanOrEqual(5 - 1e-6);
        for (let i = 1; i < dizi.length; i++) expect(dizi[i].left - dizi[i - 1].right, i).toBeGreaterThanOrEqual(4 - 1e-6);
        dar.stops.forEach((stop, at) => expect(hiddenAt(dar, at), stop.label).toEqual([at]));
        dar.api.set(2);
        expect([dar.handleText.textContent, dar.handleEk.textContent]).toEqual(['’28', 'V']);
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
        // The year, and the place of a next map's numeral (r15): empty and hidden here.
        expect(env.handle.children).toEqual([env.handleText, env.handleEk]);
        expect(env.handleText.textContent).toBe(env.stops[3].label);
        expect(env.handleEk.textContent).toBe('');
        expect(env.handleEk.hidden).toBe(true);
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

// r18: the row of years. The older suites above run with it off (testAyarlari.js); here the
// ruler is mounted with it on, as the site has it.
describe('r18: the row of years (AYARLAR.cetvelYilSatiri)', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', globalThis);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    // 1924, 1924 II, 1928, 1928 II … V, 1929, 1933, Bugün: ten stops, five names.
    const HARITALAR = [[1924, 2], [1928, 5], [1929, 1], [1933, 1]];
    const mount = (options = {}) => mountRuler({ stops: sayili(...HARITALAR), index: 4, width: 600, yilSatiri: true, ...options });
    // The catalogue of 2026: 23 years, 37 maps, and Bugün.
    const KATALOG = [
        [1924, 2], [1928, 5], [1929, 1], [1932, 1], [1933, 1], [1934, 2], [1936, 2], [1937, 2], [1938, 1], [1939, 5],
        [1940, 1], [1950, 2], [1957, 2], [1960, 1], [1965, 1], [1967, 1], [1972, 1], [1975, 1], [1982, 1], [1998, 1],
        [2000, 1], [2011, 1], [2018, 1]
    ];
    // The names of the row: one text for a year, drawn after the stops.
    const yillar = env => env.drawing.children.filter(child => child.tag === 'text');
    const gorunen = env => yillar(env).filter(text => !text.classList.contains('gizli')).map(text => text.textContent);
    const duraklar = env => env.drawing.children.filter(child => child.tag === 'g');
    const kayma = node => Number(/translate3d\((-?[\d.]+)px/.exec(node.style.transform)[1]);
    const olcu = (env, name) => env.root.style.setProperty.mock.calls.filter(call => call[0] === name).pop()[1];
    // The letters of the active name on the handle, from the handle's place and its padding.
    const etkinKutu = (env, px) => {
        const left = kayma(env.handle) + 4;
        const ek = env.handleEk.hidden ? '' : env.handleEk.textContent;
        const kucuk = ekBoyu(px);
        return { left, right: left + genislik(env.handleText.textContent, px) + (ek ? ROMEN.ara * kucuk + ekGenislik(ek, kucuk) : 0) };
    };
    const yilKutu = (text, px) => {
        const half = genislik(text.textContent, px) / 2;
        return { left: Number(text.attributes.x) - half, right: Number(text.attributes.x) + half };
    };

    it('names every year once and whole, and draws a tick for every map', () => {
        const env = mount();
        expect(env.root.classList.contains('cetvel--yil')).toBe(true);
        expect(yillar(env).map(text => text.textContent)).toEqual(['1924', '1928', '1929', '1933', 'Bugün']);
        expect(duraklar(env)).toHaveLength(10);
        duraklar(env).forEach(group => {
            expect(group.children.some(child => child.tag === 'text')).toBe(false);
            expect(group.children.filter(child => child.attributes.class === 'cetvel__centik')).toHaveLength(1);
        });
        // The maps of a year stand one step apart under its name: 13 px in the widest row.
        const xs = env.api.positions();
        expect(olcu(env, '--etiket')).toBe('15px');
        expect(olcu(env, '--etkin')).toBe('20px');
        [3, 4, 5, 6].forEach(i => expect(xs[i] - xs[i - 1]).toBeCloseTo(13, 6));
        expect(xs[1] - xs[0]).toBeCloseTo(13, 6);
    });

    it('writes the active map whole on the handle, 1928 III, in the place of its year', () => {
        const env = mount();
        expect(env.handleText.textContent).toBe('1928');
        expect(env.handleEk.textContent).toBe('III');
        expect(env.handleEk.hidden).toBe(false);
        expect(gorunen(env)).toEqual(['1924', '1929', '1933', 'Bugün']);
        expect(duraklar(env).map(group => group.classList.contains('etkin'))).toEqual([false, false, false, false, true, false, false, false, false, false]);
        env.api.set(7);
        expect(env.handleText.textContent).toBe('1929');
        expect(env.handleEk.hidden).toBe(true);
        expect(gorunen(env)).toEqual(['1924', '1928', '1933', 'Bugün']);
        env.api.set(9);
        expect(env.handleText.textContent).toBe('Bugün');
        expect(gorunen(env)).toEqual(['1924', '1928', '1929', '1933']);
    });

    it('keeps the year where the row had it while the needle goes through its maps', () => {
        const env = mount();
        const xs = env.api.positions();
        const orta = (xs[2] + xs[6]) / 2;
        // The row's own name stands over the middle of its ticks …
        expect(Number(yillar(env)[1].attributes.x)).toBeCloseTo(orta, 6);
        // … and so does the year of the active name, whichever of its maps is on: I to V.
        [2, 3, 4, 5, 6].forEach(i => {
            env.api.set(i);
            expect(kayma(env.handle) + 4 + genislik('1928', 20) / 2).toBeCloseTo(orta, 6);
        });
        expect(env.handleEk.textContent).toBe('V');
    });

    it('lays the bar under all the ticks of the active year and stands the arrow on its map', () => {
        const env = mount();
        const xs = env.api.positions();
        expect(env.track.children.indexOf(env.bar)).toBeLessThan(env.track.children.indexOf(env.needle));
        const left = Math.round(xs[2]) - 6;
        expect(kayma(env.bar)).toBe(left);
        expect(env.bar.style.width).toBe(`${Math.round(xs[6]) + 1 + 6 - left}px`);
        expect(kayma(env.needle)).toBe(Math.round(xs[4]) + 0.5);
        // Another map of the year: the arrow goes, the bar stays.
        env.api.set(6);
        expect(kayma(env.bar)).toBe(left);
        expect(kayma(env.needle)).toBe(Math.round(xs[6]) + 0.5);
        // A year with one map: the 30 px bar of r5 about its tick (31 with the tick's own pixel).
        env.api.set(7);
        expect(kayma(env.bar)).toBe(Math.round(xs[7]) - 15);
        expect(env.bar.style.width).toBe('31px');
    });

    it('takes a press on a tick of the active year for that map, and one on its name for a step', () => {
        const onCommit = vi.fn();
        const env = mount({ onCommit });
        const xs = env.api.positions();
        // The handle lies over its name and reaches down over the ticks (track 100 px high: the
        // baseline at 81.5, the names 9 px over it).
        env.setHandleRect({ left: xs[2] - 20, right: xs[6] + 40, top: 50, bottom: 95 });
        env.send('pointerdown', { x: xs[6] + 1, y: 80, time: 1000 });
        env.send('pointerup', { x: xs[6] + 1, y: 80, time: 1000 });
        expect(env.api.index).toBe(6);
        expect(onCommit).toHaveBeenLastCalledWith(6, { final: true });
        env.send('pointerdown', { x: xs[2], y: 78, time: 3000 });
        env.send('pointerup', { x: xs[2], y: 78, time: 3000 });
        expect(env.api.index).toBe(2);
        // On the name the handle steps as ever: its left half back, its right half on.
        env.send('pointerdown', { x: xs[6] + 30, y: 60, time: 6000 });
        env.send('pointerup', { x: xs[6] + 30, y: 60, time: 6000 });
        expect(env.api.index).toBe(3);
        env.send('pointerdown', { x: xs[2] - 10, y: 60, time: 9000 });
        env.send('pointerup', { x: xs[2] - 10, y: 60, time: 9000 });
        expect(env.api.index).toBe(2);
    });

    it('keeps the whole handle of a year with one map for stepping', () => {
        const env = mount({ index: 7 });
        const xs = env.api.positions();
        env.setHandleRect({ left: xs[7] - 25, right: xs[7] + 25, top: 50, bottom: 95 });
        env.send('pointerdown', { x: xs[7] + 10, y: 80, time: 1000 });
        env.send('pointerup', { x: xs[7] + 10, y: 80, time: 1000 });
        expect(env.api.index).toBe(8);
    });

    it('marks the year of a map laid under the active one', () => {
        const env = mount({ index: 9 });
        env.api.setAltta([{ index: 3, picks: [0] }]);
        expect(yillar(env).map(text => text.classList.contains('altta'))).toEqual([false, true, false, false, false]);
        expect(duraklar(env)[3].classList.contains('altta')).toBe(true);
        // Its own year on the handle: the name is the handle's, in ink already.
        env.api.set(4);
        expect(yillar(env)[1].classList.contains('altta')).toBe(false);
        expect(yillar(env)[1].classList.contains('gizli')).toBe(true);
        expect(duraklar(env)[3].classList.contains('altta')).toBe(true);
    });

    it('names all 23 years of the catalogue and Bugün where the track has the room, nothing ever covered', () => {
        const stops = sayili(...KATALOG);
        const env = mountRuler({ stops, index: 0, width: 1169, yilSatiri: true });
        const size = parseFloat(olcu(env, '--etiket'));
        const active = parseFloat(olcu(env, '--etkin'));
        expect(size).toBeGreaterThanOrEqual(14);
        expect(active).toBeGreaterThanOrEqual(18);
        expect(yillar(env)).toHaveLength(24);
        stops.forEach((stop, i) => {
            env.api.set(i);
            expect(gorunen(env)).toHaveLength(23);
            const etkin = etkinKutu(env, active);
            yillar(env).filter(text => !text.classList.contains('gizli')).forEach(text => {
                const kutu = yilKutu(text, size);
                expect(kutu.right <= etkin.left - 3 || kutu.left >= etkin.right + 3).toBe(true);
            });
        });
    });

    it('on a narrow track lets whole years go without a name, never a tick, and no name meets another', () => {
        const stops = sayili(...KATALOG);
        const env = mountRuler({ stops, index: 0, width: 520, yilSatiri: true });
        const size = parseFloat(olcu(env, '--etiket'));
        const active = parseFloat(olcu(env, '--etkin'));
        // The last size, never smaller.
        expect([size, active]).toEqual([12, 15]);
        const xs = env.api.positions();
        expect(duraklar(env)).toHaveLength(38);
        for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(8 - 1e-6);
        env.api.set(37);
        const rest = gorunen(env);
        expect(rest.length).toBeLessThan(23);
        expect(rest.length).toBeGreaterThanOrEqual(10);
        expect(rest).toEqual(expect.arrayContaining(['1924', '1928', '1939']));
        stops.forEach((stop, i) => {
            env.api.set(i);
            const etkin = etkinKutu(env, active);
            const kutular = yillar(env).filter(text => !text.classList.contains('gizli')).map(text => yilKutu(text, size));
            kutular.forEach((kutu, k) => {
                expect(kutu.right <= etkin.left || kutu.left >= etkin.right).toBe(true);
                if (k) expect(kutu.left - kutular[k - 1].right).toBeGreaterThanOrEqual(6 - 1e-6);
            });
            // A name is a year, whole, or Bugün: no numeral stands in the row.
            gorunen(env).forEach(ad => expect(ad).toMatch(/^(\d{4}|Bugün)$/));
        });
    });

    it('takes the bar and its class with it when destroyed', () => {
        const env = mount();
        env.api.destroy();
        expect(env.track.children.some(child => child.classList.contains('cetvel__cubuk'))).toBe(false);
        expect(env.root.classList.contains('cetvel--yil')).toBe(false);
        expect(env.drawing.children).toHaveLength(0);
    });

    it('is off in the older rows: every stop has its own name there and the needle its bar', () => {
        const env = mountRuler({ stops: sayili(...HARITALAR), index: 4, width: 600, yilSatiri: false });
        expect(env.root.classList.contains('cetvel--yil')).toBe(false);
        expect(env.bar).toBeUndefined();
        expect(yillar(env)).toHaveLength(0);
        expect(rowTexts(env).filter(Boolean)).toHaveLength(10);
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

describe('kisaltmali (AYARLAR.yilKisaltma)', () => {
    const list = [{ size: 14, short: false }, { size: 12, short: true }];
    it('keeps the short sizes when shortening is on', () => {
        expect(kisaltmali(list, true)).toBe(list);
    });
    it('writes every year whole when it is off, keeping the sizes', () => {
        expect(kisaltmali(list, false)).toEqual([{ size: 14, short: false }, { size: 12, short: false }]);
    });
    it('is off on the site', async () => {
        const { AYARLAR } = await vi.importActual('./ayarlar');
        expect(AYARLAR.yilKisaltma).toBe(false);
        expect(AYARLAR.ekYalniz).toBe(false);
        expect(AYARLAR.disaridaUyarisi).toBe(false);
    });
});
