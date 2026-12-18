import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import YilSeridi, {
    adimHedefi, birakmaHizi, durak, firlatma, itme, lastik, ortadaki, seritTiklamasi, sonum, tekerTuru, tusHedefi
} from './YilSeridi';
import { KATALOG, STOPS, TODAY, buildStops, stopIndexByKey } from './katalog';

const render = props => renderToStaticMarkup(<YilSeridi stops={STOPS} index={TODAY} onSec={vi.fn()} {...props} />);
const buttons = html => Array.from(html.matchAll(/<button[^>]*><span class="serit__etiket">([^<]*)<\/span>/g), match => match[1]);
const acar = { onAc: vi.fn() }; // the r5 band: a tap on the year on the map opens its selector

describe('YilSeridi', () => {
    it('gives every stop a button with its label, in ruler order', () => {
        const html = render();
        expect(html).toMatch(/^<nav class="serit" aria-label="Yıllar"><ol class="serit__liste">/);
        expect(buttons(html)).toEqual(STOPS.map(stop => stop.label));
        expect(buttons(html)[buttons(html).length - 1]).toBe('Bugün');
    });

    it('marks the year on the map, and only that one, as the row\'s one tab stop', () => {
        // r6: 1924 is one sheet; the Ottoman original is 1925. r11: 1950 has two images (a plan and
        // the 1/15000 map, once "1960'lar"); 1960 has one.
        const Y1950 = stopIndexByKey('1950');
        const html = render({ index: Y1950 });
        expect(html.match(/aria-current="true"/g)).toHaveLength(1);
        expect(html.match(/tabindex="0"/g)).toHaveLength(1);
        expect(html).toContain('<li class="secili"><button type="button" class="serit__yil secili" tabindex="0" aria-current="true" aria-label="1950, 2 görüntü"><span class="serit__etiket">1950</span></button></li>');
        // r13: 1924 has its Ottoman original again.
        expect(render({ index: stopIndexByKey('1924') })).toContain('tabindex="0" aria-current="true" aria-label="1924, 2 görüntü"><span class="serit__etiket">1924</span>');
        expect(render({ index: stopIndexByKey('1960') })).toContain('tabindex="0" aria-current="true"><span class="serit__etiket">1960</span>');
        expect(render({ index: Y1950, ...acar })).toContain('aria-label="1950, 2 görüntü" aria-expanded="false"');
    });

    it('names the row as the page gives it', () => {
        expect(render({ ad: 'Yıllar, sol taraf' })).toMatch(/^<nav class="serit" aria-label="Yıllar, sol taraf">/);
    });

    it('marks and names the years laid under it', () => {
        const Y1940 = stopIndexByKey('1940');
        const Y1950 = stopIndexByKey('1950');
        const html = render({ index: Y1950, alttakiler: [Y1940] });
        expect(html).toContain('<button type="button" class="serit__yil altta" tabindex="-1" aria-label="1940, altta açık"><span class="serit__etiket">1940</span></button>');
    });

    it('names a year of several images and marks the selector it opens', () => {
        const Y1928 = stopIndexByKey('1928');
        const kapali = render({ index: Y1928, ...acar });
        expect(kapali).toContain('aria-label="1928, 5 görüntü" aria-expanded="false"');
        // r6: without a selector to open, the year marks none.
        expect(render({ index: Y1928, secici: true })).not.toContain('aria-expanded');
        const acik = render({ index: Y1928, secici: true, ...acar });
        expect(acik).toContain('aria-label="1928, 5 görüntü" aria-expanded="true" aria-controls="secici"');
    });

    it('prints no counts (r5): the number of images is only spoken', () => {
        const html = render({ index: stopIndexByKey('1939') });
        expect(html).not.toContain('serit__sayi');
        expect(html).not.toContain('serit__yil--coklu');
        expect(render({ index: TODAY })).toContain('aria-label="1928, 5 görüntü"><span class="serit__etiket">1928</span></button>');
        // r11: the catalog has no estimated year left; the Umumi İnşaat Planı (1933) is made one here.
        const tahmin = buildStops(KATALOG.map(layer => (layer.id === 'ankara-1930-umumi-insaat' ? { ...layer, yearApproximate: true } : layer)));
        expect(render({ stops: tahmin, index: tahmin.length - 1 })).toContain('aria-label="yaklaşık 1933"><span class="serit__etiket">~1933</span>');
        expect(render({ index: TODAY })).toContain('<button type="button" class="serit__yil" tabindex="-1"><span class="serit__etiket">1933</span>');
    });

    it('a tap on the year on the map opens its selector; on another year it changes the year', () => {
        expect(seritTiklamasi(true, true)).toBe('ac');
        expect(seritTiklamasi(false, true)).toBe('sec');
        expect(seritTiklamasi(true, false)).toBe('sec');
    });

    it('r6: with no selector to open, a tap on the year on the map does nothing', () => {
        expect(seritTiklamasi(true, true, false)).toBe('yok');
        expect(seritTiklamasi(true, false, false)).toBe('yok');
        expect(seritTiklamasi(false, true, false)).toBe('sec');
    });

    it('moves with the arrow keys, Home and End, and stays at the ends', () => {
        expect(tusHedefi('ArrowLeft', 5, 25)).toBe(4);
        expect(tusHedefi('ArrowRight', 5, 25)).toBe(6);
        expect(tusHedefi('Home', 5, 25)).toBe(0);
        expect(tusHedefi('End', 5, 25)).toBe(24);
        expect(tusHedefi('ArrowLeft', 0, 25)).toBe(null);
        expect(tusHedefi('ArrowRight', 24, 25)).toBe(null);
        expect(tusHedefi('End', 24, 25)).toBe(null);
        expect(tusHedefi('Enter', 5, 25)).toBe(null);
        expect(tusHedefi('ArrowRight', -1, 25)).toBe(0);
        expect(tusHedefi('Home', 0, 0)).toBe(null);
    });

    it('comes to rest on the year nearest the middle of the row', () => {
        expect(ortadaki(200, [40, 104, 168, 248, 312])).toBe(2);
        expect(ortadaki(210, [40, 104, 168, 248, 312])).toBe(3);
        expect(ortadaki(0, [40, 104])).toBe(0);
        expect(ortadaki(999, [40, 104])).toBe(1);
        expect(ortadaki(100, [])).toBe(-1);
    });

    it('steps one year for a notch of a mouse wheel, and stops at the ends', () => {
        expect(adimHedefi(3, 1, 10)).toBe(4);
        expect(adimHedefi(3, -1, 10)).toBe(2);
        expect(adimHedefi(9, 1, 10)).toBeNull();
        expect(adimHedefi(0, -1, 10)).toBeNull();
        // No year of the row on the map: the first step goes to an end.
        expect(adimHedefi(-1, 1, 10)).toBe(0);
        expect(adimHedefi(-1, -1, 10)).toBe(9);
        expect(adimHedefi(2, 0, 10)).toBeNull();
        expect(adimHedefi(0, 1, 0)).toBeNull();
    });

    it('selects nothing by itself when no year of the row is on the map', () => {
        const html = render({ index: -1 });
        expect(html).not.toContain('aria-current');
        expect(html).not.toContain('class="secili"');
        expect(html.match(/tabindex="0"/g)).toHaveLength(1); // the first year keeps the tab stop
    });

    it('gives like rubber when it is pulled past an end', () => {
        expect(lastik(0, 400)).toBe(0);
        expect(lastik(-20, 400)).toBe(0);
        expect(lastik(100, 400)).toBeCloseTo(48.35, 1);
        expect(lastik(100, 400)).toBeLessThan(100);
        expect(lastik(400, 400)).toBeGreaterThan(lastik(100, 400));
        expect(lastik(1e6, 400)).toBeLessThan(400); // never more than the row is wide
    });

    it('reads the speed of a drag from its last 100 ms', () => {
        const duz = [{ t: 0, x: 0 }, { t: 400, x: 0 }, { t: 420, x: -20 }, { t: 440, x: -40 }, { t: 460, x: -60 }];
        expect(birakmaHizi(duz, 462)).toBeCloseTo(-1, 5); // the old rest at t=0 does not count
        expect(birakmaHizi(duz, 600)).toBe(0); // held still before it was let go
        expect(birakmaHizi([{ t: 0, x: 0 }], 5)).toBe(0);
        expect(birakmaHizi([{ t: 0, x: 0 }, { t: 10, x: 900 }], 12)).toBe(5); // capped
    });

    it('lands a thrown belt on a year', () => {
        const merkezler = [100, 164, 228, 292, 356, 420];
        expect(durak(170, 0, merkezler)).toBe(1); // let go: the nearest
        expect(durak(164, 0.5, merkezler)).toBe(3); // 150 px on: 314 is nearest 292
        expect(durak(164, -5, merkezler)).toBe(0); // no further than the end
        expect(durak(166, 0.16, merkezler)).toBe(2); // a short throw still moves one year
        expect(durak(190, -0.16, merkezler)).toBe(1); // thrown back onto its own year
        expect(durak(420, 0.3, merkezler)).toBe(5);
        expect(durak(10, 1, [])).toBe(-1);
    });

    it('slows a thrown belt down from the speed it was let go with', () => {
        expect(firlatma(300, 0)).toBeNull();
        expect(firlatma(300, 0.1)).toBeNull();
        expect(firlatma(-300, 1)).toBeNull(); // the year lies the other way
        const atis = firlatma(300, 1); // tau = 300 ms
        expect(atis.k).toBeCloseTo(Math.log(75), 6);
        expect(atis.sure).toBeCloseTo(300 * Math.log(75), 3);
        expect(firlatma(2000, 1).sure).toBeCloseTo(380 * Math.log(500), 3); // tau capped
        expect(firlatma(8, 0.2).k).toBe(1.5); // a short throw
        expect(sonum(0, atis.k)).toBe(0);
        expect(sonum(1, atis.k)).toBe(1);
        expect(sonum(0.5, atis.k)).toBeGreaterThan(0.85); // most of the way early, then a tail
        // It starts at about the speed it was let go with.
        const ilkHiz = (300 * sonum(0.001, atis.k)) / (0.001 * atis.sure);
        expect(ilkHiz).toBeGreaterThan(0.95);
        expect(ilkHiz).toBeLessThan(1.05);
    });

    it('tells a mouse wheel from a trackpad by how the turn starts', () => {
        expect(tekerTuru(0, 100)).toBe('centik');
        expect(tekerTuru(0, -120)).toBe('centik');
        expect(tekerTuru(1, 3 * 16)).toBe('centik'); // lines
        expect(tekerTuru(0, 4)).toBe('surekli');
        expect(tekerTuru(0, -12.5)).toBe('surekli');
    });

    it('moves a nudged belt a year at least', () => {
        expect(itme(4, 3, 40, 10)).toBe(4); // already on another year
        expect(itme(3, 3, 12, 10)).toBe(4);
        expect(itme(3, 3, -12, 10)).toBe(2);
        expect(itme(3, 3, 2, 10)).toBe(3); // too little to mean anything
        expect(itme(9, 9, 30, 10)).toBe(9); // the end
    });
});
