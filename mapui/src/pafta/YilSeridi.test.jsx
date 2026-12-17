import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import YilSeridi, { adimHedefi, kenarDurumu, ortadaki, seritTiklamasi, sigmiyor, tusHedefi } from './YilSeridi';
import { STOPS, TODAY, stopIndexByKey } from './katalog';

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
        // r6: 1924 is one sheet; the Ottoman original is 1925. 1960 has two images.
        const Y1960 = stopIndexByKey('1960');
        const html = render({ index: Y1960 });
        expect(html.match(/aria-current="true"/g)).toHaveLength(1);
        expect(html.match(/tabindex="0"/g)).toHaveLength(1);
        expect(html).toContain('<li class="secili"><button type="button" class="serit__yil secili" tabindex="0" aria-current="true" aria-label="1960, 2 görüntü"><span class="serit__etiket">1960</span></button></li>');
        expect(render({ index: stopIndexByKey('1924') })).toContain('tabindex="0" aria-current="true"><span class="serit__etiket">1924</span>');
        expect(render({ index: Y1960, ...acar })).toContain('aria-label="1960, 2 görüntü" aria-expanded="false"');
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
        expect(render({ index: TODAY })).toContain('aria-label="yaklaşık 1930"><span class="serit__etiket">~1930</span>');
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

    it('fades only the ends that have more of the row behind them', () => {
        expect(kenarDurumu(0, 390, 1500)).toBe('bas');
        expect(kenarDurumu(3, 390, 1500)).toBe('bas');
        expect(kenarDurumu(500, 390, 1500)).toBe('');
        expect(kenarDurumu(1110, 390, 1500)).toBe('son');
        expect(kenarDurumu(0, 390, 390)).toBe('tam');
    });

    it('comes to rest on the year nearest the middle of the row', () => {
        expect(ortadaki(200, [40, 104, 168, 248, 312])).toBe(2);
        expect(ortadaki(210, [40, 104, 168, 248, 312])).toBe(3);
        expect(ortadaki(0, [40, 104])).toBe(0);
        expect(ortadaki(999, [40, 104])).toBe(1);
        expect(ortadaki(100, [])).toBe(-1);
    });

    it('turns like a wheel only when the years overflow the row', () => {
        expect(sigmiyor([64, 64, 96, 64], 390)).toBe(false);
        expect(sigmiyor(Array(24).fill(64).concat(96), 290)).toBe(true);
        // A row whose boxes have grown to fill it exactly still fits.
        expect(sigmiyor([100, 100, 170], 390)).toBe(false);
    });

    it('r8: a wheel over a row that fits steps one year, and stops at the ends', () => {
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
});
