import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Secici, { satirTusu } from './Secici';
import { ILK_DURUM } from './durum';
import { STOPS, stopIndexByKey } from './katalog';
import { seciciBilgisi } from './gorunum';

const yil = key => STOPS[stopIndexByKey(key)];
const durum = (key, ids, extra = {}) => ({ ...ILK_DURUM, index: stopIndexByKey(key), sheets: ids, ...extra });

const render = (bilgi, props = {}) => renderToStaticMarkup(
    <Secici
        acik
        bilgi={bilgi}
        onSatir={vi.fn()}
        onGoster={vi.fn()}
        onTumu={vi.fn()}
        onKiyas={vi.fn()}
        onBugun={vi.fn()}
        onKapat={vi.fn()}
        {...props}
    />
);

describe('Secici', () => {
    const [turkce, osmanlica] = yil('1924').layers;

    it('is a hidden non-modal dialog while closed or without anything to pick', () => {
        expect(render(null)).toMatch(/<section class="secici" id="secici" role="dialog" aria-labelledby="secici-baslik" aria-describedby="secici-sayi" hidden=""><\/section>/);
        expect(render(seciciBilgisi(durum('1924', [turkce.id])), { acik: false })).toContain('hidden=""');
    });

    it('lists the two 1924 maps, the selected one ticked, the other with "Karşılaştır"', () => {
        const html = render(seciciBilgisi(durum('1924', [turkce.id])));
        expect(html).toContain('<h2 class="secici__baslik" id="secici-baslik">1924</h2>');
        expect(html).toContain('2 görüntüden <strong>1’i</strong> açık');
        expect(html).toContain(`<li class="gsatir gsatir--acik" data-id="${turkce.id}"><button type="button" class="gsatir__ana" aria-pressed="true">`);
        expect(html).toContain(`<li class="gsatir" data-id="${osmanlica.id}"><button type="button" class="gsatir__ana" aria-pressed="false">`);
        expect(html).toContain('<span class="gsatir__ad">Ankara Şehir Haritası</span>');
        expect(html).toContain('<span class="gsatir__ad">Osmanlıca aslı</span>');
        expect(html).toContain('aria-label="Osmanlıca aslı: karşılaştır">Karşılaştır</button>');
        expect(html.match(/gsatir__kiyas/g)).toHaveLength(1);
        expect(html.match(/gsatir__tik/g)).toHaveLength(1);
        expect(html).toContain('aria-label="Görüntü seçiciyi kapat"');
        expect(html).not.toContain('secici__tumu');
        expect(html).not.toContain('Bugün’e dön');
    });

    it('offers "Tümünü göster" first for 1939 and "Göster" for an image out of sight', () => {
        const ids = yil('1939').layers.map(layer => layer.id);
        const bilgi = seciciBilgisi(durum('1939', ids.slice(0, 4)), { disarida: layer => layer.id === ids[4] });
        const html = render(bilgi);
        expect(html).toContain('<li class="gsatir secici__tumu"><button type="button" class="gsatir__ana" aria-pressed="false">');
        expect(html).toContain('Tümünü göster');
        expect(html).toContain('5 görüntüden <strong>4’ü</strong> açık');
        expect(html).toContain(`class="gsatir gsatir--disarida" data-id="${ids[4]}"`);
        expect(html).toContain('>Göster</button>');
        expect(html.indexOf('secici__tumu')).toBeLessThan(html.indexOf(`data-id="${ids[0]}"`));
        expect(render(seciciBilgisi(durum('1939', ids)))).toContain('Tümü açık');
    });

    it('lists the five Jansen plans of 1928', () => {
        const stop = yil('1928');
        const html = render(seciciBilgisi(durum('1928', [stop.layers[0].id])));
        expect(html.match(/class="gsatir__ana"/g)).toHaveLength(stop.count);
    });

    it('marks the image on the other side and offers "Bugün’e dön" on the right', () => {
        const state = durum('1924', [turkce.id], {
            compare: true, sag: { index: stopIndexByKey('1924'), sheets: [osmanlica.id] }, taraf: 'sag'
        });
        const html = render(seciciBilgisi(state));
        expect(html).toContain('1924 · Sağ taraf');
        expect(html).toContain('aria-disabled="true"');
        expect(html).toContain('>Solda açık</button>');
        expect(html).toContain('<button type="button" class="secici__bugun" aria-label="Sağ tarafı bugüne döndür">Bugün’e dön</button>');
    });

    it('takes its phone, sideways and card forms', () => {
        const bilgi = seciciBilgisi(durum('1924', [turkce.id]));
        expect(render(bilgi, { telefon: true, sol: 40 })).toMatch(/^<section class="secici secici--telefon" id="secici"[^>]*>/);
        expect(render(bilgi, { telefon: true, sol: 40 })).not.toContain('style=');
        expect(render(bilgi, { yatay: true, sol: 40.4 })).toMatch(/^<section class="secici secici--yatay" [^>]*style="left:40px"/);
    });

    it('walks the rows with the arrow keys, Home and End', () => {
        expect(satirTusu('ArrowDown', 0, 3)).toBe(1);
        expect(satirTusu('ArrowDown', 2, 3)).toBe(2);
        expect(satirTusu('ArrowUp', 0, 3)).toBe(0);
        expect(satirTusu('ArrowUp', 2, 3)).toBe(1);
        expect(satirTusu('Home', 2, 3)).toBe(0);
        expect(satirTusu('End', 0, 3)).toBe(2);
        expect(satirTusu('Tab', 0, 3)).toBe(null);
        expect(satirTusu('ArrowDown', 0, 0)).toBe(null);
    });
});
