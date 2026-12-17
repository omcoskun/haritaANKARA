import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Secici, { satirTusu, seciciOrtusu, kartKesimi } from './Secici';
import { ILK_DURUM } from './durum';
import { STOPS, stopIndexByKey } from './katalog';
import { seciciBilgisi } from './gorunum';

const yil = key => STOPS[stopIndexByKey(key)];
const durum = (key, ids, extra = {}) => ({ ...ILK_DURUM, index: stopIndexByKey(key), sheets: ids, ...extra });

const tumProps = (props = {}) => ({
    acik: true,
    onSatir: vi.fn(),
    onGoster: vi.fn(),
    onTumu: vi.fn(),
    onKiyas: vi.fn(),
    onBugun: vi.fn(),
    onKapat: vi.fn(),
    ...props
});

const render = (bilgi, props = {}) => renderToStaticMarkup(<Secici {...tumProps({ bilgi, ...props })} />);

// The class without a DOM: its handlers called by hand.
const kur = (bilgi, props = {}) => new Secici({ ...Secici.defaultProps, ...tumProps({ bilgi, ...props }) });

describe('Secici', () => {
    // r6: 1924's Ottoman original went to 1925. r11: the 1/15000 map ("1960'lar") went to 1950,
    // so 1960 is a single map and 1950 the year of two images that take turns: a plan and a map.
    const [ilk, ikinci] = yil('1950').layers;
    const hava = yil('1939').layers.map(layer => layer.id);

    it('is a hidden non-modal dialog while closed or without anything to pick', () => {
        expect(render(null)).toMatch(/<section class="secici" id="secici" role="dialog" aria-labelledby="secici-baslik" aria-describedby="secici-sayi" hidden=""><\/section>/);
        expect(render(seciciBilgisi(durum('1950', [ilk.id])), { acik: false })).toContain('hidden=""');
    });

    describe('1939: the strip of pictures (t2)', () => {
        it('shows the five photographs north to south, names under them, no boxes and no counts', () => {
            const html = render(seciciBilgisi(durum('1939', hava)));
            expect(html).toContain('class="secici secici--serit"');
            expect(html).toContain('<h2 class="secici__baslik" id="secici-baslik">Hava fotoğrafları</h2>');
            const adlar = [...html.matchAll(/<span class="sresim__ad" aria-hidden="true">([^<]+)<\/span>/g)].map(m => m[1]);
            expect(adlar).toEqual(['Ulus', 'Kale', 'Gar', 'Yenişehir', 'Kızılay']);
            expect(html.match(/class="sresim__dugme"/g)).toHaveLength(5);
            expect(html).not.toMatch(/checkbox|aria-checked|gsatir|Konumlar|Kapalı/);
            expect(html).not.toContain('Tümünü aç');
            // the count is only for a screen reader
            expect(html).toMatch(/<p class="secici__sayi" id="secici-sayi">[^<]+<\/p>/);
            expect(html).not.toContain('Bugün’e dön');
        });

        it('fades a closed photograph and offers "Tümünü aç" only while one is closed', () => {
            const html = render(seciciBilgisi(durum('1939', hava.slice(0, 4))));
            expect(html).toContain('<button type="button" class="secici__tumu" id="secici-tumu">Tümünü aç</button>');
            expect(html.match(/sresim--kapali/g)).toHaveLength(1);
            expect(html).toContain(`<li class="sresim sresim--kapali" data-id="${hava[4]}">`);
            expect(html).toMatch(/aria-label="[^"]+, kapalı, açmak için dokunun"/);
            // the header: title, "Tümünü aç", the cross
            expect(html.indexOf('secici__baslik')).toBeLessThan(html.indexOf('secici__tumu'));
            expect(html.indexOf('secici__tumu')).toBeLessThan(html.indexOf('secici__kapat'));
        });

        it('says "Ekranda" under the open photographs that show, never under a closed one', () => {
            const ekranda = [hava[0], hava[4]];
            const html = render(seciciBilgisi(durum('1939', hava.slice(0, 4), { ekranda })));
            expect(html.match(/>Ekranda</g)).toHaveLength(1);
            expect(html).toContain(`<li class="sresim sresim--ekranda" data-id="${hava[0]}">`);
            expect(html).toContain(`<li class="sresim sresim--kapali" data-id="${hava[4]}">`);
            expect(html).toMatch(/aria-label="[^"]+, ekranda"/);
        });

        it('a picture takes the map to its sheet; without onResim it falls back to onGoster', () => {
            const bilgi = seciciBilgisi(durum('1939', hava));
            const ile = kur(bilgi, { onResim: vi.fn() });
            ile.resmeGit(hava[2]);
            expect(ile.props.onResim).toHaveBeenCalledWith(hava[2]);
            expect(ile.props.onGoster).not.toHaveBeenCalled();
            const olmadan = kur(bilgi);
            olmadan.resmeGit(hava[2]);
            expect(olmadan.props.onGoster).toHaveBeenCalledWith(hava[2]);
        });

        it('outlines a sheet on the map while a mouse or the focus is on its picture, not a finger', () => {
            const s = kur(seciciBilgisi(durum('1939', hava)), { onVurgu: vi.fn() });
            const olaylar = s.uzerinde(hava[1]);
            olaylar.onPointerEnter({ pointerType: 'touch' });
            expect(s.props.onVurgu).not.toHaveBeenCalled();
            olaylar.onPointerEnter({ pointerType: 'mouse' });
            expect(s.props.onVurgu).toHaveBeenLastCalledWith(hava[1]);
            olaylar.onPointerEnter({ pointerType: 'mouse' });
            expect(s.props.onVurgu).toHaveBeenCalledTimes(1);
            olaylar.onPointerLeave();
            expect(s.props.onVurgu).toHaveBeenLastCalledWith(null);
            olaylar.onFocus();
            expect(s.props.onVurgu).toHaveBeenLastCalledWith(hava[1]);
            olaylar.onBlur();
            expect(s.props.onVurgu).toHaveBeenLastCalledWith(null);
        });
    });

    describe('1950, 1937 and 1928: cards (t3)', () => {
        it('shows the plan and the map of 1950 as cards, the chosen one pressed, and offers the comparison', () => {
            const html = render(seciciBilgisi(durum('1950', [ilk.id])));
            expect(html).toContain('class="secici secici--kart"');
            expect(html).toContain('<h2 class="secici__baslik" id="secici-baslik">1950 <span class="secici__nokta">·</span> Harita ve plan</h2>');
            expect(html).toContain(`<li class="skart-kap skart-kap--secili" data-id="${ilk.id}"><button type="button" class="skart skart--secili" aria-pressed="true">`);
            expect(html).toContain(`<li class="skart-kap" data-id="${ikinci.id}"><button type="button" class="skart" aria-pressed="false">`);
            expect(html).toContain('<span class="skart__yazi">Plan</span>');
            expect(html).toContain('<span class="skart__yazi">Ankara haritası</span>');
            // two kinds: "görüntü"; two of a kind (1937, two plans) are named by their kind
            expect(html).toMatch(/<button type="button" class="secici__kiyas">.*İki görüntüyü karşılaştır<\/button>/);
            expect(html).not.toContain('secici__tumu');
            const [plan] = yil('1937').layers;
            const ikiPlan = render(seciciBilgisi(durum('1937', [plan.id])));
            expect(ikiPlan).toContain('class="secici secici--kart"');
            expect(ikiPlan).toMatch(/<button type="button" class="secici__kiyas">.*İki planı karşılaştır<\/button>/);
        });

        it('a card shows its image alone; one out of sight is also brought into view', () => {
            const bilgi = seciciBilgisi(durum('1950', [ilk.id]));
            const s = kur(bilgi, { onResim: vi.fn() });
            s.kartSec({ id: ikinci.id, disarida: false });
            expect(s.props.onSatir).toHaveBeenCalledWith(ikinci.id);
            expect(s.props.onResim).not.toHaveBeenCalled();
            s.kartSec({ id: ikinci.id, disarida: true });
            expect(s.props.onResim).toHaveBeenCalledWith(ikinci.id);
        });

        it('lists the five Jansen plans of 1928 as cards, no comparison button', () => {
            const stop = yil('1928');
            const html = render(seciciBilgisi(durum('1928', [stop.layers[0].id])));
            expect(html.match(/class="skart(?: skart--secili)?"/g)).toHaveLength(stop.count);
            expect(html).not.toContain('secici__kiyas');
        });

        it('says no side in the title and offers no comparison when the other is already across', () => {
            const state = durum('1950', [ilk.id], {
                compare: true, sag: { index: stopIndexByKey('1950'), sheets: [ikinci.id] }, taraf: 'sag'
            });
            const html = render(seciciBilgisi(state));
            expect(html).not.toMatch(/Sağ taraf|Sol taraf|>Sol</);
            expect(html).not.toContain('secici__kiyas');
        });
    });

    it('takes its phone, sideways and card forms; the band places it, no inline style', () => {
        const bilgi = seciciBilgisi(durum('1950', [ilk.id]));
        expect(render(bilgi, { telefon: true, sol: 40 })).toMatch(/^<section class="secici secici--telefon secici--kart" id="secici"[^>]*>/);
        expect(render(bilgi, { yatay: true, sol: 40.4 })).toMatch(/^<section class="secici secici--yatay secici--kart" id="secici"[^>]*>/);
        const kok = html => html.match(/^<section[^>]*>/)[0];
        expect(kok(render(bilgi, { telefon: true }))).not.toContain('style=');
        expect(kok(render(bilgi, { sol: 40 }))).not.toContain('style=');
        expect(render(bilgi).replace(/<[^>]+>/g, ' ')).not.toMatch(/Orijinal|\bkm\b|kaynak/i);
    });

    it('tells the controller what of the map it covers, once per change, zeros when closed', () => {
        expect(seciciOrtusu({ bottom: 800, height: 760 }, { top: 560, height: 240 })).toEqual({ top: 0, right: 0, bottom: 240, left: 0 });
        expect(seciciOrtusu({ bottom: 800, height: 100 }, { top: 0, height: 240 })).toEqual({ top: 0, right: 0, bottom: 100, left: 0 });
        expect(seciciOrtusu({ bottom: 800, height: 760 }, { top: 820, height: 240 })).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
        expect(seciciOrtusu(null, { top: 0, height: 10 })).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
        expect(seciciOrtusu({ bottom: 800, height: 760 }, { top: 0, height: 0 })).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });

        const harita = { getBoundingClientRect: () => ({ bottom: 800, height: 760 }) };
        const belge = { getElementById: id => (id === 'harita' ? harita : null) };
        const s = kur(seciciBilgisi(durum('1939', hava)), { onOrtu: vi.fn() });
        s.kok = { current: { ownerDocument: belge, getBoundingClientRect: () => ({ top: 600, height: 200 }) } };
        s.olc();
        s.olc();
        expect(s.props.onOrtu).toHaveBeenCalledTimes(1);
        expect(s.props.onOrtu).toHaveBeenLastCalledWith({ top: 0, right: 0, bottom: 200, left: 0 });
        s.props = { ...s.props, acik: false };
        s.olc();
        expect(s.props.onOrtu).toHaveBeenLastCalledWith({ top: 0, right: 0, bottom: 0, left: 0 });
    });

    it('works without the new props (r5 defaults)', () => {
        expect(Secici.defaultProps).toEqual({ onResim: null, onVurgu: null, onOrtu: null, onGoster: null });
        const s = kur(seciciBilgisi(durum('1939', hava)));
        expect(() => {
            s.vurgula(hava[0]);
            s.bildir({ top: 0, right: 0, bottom: 10, left: 0 });
        }).not.toThrow();
    });

    it('cuts the 1950 cards from the same place; sheets sharing no place keep the whole picture', () => {
        const kesim = kartKesimi(yil('1950').layers);
        expect(Object.keys(kesim)).toEqual([ilk.id, ikinci.id]);
        yil('1950').layers.forEach(layer => {
            const { '--odak-x': x, '--odak-y': y, '--yakin': yakin } = kesim[layer.id];
            expect(x).toBeGreaterThan(0);
            expect(x).toBeLessThan(1);
            expect(y).toBeGreaterThan(0);
            expect(y).toBeLessThan(1);
            expect(yakin).toBeGreaterThanOrEqual(1);
            expect(yakin).toBeLessThanOrEqual(4);
            // The same place: the focus point is the same lng/lat on both sheets.
            const [w, s2, e, n] = layer.bounds;
            const lng = w + x * (e - w);
            const lat = n - y * (n - s2);
            const [w0, s0, e0, n0] = ilk.bounds;
            const k = kesim[ilk.id];
            expect(lng).toBeCloseTo(w0 + k['--odak-x'] * (e0 - w0), 3);
            expect(lat).toBeCloseTo(n0 - k['--odak-y'] * (n0 - s0), 3);
        });
        const html = render(seciciBilgisi(durum('1950', [ilk.id])));
        expect(html.match(/skart__resim--kesik" style="--odak-x:[\d.]+;--odak-y:[\d.]+;--yakin:[\d.]+"/g)).toHaveLength(2);
        expect(kartKesimi([ilk])).toBe(null);
        expect(kartKesimi([ilk, { id: 'x' }])).toBe(null);
        expect(kartKesimi([
            { id: 'a', bounds: [0, 0, 1, 1] },
            { id: 'b', bounds: [2, 2, 3, 3] }
        ])).toBe(null);
    });

    it('walks the pictures and cards with the arrow keys, Home and End', () => {
        expect(satirTusu('ArrowDown', 0, 3)).toBe(1);
        expect(satirTusu('ArrowRight', 0, 3)).toBe(1);
        expect(satirTusu('ArrowDown', 2, 3)).toBe(2);
        expect(satirTusu('ArrowUp', 0, 3)).toBe(0);
        expect(satirTusu('ArrowLeft', 2, 3)).toBe(1);
        expect(satirTusu('Home', 2, 3)).toBe(0);
        expect(satirTusu('End', 0, 3)).toBe(2);
        expect(satirTusu('Tab', 0, 3)).toBe(null);
        expect(satirTusu('ArrowDown', 0, 0)).toBe(null);
    });
});
