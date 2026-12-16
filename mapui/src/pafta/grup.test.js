import { describe, expect, it } from 'vitest';
import { coveredShare, pileOf, sameGround, unionBounds } from './grup';
import { STOPS } from './katalog';

const stop = key => STOPS.find(item => item.key === key);

describe('the year groups (tasarim.md 6.5, R2.3)', () => {
    it('shows the years of different ground together', () => {
        ['1934', '1936', '1939', '1957'].forEach(key => {
            expect(stop(key).together, key).toBe(true);
        });
    });

    it('lets the same ground take turns', () => {
        ['1924', '1928', '1937', '1960'].forEach(key => {
            expect(stop(key).together, key).toBe(false);
        });
    });

    it('never shows the undated sheets or a one-sheet year together', () => {
        expect(stop('tarihsiz').together).toBe(false);
        STOPS.filter(item => item.count === 1).forEach(item => expect(item.together, item.key).toBe(false));
        expect(stop('bugun').together).toBe(false);
    });

    it('piles every sheet of a year, largest first, smallest on top', () => {
        STOPS.filter(item => item.kind === 'year').forEach(item => {
            expect(item.pile.map(layer => layer.id).sort()).toEqual(item.layers.map(layer => layer.id).sort());
            const areas = item.pile.map(({ bounds: b }) => (b[2] - b[0]) * (b[3] - b[1]));
            areas.slice(1).forEach((value, i) => expect(value).toBeLessThanOrEqual(areas[i]));
        });
    });
});

describe('grup geometry', () => {
    const big = [0, 0, 10, 10];
    it('same ground: a sheet inside another that takes a real part of it', () => {
        expect(sameGround([2, 2, 8, 8], big)).toBe(true);
        expect(sameGround([2, 2, 3, 3], big)).toBe(false); // 1 %: a small inset
        expect(sameGround([9, 9, 12, 12], big)).toBe(false); // mostly outside
    });

    it('measures the covered share and the box around sheets', () => {
        expect(coveredShare(big, [])).toBe(0);
        expect(coveredShare(big, [[0, 0, 5, 10]])).toBeCloseTo(0.5, 1);
        expect(unionBounds([{ bounds: [0, 0, 1, 1] }, { bounds: [2, -1, 3, 0.5] }])).toEqual([0, -1, 3, 1]);
        expect(unionBounds([{}])).toBe(null);
    });

    it('a pile where a smaller sheet hides most of a larger one is not together', () => {
        const a = { id: 'a', bounds: [0, 0, 10, 10] };
        const b = { id: 'b', bounds: [0, 0, 9, 9.5] };
        expect(pileOf([a, b]).together).toBe(false);
        expect(pileOf([a, { id: 'c', bounds: [20, 0, 30, 10] }])).toMatchObject({ together: true });
        expect(pileOf([a]).together).toBe(false);
    });
});
