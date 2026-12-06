import { describe, expect, test } from 'vitest';
import { FOLLOW_ZOOM, closeInOnFirstPosition } from './geolocate';

// Stand-ins for the map and for MapLibre's locate button, which need a browser with WebGL.
function setUp(zoom) {
    const handlers = {};
    const flights = [];
    const map = { getZoom: () => zoom, flyTo: camera => flights.push(camera) };
    const button = { on: (type, handler) => { handlers[type] = handler; } };
    closeInOnFirstPosition(map, button);
    return {
        flights,
        press: () => handlers.trackuserlocationstart(),
        // Pressing the button after moving the map away fires both.
        comeBack: () => { handlers.trackuserlocationstart(); handlers.userlocationfocus(); },
        position: (longitude, latitude) => handlers.geolocate({ coords: { longitude, latitude } }),
        zoomTo: value => { zoom = value; }
    };
}

describe('closeInOnFirstPosition', () => {
    test('brings the map in close on the first position after the button is pressed', () => {
        const { flights, press, position } = setUp(12.4);
        press();
        position(32.86, 39.94);
        expect(flights).toEqual([{ center: [32.86, 39.94], zoom: FOLLOW_ZOOM }]);
    });

    test('leaves the zoom to the user on the positions that follow', () => {
        const { flights, press, position, zoomTo } = setUp(12.4);
        press();
        position(32.86, 39.94);
        zoomTo(13);
        position(32.861, 39.941);
        expect(flights).toHaveLength(1);
    });

    test('does not zoom out a map that is already closer', () => {
        const { flights, press, position } = setUp(17);
        press();
        position(32.86, 39.94);
        expect(flights).toEqual([]);
    });

    test('keeps the zoom the user chose when they press the button to come back', () => {
        const { flights, press, comeBack, position, zoomTo } = setUp(16);
        press();
        position(32.86, 39.94);
        zoomTo(11);
        comeBack();
        position(32.861, 39.941);
        expect(flights).toEqual([]);
    });

    test('closes in again when following is started anew', () => {
        const { flights, press, position, zoomTo } = setUp(12.4);
        press();
        position(32.86, 39.94);
        zoomTo(12);
        press();
        position(32.87, 39.95);
        expect(flights).toEqual([
            { center: [32.86, 39.94], zoom: FOLLOW_ZOOM },
            { center: [32.87, 39.95], zoom: FOLLOW_ZOOM }
        ]);
    });
});
