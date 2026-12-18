// r18 (AYARLAR.cetvelYilSatiri): the row of the time ruler names the years alone; the maps of a
// year are the ticks under its name. The arithmetic of that row, without a browser.
import { describe, expect, it, vi } from 'vitest';
import { YIL_TIERS, yilObekleri, vazgecmeSirasi, yilYerlesimi } from './cetvelYilSatiri';
import { PAD } from './cetvelYerleri';
import { ekBoyu } from './cetvelCizimi';
import { ROMEN, adParcalari, siraliAd } from './romen';

// Jost as the browser measures it, in em: the digits and "Bugün" at 400 (the row) and at 600
// (the handle), the capitals of a numeral at 700. Jost does not kern them, so a name is as wide
// as its letters together.
const EN = {
    400: { 0: 0.6, 1: 0.45, 2: 0.569, 3: 0.546, 4: 0.583, 5: 0.564, 6: 0.576, 7: 0.525, 8: 0.546, 9: 0.576, B: 0.558, u: 0.525, g: 0.57, ü: 0.525, n: 0.525, '?': 0.557 },
    600: { 0: 0.6429, 1: 0.4907, 2: 0.629, 3: 0.5974, 4: 0.6623, 5: 0.6197, 6: 0.6403, 7: 0.5786, 8: 0.6017, 9: 0.6403, B: 0.6309, u: 0.5593, g: 0.5979, ü: 0.5593, n: 0.5593, T: 0.56, a: 0.6, r: 0.4, i: 0.28, h: 0.6, s: 0.5, z: 0.5 },
    700: { I: 0.3196, V: 0.7346 }
};
const en = (text, weight, px) => [...text].reduce((sum, harf) => sum + EN[weight][harf], 0) * px;
// As cetvelCizimi.js measures: the year, and after a thin space the numeral at its small capital.
const etkinEn = ([ad, ek], t) => {
    const w = en(ad, 600, t.active);
    if (!ek) return w;
    const kucuk = ekBoyu(t.active);
    return w + ROMEN.ara * kucuk + en(ek, 700, kucuk) + (ek.length - 1) * ROMEN.aralik * kucuk;
};
const olc = { satir: (text, t) => en(text, 400, t.size), etkin: etkinEn };

// Stops as katalog.js builds them with every map on a stop of its own (r13).
function duraklar(years, { tarihsiz = false } = {}) {
    const stops = tarihsiz ? [{ key: 'tarihsiz', kind: 'undated', label: 'Tarihsiz', tick: '?', year: null, count: 1 }] : [];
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

// The catalogue of 2026: 23 years, 37 maps, and Bugün.
const YILLAR = [
    [1924, 2], [1928, 5], [1929, 1], [1932, 1], [1933, 1], [1934, 2], [1936, 2], [1937, 2], [1938, 1], [1939, 5],
    [1940, 1], [1950, 2], [1957, 2], [1960, 1], [1965, 1], [1967, 1], [1972, 1], [1975, 1], [1982, 1], [1998, 1],
    [2000, 1], [2011, 1], [2018, 1]
];
const STOPS = duraklar(YILLAR);
const OBEKLER = yilObekleri(STOPS);
// The track of the ruler in a window: the band's padding and the Karşılaştır button take 181 px.
const iz = pencere => pencere - 181;
const yerlesim = (pencere, stops = STOPS) => yilYerlesimi({ stops, width: iz(pencere), thisYear: 2026, olc });
const adlar = yer => yer.adli.map(u => OBEKLER[u].ad);

// Where the names stand: every year's about the middle of its ticks, the first and the last
// pushed in from the ends of the track, as cetvelCizimi.js draws them.
function satir(yer, width, stops = STOPS, obekler = yilObekleri(stops)) {
    return obekler.map((o, u) => {
        const w = olc.satir(o.ad, yer.tier);
        const centre = Math.min(Math.max(yer.merkezler[u], w / 2 + 1), width - w / 2 - 1);
        return { left: centre - w / 2, right: centre + w / 2 };
    });
}
// Where the active name stands: its year about the middle of its ticks, the numeral after it.
function etkinKutu(yer, width, i, stops = STOPS, obekler = yilObekleri(stops)) {
    const u = obekler.findIndex(o => i >= o.ilk && i <= o.son);
    const parts = adParcalari(stops[i]);
    const full = olc.etkin(parts, yer.tier);
    const left = Math.min(Math.max(yer.merkezler[u] - olc.etkin([parts[0], ''], yer.tier) / 2, 1), width - 1 - full);
    return { u, left, right: left + full };
}
const HAIR = 1e-6;

describe('yilObekleri', () => {
    it('makes one group of the maps of a year, and one of Bugün', () => {
        const obekler = yilObekleri(duraklar([[1924, 2], [1928, 5], [1929, 1]]));
        expect(obekler).toEqual([
            { ilk: 0, son: 1, adet: 2, kind: 'year', year: 1924, ad: '1924' },
            { ilk: 2, son: 6, adet: 5, kind: 'year', year: 1928, ad: '1928' },
            { ilk: 7, son: 7, adet: 1, kind: 'year', year: 1929, ad: '1929' },
            { ilk: 8, son: 8, adet: 1, kind: 'today', year: null, ad: 'Bugün' }
        ]);
    });

    it('names the catalogue of 2026 in 24 names for its 38 stops, every year whole and once', () => {
        expect(STOPS).toHaveLength(38);
        expect(OBEKLER.map(o => o.ad)).toEqual([...YILLAR.map(([year]) => String(year)), 'Bugün']);
        OBEKLER.forEach(o => expect(o.ad).toMatch(/^(\d{4}|Bugün)$/));
    });

    it('writes Tarihsiz as the row does, "?", apart from the years', () => {
        const obekler = yilObekleri(duraklar([[1924, 1]], { tarihsiz: true }));
        expect(obekler.map(o => [o.kind, o.ad])).toEqual([['undated', '?'], ['year', '1924'], ['today', 'Bugün']]);
    });

    it('names a year by its year where its first maps are not on the ruler (the maps of one point)', () => {
        const stops = duraklar([[1939, 5], [1940, 1]]).filter(stop => !['1939', '1939-2', '1939-4'].includes(stop.key));
        expect(stops.map(stop => stop.label)).toEqual(['1939 III', '1939 V', '1940', 'Bugün']);
        expect(yilObekleri(stops).map(o => [o.ad, o.adet])).toEqual([['1939', 2], ['1940', 1], ['Bugün', 1]]);
    });

    it('keeps "~" on a year only when every map of it is about that year', () => {
        const yaklasik = [
            { key: '1930', kind: 'year', label: '~1930', year: 1930, count: 1, sira: 1 },
            { key: '1930-2', kind: 'year', label: '~1930 II', year: 1930, count: 1, sira: 2 }
        ];
        expect(yilObekleri(yaklasik).map(o => o.ad)).toEqual(['~1930']);
        const karisik = [yaklasik[0], { ...yaklasik[1], label: '1930 II' }];
        expect(yilObekleri(karisik).map(o => o.ad)).toEqual(['1930']);
    });
});

describe('vazgecmeSirasi', () => {
    const sira = vazgecmeSirasi(OBEKLER, 2026).map(u => OBEKLER[u].ad);

    it('lets the year nearest in time to a named neighbour go first', () => {
        // 1938 stands a year from 1937 and from 1939, 1933 a year from 1932 and from 1934.
        expect(sira.slice(0, 6)).toEqual(['1938', '1933', '1929', '1940', '1937', '1932']);
    });

    it('never lets the first year or Bugün go, and lists every other year once', () => {
        expect(sira).toHaveLength(OBEKLER.length - 2);
        expect(new Set(sira).size).toBe(sira.length);
        expect(sira).not.toContain('1924');
        expect(sira).not.toContain('Bugün');
    });

    it('never lets Tarihsiz go', () => {
        const obekler = yilObekleri(duraklar([[1924, 1], [1925, 1], [1950, 1]], { tarihsiz: true }));
        expect(vazgecmeSirasi(obekler, 2026).map(u => obekler[u].ad)).toEqual(['1925', '1950']);
    });

    it('of two years as near, lets the one with fewer maps go first', () => {
        const obekler = yilObekleri(duraklar([[1920, 1], [1930, 3], [1931, 1], [1940, 1], [1941, 2], [1960, 1]]));
        const ilk = vazgecmeSirasi(obekler, 2026).map(u => obekler[u].ad);
        expect(ilk.indexOf('1931')).toBeLessThan(ilk.indexOf('1930'));
        expect(ilk.indexOf('1940')).toBeLessThan(ilk.indexOf('1941'));
    });
});

describe('yilYerlesimi', () => {
    it('sets the catalogue of 2026 larger the wider the window, every year named', () => {
        const beklenen = [
            [1920, 15, 20, true], [1512, 15, 20, true], [1440, 15, 20, true], [1400, 15, 19, true],
            [1350, 14, 18, true], [1320, 14, 18, true], [1280, 14, 17, true], [1250, 13, 17, true],
            [1200, 13, 16, true], [1180, 12, 15, true], [1100, 12, 15, false], [1024, 12, 15, false]
        ];
        beklenen.forEach(([pencere, size, active, tam]) => {
            const yer = yerlesim(pencere);
            expect([pencere, yer.tier.size, yer.tier.active, yer.tam]).toEqual([pencere, size, active, tam]);
            expect(yer.adli).toEqual(OBEKLER.map((o, u) => u));
        });
    });

    it('never sets the years under 12 px, and the active name at least a fifth larger', () => {
        YIL_TIERS.forEach(t => {
            expect(t.size).toBeGreaterThanOrEqual(12);
            expect(t.active / t.size).toBeGreaterThanOrEqual(1.2);
            expect(t.gap).toBeGreaterThanOrEqual(6);
        });
        // The sizes only come down, and a row that covers nothing comes before one that does.
        for (let k = 1; k < YIL_TIERS.length; k++) {
            expect(YIL_TIERS[k].size).toBeLessThanOrEqual(YIL_TIERS[k - 1].size);
            expect(YIL_TIERS[k].active).toBeLessThanOrEqual(YIL_TIERS[k - 1].active);
            if (YIL_TIERS[k].tam) expect(YIL_TIERS[k - 1].tam).toBe(true);
        }
    });

    it('puts the maps of a year side by side under its name, the years well apart', () => {
        [1920, 1350, 1024, 800, 768].forEach(pencere => {
            const yer = yerlesim(pencere);
            const { step } = yer.tier;
            expect(yer.xs).toHaveLength(STOPS.length);
            expect(yer.xs[0]).toBeCloseTo(PAD, 6);
            expect(yer.xs[STOPS.length - 1]).toBeCloseTo(iz(pencere) - PAD, 6);
            OBEKLER.forEach((o, u) => {
                for (let i = o.ilk + 1; i <= o.son; i++) expect(yer.xs[i] - yer.xs[i - 1]).toBeCloseTo(step, 6);
                expect((yer.xs[o.ilk] + yer.xs[o.son]) / 2).toBeCloseTo(yer.merkezler[u], 6);
                // The first tick of the next year is at least two steps on: no map reads as its neighbour's.
                if (u) expect(yer.xs[o.ilk] - yer.xs[OBEKLER[u - 1].son]).toBeGreaterThanOrEqual(2 * step - HAIR);
            });
        });
    });

    it('leaves every name its room where the row is whole: nothing is ever covered (r12)', () => {
        [1920, 1440, 1350, 1280, 1180].forEach(pencere => {
            const yer = yerlesim(pencere);
            const width = iz(pencere);
            const kutular = satir(yer, width);
            expect(yer.tam).toBe(true);
            for (let u = 1; u < kutular.length; u++) expect(kutular[u].left - kutular[u - 1].right).toBeGreaterThanOrEqual(yer.tier.gap - HAIR);
            STOPS.forEach((stop, i) => {
                const etkin = etkinKutu(yer, width, i);
                expect(etkin.left).toBeGreaterThanOrEqual(1 - HAIR);
                expect(etkin.right).toBeLessThanOrEqual(width - 1 + HAIR);
                if (etkin.u > 0) expect(etkin.left - kutular[etkin.u - 1].right).toBeGreaterThanOrEqual(yer.tier.near - HAIR);
                if (etkin.u < kutular.length - 1) expect(kutular[etkin.u + 1].left - etkin.right).toBeGreaterThanOrEqual(yer.tier.near - HAIR);
            });
        });
    });

    it('keeps the year of the active name where the row had it, whichever map the needle is on', () => {
        const yer = yerlesim(1350);
        const width = iz(1350);
        OBEKLER.forEach((o, u) => {
            if (u === 0 || u === OBEKLER.length - 1) return;
            for (let i = o.ilk; i <= o.son; i++) {
                const yil = olc.etkin([adParcalari(STOPS[i])[0], ''], yer.tier);
                expect(etkinKutu(yer, width, i).left + yil / 2).toBeCloseTo(yer.merkezler[u], 6);
            }
        });
    });

    it('in a 1024 px window leaves the years their room, and a numeral lies over the year after it', () => {
        const yer = yerlesim(1024);
        const width = iz(1024);
        const kutular = satir(yer, width);
        expect(yer.tam).toBe(false);
        let ortulen = 0;
        STOPS.forEach((stop, i) => {
            const etkin = etkinKutu(yer, width, i);
            const [ad, ek] = adParcalari(stop);
            const yil = { left: etkin.left, right: etkin.left + olc.etkin([ad, ''], yer.tier) };
            // The year itself, without its numeral, never covers a neighbour.
            if (etkin.u > 0) expect(yil.left - kutular[etkin.u - 1].right).toBeGreaterThanOrEqual(yer.tier.near - HAIR);
            if (etkin.u < kutular.length - 1) {
                if (!ek) expect(kutular[etkin.u + 1].left - yil.right).toBeGreaterThanOrEqual(yer.tier.near - HAIR);
                if (kutular[etkin.u + 1].left - etkin.right < yer.tier.near - HAIR) ortulen += 1;
            }
        });
        expect(ortulen).toBeGreaterThan(0);
    });

    it('names fewer years on a track with no room for all, in the last size and never smaller', () => {
        const son = YIL_TIERS[YIL_TIERS.length - 1];
        [[900, 19], [820, 16], [800, 15], [768, 14]].forEach(([pencere, enAz]) => {
            const yer = yerlesim(pencere);
            const width = iz(pencere);
            expect(yer.tier).toBe(son);
            expect(yer.tam).toBe(false);
            expect(yer.adli.length).toBeLessThan(OBEKLER.length);
            expect(yer.adli.length).toBeGreaterThanOrEqual(enAz);
            // The ends, and the years with the most maps: their ticks take the room anyway.
            expect(adlar(yer)).toEqual(expect.arrayContaining(['1924', '1928', '1939', 'Bugün']));
            // The names that are left stand as far apart as in the row that names every year.
            const kutular = satir(yer, width);
            for (let k = 1; k < yer.adli.length; k++) {
                expect(kutular[yer.adli[k]].left - kutular[yer.adli[k - 1]].right).toBeGreaterThanOrEqual(son.gap - HAIR);
            }
            // Every map keeps its tick, in its order.
            for (let i = 1; i < yer.xs.length; i++) expect(yer.xs[i] - yer.xs[i - 1]).toBeGreaterThanOrEqual(son.step - HAIR);
        });
    });

    it('on such a track leaves at most one year without a name between two that have one', () => {
        [800, 768].forEach(pencere => {
            const { adli } = yerlesim(pencere);
            for (let k = 1; k < adli.length; k++) expect(adli[k] - adli[k - 1]).toBeLessThanOrEqual(2);
        });
    });

    it('covers nothing with a catalogue that has one map a year, at any size that fits', () => {
        const stops = duraklar(YILLAR.map(([year]) => [year, 1]));
        [1350, 1100, 1024].forEach(pencere => {
            const yer = yerlesim(pencere, stops);
            expect(yer.tam).toBe(true);
            expect(yer.adli).toHaveLength(24);
        });
    });

    it('sets Tarihsiz apart from the years', () => {
        const stops = duraklar([[1924, 2], [1930, 1], [1950, 1]], { tarihsiz: true });
        const yer = yilYerlesimi({ stops, width: 600, thisYear: 2026, olc });
        expect(yer.tier).toBe(YIL_TIERS[0]);
        expect(yer.xs[1] - yer.xs[0]).toBeGreaterThanOrEqual(24);
    });

    it('still gives every map its tick on a track far too narrow, the ends named', () => {
        const width = 260;
        const yer = yilYerlesimi({ stops: STOPS, width, thisYear: 2026, olc });
        expect(yer.xs[0]).toBeCloseTo(PAD, 6);
        expect(yer.xs[STOPS.length - 1]).toBeCloseTo(width - PAD, 6);
        for (let i = 1; i < yer.xs.length; i++) expect(yer.xs[i] - yer.xs[i - 1]).toBeGreaterThanOrEqual(yer.tier.step - HAIR);
        expect(yer.tier.step).toBeLessThan(YIL_TIERS[YIL_TIERS.length - 1].step);
        expect(yer.tier.size).toBe(12);
        expect(adlar(yer)).toEqual(['1924', 'Bugün']);
    });

    it('is the row of the site', async () => {
        const { AYARLAR } = await vi.importActual('./ayarlar');
        expect(AYARLAR.cetvelYilSatiri).toBe(true);
    });
});
