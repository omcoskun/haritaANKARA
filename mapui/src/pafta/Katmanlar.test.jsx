import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Katmanlar, { KatmanSatiri } from './Katmanlar';

const satir = (id, extra = {}) => ({ id, yil: '1924', ad: id, secili: false, opak: 100, index: 1, ...extra });

const GRUPLAR = [
    { id: 'map', ad: 'Haritalar', satirlar: [satir('harita-1924'), satir('harita-1940', { yil: '1940', index: 11 })] },
    { id: 'plan', ad: 'Planlar', not: 'İmar planları önerilen düzenlemeyi gösterir.', satirlar: [satir('plan-1928', { yil: '1928', index: 2 })] }
];

const render = (gruplar = GRUPLAR, acik = true) => renderToStaticMarkup(
    <Katmanlar
        acik={acik}
        gruplar={gruplar}
        onDegistir={vi.fn()}
        onOpak={vi.fn()}
        onGit={vi.fn()}
        onHepsiniKapat={vi.fn()}
        onKapat={vi.fn()}
    />
);

const grupIcerigi = (html, id) => html.match(new RegExp(`<div class="kgrup__icerik" id="kgrup-${id}"[^>]*>`))[0];

describe('Katmanlar', () => {
    it('is hidden while closed and keeps the drawer ids', () => {
        expect(render(GRUPLAR, false)).toMatch(/<aside class="tumu kpanel" id="tumu" hidden=""/);
        const html = render();
        expect(html).toMatch(/<aside class="tumu kpanel" id="tumu" aria-labelledby="tumu-baslik">/);
        expect(html).toContain('<h2 class="tumu__baslik" id="tumu-baslik">Katmanlar</h2>');
        expect(html).toContain('id="tumu-liste"');
        expect(html).toContain('Açmak istediğiniz görüntüyü işaretleyin');
    });

    it('opens only the first group while nothing is ticked', () => {
        const html = render();
        expect(grupIcerigi(html, 'map')).not.toContain('hidden');
        expect(grupIcerigi(html, 'plan')).toContain('hidden=""');
        expect(html).not.toContain('id="hepsini-kapat"');
        expect(html).toContain('<span class="tumu__sayi" id="tumu-sayi" aria-live="polite"></span>');
    });

    it('opens the groups with ticked rows and counts them', () => {
        const gruplar = [
            { ...GRUPLAR[0], satirlar: [satir('harita-1924'), satir('harita-1940', { yil: '1940' })] },
            { ...GRUPLAR[1], satirlar: [satir('plan-1928', { secili: true })] }
        ];
        const html = render(gruplar);
        expect(grupIcerigi(html, 'map')).toContain('hidden=""');
        expect(grupIcerigi(html, 'plan')).not.toContain('hidden');
        expect(html).toContain('<span class="kgrup__secili">1 açık</span>');
        expect(html).toContain('>1 açık</span>');
        expect(html).toContain('id="hepsini-kapat"');
        expect(html).toContain('İmar planları önerilen düzenlemeyi gösterir.');
    });
});

describe('KatmanSatiri', () => {
    const renderRow = props => renderToStaticMarkup(
        <KatmanSatiri {...satir('harita-1924', { ad: 'Harita' })} onDegistir={vi.fn()} onOpak={vi.fn()} onGit={vi.fn()} {...props} />
    );

    it('is a labelled checkbox without settings while unticked', () => {
        const html = renderRow();
        expect(html).toContain('<li class="ksatir" data-id="harita-1924">');
        expect(html).toMatch(/<input type="checkbox" class="ksatir__girdi" id="k-harita-1924"/);
        expect(html).toContain('<label class="ksatir__ana" for="k-harita-1924">');
        expect(html).toContain('<span class="ksatir__yil">1924</span><span class="ksatir__ad">Harita</span>');
        expect(html).not.toContain('ksatir__ayar');
    });

    it('shows strength and go-to when ticked', () => {
        const html = renderRow({ secili: true, opak: 55 });
        expect(html).toContain('<li class="ksatir ksatir--acik"');
        expect(html).toMatch(/<input type="checkbox"[^>]*checked=""/);
        expect(html).toMatch(/type="range"[^>]*min="10"[^>]*max="100"[^>]*step="5"[^>]*value="55"/);
        expect(html).toContain('aria-label="1924 Harita görünürlüğü"');
        expect(html).toContain('aria-valuetext="%55"');
        expect(html).toContain('%55</span>');
        expect(html).toContain('aria-label="1924 Harita: görüntüye git"');
    });

    it('leaves the year out of undated rows', () => {
        const html = renderRow({ yil: null, ad: 'Resimli Ankara (tarihsiz)', secili: true });
        expect(html).not.toContain('ksatir__yil');
        expect(html).toContain('aria-label="Resimli Ankara (tarihsiz): görüntüye git"');
    });
});
