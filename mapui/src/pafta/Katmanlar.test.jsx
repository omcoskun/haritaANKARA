import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import Katmanlar, {
    KatmanSatiri,
    kucukResimAdresi,
    satiriOrtala,
    suruklemeSonu,
    acilisSekmesi,
    sekmeHedefi,
    tarihBasi,
    KAPAT_ESIGI,
    BUYUT_ESIGI
} from './Katmanlar';

const satir = (id, extra = {}) => ({ id, yil: '1924', yilSesli: '1924', ad: '', tur: 'harita', secili: false, opak: 100, index: 1, ...extra });

const GRUPLAR = [
    { id: 'map', ad: 'Haritalar', satirlar: [satir('harita-1924'), satir('harita-1940', { yil: '1940', yilSesli: '1940', index: 11 })] },
    { id: 'plan', ad: 'Planlar', not: 'İmar planları önerilen düzenlemeyi gösterir.', satirlar: [satir('plan-1928', { yil: '1928', yilSesli: '1928', tur: 'plan', index: 2 })] },
    { id: 'aerialPhoto', ad: 'Hava fotoğrafları', satirlar: [satir('hava-1939', { yil: '1939', yilSesli: '1939', tur: 'hava fotoğrafı', index: 3 })] }
];

const render = (gruplar = GRUPLAR, extra = {}) => renderToStaticMarkup(
    <Katmanlar
        acik
        gruplar={gruplar}
        onDegistir={vi.fn()}
        onOpak={vi.fn()}
        onHepsiniKapat={vi.fn()}
        onKapat={vi.fn()}
        {...extra}
    />
);

const sekme = (html, id) => html.match(new RegExp(`<button[^>]*id="ksekme-${id}"[^>]*>.*?</button>`))[0];
const panel = (html, id) => html.match(new RegExp(`<section class="kgrup" id="kgrup-${id}"[^>]*>`))[0];
const acik = (gruplar, ...ids) => gruplar.map(grup => ({
    ...grup,
    satirlar: grup.satirlar.map(row => (ids.includes(row.id) ? { ...row, secili: true } : row))
}));

describe('Katmanlar', () => {
    it('is hidden while closed and keeps the drawer ids', () => {
        expect(render(GRUPLAR, { acik: false })).toMatch(/<aside class="tumu kpanel" id="tumu" hidden=""/);
        const html = render();
        expect(html).toMatch(/<aside class="tumu kpanel" id="tumu" aria-labelledby="tumu-baslik">/);
        expect(html).toContain('<h2 class="tumu__baslik" id="tumu-baslik">Katmanlar</h2>');
        expect(html).toContain('id="tumu-liste"');
        expect(html).toContain('<span class="tumu__sayi gizli-baslik" id="tumu-sayi" aria-live="polite"></span>');
        expect(html).toContain('aria-label="Katmanları kapat"');
        expect(html).toContain('class="kpanel__tutamac" aria-label="Listeyi büyüt" aria-expanded="false"');
        // r6: no subtitle, no group icons, no "go to the image"
        expect(html).not.toContain('kpanel__giris');
        expect(html).not.toContain('#i-harita');
        expect(html).not.toContain('görüntüye git');
    });

    it('shows the three kinds as tabs, the first one chosen while nothing is open', () => {
        const html = render();
        expect(html).toContain('<div class="ksekme" role="tablist" aria-label="Görüntü türü">');
        expect(sekme(html, 'map')).toContain('role="tab"');
        expect(sekme(html, 'map')).toContain('aria-selected="true"');
        expect(sekme(html, 'map')).toContain('aria-controls="kgrup-map"');
        expect(sekme(html, 'map')).toContain('tabindex="0"');
        expect(sekme(html, 'plan')).toContain('aria-selected="false"');
        expect(sekme(html, 'plan')).toContain('tabindex="-1"');
        expect(sekme(html, 'aerialPhoto')).toContain('<span class="ksekme__ad" data-ad="Hava fotoğrafları">Hava fotoğrafları</span>');
        expect(panel(html, 'map')).toBe('<section class="kgrup" id="kgrup-map" role="tabpanel" aria-labelledby="ksekme-map">');
        expect(panel(html, 'plan')).toContain('hidden=""');
        expect(panel(html, 'aerialPhoto')).toContain('hidden=""');
        expect(html).toContain('İmar planları önerilen düzenlemeyi gösterir.');
    });

    it('opens on the kind of the topmost open image and puts a dot on every kind with one open', () => {
        const gruplar = acik(GRUPLAR, 'harita-1940', 'hava-1939');
        gruplar[2].satirlar[0].etkin = true;
        const html = render(gruplar);
        expect(sekme(html, 'aerialPhoto')).toContain('aria-selected="true"');
        expect(panel(html, 'aerialPhoto')).not.toContain('hidden');
        expect(panel(html, 'map')).toContain('hidden=""');
        expect(sekme(html, 'map')).toContain('<span class="ksekme__nokta" aria-hidden="true"></span><span class="gizli-baslik">, açık görüntü var</span>');
        expect(sekme(html, 'plan')).not.toContain('ksekme__nokta');
        expect(html).toContain('<span class="tumu__sayi gizli-baslik" id="tumu-sayi" aria-live="polite">2 açık</span>');
    });

    it('shows the bar only while two or more images are open', () => {
        expect(render()).not.toContain('kpanel__alt');
        expect(render(acik(GRUPLAR, 'plan-1928'))).not.toContain('id="hepsini-kapat"');
        const html = render(acik(GRUPLAR, 'plan-1928', 'harita-1924'));
        expect(html).toContain('<footer class="kpanel__alt"><button type="button" class="kpanel__kapat" id="hepsini-kapat">Hepsini kapat</button></footer>');
    });

    it('names the side being edited and says the limit beside the bar', () => {
        const html = render(acik(GRUPLAR, 'plan-1928', 'harita-1924', 'harita-1940'), {
            baslik: { taraf: 'Sol taraf', alt: 'En fazla 3 yıl birlikte açılabilir.' }
        });
        expect(html).toContain('Katmanlar<span class="kpanel__taraf"><span class="kpanel__ayrim"><span class="gizli-baslik"> </span>·<span class="gizli-baslik"> </span></span>Sol taraf</span></h2>');
        expect(html).toContain('Hepsini kapat</button><p class="kpanel__sinir">En fazla 3 yıl birlikte açılabilir.</p></footer>');
    });

    it('draws a line over a row only where the date changes', () => {
        const gruplar = [{
            id: 'aerialPhoto',
            ad: 'Hava fotoğrafları',
            satirlar: [
                satir('a', { yil: '1939' }),
                satir('b', { yil: '1939' }),
                satir('c', { yil: '1944' })
            ]
        }];
        const html = render(gruplar);
        expect(html).toContain('<li class="ksatir" data-id="a">');
        expect(html).toContain('<li class="ksatir" data-id="b">');
        expect(html).toContain('<li class="ksatir ksatir--tarih-basi" data-id="c">');
    });

    it('draws no pictures in the rows by default (AYARLAR.katmanResimleri)', () => {
        const html = render();
        expect(html).not.toContain('ksatir__resim');
        expect(html).not.toContain('ksatir__ana--resimli');
        expect(html).not.toContain('<img');
    });

    it('with pictures turned on, a row gets its small picture, asked for only once seen', () => {
        const html = renderToStaticMarkup(
            <KatmanSatiri {...satir('harita-1924')} resim onDegistir={vi.fn()} onOpak={vi.fn()} />
        );
        // 'harita-1924' is not in the catalog, so its box is the plain paper of a missing picture.
        expect(html).toContain('ksatir__ana ksatir__ana--resimli');
        expect(html).toContain('<span class="onizleme onizleme--yok ksatir__resim" aria-hidden="true"></span>');
        expect(html).not.toContain('<img');
    });

    it('builds the picture address from the base of the site', () => {
        expect(kucukResimAdresi('ibrahimsaricicek-1924')).toMatch(/\/thumbs\/ibrahimsaricicek-1924\.webp$/);
    });
});

describe('acilisSekmesi', () => {
    it('is the kind of the active row, else the first kind', () => {
        expect(acilisSekmesi(GRUPLAR)).toBe('map');
        const gruplar = acik(GRUPLAR, 'plan-1928');
        gruplar[1].satirlar[0].etkin = true;
        expect(acilisSekmesi(gruplar)).toBe('plan');
        expect(acilisSekmesi([])).toBe(null);
    });
});

describe('sekmeHedefi', () => {
    it('moves with the arrows round the ends, and jumps with Home and End', () => {
        expect(sekmeHedefi('ArrowRight', 0, 3)).toBe(1);
        expect(sekmeHedefi('ArrowRight', 2, 3)).toBe(0);
        expect(sekmeHedefi('ArrowLeft', 0, 3)).toBe(2);
        expect(sekmeHedefi('ArrowLeft', 2, 3)).toBe(1);
        expect(sekmeHedefi('Home', 2, 3)).toBe(0);
        expect(sekmeHedefi('End', 0, 3)).toBe(2);
        expect(sekmeHedefi('Enter', 0, 3)).toBe(null);
        expect(sekmeHedefi('ArrowDown', 0, 3)).toBe(null);
        expect(sekmeHedefi('End', 0, 0)).toBe(null);
    });
});

describe('tarihBasi', () => {
    it('is true where the date differs from the row above', () => {
        const rows = [{ yil: '1939' }, { yil: '1939' }, { yil: '~1939' }, { yil: '1944' }, { yil: null }];
        expect(rows.map((_, i) => tarihBasi(rows, i))).toEqual([false, false, true, true, true]);
    });
});

describe('KatmanSatiri', () => {
    const renderRow = props => renderToStaticMarkup(
        <KatmanSatiri {...satir('harita-1924', { ad: 'Jansen planı' })} onDegistir={vi.fn()} onOpak={vi.fn()} {...props} />
    );

    it('is a labelled checkbox: date first, then the own name, no picture', () => {
        const html = renderRow();
        expect(html).toContain('<li class="ksatir" data-id="harita-1924">');
        expect(html).toMatch(/<input type="checkbox" class="ksatir__girdi" id="k-harita-1924"/);
        expect(html).toContain('<label class="ksatir__ana" for="k-harita-1924">');
        expect(html).toContain('<span class="ksatir__yil">1924</span><span class="ksatir__metin"><span class="ksatir__ad">Jansen planı</span></span>');
        expect(html).not.toContain('ksatir__resim');
        expect(html).not.toContain('ksatir__ayar');
    });

    it('says the kind to a screen reader when the sheet has no name of its own', () => {
        const html = renderRow({ ad: '', yil: '1960', yilSesli: '1960' });
        expect(html).toContain('<span class="ksatir__yil">1960</span><span class="ksatir__metin"><span class="gizli-baslik"> harita</span></span>');
        expect(html).not.toContain('ksatir__ad');
    });

    it('reads an approximate date aloud as "yaklaşık"', () => {
        const html = renderRow({ yil: '~1928', yilSesli: 'yaklaşık 1928', secili: true });
        expect(html).toContain('<span class="ksatir__yil" aria-hidden="true">~1928</span><span class="gizli-baslik">yaklaşık 1928</span>');
        expect(html).toContain('aria-label="yaklaşık 1928 Jansen planı görünürlüğü"');
    });

    it('shows the strength slider when ticked, with no other control', () => {
        const html = renderRow({ secili: true, opak: 55 });
        expect(html).toContain('<li class="ksatir ksatir--acik"');
        expect(html).toMatch(/<input type="checkbox"[^>]*checked=""/);
        expect(html).toContain('<span class="ksatir__ayar-ad" aria-hidden="true">Görünürlük</span>');
        expect(html).toMatch(/type="range" class="kaydir ksatir__opak" min="10" max="100" step="5" value="55"/);
        expect(html).toContain('aria-label="1924 Jansen planı görünürlüğü"');
        expect(html).toContain('aria-valuetext="Yüzde 55"');
        expect(html).toContain('<span class="ksatir__deger" aria-hidden="true">%55</span>');
        expect(html).not.toContain('<button');
        const nameless = renderRow({ secili: true, ad: '' });
        expect(nameless).toContain('aria-label="1924 harita görünürlüğü"');
    });

    it('says "tarihsiz" in the row of an undated sheet', () => {
        const html = renderRow({ yil: null, yilSesli: null, ad: 'Resimli Ankara', tarihsiz: true, secili: true });
        expect(html).not.toContain('ksatir__yil');
        expect(html).toContain('<span class="ksatir__ad">Resimli Ankara</span><span class="ksatir__tarihsiz">tarihsiz</span>');
        expect(html).toContain('aria-label="Resimli Ankara görünürlüğü"');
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
        const row = KatmanSatiri({ ...satir('ankara-1924-orijinal', { secili: true, opak: 35 }), onDegistir: vi.fn(), onOpak });
        const slider = bul(row, 'ksatir__opak');
        expect(slider.props.style).toEqual({ '--oran': 25 / 90 });
        slider.props.onChange({ target: { value: '40' } });
        expect(onOpak).toHaveBeenCalledWith('ankara-1924-orijinal', 40);
    });

    it('marks the topmost open image and a sheet open on the other side', () => {
        const html = renderToStaticMarkup(
            <KatmanSatiri {...satir('a', { secili: true, etkin: true })} onDegistir={vi.fn()} onOpak={vi.fn()} />
        );
        expect(html).toContain('<li class="ksatir ksatir--acik ksatir--etkin" data-id="a">');
        const diger = renderToStaticMarkup(
            <KatmanSatiri {...satir('b', { digerTaraf: 'Sağda açık' })} onDegistir={vi.fn()} onOpak={vi.fn()} />
        );
        expect(diger).toContain('<span class="ksatir__diger-taraf">Sağda açık</span>');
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
