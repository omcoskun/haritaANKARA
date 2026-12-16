import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { ILK_DURUM } from './durum';
import { KATALOG, STOPS, stopIndexByKey, stopIndexOf } from './katalog';
import {
    PLAN_KISA,
    alttaMetni,
    araclarBilgisi,
    ayracBilgisi,
    baslikMetni,
    iyelik,
    katmanBasligi,
    seciciBilgisi,
    cetvelMetni,
    katmanGruplari,
    kunyeBilgisi,
    uyariBilgisi,
    yilMetni
} from './gorunum';

const showing = (...layers) => ({ ...ILK_DURUM, index: stopIndexOf(layers[0]), sheets: layers.map(layer => layer.id) });
const of1939 = STOPS[stopIndexByKey('1939')].layers;
const stopByKey = key => STOPS[stopIndexByKey(key)];
// The second argument was a year's strength; strengths now belong to images (state.opak).
const secim = (key, _unused, layers = [stopByKey(key).layers[0]]) => ({
    index: stopIndexByKey(key),
    sheets: layers.map(layer => layer.id)
});
const ucYil = () => ({
    ...ILK_DURUM,
    ...secim('1940', 50),
    altta: [secim('1924', 100), secim('1939', 60, of1939)]
});

describe('caption', () => {
    it('speaks of the satellite picture for today', () => {
        expect(kunyeBilgisi(ILK_DURUM)).toEqual({
            yil: 'Bugün', ad: 'Uydu görüntüsü', alt: 'Günümüz Ankara’sı', secilebilir: false, taraf: '', etiket: ''
        });
        expect(yilMetni(ILK_DURUM)).toBe('');
        expect(baslikMetni(ILK_DURUM)).toBe('Harita Ankara');
    });

    it('names one sheet and its place in the year', () => {
        const view = kunyeBilgisi(showing(of1939[1]));
        expect(view).toMatchObject({ yil: '1939', ad: 'Yenişehir', secilebilir: true, taraf: '' });
        expect(view.etiket).toBe('1939, Yenişehir. 5 görüntüden 1’i açık. Görüntü seç.');
        expect(kunyeBilgisi(showing(stopByKey('1924').layers[0])).etiket)
            .toBe('1924, Ankara Şehir Haritası. 2 görüntüden 1’i açık. Görüntü seç.');
    });

    it('[R2] a year together: composition, names and how many are open', () => {
        const view = kunyeBilgisi(showing(...of1939));
        expect(view).toEqual({
            yil: '1939',
            ad: '5 hava fotoğrafı',
            alt: 'Ulus · Yenişehir · Kızılay · Gar · Kale',
            secilebilir: true,
            taraf: '',
            etiket: '1939, 5 hava fotoğrafı. 5 görüntüden 5’i açık. Görüntü seç.'
        });
        // One photograph closed: four everywhere.
        const four = kunyeBilgisi(showing(...of1939.slice(0, 4)));
        expect(four).toMatchObject({ ad: '4 hava fotoğrafı', alt: 'Ulus · Yenişehir · Kızılay · Gar' });
        expect(four.etiket).toBe('1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık. Görüntü seç.');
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
        expect(yilMetni(showing(stopByKey('1965').layers[0]))).toBe('1965');
    });

    it('titles a single sheet and counts two 1939 sheets', () => {
        expect(baslikMetni(showing(of1939[0]))).toBe('1939 · Ulus — Harita Ankara');
        expect(baslikMetni(showing(...of1939))).toBe('1939 · 5 hava fotoğrafı — Harita Ankara');
    });

    it('captions Resimli Ankara on its year, 1965', () => {
        const stop = stopByKey('1965');
        expect(stop.count).toBe(1);
        expect(kunyeBilgisi(showing(stop.layers[0]))).toMatchObject({ yil: '1965', ad: 'Resimli Ankara', secilebilir: false });
    });

    it('speaks an approximate year without the tilde', () => {
        const about = KATALOG.find(layer => layer.yearApproximate);
        const view = kunyeBilgisi(showing(about));
        expect(view.yil).toBe(`~${about.year}`);
        expect(view.etiket).toContain('yaklaşık ');
        expect(view.etiket).not.toContain('~');
    });

});

describe('several years: lower years', () => {
    it('names the lower years nearest first, and nothing with one selection', () => {
        expect(alttaMetni(ILK_DURUM)).toBe('');
        expect(alttaMetni(showing(of1939[0]))).toBe('');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1939', 60, of1939)] })).toBe('Altta 1939');
        expect(alttaMetni(ucYil())).toBe('Altta 1939 ve 1924');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1930', 40)] })).toBe('Altta ~1930');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 40)] })).toBe('Altta 1924');
    });
});

describe('several years: caption and ruler', () => {
    it('puts the lower years in the caption alt and as a sentence in the spoken label', () => {
        const view = kunyeBilgisi(ucYil());
        expect(view).toEqual({
            yil: '1940',
            ad: 'İnönü Ansiklopedisi planı',
            alt: 'Altta 1939 ve 1924',
            secilebilir: false,
            taraf: '',
            etiket: '1940, İnönü Ansiklopedisi planı. Altta 1939 ve 1924.'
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
            taraf: '',
            etiket: '1939, 5 hava fotoğrafı. 5 görüntüden 5’i açık. Görüntü seç. Altta 1940 ve 1924.'
        });
    });

    it('gives the ruler the spoken value with exactly one full stop before the lower years', () => {
        expect(cetvelMetni(showing(stopByKey('1940').layers[0]))).toBe('1940, Harita: İnönü Ansiklopedisi planı');
        expect(cetvelMetni(showing(...of1939))).toBe('1939, 5 hava fotoğrafı. 5 görüntüden 5’i açık.');
        expect(cetvelMetni(showing(...of1939.slice(0, 4)))).toBe('1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık.');
        expect(cetvelMetni(ILK_DURUM)).toBe('Bugün, uydu görüntüsü');
        expect(cetvelMetni(ucYil())).toBe('1940, Harita: İnönü Ansiklopedisi planı. Altta 1939 ve 1924.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1924', 100), altta: [secim('1939', 60, of1939)] }))
            .toBe('1924, Ankara Şehir Haritası. 2 görüntüden 1’i açık. Altta 1939.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1939', 60, of1939), altta: [secim('1940', 50)] }))
            .toBe('1939, 5 hava fotoğrafı. 5 görüntüden 5’i açık. Altta 1940.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1930', 40)] }))
            .toBe('1940, Harita: İnönü Ansiklopedisi planı. Altta yaklaşık 1930.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 40)] }))
            .toBe('1940, Harita: İnönü Ansiklopedisi planı. Altta 1924.');
    });

    it('joins the years of all visible selections bottom first in the document title', () => {
        expect(baslikMetni(ucYil())).toBe('1924 + 1939 + 1940 — Harita Ankara');
        expect(baslikMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 100), secim('1930', 100)] }))
            .toBe('1924 + ~1930 + 1940 — Harita Ankara');
    });

    it('tags the divider as the past when several years lie on the map', () => {
        expect(yilMetni(ucYil())).toBe('Geçmiş');
        expect(yilMetni(showing(of1939[0]))).toBe('1939');
        expect(yilMetni(ILK_DURUM)).toBe('');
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
        const resimli = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1965', 100)] };
        expect(uyariBilgisi(fail(resimli, [stopByKey('1965').layers[0].id])).metin).toBe('1965 görüntüsü yüklenemedi.');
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
            s1965: showing(stopByKey('1965').layers[0]),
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
                kunyeBilgisi: kunyeBilgisi(state)
            };
        });
        const frozen = createHash('sha256').update(stable(snapshot)).digest('hex');
        // R3: the caption lost the "2/5" chip and speaks "5 görüntüden 1’i açık" instead;
        // titles and year texts are unchanged.
        expect(snapshot.s1939one.baslikMetni).toBe('1939 · Kızılay — Harita Ankara');
        expect(snapshot.s1930.kunyeBilgisi.etiket).toBe('yaklaşık 1930, Umumi İnşaat Planı.');
        expect(frozen).toBe('761f2ca4b8a196d2533ed68eeb44454db4c5af18aa2e46c4556a2f58bf77589e');
    });
});

describe('layer groups', () => {
    const Y1924 = stopIndexByKey('1924');
    const Y1940 = stopIndexByKey('1940');
    const first = index => STOPS[index].layers[0];
    const all = groups => groups.flatMap(group => group.satirlar);

    it('lists every sheet once, in the three groups of the first site', () => {
        const groups = katmanGruplari(ILK_DURUM);
        expect(groups.map(group => group.ad)).toEqual(['Haritalar', 'Planlar', 'Hava fotoğrafları']);
        const ids = all(groups).map(row => row.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length).toBe(STOPS.reduce((sum, stop) => sum + stop.layers.length, 0));
        expect(all(groups).every(row => !row.secili && row.opak === 100)).toBe(true);
        expect(groups.find(group => group.id === 'plan').not).toBe(PLAN_KISA);
        expect(groups.find(group => group.id === 'map').not).toBe(null);
    });

    it('orders rows by year and puts undated sheets last', () => {
        katmanGruplari(ILK_DURUM).forEach(group => {
            const indexes = group.satirlar.filter(row => row.yil).map(row => row.index);
            expect(indexes).toEqual(indexes.slice().sort((a, b) => a - b));
            const undated = group.satirlar.findIndex(row => !row.yil);
            if (undated !== -1) {
                expect(group.satirlar.slice(undated).every(row => !row.yil)).toBe(true);
                expect(group.satirlar[undated].ad).toMatch(/\(tarihsiz\)$/);
            }
        });
    });

    it('ticks the sheets on the map, each with its own strength', () => {
        const state = {
            ...ILK_DURUM,
            index: Y1940,
            sheets: [first(Y1940).id],
            opak: { [first(Y1940).id]: 40 },
            altta: [{ index: Y1924, sheets: [first(Y1924).id] }]
        };
        const rows = all(katmanGruplari(state)).filter(row => row.secili);
        expect(rows.map(row => [row.id, row.opak, row.index])).toEqual(expect.arrayContaining([
            [first(Y1940).id, 40, Y1940],
            [first(Y1924).id, 100, Y1924]
        ]));
        expect(rows.length).toBe(2);
    });
});

describe('R3: counts, selector, the two sides', () => {
    const Y1924 = stopByKey('1924');
    const I1924 = stopIndexByKey('1924');
    const [turkce, osmanlica] = Y1924.layers;
    const kiyas = (sol, sag, taraf = 'sol') => ({
        ...ILK_DURUM,
        index: stopIndexOf(sol[0]),
        sheets: sol.map(layer => layer.id),
        compare: true,
        sag: sag.length ? { index: stopIndexOf(sag[0]), sheets: sag.map(layer => layer.id) } : null,
        taraf
    });

    it('names the open photos of a year in catalogue order, whatever order they are drawn in', () => {
        const Y1939 = stopByKey('1939');
        const ters = { ...ILK_DURUM, index: stopIndexByKey('1939'), sheets: Y1939.layers.map(layer => layer.id).reverse() };
        expect(kunyeBilgisi(ters).alt).toBe('Ulus · Yenişehir · Kızılay · Gar · Kale');
        const dort = { ...ters, sheets: Y1939.layers.slice(1).map(layer => layer.id).reverse() };
        expect(kunyeBilgisi(dort).alt).toBe('Yenişehir · Kızılay · Gar · Kale');
    });

    it('gives a number its Turkish possessive', () => {
        expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 12].map(iyelik)).toEqual([
            '1’i', '2’si', '3’ü', '4’ü', '5’i', '6’sı', '7’si', '8’i', '9’u', '10’u',
            '20’si', '30’u', '40’ı', '50’si', '60’ı', '70’i', '80’i', '90’ı', '100’ü', '12’si'
        ]);
    });

    it('lists the two 1924 maps with their short names and the selected one', () => {
        const bilgi = seciciBilgisi(showing(turkce));
        expect(bilgi).toMatchObject({
            index: I1924, tur: 'kart', baslik: '1924 · Ankara Şehir Haritası', baslikYil: '1924',
            baslikAd: 'Ankara Şehir Haritası', sayac: '2 görüntüden 1’i açık', tumu: null, tumuAc: false, bugun: false
        });
        expect(bilgi.satirlar.map(row => [row.ad, row.kart, row.secili])).toEqual([
            ['Ankara Şehir Haritası', 'Türkçe', true], ['Osmanlıca aslı', 'Osmanlıca aslı', false]
        ]);
        expect(bilgi.kiyas).toEqual({ metin: 'İki haritayı karşılaştır', id: osmanlica.id });
        expect(bilgi.satirlar[1].kiyas).toEqual({ metin: 'Karşılaştır', pasif: false });
        expect(bilgi.satirlar[0].kiyas).toBe(null);
        // A single-image year has no selector.
        expect(seciciBilgisi(showing(stopByKey('1940').layers[0]))).toBe(null);
        expect(seciciBilgisi(ILK_DURUM)).toBe(null);
    });

    it('offers "Tümünü göster" for a year shown together and counts what is open', () => {
        const bilgi = seciciBilgisi(showing(...of1939.slice(0, 4)));
        expect(bilgi.tumu).toEqual({ acik: false, ids: null });
        expect(bilgi.sayac).toBe('5 görüntüden 4’ü açık');
        expect(bilgi.satirlar.filter(row => row.secili).length).toBe(4);
        expect(seciciBilgisi(showing(...of1939)).tumu).toEqual({ acik: true, ids: null });
        const disarida = seciciBilgisi(showing(of1939[0]), { disarida: layer => layer.id === of1939[4].id }).satirlar;
        expect(disarida.filter(row => row.disarida).map(row => row.id)).toEqual([of1939[4].id]);
    });

    it('offers only the images that hold the point while a point query is open (E.6)', () => {
        const nokta = idler => ({ lng: 32.85, lat: 39.93, idler });
        // Three of the five 1939 photos hold the point: three rows, counted of three.
        const uc = of1939.slice(1, 4).map(layer => layer.id);
        const bilgi = seciciBilgisi({ ...showing(of1939[1]), nokta: nokta(uc) });
        expect(bilgi.satirlar.map(row => row.id).sort()).toEqual(uc.slice().sort());
        expect(bilgi.sayac).toBe('3 görüntüden 1’i açık');
        expect(bilgi.tumu).toEqual({ acik: false, ids: uc });
        expect(seciciBilgisi({ ...showing(...of1939.slice(1, 4)), nokta: nokta(uc) }).tumu).toEqual({ acik: true, ids: uc });
        expect(kunyeBilgisi({ ...showing(of1939[1]), nokta: nokta(uc) }).etiket).toContain('3 görüntüden 1’i açık. Görüntü seç.');
        // An open image the point misses is not counted and not listed.
        const disarda = seciciBilgisi({ ...showing(of1939[0]), nokta: nokta(uc) });
        expect(disarda.sayac).toBe('3 görüntüden 0’ı açık');
        expect(disarda.satirlar.some(row => row.secili)).toBe(false);
        // One match: nothing to choose, no selector; the caption offers none either.
        const tek = { ...showing(turkce), nokta: nokta([turkce.id]) };
        expect(seciciBilgisi(tek)).toBe(null);
        expect(kunyeBilgisi(tek).secilebilir).toBe(false);
        // The query closed: the whole year again.
        expect(seciciBilgisi({ ...showing(of1939[1]), nokta: null }).satirlar.length).toBe(of1939.length);
    });

    it('lists the five Jansen plans of 1928', () => {
        const stop = stopByKey('1928');
        const bilgi = seciciBilgisi(showing(stop.layers[0]));
        expect(bilgi.satirlar.length).toBe(stop.count);
        expect(bilgi.sayac).toBe(`${stop.count} görüntüden 1’i açık`);
        expect(bilgi).toMatchObject({ tur: 'kart', baslik: '1928 · Planlar', kiyas: null });
        expect(bilgi.satirlar[0].kart).toBe(stop.layers[0].kiyasAd);
    });

    it('[r5] shows the 1939 photographs as a strip, north to south, with what is on screen', () => {
        const ad = id => of1939.find(layer => layer.id === id);
        const bilgi = seciciBilgisi({ ...showing(...of1939.slice(0, 4)), ekranda: [of1939[0].id, of1939[4].id] });
        expect(bilgi).toMatchObject({ tur: 'serit', baslik: 'Hava fotoğrafları', baslikYil: '', tumuAc: true, kiyas: null });
        expect(bilgi.satirlar.map(row => row.ad)).toEqual(['Ulus', 'Kale', 'Gar', 'Yenişehir', 'Kızılay']);
        const kale = bilgi.satirlar.find(row => row.id === of1939[4].id);
        // Kale is closed: never "Ekranda", whatever the map said a moment ago.
        expect(kale).toMatchObject({ kapali: true, secili: false, ekranda: false });
        expect(bilgi.satirlar.find(row => row.id === of1939[0].id)).toMatchObject({ kapali: false, ekranda: true });
        expect(bilgi.satirlar.filter(row => row.ekranda).length).toBe(1);
        expect(ad(kale.id)).toBeTruthy();
        // All open: no "Tümünü aç"; no ekranda in the state: none on screen.
        const hepsi = seciciBilgisi(showing(...of1939));
        expect(hepsi.tumuAc).toBe(false);
        expect(hepsi.satirlar.some(row => row.ekranda)).toBe(false);
    });

    it('[r5] names a mixed year shown together without numbers', () => {
        const stop = stopByKey('1934');
        const bilgi = seciciBilgisi(showing(...stop.layers));
        expect(bilgi.tur).toBe('serit');
        expect(bilgi.baslik).not.toMatch(/\d/);
    });

    it('names the same year on both sides by language', () => {
        const state = kiyas([turkce], [osmanlica]);
        const bilgi = ayracBilgisi(state);
        expect(bilgi.sol.kisa).toBe(`${Y1924.label} · Türkçe`);
        expect(bilgi.sag.kisa).toBe(`${Y1924.label} · Osmanlıca`);
        expect(bilgi.sag.bugun).toBe(false);
        expect(bilgi.taraf).toBe('sol');
        expect(bilgi.degerMetni(35)).toBe('Sol 1924 Türkçe yüzde 35, sağ 1924 Osmanlıca yüzde 65');
        expect(bilgi.sol.etiket).toMatch(/^Sol taraf, 1924, Ankara Şehir Haritası\. Cetvel bu tarafı değiştiriyor\.$/);
        expect(baslikMetni(state)).toBe('1924 Türkçe ↔ 1924 Osmanlıca — Harita Ankara');
    });

    it('[r5] labels a whole year by its year alone, with no count', () => {
        const bilgi = ayracBilgisi(kiyas(of1939, []));
        expect(bilgi.sol.kisa).toBe('1939');
        expect(bilgi.sag.kisa).toBe('Bugün');
    });

    it('keeps "Bugün" on the right by default', () => {
        const bilgi = ayracBilgisi(kiyas([turkce], []));
        expect(bilgi.sol.kisa).toBe(Y1924.label);
        expect(bilgi.sag).toMatchObject({ kisa: 'Bugün', bugun: true });
    });

    it('marks the images open on the other side in the selector and the list', () => {
        const state = kiyas([turkce], [osmanlica], 'sag');
        const bilgi = seciciBilgisi(state);
        expect(bilgi.baslik).toBe(`${Y1924.label} · Ankara Şehir Haritası`);
        // Already side by side: no "İki haritayı karşılaştır".
        expect(bilgi.kiyas).toBe(null);
        expect(bilgi.bugun).toBe(true);
        expect(bilgi.satirlar[0].kiyas).toEqual({ metin: 'Solda açık', pasif: true });
        expect(bilgi.satirlar[1].secili).toBe(true);
        expect(katmanBasligi(state).taraf).toBe('Sağ taraf');
        const rows = katmanGruplari(state).flatMap(group => group.satirlar);
        expect(rows.find(row => row.id === osmanlica.id).secili).toBe(true);
        expect(rows.find(row => row.id === turkce.id)).toMatchObject({ secili: false });
        expect(kunyeBilgisi(state)).toMatchObject({ taraf: 'Sağ', ad: 'Osmanlıca aslı' });
    });

    it('counts the images of both sides on the layers button', () => {
        expect(araclarBilgisi(ILK_DURUM)).toEqual({ sayi: 0, etiket: 'Katmanlar' });
        expect(araclarBilgisi(showing(...of1939.slice(0, 4)))).toEqual({ sayi: 4, etiket: 'Katmanlar, 4 görüntü açık.' });
        expect(araclarBilgisi(kiyas([turkce], [osmanlica]))).toEqual({
            sayi: 2, etiket: 'Katmanlar, toplam 2 görüntü açık. Sol tarafı düzenle.'
        });
    });

    it('says when the three-year limit is reached', () => {
        expect(katmanBasligi(showing(turkce))).toEqual({ taraf: '', alt: 'Birden fazla görüntü açabilirsiniz.' });
        expect(katmanBasligi(ucYil()).alt).toBe('En fazla 3 yıl birlikte açılabilir.');
    });
});
