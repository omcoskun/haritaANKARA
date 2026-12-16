import { describe, expect, it } from 'vitest';
import { TILE, latToY, lonToX, thumbCrop, thumbGrid, xToLon, yToLat } from './karolar';

const ULUS = [32.845, 39.935, 32.865, 39.95];

describe('tile maths', () => {
    it('round-trips longitude and latitude', () => {
        expect(xToLon(lonToX(32.85, 14), 14)).toBeCloseTo(32.85, 9);
        expect(yToLat(latToY(39.93, 14), 14)).toBeCloseTo(39.93, 9);
    });

    it('picks the deepest zoom where the sheet fits in the block', () => {
        const grid = thumbGrid(ULUS, { minzoom: 10, maxzoom: 20 });
        expect(grid.x1 - grid.x0).toBeLessThan(2);
        expect(grid.y1 - grid.y0).toBeLessThan(2);
        const deeper = thumbGrid(ULUS, { minzoom: grid.z + 1, maxzoom: grid.z + 1 });
        expect(deeper).toBeNull();
        const larger = thumbGrid(ULUS, { minzoom: 10, maxzoom: 20 }, 4);
        expect(larger.z).toBeGreaterThan(grid.z);
    });

    it('crops the sheet out of the block on whole pixels, corners clockwise from north-west', () => {
        const grid = thumbGrid(ULUS, { minzoom: 10, maxzoom: 20 });
        const crop = thumbCrop(ULUS, grid);
        const side = (grid.x1 - grid.x0 + 1) * TILE;
        expect(crop.left).toBeGreaterThanOrEqual(0);
        expect(crop.left + crop.width).toBeLessThanOrEqual(side);
        const [[w, n], [e, n2], [e2, s], [w2, s2]] = crop.coordinates;
        expect(n).toBe(n2);
        expect(e).toBe(e2);
        expect(s).toBe(s2);
        expect(w).toBe(w2);
        expect(w).toBeLessThanOrEqual(ULUS[0]);
        expect(e).toBeGreaterThanOrEqual(ULUS[2]);
        expect(n).toBeGreaterThanOrEqual(ULUS[3]);
        expect(s).toBeLessThanOrEqual(ULUS[1]);
    });
});
