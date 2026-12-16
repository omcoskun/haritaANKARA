import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { ILK_DURUM } from './durum';
import { KATALOG, STOPS, stopIndexByKey, stopIndexOf } from './katalog';
import {
    PLAN_KISA,
    alttaMetni,
    baslikMetni,
    cetvelMetni,
    katmanGruplari,
    kunyeBilgisi,
    uyariBilgisi,
    yilMetni
} from './gorunum';

const showing = (...layers) => ({ ...ILK_DURUM, index: stopIndexOf(layers[0]), sheets: layers.map(layer => layer.id) });
const of1939 = STOPS[stopIndexByKey('1939')].layers;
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
            sayi: '1/1',
            etiket: '1940, İnönü Ansiklopedisi planı. 1 görüntüden 1. Başka görüntü seç. Altta 1939 ve 1924.'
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
        expect(cetvelMetni(showing(stopByKey('1940').layers[0]))).toBe('1940, Harita: İnönü Ansiklopedisi planı');
        expect(cetvelMetni(showing(...of1939))).toBe('1939, 5 hava fotoğrafı birlikte.');
        expect(cetvelMetni(ILK_DURUM)).toBe('Bugün, uydu görüntüsü');
        expect(cetvelMetni(ucYil())).toBe('1940, Harita: İnönü Ansiklopedisi planı. Altta 1939 ve 1924.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1924', 100), altta: [secim('1939', 60, of1939)] }))
            .toBe('1924, Harita: Ankara Şehir Haritası, 2 görüntüden 1. Altta 1939.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1939', 60, of1939), altta: [secim('1940', 50)] }))
            .toBe('1939, 5 hava fotoğrafı birlikte. Altta 1940.');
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
        expect(frozen).toBe('1b9f1d488305be606e301f4e56bd4f8e55be63c2929e559835f440a3c01f5bc6');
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

    it('ticks the sheets on the map with the strength of their year', () => {
        const state = {
            ...ILK_DURUM,
            index: Y1940,
            sheets: [first(Y1940).id],
            opacity: 40,
            altta: [{ index: Y1924, sheets: [first(Y1924).id], opacity: 100 }]
        };
        const rows = all(katmanGruplari(state)).filter(row => row.secili);
        expect(rows.map(row => [row.id, row.opak, row.index])).toEqual(expect.arrayContaining([
            [first(Y1940).id, 40, Y1940],
            [first(Y1924).id, 100, Y1924]
        ]));
        expect(rows.length).toBe(2);
    });
});
