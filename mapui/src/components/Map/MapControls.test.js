import { describe, expect, test } from 'vitest';
import { MAP_CONSTANTS } from '../../Constants';
import { MAP_CONTROL_LABELS, showFlatView, showHomeView } from './MapControls';

function fakeMap(initial = {}) {
    const calls = [];
    return {
        calls,
        easeTo: options => calls.push({ method: 'easeTo', options }),
        flyTo: options => calls.push({ method: 'flyTo', options }),
        getBearing: () => initial.bearing || 0,
        getPitch: () => initial.pitch || 0
    };
}

describe('map controls', () => {
    test('"Düz görünüm" removes pitch and bearing without moving the camera', () => {
        const map = fakeMap({ bearing: -20, pitch: 40 });
        expect(showFlatView(map)).toBe(true);
        const [{ method, options }] = map.calls;
        expect(method).toBe('easeTo');
        expect(options.bearing).toBe(0);
        expect(options.pitch).toBe(0);
        // No center or zoom in the options: MapLibre keeps the current ones.
        expect(options.center).toBeUndefined();
        expect(options.zoom).toBeUndefined();
    });

    test('"Başlangıç görünümüne dön" flies to the app start view', () => {
        const map = fakeMap();
        expect(showHomeView(map)).toBe(true);
        const [{ method, options }] = map.calls;
        expect(method).toBe('flyTo');
        expect(options.center).toEqual(MAP_CONSTANTS.START_VIEW.center);
        expect(options.zoom).toBe(MAP_CONSTANTS.START_VIEW.zoom);
        expect(options.bearing).toBe(MAP_CONSTANTS.START_VIEW.bearing);
        expect(options.pitch).toBe(MAP_CONSTANTS.START_VIEW.pitch);
    });

    test('does nothing without a map', () => {
        expect(showFlatView(null)).toBe(false);
        expect(showHomeView(null)).toBe(false);
    });

    test('labels every custom control in Turkish', () => {
        expect(MAP_CONTROL_LABELS.flatView).toBe('Düz görünüm');
        expect(MAP_CONTROL_LABELS.homeView).toBe('Başlangıç görünümüne dön');
        expect(MAP_CONTROL_LABELS.labels).toBe('Güncel yer isimleri');
    });
});
