import { describe, expect, test } from 'vitest';
import { MAP_CONSTANTS } from './Constants';

describe('MAX_BOUNDS', () => {
    const number = expect.any(Number);

    test('is a box given as west, south, east, north', () => {
        expect(MAP_CONSTANTS.MAX_BOUNDS).toEqual([number, number, number, number]);
        const [west, south, east, north] = MAP_CONSTANTS.MAX_BOUNDS;
        expect(west).toBeLessThan(east);
        expect(south).toBeLessThan(north);
    });

    // A box that leaves the opening spot out, or has latitude and longitude swapped, would
    // throw the map somewhere else without any error.
    test('holds the place the map opens at', () => {
        expect(MAP_CONSTANTS.START_VIEW).toMatchObject({ center: [number, number] });
        const [lng, lat] = MAP_CONSTANTS.START_VIEW.center;
        const [west, south, east, north] = MAP_CONSTANTS.MAX_BOUNDS;
        expect(lng).toBeGreaterThan(west);
        expect(lng).toBeLessThan(east);
        expect(lat).toBeGreaterThan(south);
        expect(lat).toBeLessThan(north);
    });
});
