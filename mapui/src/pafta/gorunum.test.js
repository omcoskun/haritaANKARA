import { describe, it, expect, vi } from 'vitest';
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

// r11: the catalog has no estimated year left: each was researched (the Umumi İnşaat Planı is
// 1933, the 1/15000 map once "1960'lar" is 1950), and no year has two maps any more. An estimate
// still prints as "~1933" and is spoken "yaklaşık 1933", and two sheets of a kind still take turns;
// to keep that tested, `kopya()` loads this module over the real catalog with a few sheets changed:
//   tahminli   the Umumi İnşaat Planı (1933, a year of one estimated sheet), the 1/15000 map (an
//              estimated map beside the exact 1950 plan, as 1960 was) and the Jansen 1/4000 (an
//              estimated plan among exact ones, 1928) are estimates again
//   ikiHarita  as tahminli, and the 1950 plan is a map: 1950 is two maps, as 1960 was
const TAHMINI = ['ankara-1930-umumi-insaat', 'ankara-1960s', 'ankara-jansen-4000'];
const TAHMINLI = Object.fromEntries(TAHMINI.map(id => [id, { yearApproximate: true }]));
const IKI_HARITA = { ...TAHMINLI, 'ibrahimsaricicek-1950': { category: 'map', type: 'map' } };
const kopyalar = new Map();
const kopya = degisiklik => {
    if (!kopyalar.has(degisiklik)) {
        kopyalar.set(degisiklik, (async () => {
            vi.resetModules();
            vi.doMock('../data/layers', async importOriginal => {
                const asil = await importOriginal();
                return { ...asil, layers: asil.layers.map(layer => ({ ...layer, ...degisiklik[layer.id] })) };
            });
            try {
                const [katalog, durum, gorunum] = await Promise.all([import('./katalog'), import('./durum'), import('./gorunum')]);
                const T = { ...katalog, ...durum, ...gorunum };
                T.stopByKey = key => T.STOPS[T.stopIndexByKey(key)];
                T.showing = (...layers) => ({ ...T.ILK_DURUM, index: T.stopIndexOf(layers[0]), sheets: layers.map(layer => layer.id) });
                T.secim = (key, _unused, layers = [T.stopByKey(key).layers[0]]) => ({
                    index: T.stopIndexByKey(key),
                    sheets: layers.map(layer => layer.id)
                });
                return T;
            } finally {
                vi.doUnmock('../data/layers');
                vi.resetModules();
            }
        })());
    }
    return kopyalar.get(degisiklik);
};
const tahminli = () => kopya(TAHMINLI);
const ikiHarita = () => kopya(IKI_HARITA);

describe('r11: the copies of the catalog', () => {
    it('change only their own sheets, never the real catalog', async () => {
        const T = await tahminli();
        expect(T.KATALOG.filter(layer => layer.yearApproximate).map(layer => layer.id).sort()).toEqual(TAHMINI.slice().sort());
        expect(KATALOG.some(layer => layer.yearApproximate)).toBe(false);
        expect(T.stopByKey('1933').label).toBe('~1933');
        expect(T.stopByKey('1950').label).toBe('1950');
        expect(T.stopByKey('1928').label).toBe('1928');
        const H = await ikiHarita();
        expect(H.stopByKey('1950').layers.map(layer => layer.category)).toEqual(['map', 'map']);
        expect(stopByKey('1950').layers.map(layer => layer.category)).toEqual(['plan', 'map']);
    });
});

describe('caption', () => {
    it('speaks of the satellite picture for today', () => {
        expect(kunyeBilgisi(ILK_DURUM)).toEqual({
            yil: 'Bugün', ad: 'Uydu görüntüsü', alt: 'Günümüz Ankara’sı', secilebilir: false, taraf: '', etiket: ''
        });
        expect(yilMetni(ILK_DURUM)).toBe('');
        expect(baslikMetni(ILK_DURUM)).toBe('Harita ANKARA');
    });

    it('names one sheet and its place in the year', () => {
        const view = kunyeBilgisi(showing(of1939[1]));
        expect(view).toMatchObject({ yil: '1939', ad: 'Yenişehir', secilebilir: true, taraf: '' });
        expect(view.etiket).toBe('1939, Yenişehir. 5 görüntüden 1’i açık. Görüntü seç.');
        // r13: 1924 holds its Ottoman original again (a stop of its own, 1925, in r6-r12).
        expect(kunyeBilgisi(showing(stopByKey('1924').layers[0])).etiket)
            .toBe('1924, Şehir Haritası (Türkçe). 2 görüntüden 1’i açık. Görüntü seç.');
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

    it('prints the year of a sheet, an approximate one and the undated pile', async () => {
        expect(yilMetni(showing(of1939[0]))).toBe('1939');
        expect(yilMetni(showing(stopByKey('1933').layers[0]))).toBe('1933');
        const T = await tahminli();
        const about = T.KATALOG.find(layer => layer.yearApproximate);
        expect(T.yilMetni(T.showing(about))).toBe(`~${about.year}`);
        expect(yilMetni(showing(stopByKey('1965').layers[0]))).toBe('1965');
    });

    it('titles a single sheet and counts two 1939 sheets', () => {
        expect(baslikMetni(showing(of1939[0]))).toBe('1939 · Harita ANKARA');
        expect(baslikMetni(showing(...of1939))).toBe('1939 · Harita ANKARA');
    });

    it('captions Resimli Ankara on its year, 1965', () => {
        const stop = stopByKey('1965');
        expect(stop.count).toBe(1);
        expect(kunyeBilgisi(showing(stop.layers[0]))).toMatchObject({ yil: '1965', ad: 'Resimli Ankara', secilebilir: false });
    });

    it('speaks an approximate year without the tilde', async () => {
        const T = await tahminli();
        const about = T.KATALOG.find(layer => layer.yearApproximate);
        const view = T.kunyeBilgisi(T.showing(about));
        expect(view.yil).toBe(`~${about.year}`);
        expect(view.etiket).toContain('yaklaşık ');
        expect(view.etiket).not.toContain('~');
        expect(kunyeBilgisi(showing(stopByKey('1933').layers[0])).etiket).not.toMatch(/yaklaşık|~/);
    });

});

describe('several years: lower years', () => {
    it('names the lower years nearest first, and nothing with one selection', async () => {
        expect(alttaMetni(ILK_DURUM)).toBe('');
        expect(alttaMetni(showing(of1939[0]))).toBe('');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1939', 60, of1939)] })).toBe('Altta 1939');
        expect(alttaMetni(ucYil())).toBe('Altta 1939 ve 1924');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1933', 40)] })).toBe('Altta 1933');
        const T = await tahminli();
        expect(T.alttaMetni({ ...T.ILK_DURUM, ...T.secim('1940', 50), altta: [T.secim('1933', 40)] })).toBe('Altta ~1933');
        expect(alttaMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 40)] })).toBe('Altta 1924');
    });
});

describe('several years: caption and ruler', () => {
    it('puts the lower years in the caption alt and as a sentence in the spoken label', () => {
        const view = kunyeBilgisi(ucYil());
        expect(view).toEqual({
            yil: '1940',
            ad: 'İnönü Ansiklopedisi',
            alt: 'Altta 1939 ve 1924',
            secilebilir: false,
            taraf: '',
            etiket: '1940, İnönü Ansiklopedisi. Altta 1939 ve 1924.'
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

    it('gives the ruler the spoken value with exactly one full stop before the lower years', async () => {
        expect(cetvelMetni(showing(stopByKey('1940').layers[0]))).toBe('1940, Harita: İnönü Ansiklopedisi');
        expect(cetvelMetni(showing(...of1939))).toBe('1939, 5 hava fotoğrafı. 5 görüntüden 5’i açık.');
        expect(cetvelMetni(showing(...of1939.slice(0, 4)))).toBe('1939, 4 hava fotoğrafı. 5 görüntüden 4’ü açık.');
        expect(cetvelMetni(ILK_DURUM)).toBe('Bugün, uydu görüntüsü');
        expect(cetvelMetni(ucYil())).toBe('1940, Harita: İnönü Ansiklopedisi. Altta 1939 ve 1924.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1924', 100), altta: [secim('1939', 60, of1939)] }))
            .toBe('1924, Şehir Haritası (Türkçe). 2 görüntüden 1’i açık. Altta 1939.'); // r13: two maps again
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1939', 60, of1939), altta: [secim('1940', 50)] }))
            .toBe('1939, 5 hava fotoğrafı. 5 görüntüden 5’i açık. Altta 1940.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1933', 40)] }))
            .toBe('1940, Harita: İnönü Ansiklopedisi. Altta 1933.');
        const T = await tahminli();
        expect(T.cetvelMetni({ ...T.ILK_DURUM, ...T.secim('1940', 50), altta: [T.secim('1933', 40)] }))
            .toBe('1940, Harita: İnönü Ansiklopedisi. Altta yaklaşık 1933.');
        expect(cetvelMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 40)] }))
            .toBe('1940, Harita: İnönü Ansiklopedisi. Altta 1924.');
    });

    it('joins the years of all visible selections bottom first in the document title', async () => {
        expect(baslikMetni(ucYil())).toBe('1924 + 1939 + 1940 · Harita ANKARA');
        expect(baslikMetni({ ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1924', 100), secim('1933', 100)] }))
            .toBe('1924 + 1933 + 1940 · Harita ANKARA');
        const T = await tahminli();
        expect(T.baslikMetni({ ...T.ILK_DURUM, ...T.secim('1940', 50), altta: [T.secim('1924', 100), T.secim('1933', 100)] }))
            .toBe('1924 + ~1933 + 1940 · Harita ANKARA');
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

    it('names the one failed selection by its short year, and the undated one in words', async () => {
        const id1940 = stopByKey('1940').layers[0].id;
        expect(uyariBilgisi(fail(ucYil(), [id1940]))).toEqual({
            tur: 'hata', metin: '1940 görüntüsü yüklenemedi.', dugme: 'Yeniden dene'
        });
        expect(uyariBilgisi(fail(ucYil(), of1939.slice(0, 2).map(layer => layer.id), 2)).metin)
            .toBe('1939 görüntüsü yüklenemedi.');
        const resimli = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1965', 100)] };
        expect(uyariBilgisi(fail(resimli, [stopByKey('1965').layers[0].id])).metin).toBe('1965 görüntüsü yüklenemedi.');
        const kesin = { ...ILK_DURUM, ...secim('1940', 50), altta: [secim('1933', 100)] };
        expect(uyariBilgisi(fail(kesin, [stopByKey('1933').layers[0].id])).metin).toBe('1933 görüntüsü yüklenemedi.');
        const T = await tahminli();
        const about = { ...T.ILK_DURUM, ...T.secim('1940', 50), altta: [T.secim('1933', 100)] };
        expect(T.uyariBilgisi(fail(about, [T.stopByKey('1933').layers[0].id])).metin).toBe('~1933 görüntüsü yüklenemedi.');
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
            s1933: showing(stopByKey('1933').layers[0]),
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
        expect(snapshot.s1939one.baslikMetni).toBe('1939 · Harita ANKARA');
        // r11: the Umumi İnşaat Planı is 1933 now, no longer "~1930" (s1930 became s1933).
        expect(snapshot.s1933.kunyeBilgisi.etiket).toBe('1933, Umumi İnşaat Planı.');
        // r13: s1924 has two maps again (the Ottoman original came back from 1925).
        expect(snapshot.s1924.kunyeBilgisi).toMatchObject({ secilebilir: true, etiket: '1924, Şehir Haritası (Türkçe). 2 görüntüden 1’i açık. Görüntü seç.' });
        // r8d: the tab title is the year only ("1939 · Harita ANKARA"); nothing else changed.
        // r11: only s1933 changed (was s1930, an estimate); the other states are as they were
        // (checked: the old data still gives 25661e6b…7ede). r13: s1924 changed (two maps again;
        // f22d393f…d0d4 before).
        expect(frozen).toBe('02b0122926bc0f7852475bd16fee8e983e521c8d738ebf914129c8731cfc8491');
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
                expect(group.satirlar.slice(undated).every(row => !row.yil && row.tarihsiz)).toBe(true);
            }
        });
    });

    it('writes a name only where the sheet has one of its own, in the order of the design (r6, 6)', async () => {
        const groups = katmanGruplari(ILK_DURUM);
        const satirlar = id => groups.find(group => group.id === id).satirlar;
        const metin = row => [row.yil, row.ad].filter(Boolean).join(' ');
        // The Ottoman original comes with its year from the data (1924 until it is moved).
        const osmanlica = satirlar('map').find(row => row.ad === 'Şehir Haritası (Osmanlıca)');
        expect(osmanlica.yil).toMatch(/^\d{4}$/);
        expect(satirlar('map').map(metin)).toEqual([
            '1924 Şehir Haritası (Türkçe)', `${osmanlica.yil} Şehir Haritası (Osmanlıca)`, '1929 Gazi Çiftlikleri',
            '1934 Jansen Ankara Civarı Haritası', '1940 İnönü Ansiklopedisi', '1950', '1960', '1965 Resimli Ankara',
            '1967', '1972', '1982', '1998', '2000'
        ]);
        // r11: the 1928 plans are all exact now: catalogue order within the year.
        expect(satirlar('plan').map(metin)).toEqual([
            '1928 Jansen Yenişehir', '1928 Jansen genel imar planı', '1928 Jansen Angora bölgeleme',
            '1928 Jansen bölgeleme şeması', '1928 Jansen genel plan', '1933 Umumi İnşaat Planı',
            '1936 Jansen Orman Çiftliği', '1936 Jansen Kale', '1937 Jansen ayrıntı planı', '1937 Jansen genel planı',
            '1938 Jansen Eski Pazar', '1950', '1957 Uybadin - Yücel'
        ]);
        expect(satirlar('aerialPhoto').map(metin)).toEqual([
            '1932', '1934 Kızılay', '1939 Ulus', '1939 Yenişehir', '1939 Kızılay', '1939 Gar', '1939 Kale',
            '1957', '1975 Hacettepe', '2011', '2018'
        ]);
        // An estimate comes after the exact sheets of its year (r11: the copy, where the Jansen
        // 1/4000 is "~1928" again).
        const T = await tahminli();
        const tahmini = T.katmanGruplari(T.ILK_DURUM).find(group => group.id === 'plan').satirlar.map(metin);
        expect(tahmini.slice(0, 6)).toEqual([
            '1928 Jansen Yenişehir', '1928 Jansen Angora bölgeleme', '1928 Jansen bölgeleme şeması',
            '1928 Jansen genel plan', '~1928 Jansen genel imar planı', '~1933 Umumi İnşaat Planı'
        ]);
    });

    it('gives a nameless row its kind and an approximate date its spoken form', async () => {
        const rows = all(katmanGruplari(ILK_DURUM));
        const nameless = rows.filter(row => !row.ad);
        expect(nameless.length).toBeGreaterThan(0);
        expect(nameless.every(row => ['harita', 'plan', 'hava fotoğrafı'].includes(row.tur))).toBe(true);
        // r11: no row is an estimate in the real catalog; the 1/15000 map is made one again.
        expect(rows.some(row => /^~|yaklaşık/.test(`${row.yil} ${row.yilSesli}`))).toBe(false);
        const T = await tahminli();
        const tahminiRows = T.katmanGruplari(T.ILK_DURUM).flatMap(group => group.satirlar);
        const yaklasik = tahminiRows.find(row => row.yil === '~1950');
        expect(yaklasik.id).toBe('ankara-1960s');
        expect(yaklasik.yilSesli).toMatch(/^yaklaşık 1950/);
        const kesin = rows.find(row => row.yil === '1967');
        expect(kesin.yilSesli).toBe('1967');
        expect(kesin.ad).toBe('');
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
    // B (r6): 1924's Ottoman original moved to its own stop, 1925; the two-map year was 1960.
    // r11: the 1/15000 map ("1960'lar") is 1950 now, beside the 1950 plan: the year of two
    // images that take turns is 1950, a plan and a map.
    const Y1950 = stopByKey('1950');
    const I1950 = stopIndexByKey('1950');
    const [plan, harita] = Y1950.layers;
    // K: the module the state is built for (r11: a copy of the catalog, see kopya()).
    const kiyas = (sol, sag, taraf = 'sol', K = { ILK_DURUM, stopIndexOf }) => ({
        ...K.ILK_DURUM,
        index: K.stopIndexOf(sol[0]),
        sheets: sol.map(layer => layer.id),
        compare: true,
        sag: sag.length ? { index: K.stopIndexOf(sag[0]), sheets: sag.map(layer => layer.id) } : null,
        taraf
    });
    // r11: 1950 as two maps, the second an estimate: the two-map year 1960 was.
    const ikiHaritaYili = async () => {
        const H = await ikiHarita();
        const [ilk, ikinci] = H.stopByKey('1950').layers;
        return { H, ilk, ikinci };
    };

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

    it('lists the plan and the map of 1950 with their short names and the selected one', async () => {
        const bilgi = seciciBilgisi(showing(plan));
        expect(bilgi).toMatchObject({
            index: I1950, tur: 'kart', baslik: '1950 · Harita ve plan', baslikYil: '1950',
            baslikAd: 'Harita ve plan', sayac: '2 görüntüden 1’i açık', tumu: null, tumuAc: false, bugun: false
        });
        expect(bilgi.satirlar.map(row => [row.ad, row.kart, row.secili])).toEqual([
            ['Plan', 'Plan', true], ['Ankara haritası', 'Ankara haritası', false]
        ]);
        // Two kinds: "görüntü"; two of a kind are named by their kind (1937, two plans).
        expect(bilgi.kiyas).toEqual({ metin: 'İki görüntüyü karşılaştır', id: harita.id });
        const [plan1937, ikinci1937] = stopByKey('1937').layers;
        expect(seciciBilgisi(showing(plan1937))).toMatchObject({
            tur: 'kart', baslik: '1937 · Planlar', kiyas: { metin: 'İki planı karşılaştır', id: ikinci1937.id }
        });
        // Two maps (r11: a copy where 1950 is two maps, as 1960 was): "Haritalar", "haritayı".
        const { H, ilk, ikinci } = await ikiHaritaYili();
        const iki = H.seciciBilgisi(H.showing(ilk));
        expect(iki).toMatchObject({ tur: 'kart', baslik: '1950 · Haritalar', baslikAd: 'Haritalar' });
        expect(iki.satirlar.map(row => [row.ad, row.kart, row.secili])).toEqual([
            ['Harita', 'Harita', true], ['Ankara haritası', 'Ankara haritası', false]
        ]);
        expect(iki.kiyas).toEqual({ metin: 'İki haritayı karşılaştır', id: ikinci.id });
        expect(bilgi.satirlar[1].kiyas).toEqual({ metin: 'Karşılaştır', pasif: false });
        expect(bilgi.satirlar[0].kiyas).toBe(null);
        // A single-image year has no selector (r11: 1960 too, now).
        expect(seciciBilgisi(showing(stopByKey('1940').layers[0]))).toBe(null);
        expect(seciciBilgisi(showing(stopByKey('1960').layers[0]))).toBe(null);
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
        const tek = { ...showing(plan), nokta: nokta([plan.id]) };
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

    it('names the same year on both sides by language', async () => {
        // r13: 1924 and its Ottoman original share their year again and are told apart by language.
        const ceviri = kiyas([stopByKey('1924').layers[0]], [stopByKey('1924').layers[1]]);
        expect(ayracBilgisi(ceviri).degerMetni(35)).toBe('Sol 1924 Türkçe yüzde 35, sağ 1924 Osmanlıca yüzde 65');
        expect(baslikMetni(ceviri)).toBe('1924 ↔ 1924 · Harita ANKARA');
        // r11: 1950, a plan and a map: told apart by their kind.
        const state = kiyas([plan], [harita]);
        const bilgi = ayracBilgisi(state);
        expect(bilgi.sol.kisa).toBe(`${Y1950.label} · Plan`);
        expect(bilgi.sag.kisa).toBe('1950 · Harita');
        expect(bilgi.sag.bugun).toBe(false);
        expect(bilgi.taraf).toBe('sol');
        expect(bilgi.degerMetni(35)).toBe('Sol 1950 Plan yüzde 35, sağ 1950 Harita yüzde 65');
        expect(bilgi.sol.etiket).toMatch(/^Sol taraf, 1950, Plan\. Cetvel bu tarafı değiştiriyor\.$/);
        expect(baslikMetni(state)).toBe('1950 ↔ 1950 · Harita ANKARA');
        // Two maps, one of them an estimate (r11: the copy, as 1960 was): the nameless one by its
        // place in the year, the other by its name; the estimate spoken "yaklaşık".
        const { H, ilk, ikinci } = await ikiHaritaYili();
        const ikiState = kiyas([ilk], [ikinci], 'sol', H);
        const iki = H.ayracBilgisi(ikiState);
        expect(iki.sol.kisa).toBe('1950 · Harita 1');
        expect(iki.sag.kisa).toBe('~1950 · Ankara haritası');
        expect(iki.degerMetni(35)).toBe('Sol 1950 Harita 1 yüzde 35, sağ yaklaşık 1950 Ankara haritası yüzde 65');
        expect(iki.sol.etiket).toMatch(/^Sol taraf, 1950, Harita\. Cetvel bu tarafı değiştiriyor\.$/);
        expect(H.baslikMetni(ikiState)).toBe('1950 ↔ ~1950 · Harita ANKARA');
    });

    it('[r5] labels a whole year by its year alone, with no count', () => {
        const bilgi = ayracBilgisi(kiyas(of1939, []));
        expect(bilgi.sol.kisa).toBe('1939');
        expect(bilgi.sag.kisa).toBe('Bugün');
    });

    it('labels a side with several years by the years themselves, never "+ 1 yıl"', () => {
        const iki = { ...ILK_DURUM, ...secim('1929'), altta: [secim('1924')], compare: true, sag: null, taraf: 'sol' };
        expect(ayracBilgisi(iki).sol.kisa).toBe('1924 + 1929');
        const uc = { ...iki, altta: [secim('1924'), secim('1934')], ...secim('1940') };
        expect(ayracBilgisi(uc).sol.kisa).not.toMatch(/yıl/);
        expect(ayracBilgisi(uc).sol.kisa.split(' + ')).toHaveLength(3);
    });

    it('keeps "Bugün" on the right by default', async () => {
        const bilgi = ayracBilgisi(kiyas([plan], []));
        // r11: a year of two kinds names the kind; a year of one kind is just the year (the copy).
        expect(bilgi.sol.kisa).toBe(`${Y1950.label} · Plan`);
        expect(bilgi.sag).toMatchObject({ kisa: 'Bugün', bugun: true });
        const { H, ilk } = await ikiHaritaYili();
        expect(H.ayracBilgisi(kiyas([ilk], [], 'sol', H)).sol.kisa).toBe('1950');
    });

    it('marks the images open on the other side in the selector and the list', () => {
        const state = kiyas([plan], [harita], 'sag');
        const bilgi = seciciBilgisi(state);
        expect(bilgi.baslik).toBe(`${Y1950.label} · Harita ve plan`);
        // Already side by side: no "İki görüntüyü karşılaştır".
        expect(bilgi.kiyas).toBe(null);
        expect(bilgi.bugun).toBe(true);
        expect(bilgi.satirlar[0].kiyas).toEqual({ metin: 'Solda açık', pasif: true });
        expect(bilgi.satirlar[1].secili).toBe(true);
        expect(katmanBasligi(state).taraf).toBe('Sağ taraf');
        const rows = katmanGruplari(state).flatMap(group => group.satirlar);
        expect(rows.find(row => row.id === harita.id).secili).toBe(true);
        expect(rows.find(row => row.id === plan.id)).toMatchObject({ secili: false });
        expect(kunyeBilgisi(state)).toMatchObject({ taraf: 'Sağ', ad: 'Ankara haritası' });
    });

    it('counts the images of both sides on the layers button', () => {
        expect(araclarBilgisi(ILK_DURUM)).toEqual({ sayi: 0, etiket: 'Katmanlar' });
        expect(araclarBilgisi(showing(...of1939.slice(0, 4)))).toEqual({ sayi: 4, etiket: 'Katmanlar, 4 görüntü açık.' });
        expect(araclarBilgisi(kiyas([plan], [harita]))).toEqual({
            sayi: 2, etiket: 'Katmanlar, toplam 2 görüntü açık. Sol tarafı düzenle.'
        });
    });

    it('says when the three-year limit is reached', () => {
        // r6: nothing is said until the limit is reached.
        expect(katmanBasligi(showing(plan))).toEqual({ taraf: '', alt: '' });
        expect(katmanBasligi(ucYil()).alt).toBe('En fazla 3 yıl birlikte açılabilir.');
    });
});
