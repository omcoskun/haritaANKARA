import { describe, expect, test } from 'vitest';
import {
    clampComparePosition,
    createViewState,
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
