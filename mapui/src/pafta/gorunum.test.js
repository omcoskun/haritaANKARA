import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { ILK_DURUM } from './durum';
import { KATALOG, STOPS, stopIndexByKey, stopIndexOf, groupNames } from './katalog';
import {
    GEOREF_NOTE,
    SEKMELER,
    TOGETHER_NOTE,
    alttaMetni,
    baslikMetni,
    bilgiBilgisi,
    cetvelMetni,
    ekleBilgisi,
    katmanListesi,
    katmanlarBilgisi,
    kunyeBilgisi,
    seciciBilgisi,
    tumuBilgisi,
    uyariBilgisi,
    yilMetni
} from './gorunum';
import { PLAN_NOTE } from '../utils/timeline';

const showing = (...layers) => ({ ...ILK_DURUM, index: stopIndexOf(layers[0]), sheets: layers.map(layer => layer.id) });
const of1939 = STOPS[stopIndexByKey('1939')].layers;
const of1939Names = ['Ulus', 'Yenişehir', 'Kızılay', 'Gar', 'Kale'];
const stopByKey = key => STOPS[stopIndexByKey(key)];
const secim = (key, opacity, layers = [stopByKey(key).layers[0]]) => ({
    index: stopIndexByKey(key),
    sheets: layers.map(layer => layer.id),
    opacity
});
const ucYil = () => ({
    ...ILK_DURUM,
    ...secim('1940', 50),
    altta: [secim('1924', 100), secim('1939', 60, of1939)]
});

describe('caption', () => {
    it('speaks of the satellite picture for today', () => {
        expect(kunyeBilgisi(ILK_DURUM)).toEqual({
            yil: 'Bugün', ad: 'Uydu görüntüsü', alt: 'Günümüz Ankara’sı', secilebilir: false
        });
        expect(yilMetni(ILK_DURUM)).toBe('');
        expect(baslikMetni(ILK_DURUM)).toBe('Harita Ankara');
    });

    it('names one sheet and its place in the year', () => {
        const view = kunyeBilgisi(showing(of1939[1]));
        expect(view).toMatchObject({ yil: '1939', secilebilir: true, sayi: `2/${of1939.length}` });
        expect(view.etiket).toBe(`1939, ${view.ad}. ${of1939.length} görüntüden 2. Başka görüntü seç`);
    });

    it('[R2] a year together: composition, names, chip "Hepsi"', () => {
        const view = kunyeBilgisi(showing(...of1939));
        expect(view).toEqual({
            yil: '1939',
            ad: '5 hava fotoğrafı',
            alt: 'Ulus · Yenişehir · Kızılay · Gar · Kale',
            secilebilir: true,
            sayi: 'Hepsi',
            etiket: '1939, 5 hava fotoğrafı birlikte gösteriliyor. Görüntü seç'
        });
        const mixed = STOPS[stopIndexByKey('1934')];
        expect(kunyeBilgisi(showing(...mixed.layers)).ad).toBe('Harita ve hava fotoğrafı');
        expect(kunyeBilgisi(showing(...STOPS[stopIndexByKey('1936')].layers)).ad).toBe('2 plan');
    });

    it('offers no choice for a year with a single sheet', () => {
        const single = STOPS.find(stop => stop.kind === 'year' && stop.count === 1);
        expect(kunyeBilgisi(showing(single.layers[0])).secilebilir).toBe(false);
    });

    it('prints the year of a sheet, an approximate one and the undated pile', () => {
        expect(yilMetni(showing(of1939[0]))).toBe('1939');
        const about = KATALOG.find(layer => layer.yearApproximate);
        expect(yilMetni(showing(about))).toBe(`~${about.year}`);
        expect(yilMetni(showing(STOPS[0].layers[0]))).toBe('Tarihsiz');
    });

    it('titles a single sheet and counts two 1939 sheets', () => {
        expect(baslikMetni(showing(of1939[0]))).toBe('1939 · Ulus — Harita Ankara');
        expect(baslikMetni(showing(...of1939))).toBe('1939 · 5 hava fotoğrafı — Harita Ankara');
    });

    it('captions a single sheet at the undated stop', () => {
        const stop = STOPS[0];
        expect(stop.count).toBe(1);
        expect(kunyeBilgisi(showing(stop.layers[0]))).toMatchObject({ yil: 'Tarihsiz', ad: 'Resimli Ankara', secilebilir: false });
    });

    it('speaks an approximate year without the tilde', () => {
        const about = KATALOG.find(layer => layer.yearApproximate);
        const view = kunyeBilgisi(showing(about));
        expect(view.yil).toBe(`~${about.year}`);
        expect(view.etiket).toContain('yaklaşık ');
        expect(view.etiket).not.toContain('~');
    });

});

describe('chooser', () => {
    it('[R2] a together year starts with "Hepsi birlikte"; exactly one row is current', () => {
        const together = seciciBilgisi(showing(...of1939));
        expect(together.baslik).toBe(`1939 yılından ${of1939.length} görüntü`);
        expect(together.satirlar[0]).toEqual({ id: 'hepsi', ad: 'Hepsi birlikte', alt: '5 hava fotoğrafı', current: true });
        expect(together.satirlar.filter(row => row.current)).toHaveLength(1);
        const alone = seciciBilgisi(showing(of1939[2]));
        expect(alone.satirlar.map(row => row.current)).toEqual([false, false, false, true, false, false]);
        const turns = STOPS[stopIndexByKey('1928')];
        expect(seciciBilgisi(showing(turns.layers[0])).satirlar.map(row => row.id)).toEqual(turns.layers.map(layer => layer.id));
    });

    it('titles the undated pile', () => {
        const { layers, count } = STOPS[0];
        expect(seciciBilgisi(showing(layers[0])).baslik).toBe(`Tarihi bilinmeyen ${count} görüntü`);
    });

    it('keeps rows in the stop order', () => {
        const view = seciciBilgisi(showing(of1939[0]));
        expect(view.satirlar.map(row => row.id)).toEqual(['hepsi', ...of1939.map(layer => layer.id)]);
    });

    it('names an unnamed sheet by its type with no subtitle', () => {
        const bare = KATALOG.find(layer => layer.id === 'ibrahimsaricicek-1934');
        const row = seciciBilgisi(showing(bare)).satirlar.find(item => item.id === bare.id);
        expect(row).toMatchObject({ ad: 'Harita', alt: '' });
    });
});

describe('all layers', () => {
    it('lists the whole catalog by year, undated last', () => {
        const { sayiMetni, satirlar } = tumuBilgisi(ILK_DURUM);
        expect(sayiMetni).toBe(`${KATALOG.length} görüntü`);
        expect(satirlar).toHaveLength(KATALOG.length + 1);
        const heading = satirlar.findIndex(row => row.ara === 'Tarihsiz');
        expect(satirlar.slice(heading + 1).every(row => row.yil === '—')).toBe(true);
        expect(satirlar.slice(0, heading).some(row => row.yil === '—')).toBe(false);
    });

    it('filters by kind and counts what is left', () => {
        SEKMELER.slice(1).forEach(({ id }) => {
            const { sayiMetni, satirlar } = tumuBilgisi({ ...ILK_DURUM, filter: id });
            const wanted = KATALOG.filter(layer => layer.category === id);
            expect(satirlar.filter(row => row.id)).toHaveLength(wanted.length);
            expect(sayiMetni).toBe(`${wanted.length} görüntü`);
        });
    });

    it('lists every catalog sheet exactly once without a filter', () => {
        const { satirlar } = tumuBilgisi(ILK_DURUM);
        const ids = satirlar.filter(row => row.id).map(row => row.id);
        expect(ids).toHaveLength(KATALOG.length);
        expect(new Set(ids).size).toBe(KATALOG.length);
        expect(ids.slice().sort()).toEqual(KATALOG.map(layer => layer.id).sort());
    });

    it('shows the undated heading only while undated rows remain', () => {
        [null, ...SEKMELER.slice(1).map(tab => tab.id)].forEach(filter => {
            const { satirlar } = tumuBilgisi({ ...ILK_DURUM, filter });
            const hasUndated = KATALOG.some(layer => layer.year === null && (!filter || layer.category === filter));
            expect(satirlar.some(row => row.ara === 'Tarihsiz')).toBe(hasUndated);
        });
    });

    it('marks every sheet shown together as current', () => {
        const shown = of1939;
        const state = { ...ILK_DURUM, index: stopIndexOf(shown[0]), sheets: shown.map(layer => layer.id) };
        const current = tumuBilgisi(state).satirlar.filter(row => row.current).map(row => row.id);
        expect(current.slice().sort()).toEqual(shown.map(layer => layer.id).sort());
    });
});

describe('info card', () => {
    it('[R2] one sheet: a short label, notes; no table, no original', () => {
        const view = bilgiBilgisi(showing(of1939[0]));
        expect(view).toMatchObject({ baslik: '1939 · Ulus', kunye: 'Hava fotoğrafı', liste: null, notlar: [GEOREF_NOTE] });
        expect(of1939[0].originalImage).toBeTruthy();
        expect(JSON.stringify(view)).not.toContain(of1939[0].originalImage);
        expect(view.satirlar).toBeUndefined();
    });

    it('explains plans, approximate years and missing dates', () => {
        const plan = KATALOG.find(layer => layer.category === 'plan' && layer.year !== null);
        expect(bilgiBilgisi(showing(plan)).notlar).toEqual([PLAN_NOTE, GEOREF_NOTE]);
        const about = KATALOG.find(layer => layer.yearApproximate);
        if (about) expect(bilgiBilgisi(showing(about)).kunye).toMatch(/yaklaşık \d{4}$/i);
        expect(bilgiBilgisi(showing(STOPS[0].layers[0])).kunye).toMatch(/· tarihi bilinmiyor$/);
    });

    it('does not repeat what the title says', () => {
        const photo = KATALOG.find(layer => bilgiBilgisi(showing(layer)).baslik === '2018 · Hava fotoğrafı');
        expect(bilgiBilgisi(showing(photo)).kunye).toBe('');
        KATALOG.forEach(layer => {
            const { baslik, kunye } = bilgiBilgisi(showing(layer));
            kunye.split(' · ').filter(Boolean).forEach(part => {
                expect(baslik.toLocaleLowerCase('tr')).not.toContain(part.toLocaleLowerCase('tr'));
            });
        });
    });

    it('returns an empty card when no sheets are shown', () => {
        expect(bilgiBilgisi(ILK_DURUM)).toEqual({ baslik: '', kunye: '', liste: null, notlar: [] });
    });

    it('[R2] a year together: the composition, every sheet, the together note, no originals', () => {
        const view = bilgiBilgisi(showing(...of1939));
        expect(view.baslik).toBe('1939 · 5 hava fotoğrafı');
        expect(view.kunye).toBe('');
        expect(view.liste.map(item => item.ad)).toEqual(of1939Names);
        view.liste.forEach((item, i) => {
            expect(item).toEqual({ id: of1939[i].id, ad: of1939Names[i], tur: 'Hava fotoğrafı' });
        });
        expect(view.notlar).toEqual([
            'Bu yılın görüntüleri birlikte gösteriliyor. Üst üste geldikleri yerde küçük olan üstte durur.',
            GEOREF_NOTE
        ]);
    });

    it('[R2] no visible text carries a source or a size', () => {
        const states = [...STOPS.filter(stop => stop.layers.length).map(stop => showing(...stop.pile))];
        KATALOG.forEach(layer => states.push(showing(layer)));
        states.forEach(state => {
            const text = JSON.stringify([kunyeBilgisi(state), seciciBilgisi(state), bilgiBilgisi(state), baslikMetni(state)]);
            expect(text).not.toMatch(/\d\s?km|\d\s?m\b|×|Mapbox ·|mapbox:\/\/|Kaynak|Kapsam/);
        });
    });
});

describe('tabs', () => {
    it('starts with all and names the kinds in order', () => {
        expect(SEKMELER[0]).toEqual({ id: null, ad: 'Tümü' });
        expect(SEKMELER.map(tab => tab.ad)).toEqual(['Tümü', 'Haritalar', 'Planlar', 'Fotoğraflar']);
    });
});


describe('several years: visibility rows', () => {
    it('is empty for today and lists the top selection first', () => {
        expect(katmanlarBilgisi(ILK_DURUM)).toEqual([]);
        expect(katmanlarBilgisi({ ...ILK_DURUM, ...secim('1940', 50) })).toEqual([
            { index: stopIndexByKey('1940'), yil: '1940', ad: 'Harita', opacity: 50, etiket: '1940, Harita' }
        ]);
        expect(katmanlarBilgisi(ucYil())).toEqual([
            { index: stopIndexByKey('1940'), yil: '1940', ad: 'Harita', opacity: 50, etiket: '1940, Harita' },
            { index: stopIndexByKey('1939'), yil: '1939', ad: '5 hava fotoğrafı', opacity: 60, etiket: '1939, 5 hava fotoğrafı' },
            { index: stopIndexByKey('1924'), yil: '1924', ad: 'Harita', opacity: 100, etiket: '1924, Harita' }
        ]);
    });

    it('prints the printed year but speaks an approximate one, and names the undated stop', () => {
        expect(katmanlarBilgisi(showing(stopByKey('1930').layers[0]))).toEqual([
            {
                index: stopIndexByKey('1930'),
                yil: '~1930',
                ad: 'Umumi İnşaat Planı',
                opacity: 100,
                etiket: 'yaklaşık 1930, Umumi İnşaat Planı'
            }
        ]);
        expect(katmanlarBilgisi(showing(STOPS[0].layers[0]))).toEqual([
            {
                index: 0,
                yil: 'Tarihsiz',
                ad: 'Resimli Ankara',
                opacity: 100,
                etiket: 'Tarihsiz, Resimli Ankara'
            }
        ]);
    });
});

describe('several years: lower years', () => {
    it('names the lower years nearest first, and nothing with one selection', () => {
        expect(alttaMetni(ILK_DURUM)).toBe('');
        expect(alttaMetni(showing(of1939[0]))).toBe('');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1939', 60, of1939)] })).toBe('Altta 1939');
        expect(alttaMetni(ucYil())).toBe('Altta 1939 ve 1924');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1930', 40)] })).toBe('Altta ~1930');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('tarihsiz', 40)] })).toBe('Altta Tarihsiz');
    });
});

describe('several years: caption and ruler', () => {
    it('puts the lower years in the caption alt and as a sentence in the spoken label', () => {
        const view = kunyeBilgisi(ucYil());
        expect(view).toEqual({
            yil: '1940',
            ad: 'Harita',
            alt: 'Altta 1939 ve 1924',
            secilebilir: false,
            sayi: '1/1',
            etiket: '1940, Harita. 1 görüntüden 1. Başka görüntü seç. Altta 1939 ve 1924.'
        });
        const whole = kunyeBilgisi({
            ...ILK_DURUM,
            ...secim('1939', 60, of1939),
            altta: [secim('1924', 100), secim('1940', 50)]
        });
        expect(whole).toEqual({
            yil: '1939',
            ad: '5 hava fotoğrafı',
            alt: 'Altta 1940 ve 1924',
            secilebilir: true,
            sayi: 'Hepsi',
            etiket: '1939, 5 hava fotoğrafı birlikte gösteriliyor. Görüntü seç. Altta 1940 ve 1924.'
        });
    });

    it('gives the ruler the spoken value with exactly one full stop before the lower years', () => {
        expect(cetvelMetni(showing(stopByKey('1940').layers[0]))).toBe('1940, Harita');
        expect(cetvelMetni(showing(...of1939))).toBe('1939, 5 hava fotoğrafı birlikte.');
        expect(cetvelMetni(ILK_DURUM)).toBe('Bugün, uydu görüntüsü');
        expect(cetvelMetni(ucYil())).toBe('1940, Harita. Altta 1939 ve 1924.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1924', 100), altta: [secim('1939', 60, of1939)] }))
            .toBe('1924, Harita, 2 görüntüden 1. Altta 1939.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1939', 60, of1939), altta: [secim('1940', 50)] }))
            .toBe('1939, 5 hava fotoğrafı birlikte. Altta 1940.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1930', 40)] }))
            .toBe('1940, Harita. Altta yaklaşık 1930.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('tarihsiz', 40)] }))
            .toBe('1940, Harita. Altta Tarihsiz.');
    });

    it('joins the years of all visible selections bottom first in the document title', () => {
        expect(baslikMetni(ucYil())).toBe('1924 + 1939 + 1940 — Harita Ankara');
        expect(baslikMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('tarihsiz', 100), secim('1930', 100)] }))
            .toBe('Tarihsiz + ~1930 + 1940 — Harita Ankara');
    });

    it('tags the divider as the past when several years lie on the map', () => {
        expect(yilMetni(ucYil())).toBe('Geçmiş');
        expect(yilMetni(showing(of1939[0]))).toBe('1939');
        expect(yilMetni(ILK_DURUM)).toBe('');
    });
});

describe('several years: info card', () => {
    it('lists every selection top first, with no kunye and no together note', () => {
        const view = bilgiBilgisi(ucYil());
        expect(view).toEqual({
            baslik: 'Ekrandaki görüntüler',
            kunye: '',
            liste: [
                { id: '1940', ad: '1940 · Harita', tur: '' },
                { id: '1939', ad: '1939 · 5 hava fotoğrafı', tur: 'Ulus · Yenişehir · Kızılay · Gar · Kale' },
                { id: '1924', ad: '1924 · Harita', tur: '' }
            ],
            notlar: [GEOREF_NOTE]
        });
        expect(view.notlar).not.toContain(TOGETHER_NOTE);
    });

    it('names a sheet with its own name, a whole plan year and the undated stop', () => {
        const named = bilgiBilgisi({
            ...ILK_DURUM,
            ...secim('1939', 60, [of1939[2]]),
            altta: [secim('1940', 50)]
        });
        expect(named.liste[0]).toEqual({ id: '1939', ad: '1939 · Kızılay', tur: 'Hava fotoğrafı' });
        const plans1936 = stopByKey('1936').layers;
        const planYear = bilgiBilgisi({
            ...ILK_DURUM,
            ...secim('1936', 80, plans1936),
            altta: [secim('1940', 50)]
        });
        expect(planYear.liste[0]).toEqual({
            id: '1936',
            ad: '1936 · 2 plan',
            tur: groupNames(stopByKey('1936'))
        });
        expect(planYear.notlar).toEqual([PLAN_NOTE, GEOREF_NOTE]);
        const withUndated = bilgiBilgisi({
            ...ILK_DURUM,
            ...secim('1940', 50),
            altta: [secim('tarihsiz', 100)]
        });
        expect(withUndated.liste[1]).toEqual({ id: 'tarihsiz', ad: 'Tarihsiz · Resimli Ankara', tur: 'Harita' });
    });

    it('adds the plan note once when any visible selection is a plan', () => {
        const view = bilgiBilgisi({
            ...ILK_DURUM,
            ...secim('1940', 50),
            altta: [secim('1930', 70), secim('1936', 80, stopByKey('1936').layers)]
        });
        expect(view.notlar).toEqual([PLAN_NOTE, GEOREF_NOTE]);
    });
});

describe('several years: all layers', () => {
    it('marks every visible sheet current and every lower visible sheet as below', () => {
        const state = ucYil();
        const rows = tumuBilgisi(state).satirlar;
        const visible = [
            stopByKey('1940').layers[0].id,
            ...of1939.map(layer => layer.id),
            stopByKey('1924').layers[0].id
        ];
        expect(rows.filter(row => row.current).map(row => row.id).sort()).toEqual(visible.slice().sort());
        expect(rows.filter(row => row.altta).map(row => row.id).sort()).toEqual([
            ...of1939.map(layer => layer.id),
            stopByKey('1924').layers[0].id
        ].sort());
        expect(rows.find(row => row.id === stopByKey('1940').layers[0].id)).toEqual({
            id: 'ibrahimsaricicek-1940',
            ad: 'Harita',
            alt: '',
            current: true,
            yil: '1940'
        });
        expect(rows.find(row => row.id === of1939[0].id)).toMatchObject({ current: true, altta: true });
    });
});

describe('adding a year', () => {
    it('marks visible stops as on screen and others as addable, with spoken labels', () => {
        const state = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1939', 60, of1939)] };
        const { sayiMetni: count, satirlar } = ekleBilgisi(state);
        expect(count).toBe(`${KATALOG.length} görüntü`);
        const together = STOPS.filter(stop => stop.kind === 'year' && stop.together);
        expect(satirlar.filter(row => row.ids)).toHaveLength(together.length);
        together.forEach(stop => {
            const at = satirlar.findIndex(row => row.id === `yil-${stop.key}`);
            expect(at).toBeGreaterThanOrEqual(0);
            expect(satirlar[at + 1].id).toBe(stop.layers[0].id);
        });
        expect(satirlar.find(row => row.id === 'yil-1939')).toEqual({
            id: 'yil-1939',
            ids: of1939.map(layer => layer.id),
            yil: '1939',
            ad: 'Hepsi birlikte',
            alt: '5 hava fotoğrafı',
            ekranda: true,
            etiket: '1939, Hepsi birlikte, ekranda'
        });
        const top = satirlar.find(row => row.id === 'ibrahimsaricicek-1940');
        expect(top).toMatchObject({ ekranda: true, current: true, etiket: '1940, Harita, ekranda' });
        expect(top.ekle).toBeUndefined();
        const lower = satirlar.find(row => row.id === of1939[0].id);
        expect(lower).toMatchObject({ ekranda: true, current: true, altta: true, etiket: '1939, Ulus, ekranda' });
        const other = satirlar.find(row => row.id === 'ibrahimsaricicek-1924');
        expect(other).toMatchObject({ ekle: true, current: false, etiket: '1924, Harita, ekle' });
        expect(other.ekranda).toBeUndefined();
        expect(satirlar.find(row => row.id === 'ankara-1930-umumi-insaat').etiket).toBe('yaklaşık 1930, Umumi İnşaat Planı, ekle');
        expect(satirlar.find(row => row.id === 'ankara-resimli-eglenceli').etiket).toBe('Tarihsiz, Resimli Ankara, ekle');
    });

    it('marks every row of an already visible stop on screen, even one sheet', () => {
        const state = { ...ILK_DURUM, ...secim('1939', 100, [of1939[2]]), altta: [secim('1940', 100)] };
        const rows = ekleBilgisi(state).satirlar;
        expect(rows.find(row => row.id === of1939[0].id)).toMatchObject({
            current: false,
            ekranda: true,
            etiket: '1939, Ulus, ekranda'
        });
        expect(rows.find(row => row.id === 'yil-1939')).toMatchObject({ ekranda: true });
    });

    it('respects the filter and counts only sheets', () => {
        const state = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1939', 60, of1939)], filter: 'plan' };
        const { sayiMetni: count, satirlar } = ekleBilgisi(state);
        const plans = KATALOG.filter(layer => layer.category === 'plan');
        expect(count).toBe(`${plans.length} görüntü`);
        expect(satirlar).toHaveLength(plans.length);
        expect(satirlar.some(row => row.ids || 'ara' in row)).toBe(false);
        expect(satirlar.every(row => row.ekle === true)).toBe(true);
    });
});

describe('all layers with a plus', () => {
    const sheetRows = view => view.satirlar.filter(row => row.id);

    it('offers every sheet on today and says what the plus does', () => {
        const view = katmanListesi(ILK_DURUM);
        expect(sheetRows(view)).toHaveLength(KATALOG.length);
        expect(sheetRows(view).every(row => row.arti && row.arti.endsWith(', haritaya ekle'))).toBe(true);
        expect(view.yillar).toEqual({ metin: '+ ile en fazla 3 yılı üst üste açabilirsin.', duzenle: false });
        expect(view.sayiMetni).toBe(tumuBilgisi(ILK_DURUM).sayiMetni);
    });

    it('keeps the plus off the rows of a year on the map, the others lay theirs over it', () => {
        const state = showing(of1939[2]);
        const rows = sheetRows(katmanListesi(state));
        of1939.forEach(layer => expect(rows.find(row => row.id === layer.id).arti).toBeUndefined());
        expect(rows.find(row => row.id === 'ibrahimsaricicek-1924').arti).toBe('1924, Harita, üstüne ekle');
        expect(rows.find(row => row.id === 'ankara-1930-umumi-insaat').arti).toBe('yaklaşık 1930, Umumi İnşaat Planı, üstüne ekle');
        expect(katmanListesi(state).yillar).toEqual({
            metin: 'Haritada 1939. + ile üstüne başka yıl ekle, en fazla 3.',
            duzenle: false
        });
    });

    it('names the years top first, counts the room left and stops at three', () => {
        const two = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1939', 60, of1939)] };
        expect(katmanListesi(two).yillar).toEqual({ metin: 'Haritada 1940, 1939. 1 yıl daha eklenebilir.', duzenle: true });
        const full = katmanListesi(ucYil());
        expect(full.yillar).toEqual({ metin: 'Haritada 1940, 1939, 1924. En fazla 3 yıl.', duzenle: true });
        expect(sheetRows(full).some(row => row.arti)).toBe(false);
    });

    it('is the plain list otherwise: same rows, marks and filter', () => {
        const state = { ...ucYil(), filter: 'plan' };
        const plain = tumuBilgisi(state);
        const withPlus = katmanListesi(state);
        expect(withPlus.sayiMetni).toBe(plain.sayiMetni);
        expect(withPlus.satirlar.map(({ arti, ...row }) => row)).toEqual(plain.satirlar);
        expect(tumuBilgisi(ILK_DURUM).satirlar.some(row => 'arti' in row)).toBe(false);
    });
});

describe('notice', () => {
    const fail = (state, ids, failed = ids.length) => ({ ...state, error: true, failed, failedIds: ids });
    const s1940 = showing(stopByKey('1940').layers[0]);
    const all1939 = showing(...of1939);

    it('has no notice without an error or an off-screen sheet', () => {
        expect(uyariBilgisi(ILK_DURUM)).toEqual({ tur: null, metin: '', dugme: '' });
        expect(uyariBilgisi(s1940)).toEqual({ tur: null, metin: '', dugme: '' });
    });

    it('keeps the single-selection sentences', () => {
        const id1940 = stopByKey('1940').layers[0].id;
        expect(uyariBilgisi(fail(s1940, [id1940]))).toEqual({
            tur: 'hata', metin: 'Görüntü yüklenemedi.', dugme: 'Yeniden dene'
        });
        expect(uyariBilgisi(fail(all1939, of1939.slice(0, 2).map(layer => layer.id))).metin).toBe('2 görüntü yüklenemedi.');
        expect(uyariBilgisi(fail(all1939, of1939.map(layer => layer.id))).metin).toBe('Görüntüler yüklenemedi.');
        expect(uyariBilgisi({ ...s1940, offscreen: true })).toEqual({
            tur: 'disarida', metin: 'Bu görüntü ekranın dışında kaldı.', dugme: 'Göster'
        });
        expect(uyariBilgisi({ ...all1939, offscreen: true }).metin).toBe('Görüntüler ekranın dışında kaldı.');
    });

    it('names the one failed selection by its short year, and the undated one in words', () => {
        const id1940 = stopByKey('1940').layers[0].id;
        expect(uyariBilgisi(fail(ucYil(), [id1940]))).toEqual({
            tur: 'hata', metin: '1940 görüntüsü yüklenemedi.', dugme: 'Yeniden dene'
        });
        expect(uyariBilgisi(fail(ucYil(), of1939.slice(0, 2).map(layer => layer.id), 2)).metin)
            .toBe('1939 görüntüsü yüklenemedi.');
        const undated = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('tarihsiz', 100)] };
        expect(uyariBilgisi(fail(undated, [STOPS[0].layers[0].id])).metin).toBe('Tarihsiz görüntü yüklenemedi.');
        const about = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1930', 100)] };
        expect(uyariBilgisi(fail(about, [stopByKey('1930').layers[0].id])).metin).toBe('~1930 görüntüsü yüklenemedi.');
    });

    it('counts failures when several selections fail or the ids are missing', () => {
        const ids = [stopByKey('1940').layers[0].id, stopByKey('1924').layers[0].id];
        expect(uyariBilgisi(fail(ucYil(), ids, 2)).metin).toBe('2 görüntü yüklenemedi.');
        expect(uyariBilgisi(fail(ucYil(), [], 3)).metin).toBe('3 görüntü yüklenemedi.');
        expect(uyariBilgisi(fail(ucYil(), ['bilinmeyen'], 2)).metin).toBe('2 görüntü yüklenemedi.');
        expect(uyariBilgisi({ ...ucYil(), offscreen: true })).toEqual({
            tur: 'disarida', metin: 'Görüntüler ekranın dışında kaldı.', dugme: 'Göster'
        });
    });
});

describe('single selection stays exactly as before', () => {
    it('keeps the output of every old function for several single-selection states', () => {
        const states = {
            today: ILK_DURUM,
            s1940: showing(stopByKey('1940').layers[0]),
            s1939all: showing(...of1939),
            s1939one: showing(of1939[2]),
            s1930: showing(stopByKey('1930').layers[0]),
            undated: showing(STOPS[0].layers[0]),
            s1924: showing(stopByKey('1924').layers[0])
        };
        const stable = value => {
            if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
            if (value && typeof value === 'object') {
                return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
            }
            return JSON.stringify(value);
        };
        const snapshot = {};
        Object.entries(states).forEach(([name, state]) => {
            snapshot[name] = {
                yilMetni: yilMetni(state),
                baslikMetni: baslikMetni(state),
                kunyeBilgisi: kunyeBilgisi(state),
                seciciBilgisi: seciciBilgisi(state),
                tumuBilgisi: tumuBilgisi(state),
                bilgiBilgisi: bilgiBilgisi(state)
            };
        });
        const frozen = createHash('sha256').update(stable(snapshot)).digest('hex');
        expect(frozen).toBe('d06ee824310b95e63acb4d16bf65db3048ac30578ba9a3e4d9156f05e5d302b1');
    });
});
