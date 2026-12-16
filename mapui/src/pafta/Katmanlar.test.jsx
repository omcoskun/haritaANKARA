import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Katmanlar, { KatmanSatiri, kucukResimAdresi, satiriOrtala, suruklemeSonu, KAPAT_ESIGI, BUYUT_ESIGI } from './Katmanlar';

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
        expect(html).toContain('Birden fazla görüntü açabilirsiniz.');
    });

    it('opens only the first group while nothing is ticked', () => {
        const html = render();
        expect(grupIcerigi(html, 'map')).not.toContain('hidden');
        expect(grupIcerigi(html, 'plan')).toContain('hidden=""');
        expect(html).not.toContain('id="hepsini-kapat"');
        expect(html).toContain('<span class="tumu__sayi gizli-baslik" id="tumu-sayi" aria-live="polite"></span>');
    });

    it('opens the groups with ticked rows and counts them', () => {
        const gruplar = [
            { ...GRUPLAR[0], satirlar: [satir('harita-1924'), satir('harita-1940', { yil: '1940' })] },
            { ...GRUPLAR[1], satirlar: [satir('plan-1928', { secili: true })] }
        ];
        const html = render(gruplar);
        expect(grupIcerigi(html, 'map')).toContain('hidden=""');
        expect(grupIcerigi(html, 'plan')).not.toContain('hidden');
        // r5: no brick-red badge; the count is said, not shown
        expect(html).not.toContain('kgrup__secili');
        expect(html).toContain('<span class="gizli-baslik">, 1 açık</span>');
        expect(html).toContain('<span class="tumu__sayi gizli-baslik" id="tumu-sayi" aria-live="polite">1 açık</span>');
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
        expect(html).toContain('aria-valuetext="Yüzde 55"');
        expect(html).toContain('%55</span>');
        expect(html).toContain('aria-label="1924 Harita: görüntüye git"');
    });

    it('leaves the year out of undated rows', () => {
        const html = renderRow({ yil: null, ad: 'Resimli Ankara (tarihsiz)', secili: true });
        expect(html).not.toContain('ksatir__yil');
        expect(html).toContain('aria-label="Resimli Ankara (tarihsiz): görüntüye git"');
    });
});

describe('Katmanlar: one strength per image, the side and the active row', () => {
    const bul = (el, sinif) => {
        if (!el || typeof el !== 'object') return null;
        if (el.props && typeof el.props.className === 'string' && el.props.className.split(' ').includes(sinif)) return el;
        const kids = el.props ? React.Children.toArray(el.props.children) : [];
        for (const kid of kids) {
            const found = bul(kid, sinif);
            if (found) return found;
        }
        return null;
    };

    it('the slider sets the strength of its own image', () => {
        const onOpak = vi.fn();
        const row = KatmanSatiri({ ...satir('ankara-1924-orijinal', { secili: true, opak: 35 }), onDegistir: vi.fn(), onOpak, onGit: vi.fn() });
        bul(row, 'ksatir__opak').props.onChange({ target: { value: '40' } });
        expect(onOpak).toHaveBeenCalledWith('ankara-1924-orijinal', 40);
    });

    it('marks the topmost open image and a sheet open on the other side', () => {
        const html = renderToStaticMarkup(
            <KatmanSatiri {...satir('a', { secili: true, etkin: true })} onDegistir={vi.fn()} onOpak={vi.fn()} onGit={vi.fn()} />
        );
        expect(html).toContain('<li class="ksatir ksatir--acik ksatir--etkin" data-id="a">');
        const diger = renderToStaticMarkup(
            <KatmanSatiri {...satir('b', { digerTaraf: 'Sağda açık' })} onDegistir={vi.fn()} onOpak={vi.fn()} onGit={vi.fn()} />
        );
        expect(diger).toContain('<span class="ksatir__diger-taraf">Sağda açık</span>');
    });

    it('names the side being edited and the limit of years', () => {
        const html = renderToStaticMarkup(
            <Katmanlar acik gruplar={GRUPLAR} baslik={{ taraf: 'Sağ taraf', alt: 'En fazla 3 yıl birlikte açılabilir.' }} onDegistir={vi.fn()} onOpak={vi.fn()} onGit={vi.fn()} onHepsiniKapat={vi.fn()} onKapat={vi.fn()} />
        );
        expect(html).toContain('Katmanlar<span class="kpanel__taraf"> · Sağ taraf</span></h2>');
        expect(html).toContain('En fazla 3 yıl birlikte açılabilir.');
        expect(html).toContain('aria-label="Katmanları kapat"');
    });

    it('scrolls the list, and only the list, so the active row sits in its middle', () => {
        const liste = { scrollTop: 100, clientHeight: 400, getBoundingClientRect: () => ({ top: 50 }) };
        const row = { offsetHeight: 120, getBoundingClientRect: () => ({ top: 650 }) };
        satiriOrtala(liste, row);
        // The row starts 700 px down the list; its middle (760) goes to the middle (200).
        expect(liste.scrollTop).toBe(560);
        satiriOrtala(liste, null);
        expect(liste.scrollTop).toBe(560);
    });
});

describe('Katmanlar: the new parts', () => {
    it('gives every row a small picture of its sheet and every group its sign and count', () => {
        const html = renderToStaticMarkup(
            <Katmanlar acik gruplar={GRUPLAR} onDegistir={vi.fn()} onOpak={vi.fn()} onGit={vi.fn()} onHepsiniKapat={vi.fn()} onKapat={vi.fn()} />
        );
        // The picture is asked for only once the row is seen (Onizleme.jsx); 'harita-1924' is not in
        // the catalog, so its box is the hatched paper of a missing picture.
        expect(html).toContain('<span class="onizleme onizleme--yok ksatir__resim" aria-hidden="true"></span>');
        expect(html).not.toContain('<img');
        expect(html).toContain('<span class="kgrup__ad">Haritalar</span><span class="kgrup__sayi">2 görüntü</span>');
        expect(html).toContain('<use href="#i-harita"></use>');
        expect(html).toContain('<use href="#i-plan"></use>');
        expect(html).toContain('class="kpanel__tutamac" aria-label="Listeyi büyüt" aria-expanded="false"');
    });

    it('builds the picture address from the base of the site', () => {
        expect(kucukResimAdresi('ibrahimsaricicek-1924')).toMatch(/\/thumbs\/ibrahimsaricicek-1924\.webp$/);
    });
});

describe('suruklemeSonu', () => {
    it('closes past the line or when flung down, and otherwise stays', () => {
        expect(suruklemeSonu(KAPAT_ESIGI + 1, 0, false)).toBe('kapat');
        expect(suruklemeSonu(30, 1.2, false)).toBe('kapat');
        expect(suruklemeSonu(60, 0.1, false)).toBe('kal');
        expect(suruklemeSonu(5, 2, false)).toBe('kal');
    });

    it('grows when pulled up and shrinks back before it closes', () => {
        expect(suruklemeSonu(-(BUYUT_ESIGI + 1), 0, false)).toBe('buyut');
        expect(suruklemeSonu(-20, -1, false)).toBe('buyut');
        expect(suruklemeSonu(-80, 0, true)).toBe('kal');
        expect(suruklemeSonu(BUYUT_ESIGI + 1, 0, true)).toBe('kucult');
        expect(suruklemeSonu(KAPAT_ESIGI + 10, 0.2, true)).toBe('kucult');
        expect(suruklemeSonu(KAPAT_ESIGI * 3, 0.2, true)).toBe('kapat');
        expect(suruklemeSonu(150, 2, true)).toBe('kapat');
    });
});
