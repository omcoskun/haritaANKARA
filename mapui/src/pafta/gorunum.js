// What the interface says about a state: the words and rows that the presentational components
// print. Pure functions from a state (durum.js) to props; no events, no map.
import { STOPS, documentTitle, groupNames, groupText, sheetName, sheetSub, spokenYear, valueText, yearText } from './katalog';
import { birlikte, coklu, layersOf, noticeOf, ordinalsOf, secimler, stopOf } from './durum';
import { LAYER_CATEGORIES } from '../data/layers';

export const UYARI_METNI = {
    hata: { metin: 'Görüntü yüklenemedi.', dugme: 'Yeniden dene' },
    disarida: { metin: 'Bu görüntü ekranın dışında kaldı.', dugme: 'Göster' }
};

// A selection is a whole year when it has more than one sheet.
const butunYil = secim => secim.sheets.length > 1;

const spoke = text => text.replace(/^~\s*/, 'yaklaşık ');

// The printed and spoken short year of a selection.
const secimYili = secim => (butunYil(secim)
    ? secim.stop.label
    : yearText(secim.stop, secim.layers[0]));

const secimYiliSesli = secim => (butunYil(secim)
    ? spoke(secim.stop.label)
    : spokenYear(secim.stop, secim.layers[0]));

const birlestir = items => (items.length > 1
    ? `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`
    : items[0] || '');

// Lower selections, nearest to the top one first.
const altYillar = (state, sesli = false) => secimler(state)
    .slice(0, -1)
    .reverse()
    .map(secim => (sesli ? secimYiliSesli(secim) : secimYili(secim)));

const alttaLar = (state, sesli = false) => `Altta ${birlestir(altYillar(state, sesli))}`;

export const alttaMetni = state => (coklu(state) ? alttaLar(state) : '');

const alttaCumlesi = (state, sesli = false) => `${alttaLar(state, sesli)}.`;

// The year of the sheets on the map, as printed; '' for today.
export function yilMetni(state) {
    if (coklu(state)) return 'Geçmiş';
    const stop = stopOf(state);
    if (stop.kind === 'today') return '';
    return birlikte(state) ? stop.label : yearText(stop, layersOf(state)[0]);
}

export function baslikMetni(state) {
    if (!coklu(state)) return documentTitle(stopOf(state), layersOf(state));
    return `${secimler(state).map(secimYili).join(' + ')} — Harita Ankara`;
}

// The spoken value of the ruler, with the lower years as a closing sentence.
export function cetvelMetni(state) {
    const taban = valueText(stopOf(state), layersOf(state));
    if (!coklu(state)) return taban;
    return `${taban.replace(/\.?$/, '.')} ${alttaCumlesi(state, true)}`;
}

// The caption in the band. A year together: what it is made of, then the names (R2).
export function kunyeBilgisi(state) {
    const stop = stopOf(state);
    const sheets = layersOf(state);
    if (!sheets.length) {
        return { yil: 'Bugün', ad: 'Uydu görüntüsü', alt: 'Günümüz Ankara’sı', secilebilir: false };
    }
    const cok = coklu(state);
    const sonuna = metin => (cok ? `${metin.replace(/\.?$/, '.')} ${alttaCumlesi(state)}` : metin);
    if (birlikte(state)) {
        const ad = groupText(stop.layers);
        return {
            yil: stop.label,
            ad,
            alt: cok ? alttaMetni(state) : groupNames(stop),
            secilebilir: true,
            sayi: 'Hepsi',
            etiket: sonuna(`${spoke(stop.label)}, ${ad.toLocaleLowerCase('tr-TR')} birlikte gösteriliyor. Görüntü seç`)
        };
    }
    const [first] = sheets;
    const ad = sheetName(first);
    const place = ordinalsOf(state)[0] + 1;
    return {
        yil: yearText(stop, first),
        ad,
        alt: cok ? alttaMetni(state) : sheetSub(first),
        secilebilir: stop.count > 1,
        sayi: `${place}/${stop.count}`,
        etiket: sonuna(`${spokenYear(stop, first)}, ${ad}. ${stop.count} görüntüden ${place}. Başka görüntü seç`)
    };
}

function tekUyariMetni(tur, sayi, basarisiz) {
    if (sayi <= 1) return UYARI_METNI[tur].metin;
    if (tur === 'disarida') return 'Görüntüler ekranın dışında kaldı.';
    return basarisiz >= sayi ? 'Görüntüler yüklenemedi.' : `${basarisiz} görüntü yüklenemedi.`;
}

export function uyariBilgisi(state) {
    const tur = noticeOf(state);
    if (!tur) return { tur: null, metin: '', dugme: '' };
    const dugme = UYARI_METNI[tur].dugme;
    if (!coklu(state)) {
        return { tur, metin: tekUyariMetni(tur, state.sheets.length, state.failed), dugme };
    }
    if (tur === 'disarida') {
        return { tur, metin: 'Görüntüler ekranın dışında kaldı.', dugme };
    }
    const listed = secimler(state);
    const failedIds = state.failedIds || [];
    const visibleIds = new Set(listed.flatMap(secim => secim.sheets));
    const failedSelections = listed.filter(secim => secim.sheets.some(id => failedIds.includes(id)));
    const idsMissing = !failedIds.length || failedIds.some(id => !visibleIds.has(id));
    if (!idsMissing && failedSelections.length === 1) {
        const secim = failedSelections[0];
        const metin = secim.stop.kind === 'undated'
            ? 'Tarihsiz görüntü yüklenemedi.'
            : `${secimYili(secim)} görüntüsü yüklenemedi.`;
        return { tur, metin, dugme };
    }
    return { tur, metin: `${state.failed || failedIds.length} görüntü yüklenemedi.`, dugme };
}

// The list of layers (Katmanlar.jsx): the three kinds as groups, one row per sheet by year, the
// undated ones last. A ticked row carries the strength of its year and the year's stop index.
export const PLAN_KISA = 'İmar planları önerilen düzenlemeyi gösterir, gerçekleşmiş kenti değil.';

export function katmanGruplari(state) {
    const visible = secimler(state);
    const secimOf = id => visible.find(secim => secim.sheets.includes(id)) || null;
    const rows = STOPS.flatMap((stop, index) => stop.layers.map(layer => ({ stop, index, layer })));
    const undatedLast = (a, b) => (a.stop.kind === 'undated') - (b.stop.kind === 'undated') || a.index - b.index;
    return LAYER_CATEGORIES.map(category => ({
        id: category.id,
        ad: category.label,
        not: category.id === 'plan' ? PLAN_KISA : null,
        satirlar: rows
            .filter(row => row.layer.category === category.id)
            .sort(undatedLast)
            .map(({ stop, index, layer }) => {
                const secim = secimOf(layer.id);
                return {
                    id: layer.id,
                    yil: stop.kind === 'undated' ? null : yearText(stop, layer),
                    ad: stop.kind === 'undated' ? `${sheetName(layer)} (tarihsiz)` : sheetName(layer),
                    secili: Boolean(secim),
                    opak: secim ? secim.opacity : 100,
                    index
                };
            })
    })).filter(group => group.satirlar.length);
}
