import { describe, expect, test } from 'vitest';
import {
    clampPosition,
    clipPathForPosition,
    compareHandleX,
    compareLabel,
    compareValueText,
    COMPARE_TODAY_LABEL,
    comparisonDragPosition,
    comparisonGeometry,
    comparisonGrabOffset,
    comparisonLabelCandidates,
    comparisonSettingsAction,
    createOverlayLayerSpec,
    createOverlayStyle,
    createRequestGuard,
    estimateComparisonLabelWidth,
    fitComparisonLabel,
    labelVisibility,
    nextComparePosition,
    placeCompareSettingsButton,
    resolveCompareLayerId,
    samePadding,
    syncOverlayCamera,
    topUsableLayerId,
    TODAY_LABEL
} from './comparisonService';
import { LAYER_STATUS } from './layerService';

describe('comparisonService clipping and position', () => {
    test('builds the left-side clip-path string and clamps the position', () => {
        expect(clipPathForPosition(50)).toBe('inset(0 50% 0 0)');
        expect(clipPathForPosition(0)).toBe('inset(0 100% 0 0)');
        expect(clipPathForPosition(100)).toBe('inset(0 0% 0 0)');
        expect(clipPathForPosition(33.333)).toBe('inset(0 66.67% 0 0)');
        expect(clipPathForPosition(-20)).toBe('inset(0 100% 0 0)');
        expect(clipPathForPosition(140)).toBe('inset(0 0% 0 0)');
        expect(clipPathForPosition('nonsense')).toBe('inset(0 50% 0 0)');
    });

    test('clamps to 0..100 and falls back to the centre', () => {
        expect(clampPosition(-1)).toBe(0);
        expect(clampPosition(101)).toBe(100);
        expect(clampPosition(12.5)).toBe(12.5);
        expect(clampPosition(undefined)).toBe(50);
        expect(clampPosition('x')).toBe(50);
    });

    test('hides a label when its side gets narrower than 15%', () => {
        expect(labelVisibility(50)).toEqual({ left: true, right: true });
        expect(labelVisibility(15)).toEqual({ left: true, right: true });
        expect(labelVisibility(14.9)).toEqual({ left: false, right: true });
        expect(labelVisibility(85)).toEqual({ left: true, right: true });
        expect(labelVisibility(85.1)).toEqual({ left: true, right: false });
        expect(labelVisibility(0)).toEqual({ left: false, right: true });
        expect(labelVisibility(100)).toEqual({ left: true, right: false });
        expect(TODAY_LABEL).toBe('Günümüz');
    });
});

describe('comparisonService labels', () => {
    test('puts the year first and does not repeat it when the short name has it', () => {
        expect(compareLabel({ id: 'a', year: 1934, shortName: 'Kızılay 1934', displayName: '1934 Kızılay' }))
            .toBe('1934 Kızılay');
        expect(compareLabel({ id: 'b', year: 1940, shortName: 'Ankara', displayName: '1940' }))
            .toBe('1940 Ankara');
        expect(compareLabel({ id: 'c', year: 1998, shortName: '', displayName: '1998' })).toBe('1998');
        expect(compareLabel({ id: 'd', year: null, shortName: 'Jansen', displayName: 'Jansen' })).toBe('Jansen');
        expect(compareLabel({ id: 'e', year: 1937, shortName: 'Jansen 1/2k', displayName: '1937 Jansen 1/2k' }))
            .toBe('1937 Jansen 1/2k');
        expect(compareLabel(null)).toBe('');
    });

    test('marks approximate years with a tilde and never prints null', () => {
        expect(compareLabel({
            id: 'a', year: 1928, yearApproximate: true,
            shortName: 'Jansen genel imar planı 1/4000', displayName: '~1928 Jansen — genel imar planı 1/4000'
        })).toBe('~1928 Jansen genel imar planı 1/4000');
        expect(compareLabel({
            id: 'b', year: 1960, yearApproximate: true,
            shortName: "1960'lar", displayName: "1960'lar"
        })).toBe("~1960'lar");
        expect(compareLabel({
            id: 'c', year: null, shortName: 'Gar hava fotoğrafı', displayName: 'Gar (hava fotoğrafı)'
        })).toBe('Gar hava fotoğrafı');
        expect(compareLabel({
            id: 'd', year: null, shortName: '', displayName: 'Gar (hava fotoğrafı)'
        })).toBe('Gar (hava fotoğrafı)');
    });
});

describe('comparisonService keyboard steps', () => {
    test('arrow keys move by 2, shift by 10 and page keys by 10', () => {
        expect(nextComparePosition(50, { key: 'ArrowLeft' })).toBe(48);
        expect(nextComparePosition(50, { key: 'ArrowRight' })).toBe(52);
        expect(nextComparePosition(50, { key: 'ArrowLeft', shiftKey: true })).toBe(40);
        expect(nextComparePosition(50, { key: 'ArrowRight', shiftKey: true })).toBe(60);
        expect(nextComparePosition(42, { key: 'PageUp' })).toBe(52);
        expect(nextComparePosition(42, { key: 'PageDown' })).toBe(32);
        expect(nextComparePosition(42, { key: 'Home' })).toBe(0);
        expect(nextComparePosition(42, { key: 'End' })).toBe(100);
    });

    test('stops at both edges and ignores foreign keys', () => {
        expect(nextComparePosition(1, { key: 'ArrowLeft' })).toBe(0);
        expect(nextComparePosition(99, { key: 'ArrowRight', shiftKey: true })).toBe(100);
        expect(nextComparePosition(0, { key: 'PageDown' })).toBe(0);
        expect(nextComparePosition(100, { key: 'PageUp' })).toBe(100);
        expect(nextComparePosition(50, { key: 'Escape' })).toBeNull();
        expect(nextComparePosition(50, { key: 'Tab' })).toBeNull();
        expect(nextComparePosition(50, {})).toBeNull();
    });
});

describe('comparisonService layer choice', () => {
    const statuses = {
        a: { status: LAYER_STATUS.ACTIVE },
        b: { status: LAYER_STATUS.PARTIAL },
        broken: { status: LAYER_STATUS.ERROR }
    };

    test('only open, non-broken layers can be compared', () => {
        expect(resolveCompareLayerId({
            openLayers: ['a', 'broken'],
            layerStatuses: statuses,
            preferredId: 'broken'
        })).toBe('a');
        expect(resolveCompareLayerId({
            openLayers: ['a', 'b'],
            layerStatuses: statuses,
            preferredId: 'closed',
            previousId: 'b'
        })).toBe('b');
        expect(resolveCompareLayerId({ openLayers: ['broken'], layerStatuses: statuses })).toBeNull();
        expect(resolveCompareLayerId({ openLayers: [], layerStatuses: statuses })).toBeNull();
        expect(topUsableLayerId(['a', 'broken'], statuses)).toBe('a');
        expect(topUsableLayerId(['a', 'b'], statuses)).toBe('b');
    });

    test('closing the compared layer falls back to the next top layer', () => {
        // The compared layer b is closed; a and c stay open.
        expect(resolveCompareLayerId({
            openLayers: ['a', 'c'],
            layerStatuses: statuses,
            preferredId: null,
            previousId: 'b'
        })).toBe('c');
        expect(resolveCompareLayerId({
            openLayers: [],
            layerStatuses: statuses,
            previousId: 'b'
        })).toBeNull();
    });
});

describe('comparisonService overlay specs', () => {
    test('starts from an empty style so the canvas stays transparent', () => {
        const style = createOverlayStyle();
        expect(style.sources).toEqual({});
        expect(style.layers).toEqual([]);
        expect(style.version).toBe(8);
    });

    test('builds a raster layer with the requested opacity and the shared source service', () => {
        const spec = createOverlayLayerSpec({
            id: 'layer-1940',
            source: 'mapbox://example.tileset',
            minzoom: 0,
            maxzoom: 22
        }, { token: 'tk', opacity: 0.6 });
        expect(spec.sourceId).toBe('layer-1940');
        expect(spec.source.type).toBe('raster');
        expect(spec.source.url).toBe('https://api.mapbox.com/v4/example.tileset.json?secure&access_token=tk');
        expect(spec.layer).toMatchObject({
            id: 'layer-1940',
            type: 'raster',
            source: 'layer-1940',
            layout: { visibility: 'visible' },
            paint: { 'raster-opacity': 0.6 }
        });
        const clamped = createOverlayLayerSpec({
            id: 'x',
            source: 'https://example.org/points/{z}/{x}/{y}.png'
        }, { opacity: 5 });
        expect(clamped.layer.paint['raster-opacity']).toBe(1);
    });

    test('uses the local source override when one is given', () => {
        const spec = createOverlayLayerSpec({ id: 'layer-1940', source: 'mapbox://example.tileset' }, {
            overrides: { 'layer-1940': 'http://localhost:8080/1940/{z}/{x}/{y}.png' }
        });
        expect(spec.source.tiles).toEqual(['http://localhost:8080/1940/{z}/{x}/{y}.png']);
    });
});

describe('comparisonService request token', () => {
    test('a newer request makes the older one stale', () => {
        const guard = createRequestGuard();
        const first = guard.begin();
        expect(guard.isCurrent(first)).toBe(true);
        const second = guard.begin();
        expect(guard.isCurrent(first)).toBe(false);
        expect(guard.isCurrent(second)).toBe(true);
        // Quick 1940 -> 1960 -> 1972 switching: only the last request may apply.
        const third = guard.begin();
        expect(guard.isCurrent(first)).toBe(false);
        expect(guard.isCurrent(second)).toBe(false);
        expect(guard.isCurrent(third)).toBe(true);
        expect(guard.token).toBe(third);
    });
});

function fakeMap({
    center = { lng: 32.85, lat: 39.93 },
    zoom = 15,
    bearing = -20,
    pitch = 40,
    padding = { top: 0, right: 0, bottom: 0, left: 0 }
} = {}) {
    const calls = [];
    let currentPadding = { ...padding };
    return {
        calls,
        getCenter: () => center,
        getZoom: () => zoom,
        getBearing: () => bearing,
        getPitch: () => pitch,
        getPadding: () => currentPadding,
        setPadding: value => { currentPadding = value; calls.push(['setPadding', value]); },
        jumpTo: options => calls.push(['jumpTo', options])
    };
}

describe('comparisonService camera mirroring', () => {
    test('copies centre, zoom, bearing and pitch with an instant jumpTo', () => {
        const main = fakeMap();
        const overlay = fakeMap({ zoom: 3, bearing: 0, pitch: 0 });
        expect(syncOverlayCamera(overlay, main)).toBe(true);
        expect(overlay.calls).toEqual([
            ['jumpTo', {
                center: [32.85, 39.93],
                zoom: 15,
                bearing: -20,
                pitch: 40
            }]
        ]);
    });

    test('also mirrors the padding, but only when it changed', () => {
        const main = fakeMap({ padding: { top: 10, right: 10, bottom: 10, left: 300 } });
        const overlay = fakeMap();
        syncOverlayCamera(overlay, main);
        expect(overlay.calls[0]).toEqual(['setPadding', { top: 10, right: 10, bottom: 10, left: 300 }]);
        overlay.calls.length = 0;
        syncOverlayCamera(overlay, main);
        expect(overlay.calls.map(call => call[0])).toEqual(['jumpTo']);
        expect(samePadding({ top: 0, right: 0, bottom: 0, left: 0 }, null)).toBe(true);
    });

    test('does nothing without both maps', () => {
        expect(syncOverlayCamera(null, fakeMap())).toBe(false);
        expect(syncOverlayCamera(fakeMap(), null)).toBe(false);
    });
});

describe('comparisonService presentation and geometry', () => {
    const layer1940 = { id: 'a', year: 1940, shortName: '1940', displayName: '1940' };
    const layer1934 = { id: 'b', year: 1934, shortName: 'Kızılay', displayName: '1934 Kızılay' };

    test('uses Bugün in the UI and keeps TODAY_LABEL for compatibility', () => {
        expect(COMPARE_TODAY_LABEL).toBe('Bugün');
        expect(TODAY_LABEL).toBe('Günümüz');
        expect(compareValueText(40)).toBe('Geçmiş yüzde 40, bugün yüzde 60');
        expect(compareValueText(33.4)).toBe('Geçmiş yüzde 33, bugün yüzde 67');
        expect(compareValueText(120)).toBe('Geçmiş yüzde 100, bugün yüzde 0');
    });

    test('clamps only the handle, keeping the true divider for clipping', () => {
        expect(compareHandleX(0, 390)).toBe(28);
        expect(compareHandleX(195, 390)).toBe(195);
        expect(compareHandleX(390, 390)).toBe(362);
        expect(compareHandleX(10, 390, { safeLeft: 10, safeRight: 6 })).toBe(38);
        expect(compareHandleX(380, 390, { safeLeft: 10, safeRight: 6 })).toBe(356);

        const left = comparisonGeometry({ position: 0, width: 390 });
        expect(left.dividerX).toBe(0);
        expect(left.handleX).toBe(28);
        expect(left.connector).toEqual({ left: 0, width: 28 });
        expect(left.leftAvailable).toBe(0);

        const right = comparisonGeometry({ position: 100, width: 390 });
        expect(right.dividerX).toBe(390);
        expect(right.handleX).toBe(362);
        expect(right.connector).toEqual({ left: 362, width: 28 });
        expect(right.rightAvailable).toBe(0);

        const middle = comparisonGeometry({ position: 50, width: 390, labelLeftEdge: 12, labelRightEdge: 326 });
        expect(middle.dividerX).toBe(195);
        expect(middle.handleX).toBe(195);
        expect(middle.connector).toBeNull();
        expect(middle.leftAvailable).toBe(175);
        expect(middle.rightAvailable).toBe(123);
    });

    test('preserves the pointer-to-divider offset while dragging', () => {
        const offset = comparisonGrabOffset({ pointerX: 210, rectLeft: 10, width: 400, position: 50 });
        expect(offset).toBe(0);
        expect(comparisonDragPosition({ pointerX: 210, rectLeft: 10, width: 400, grabOffset: offset })).toBe(50);
        // Grabbing the right side of the handle does not jump the divider to the pointer.
        const sideOffset = comparisonGrabOffset({ pointerX: 225, rectLeft: 10, width: 400, position: 50 });
        expect(sideOffset).toBe(15);
        expect(comparisonDragPosition({ pointerX: 235, rectLeft: 10, width: 400, grabOffset: sideOffset })).toBe(52.5);
        expect(comparisonDragPosition({ pointerX: -500, rectLeft: 10, width: 400, grabOffset: 0 })).toBe(0);
        expect(comparisonDragPosition({ pointerX: 9999, rectLeft: 10, width: 400, grabOffset: 0 })).toBe(100);
        expect(comparisonDragPosition({ pointerX: 1, rectLeft: 0, width: 0 })).toBeNull();
    });

    test('shortens comparison labels in three stages and then hides them', () => {
        expect(comparisonLabelCandidates(layer1940)).toEqual({
            full: 'Geçmiş · 1940',
            short: '1940',
            year: '1940'
        });
        expect(comparisonLabelCandidates(layer1934)).toEqual({
            full: 'Geçmiş · 1934 Kızılay',
            short: '1934 Kızılay',
            year: '1934'
        });
        const fullWidth = estimateComparisonLabelWidth('Geçmiş · 1934 Kızılay');
        const shortWidth = estimateComparisonLabelWidth('1934 Kızılay');
        const yearWidth = estimateComparisonLabelWidth('1934');
        expect(fitComparisonLabel(layer1934, fullWidth)).toEqual({
            variant: 'full',
            text: 'Geçmiş · 1934 Kızılay'
        });
        expect(fitComparisonLabel(layer1934, shortWidth)).toEqual({
            variant: 'short',
            text: '1934 Kızılay'
        });
        expect(fitComparisonLabel(layer1934, yearWidth)).toEqual({
            variant: 'year',
            text: '1934'
        });
        expect(fitComparisonLabel(layer1934, yearWidth - 1)).toBeNull();
        expect(fitComparisonLabel(layer1934, fullWidth, { visible: false })).toBeNull();
        expect(fitComparisonLabel(null, 500)).toBeNull();
    });

    test('settings actions move the divider by 10 points, center, and clamp', () => {
        expect(comparisonSettingsAction(50, 'widenHistory')).toBe(40);
        expect(comparisonSettingsAction(50, 'widenToday')).toBe(60);
        expect(comparisonSettingsAction(23, 'center')).toBe(50);
        expect(comparisonSettingsAction(4, 'widenHistory')).toBe(0);
        expect(comparisonSettingsAction(96, 'widenToday')).toBe(100);
        expect(comparisonSettingsAction(50, 'other')).toBeNull();
    });

    test('places the settings trigger clear of the handle hit rectangle', () => {
        const plain = placeCompareSettingsButton({
            width: 390,
            topLimit: 60,
            bottomLimit: 640,
            handleHitRect: { x: 167, y: 338, width: 56, height: 56 }
        });
        expect(plain).toEqual({ x: 12, y: 596, width: 44, height: 44 });
        const nudged = placeCompareSettingsButton({
            width: 667,
            topLimit: 60,
            bottomLimit: 208,
            handleHitRect: { x: 0, y: 124, width: 56, height: 56 }
        });
        expect(nudged.x).toBe(64);
        expect(nudged.y).toBe(164);
        expect(nudged.x).toBeGreaterThanOrEqual(64);
    });
});
