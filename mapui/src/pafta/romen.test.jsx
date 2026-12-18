// r15: the second, third … map of a year is counted in Roman numerals for the visitor
// (1928 III), in one hand wherever it is printed, and read out as "1928, 3. harita".
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ROMEN, adParcalari, ekYazisi, romen, sesliAd, siraliAd } from './romen';
import DurakAdi from './DurakAdi';
import YilSeridi from './YilSeridi';
import { NoktaSonuclari } from './NoktaSorguPaneli';
import { noktaGruplari } from './NoktaSorgu';
import { KATALOG, buildStops } from './katalog';

// The stops of the site, every map one of its own (AYARLAR.haritaBasinaDurak; off in the tests).
const DURAKLAR = buildStops(KATALOG, true);
const durak = key => DURAKLAR.find(stop => stop.key === key);
const sirasi = key => DURAKLAR.findIndex(stop => stop.key === key);

describe('romen', () => {
    it('writes a count as a Roman numeral', () => {
        expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(romen)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']);
        expect([14, 19, 40, 49, 90, 400, 1994, 3999].map(romen)).toEqual(['XIV', 'XIX', 'XL', 'XLIX', 'XC', 'CD', 'MCMXCIV', 'MMMCMXCIX']);
        expect(romen('3')).toBe('III');
    });

    it('leaves what is no count from 1 to 3999 as it came', () => {
        expect([0, -2, 2.5, 4000].map(romen)).toEqual(['0', '-2', '2.5', '4000']);
        expect(romen('iki')).toBe('iki');
        expect(romen(undefined)).toBe('undefined');
    });
});

describe('the name of a map of its year', () => {
    it('keeps the year alone for the first, and counts on after a space', () => {
        expect(siraliAd(1928, 1)).toBe('1928');
        expect(siraliAd(1928)).toBe('1928');
        expect([2, 3, 4, 5].map(n => siraliAd(1928, n))).toEqual(['1928 II', '1928 III', '1928 IV', '1928 V']);
        expect(siraliAd('~1930', 2)).toBe('~1930 II');
    });

    it('gives a stop its numeral, and none to a stop that is not counted', () => {
        expect(ekYazisi(durak('1939-3'))).toBe('III');
        expect(ekYazisi(durak('1939'))).toBe('');
        expect(ekYazisi(durak('1940'))).toBe('');
        expect(ekYazisi(durak('bugun'))).toBe('');
        expect(ekYazisi(undefined)).toBe('');
    });

    it('splits a name into its year and its numeral', () => {
        expect(adParcalari(durak('1939-3'))).toEqual(['1939', 'III']);
        expect(adParcalari(durak('1939'))).toEqual(['1939', '']);
        expect(adParcalari(durak('bugun'))).toEqual(['Bugün', '']);
        expect(adParcalari({ label: '~1930 II', sira: 2 })).toEqual(['~1930', 'II']);
        // A label that does not end in the stop's numeral is left whole.
        expect(adParcalari({ label: '1930', sira: 2 })).toEqual(['1930', '']);
        expect(adParcalari({ label: 'Tarihsiz' })).toEqual(['Tarihsiz', '']);
    });

    it('reads a counted map out as "1939, 3. harita"', () => {
        expect(sesliAd(durak('1939-3'))).toBe('1939, 3. harita');
        expect(sesliAd(durak('1924-2'))).toBe('1924, 2. harita');
        expect(sesliAd(durak('1939'))).toBe('1939');
        expect(sesliAd(durak('bugun'))).toBe('Bugün');
        expect(sesliAd({ label: '~1930 II', sira: 2 })).toBe('yaklaşık 1930, 2. harita');
        expect(sesliAd({ label: '~1930' })).toBe('yaklaşık 1930');
    });

    it('every counted stop of the site is a year and a numeral, and no name carries a hyphen', () => {
        const sayili = DURAKLAR.filter(stop => stop.sira > 1);
        expect(sayili.length).toBeGreaterThan(0);
        sayili.forEach(stop => {
            expect(stop.label, stop.key).toMatch(/^~?\d{4} (II|III|IV|V|VI|VII|VIII|IX|X)$/);
            expect(stop.key, stop.label).toMatch(/^\d{4}-\d+$/);
            expect(adParcalari(stop)).toEqual([stop.label.split(' ')[0], romen(stop.sira)]);
        });
        DURAKLAR.forEach(stop => expect(stop.label, stop.key).not.toMatch(/\d-\d/));
    });
});

describe('the hand of the numeral', () => {
    const css = readFileSync(new URL('./pafta.css', import.meta.url), 'utf8');
    const degisken = ad => new RegExp(`--romen-${ad}:\\s*([^;]+);`).exec(css)?.[1].trim();

    it('is set by the same numbers in the style sheet and in the ruler\'s measure', () => {
        expect(degisken('oran')).toBe(String(ROMEN.oran));
        expect(degisken('aralik')).toBe(`${ROMEN.aralik}em`);
        expect(degisken('ara')).toBe(`${ROMEN.ara}em`);
        expect(degisken('agirlik')).toBe(String(ROMEN.agirlik));
        expect(degisken('koyu')).toBe(String(ROMEN.koyu));
        // Each is defined once.
        Object.keys(ROMEN).forEach(ad => expect(css.match(new RegExp(`--romen-${ad}:`, 'g')), ad).toHaveLength(1));
    });

    it('is a small capital of the year: smaller, heavier, a little open, a thin space after it', () => {
        const kural = /\.romen\s*\{([^}]*)\}/.exec(css)[1];
        expect(kural).toMatch(/font-size:\s*calc\(1em \* var\(--romen-oran\)\)/);
        expect(kural).toMatch(/font-weight:\s*var\(--romen-agirlik\)/);
        expect(kural).toMatch(/letter-spacing:\s*var\(--romen-aralik\)/);
        // The space after its last letter is taken back, so it ends where its strokes end.
        expect(kural).toMatch(/margin:\s*0 calc\(-1 \* var\(--romen-aralik\)\) 0 var\(--romen-ara\)/);
        expect(ROMEN.oran).toBeGreaterThan(0.6);
        expect(ROMEN.oran).toBeLessThan(0.85);
        expect(ROMEN.koyu).toBeGreaterThan(ROMEN.agirlik);
        // The ruler's numerals read the same variables.
        expect(/\.cetvel__etiket--ek\s*\{([^}]*)\}/.exec(css)[1]).toMatch(/letter-spacing:\s*var\(--romen-aralik\)/);
    });
});

describe('DurakAdi', () => {
    const yaz = (stop, props) => renderToStaticMarkup(<DurakAdi stop={stop} {...props} />);

    it('prints the year and its numeral in two hands, with no space or hyphen in the text', () => {
        expect(yaz(durak('1939-3'))).toBe('<span class="durak-adi">1939<span class="romen">III</span></span>');
        expect(yaz(durak('1928-5'), { koyu: true })).toBe('<span class="durak-adi">1928<span class="romen romen--koyu">V</span></span>');
    });

    it('prints a stop without a numeral as its plain name', () => {
        expect(yaz(durak('1939'))).toBe('1939');
        expect(yaz(durak('bugun'))).toBe('Bugün');
        expect(yaz({ label: '~1930' })).toBe('~1930');
    });
});

describe('where the numeral is printed', () => {
    it('the strip of years writes 1939 III and reads it out as "1939, 3. harita"', () => {
        const html = renderToStaticMarkup(<YilSeridi stops={DURAKLAR} index={sirasi('1939-3')} onSec={vi.fn()} />);
        expect(html).toContain('aria-current="true" aria-label="1939, 3. harita"><span class="serit__etiket"><span class="durak-adi">1939<span class="romen">III</span></span></span>');
        expect(html).toContain('aria-label="1924, 2. harita"><span class="serit__etiket"><span class="durak-adi">1924<span class="romen">II</span></span></span>');
        // The first map of a year, and a year with one map, stay plain and need no other name.
        expect(html).toMatch(/<button type="button" class="serit__yil" tabindex="-1"><span class="serit__etiket">1939<\/span>/);
        expect(html).toMatch(/<button type="button" class="serit__yil" tabindex="-1"><span class="serit__etiket">1940<\/span>/);
        expect(html).not.toMatch(/\d{4}-\d/);
        expect(html.match(/class="romen"/g)).toHaveLength(DURAKLAR.filter(stop => stop.sira > 1).length);
    });

    it('the strip gives the chosen year its numeral\'s room, and no other year any', () => {
        const css = readFileSync(new URL('./pafta.css', import.meta.url), 'utf8');
        const html = renderToStaticMarkup(<YilSeridi stops={DURAKLAR} index={sirasi('1939-3')} onSec={vi.fn()} />);
        const sayili = DURAKLAR.filter(stop => stop.sira > 1).length;
        expect(html.match(/<li class="secili sayili">/g)).toHaveLength(1);
        expect(html.match(/<li class="sayili">/g)).toHaveLength(sayili - 1);
        expect(html.match(/<li>/g)).toHaveLength(DURAKLAR.length - sayili);
        // A plain year that is chosen keeps the box it had.
        const duz = renderToStaticMarkup(<YilSeridi stops={DURAKLAR} index={sirasi('1939')} onSec={vi.fn()} />);
        expect(duz.match(/<li class="secili">/g)).toHaveLength(1);
        expect(duz).not.toContain('secili sayili');
        // The room is one number, and only the chosen box of a counted year takes it.
        expect(css.match(/--serit-ek:/g)).toHaveLength(1);
        expect(css.match(/var\(--serit-ek\)/g)).toHaveLength(1);
        expect(css).toMatch(/\.serit__liste > li\.secili\.sayili\s*\{\s*width:\s*calc\(var\(--serit-secili\) \+ var\(--serit-ek\)\);\s*\}/);
    });

    it('the results of a point head a counted map the same way', () => {
        const idler = ['1939-3', '1939'].map(key => durak(key).layers[0].id);
        const gruplar = noktaGruplari(idler, DURAKLAR);
        expect(gruplar.map(grup => grup.stop.key)).toEqual(['1939', '1939-3']);
        const html = renderToStaticMarkup(
            <NoktaSonuclari acik gruplar={gruplar} secili={[]} onSec={() => {}} onKapat={() => {}} onKaldir={() => {}} />
        );
        const at = sirasi('1939-3');
        expect(html).toContain(`<h3 class="nokta__yil" id="nokta-yil-${at}" aria-label="1939, 3. harita"><span class="durak-adi">1939<span class="romen romen--koyu">III</span></span></h3>`);
        expect(html).toContain(`<h3 class="nokta__yil" id="nokta-yil-${sirasi('1939')}">1939</h3>`);
    });
});
