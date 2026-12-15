import { describe, expect, test } from 'vitest';
import {
    clampComparePosition,
    createViewState,
    isHistoricalVisible,
    normalizeCompare,
    normalizeViewMode,
    reduceViewState,
    VIEW_MODES
} from './viewState';

describe('viewState helpers', () => {
    test('starts in normal mode with a centred comparison using today imagery', () => {
        expect(createViewState()).toEqual({
            viewMode: 'normal',
            compare: { position: 50, leftLayerId: null, rightLayerId: null }
        });
        expect(VIEW_MODES).toEqual(['normal', 'opacity', 'swipe', 'today']);
    });

    test('invalid view mode falls back to normal', () => {
        expect(normalizeViewMode('swipe')).toBe('swipe');
        expect(normalizeViewMode('unknown')).toBe('normal');
        expect(normalizeViewMode(undefined)).toBe('normal');
    });

    test('clamps comparison position to 0..100', () => {
        expect(clampComparePosition(-10)).toBe(0);
        expect(clampComparePosition(130)).toBe(100);
        expect(clampComparePosition(42.5)).toBe(42.5);
        expect(clampComparePosition('not a number', 50)).toBe(50);
        expect(clampComparePosition(undefined, 25)).toBe(25);
    });

    test('compare layers must be open layers; null right means today', () => {
        const openLayers = ['a', 'b'];
        expect(normalizeCompare({ position: 60, leftLayerId: 'a', rightLayerId: null }, openLayers))
            .toEqual({ position: 60, leftLayerId: 'a', rightLayerId: null });
        expect(normalizeCompare({ position: 60, leftLayerId: 'closed', rightLayerId: 'b' }, openLayers))
            .toEqual({ position: 60, leftLayerId: null, rightLayerId: 'b' });
        expect(normalizeCompare({ position: 60, leftLayerId: 'a', rightLayerId: 'closed' }, openLayers))
            .toEqual({ position: 60, leftLayerId: 'a', rightLayerId: null });
    });

    test('reducer updates view mode, clamps position and validates compare layers', () => {
        let state = createViewState();
        state = reduceViewState(state, { type: 'setViewMode', mode: 'today' });
        expect(state.viewMode).toBe('today');

        state = reduceViewState(state, { type: 'setViewMode', mode: 'bogus' });
        expect(state.viewMode).toBe('normal');

        state = reduceViewState(state, { type: 'setComparePosition', position: 150 });
        expect(state.compare.position).toBe(100);
        state = reduceViewState(state, { type: 'setComparePosition', position: -5 });
        expect(state.compare.position).toBe(0);
        const invalidPosition = reduceViewState(state, { type: 'setComparePosition', position: 'x' });
        expect(invalidPosition).toBe(state);

        state = reduceViewState(state, {
            type: 'setCompareLayers',
            leftLayerId: 'a',
            rightLayerId: 'b',
            openLayers: ['a', 'b']
        });
        expect(state.compare).toMatchObject({ leftLayerId: 'a', rightLayerId: 'b' });

        state = reduceViewState(state, {
            type: 'setCompareLayers',
            leftLayerId: 'closed',
            rightLayerId: null,
            openLayers: ['a', 'b']
        });
        expect(state.compare.leftLayerId).toBeNull();
        expect(state.compare.rightLayerId).toBeNull();

        state = reduceViewState(state, {
            type: 'setCompareLayers',
            leftLayerId: 'a',
            rightLayerId: null,
            openLayers: ['a', 'b']
        });
        const synced = reduceViewState(state, { type: 'syncOpenLayers', openLayers: ['b'] });
        expect(synced.compare.leftLayerId).toBeNull();
        expect(synced.compare.rightLayerId).toBeNull();
    });

    test('no-op reducer actions return the same state object', () => {
        const state = createViewState();
        expect(reduceViewState(state, { type: 'setViewMode', mode: 'normal' })).toBe(state);
        expect(reduceViewState(state, { type: 'setComparePosition', position: 50 })).toBe(state);
        expect(reduceViewState(state, { type: 'unknown' })).toBe(state);
    });
});

describe('viewState comparison transitions', () => {
    test('historical layers are only drawn in normal and opacity modes', () => {
        expect(isHistoricalVisible('normal')).toBe(true);
        expect(isHistoricalVisible('opacity')).toBe(true);
        expect(isHistoricalVisible('swipe')).toBe(false);
        expect(isHistoricalVisible('today')).toBe(false);
        expect(isHistoricalVisible('bogus')).toBe(true);
    });

    test('fresh comparison starts at 50% and moving between layers keeps the divider', () => {
        let state = reduceViewState(createViewState(), { type: 'setComparePosition', position: 70 });
        state = reduceViewState(state, {
            type: 'startComparison',
            leftLayerId: 'b',
            openLayers: ['a', 'b']
        });
        expect(state.viewMode).toBe('swipe');
        expect(state.compare).toEqual({ position: 50, leftLayerId: 'b', rightLayerId: null });

        state = reduceViewState(state, { type: 'setComparePosition', position: 70 });
        state = reduceViewState(state, {
            type: 'startComparison',
            leftLayerId: 'a',
            openLayers: ['a', 'b']
        });
        expect(state.viewMode).toBe('swipe');
        expect(state.compare).toEqual({ position: 70, leftLayerId: 'a', rightLayerId: null });

        // A closed layer cannot be compared; the mode is still requested (the overlay then picks
        // the top layer or leaves the swipe view).
        const invalid = reduceViewState(state, {
            type: 'startComparison',
            leftLayerId: 'closed',
            openLayers: ['a', 'b']
        });
        expect(invalid.viewMode).toBe('swipe');
        expect(invalid.compare.leftLayerId).toBeNull();
        expect(invalid.compare.rightLayerId).toBeNull();

        expect(reduceViewState(state, {
            type: 'startComparison',
            leftLayerId: 'a',
            openLayers: ['a', 'b']
        })).toBe(state);
    });

    test('closing a comparison at 4% resets the next fresh comparison to 50%', () => {
        let state = reduceViewState(createViewState(), {
            type: 'startComparison',
            leftLayerId: 'a',
            openLayers: ['a']
        });
        state = reduceViewState(state, { type: 'setComparePosition', position: 4 });
        expect(state.compare.position).toBe(4);
        state = reduceViewState(state, { type: 'setViewMode', mode: 'normal' });
        expect(state.compare.position).toBe(4);
        state = reduceViewState(state, {
            type: 'startComparison',
            leftLayerId: 'a',
            openLayers: ['a']
        });
        expect(state.viewMode).toBe('swipe');
        expect(state.compare.position).toBe(50);
    });

    test('explicitly restored comparison positions including 0 and 100 are preserved', () => {
        [0, 100, 35.5].forEach(position => {
            let state = createViewState();
            state = reduceViewState(state, {
                type: 'startComparison',
                leftLayerId: 'a',
                openLayers: ['a']
            });
            state = reduceViewState(state, { type: 'setComparePosition', position });
            expect(state.compare.position).toBe(position);
        });
    });

    test('replacing the sole compared layer keeps swipe mode and the divider', () => {
        let state = reduceViewState(createViewState(), {
            type: 'startComparison',
            leftLayerId: 'a',
            openLayers: ['a']
        });
        state = reduceViewState(state, { type: 'setComparePosition', position: 37 });
        // Incoming layer enabled first, then the outgoing timeline-owned layer removed.
        state = reduceViewState(state, { type: 'syncOpenLayers', openLayers: ['a', 'b'] });
        expect(state.viewMode).toBe('swipe');
        expect(state.compare.leftLayerId).toBe('a');
        expect(state.compare.position).toBe(37);
        state = reduceViewState(state, { type: 'syncOpenLayers', openLayers: ['b'] });
        expect(state.viewMode).toBe('swipe');
        expect(state.compare.leftLayerId).toBe('b');
        expect(state.compare.position).toBe(37);
    });

    test('closing the compared layer picks the next top layer, and closing everything exits', () => {
        let state = reduceViewState(createViewState(), {
            type: 'startComparison',
            leftLayerId: 'b',
            openLayers: ['a', 'b']
        });
        const next = reduceViewState(state, { type: 'syncOpenLayers', openLayers: ['a'] });
        expect(next.viewMode).toBe('swipe');
        expect(next.compare.leftLayerId).toBe('a');
        expect(next.compare.rightLayerId).toBeNull();

        const exited = reduceViewState(next, { type: 'syncOpenLayers', openLayers: [] });
        expect(exited.viewMode).toBe('normal');
        expect(exited.compare.leftLayerId).toBeNull();
        expect(exited.compare.position).toBe(50);
    });

    test('closing an unrelated layer keeps the compared layer', () => {
        let state = reduceViewState(createViewState(), {
            type: 'startComparison',
            leftLayerId: 'a',
            openLayers: ['a', 'b']
        });
        state = reduceViewState(state, { type: 'syncOpenLayers', openLayers: ['a'] });
        expect(state.compare.leftLayerId).toBe('a');
        expect(state.viewMode).toBe('swipe');
    });

    test('outside swipe mode closing layers leaves the compare state alone', () => {
        let state = reduceViewState(createViewState(), {
            type: 'setCompareLayers',
            leftLayerId: 'a',
            openLayers: ['a', 'b']
        });
        state = reduceViewState(state, { type: 'syncOpenLayers', openLayers: ['b'] });
        expect(state.viewMode).toBe('normal');
        expect(state.compare.leftLayerId).toBeNull();
        expect(state.compare.rightLayerId).toBeNull();
    });
});
