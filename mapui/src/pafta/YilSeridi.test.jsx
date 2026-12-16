import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import YilSeridi, { kenarDurumu, seritTiklamasi } from './YilSeridi';
import { STOPS, TODAY, stopIndexByKey } from './katalog';

const render = props => renderToStaticMarkup(<YilSeridi stops={STOPS} index={TODAY} onSec={vi.fn()} {...props} />);
const buttons = html => Array.from(html.matchAll(/<button[^>]*><span class="serit__etiket">([^<]*)<\/span>/g), match => match[1]);

describe('YilSeridi', () => {
    it('gives every stop a button with its label, in ruler order', () => {
        const html = render();
        expect(html).toMatch(/^<nav class="serit" aria-label="Yıllar"><ol class="serit__liste">/);
        expect(buttons(html)).toEqual(STOPS.map(stop => stop.label));
        expect(buttons(html)[buttons(html).length - 1]).toBe('Bugün');
    });

    it('marks the year on the map, and only that one', () => {
        const Y1924 = stopIndexByKey('1924');
        const html = render({ index: Y1924 });
        expect(html.match(/aria-current="true"/g)).toHaveLength(1);
        expect(html).toContain('<button type="button" class="serit__yil secili" aria-current="true" aria-label="1924, 2 görüntü" aria-expanded="false"><span class="serit__etiket">1924</span></button>');
    });

    it('marks and names the years laid under it', () => {
        const Y1940 = stopIndexByKey('1940');
        const Y1950 = stopIndexByKey('1950');
        const html = render({ index: Y1950, alttakiler: [Y1940] });
        expect(html).toContain('<button type="button" class="serit__yil altta" aria-label="1940, altta açık"><span class="serit__etiket">1940</span></button>');
    });

    it('names a year of several images and marks the selector it opens', () => {
        const Y1928 = stopIndexByKey('1928');
        const kapali = render({ index: Y1928 });
        expect(kapali).toContain('aria-label="1928, 5 görüntü" aria-expanded="false"');
        const acik = render({ index: Y1928, secici: true });
        expect(acik).toContain('aria-label="1928, 5 görüntü" aria-expanded="true" aria-controls="secici"');
    });

    it('prints no counts (r5): the number of images is only spoken', () => {
        const html = render({ index: stopIndexByKey('1939') });
        expect(html).not.toContain('serit__sayi');
        expect(html).not.toContain('serit__yil--coklu');
        expect(render({ index: TODAY })).toContain('aria-label="1928, 5 görüntü"><span class="serit__etiket">1928</span></button>');
    });

    it('a tap on the year on the map opens its selector; on another year it changes the year', () => {
        expect(seritTiklamasi(true, true)).toBe('ac');
        expect(seritTiklamasi(false, true)).toBe('sec');
        expect(seritTiklamasi(true, false)).toBe('sec');
    });

    it('fades only the ends that have more of the row behind them', () => {
        expect(kenarDurumu(0, 390, 1500)).toBe('bas');
        expect(kenarDurumu(3, 390, 1500)).toBe('bas');
        expect(kenarDurumu(500, 390, 1500)).toBe('');
        expect(kenarDurumu(1110, 390, 1500)).toBe('son');
        expect(kenarDurumu(0, 390, 390)).toBe('tam');
    });
});
