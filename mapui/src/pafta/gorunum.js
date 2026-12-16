// What the interface says about a state: the words and rows that the presentational components
// print. Pure functions from a state (durum.js) to props; no events, no map.
import { STOPS, documentTitle, groupNames, groupText, sheetName, ownName, sheetSub, spokenYear, typeName, valueText, yearText } from './katalog';
import { EN_COK, birlikte, coklu, layersOf, noticeOf, ordinalsOf, secimler, stopOf } from './durum';
import { LAYER_CATEGORIES, formatLayerYear } from '../data/layers';
import { getLayerPresentation } from '../utils/layerPresentation';
import { PLAN_NOTE } from '../utils/timeline';

export const GEOREF_NOTE = 'Eski haritalar elle hizalandığı için günümüzle aralarında birkaç metre veya daha fazla fark olabilir.';
export const TOGETHER_NOTE = 'Bu yılın görüntüleri birlikte gösteriliyor. Üst üste geldikleri yerde küçük olan üstte durur.';
export const HEPSI = 'hepsi';

export const UYARI_METNI = {
    hata: { metin: 'Görüntü yüklenemedi.', dugme: 'Yeniden dene' },
    disarida: { metin: 'Bu görüntü ekranın dışında kaldı.', dugme: 'Göster' }
};

const FILTER_NAMES = { map: 'Haritalar', plan: 'Planlar', aerialPhoto: 'Fotoğraflar' };

export const SEKMELER = [
    { id: null, ad: 'Tümü' },
    ...LAYER_CATEGORIES.map(category => ({ id: category.id, ad: FILTER_NAMES[category.id] || category.label }))
];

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

const secimAdi = secim => (butunYil(secim)
    ? groupText(secim.stop.layers)
    : sheetName(secim.layers[0]));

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

// The rows of the visibility card: the top selection first.
export function katmanlarBilgisi(state) {
    return secimler(state).slice().reverse().map(secim => {
        const ad = secimAdi(secim);
        return {
            index: secim.index,
            yil: secimYili(secim),
            ad,
            opacity: secim.opacity,
            etiket: `${secimYiliSesli(secim)}, ${ad}`
        };
    });
}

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

function satir(layer, state, current = state.sheets.includes(layer.id)) {
    return { id: layer.id, ad: sheetName(layer), alt: sheetSub(layer), current };
}

// The chooser of a stop with several sheets: a list to pick one from. A year that can be shown
// together starts with "Hepsi birlikte"; exactly one row is current (R2).
export function seciciBilgisi(state) {
    const stop = stopOf(state);
    const together = birlikte(state);
    const rows = stop.layers.map(layer => satir(layer, state, !together && state.sheets.includes(layer.id)));
    if (stop.together) rows.unshift({ id: HEPSI, ad: 'Hepsi birlikte', alt: groupText(stop.layers), current: together });
    return {
        baslik: stop.kind === 'undated'
            ? `Tarihi bilinmeyen ${stop.count} görüntü`
            : `${stop.year} yılından ${stop.count} görüntü`,
        satirlar: rows
    };
}

// The rows shared by "Tüm katmanlar" and the add-a-year drawer. The second adds the action of
// each row and a whole-year row before the first sheet of every together stop. `arti`: the
// rows of "Tüm katmanlar" also carry a plus that lays their year on the map over the others,
// while there is room for one more year and theirs is not there yet.
function tumuSatirlari(state, ekle = false, arti = false) {
    const visible = secimler(state);
    const yer = arti && visible.length < EN_COK;
    const currentIds = new Set(visible.flatMap(secim => secim.sheets));
    const lowerIds = new Set(visible.slice(0, -1).flatMap(secim => secim.sheets));
    const visibleStops = new Set(visible.map(secim => secim.index));
    let adet = 0;

    const stopRows = (stop, index) => {
        const layers = stop.layers.filter(layer => !state.filter || layer.category === state.filter);
        adet += layers.length;
        const rows = [];
        if (ekle && !state.filter && stop.together && layers.length) {
            const ekranda = visibleStops.has(index);
            const ad = 'Hepsi birlikte';
            rows.push({
                id: `yil-${stop.key}`,
                ids: stop.layers.map(layer => layer.id),
                yil: stop.label,
                ad,
                alt: groupText(stop.layers),
                ...(ekranda ? { ekranda: true } : { ekle: true }),
                etiket: `${spoke(stop.label)}, ${ad}, ${ekranda ? 'ekranda' : 'ekle'}`
            });
        }
        layers.forEach(layer => {
            const row = {
                ...satir(layer, state, currentIds.has(layer.id)),
                yil: layer.year === null ? '—' : formatLayerYear(layer)
            };
            if (lowerIds.has(layer.id)) row.altta = true;
            if (ekle) {
                const ekranda = visibleStops.has(index);
                if (ekranda) row.ekranda = true;
                else row.ekle = true;
                row.etiket = `${spokenYear(stop, layer)}, ${sheetName(layer)}, ${ekranda ? 'ekranda' : 'ekle'}`;
            }
            if (yer && !visibleStops.has(index)) {
                row.arti = `${spokenYear(stop, layer)}, ${sheetName(layer)}, ${visible.length ? 'üstüne ekle' : 'haritaya ekle'}`;
            }
            rows.push(row);
        });
        return rows;
    };

    const dated = [];
    STOPS.forEach((stop, index) => {
        if (stop.kind === 'year') dated.push(...stopRows(stop, index));
    });
    const undated = [];
    STOPS.forEach((stop, index) => {
        if (stop.kind === 'undated') undated.push(...stopRows(stop, index));
    });
    return {
        sayiMetni: `${adet} görüntü`,
        satirlar: undated.length ? [...dated, { ara: 'Tarihsiz' }, ...undated] : dated
    };
}

// "Tüm katmanlar": by year, the undated ones last under their own heading.
export function tumuBilgisi(state) {
    return tumuSatirlari(state);
}

// The line over the list: which years are on the map, top first, and how many more may join.
// `duzenle`: several years are there, the visibility card can change or remove them.
export function yillarBilgisi(state) {
    const visible = secimler(state);
    if (!visible.length) return { metin: `+ ile en fazla ${EN_COK} yılı üst üste açabilirsin.`, duzenle: false };
    const yillar = visible.slice().reverse().map(secimYili).join(', ');
    const kalan = EN_COK - visible.length;
    if (visible.length === 1) {
        return { metin: `Haritada ${yillar}. + ile üstüne başka yıl ekle, en fazla ${EN_COK}.`, duzenle: false };
    }
    return {
        metin: `Haritada ${yillar}. ${kalan ? `${kalan} yıl daha eklenebilir.` : `En fazla ${EN_COK} yıl.`}`,
        duzenle: true
    };
}

// The rows of "Tüm katmanlar" with their plus, and the line about the years on the map.
export function katmanListesi(state) {
    return { ...tumuSatirlari(state, false, true), yillar: yillarBilgisi(state) };
}

export function ekleBilgisi(state) {
    return tumuSatirlari(state, true);
}

const tarih = layer => (layer.year === null
    ? 'tarihi bilinmiyor'
    : layer.yearApproximate ? `yaklaşık ${layer.year}` : String(layer.year));

// The info card (R2): one sheet reads as a short label, "type · year", and its notes;
// a year together lists its sheets. The original scan is not offered (owner's decision).
// What the title does not say yet: the kind, a date that is not a plain year. '' when the title
// says it all ("2018 · Hava fotoğrafı").
function ekBilgi(layer, title) {
    const type = typeName(layer);
    const said = title.toLocaleLowerCase('tr').includes(type.toLocaleLowerCase('tr'));
    const line = [said ? '' : type, layer.year !== null && !layer.yearApproximate ? '' : tarih(layer)]
        .filter(Boolean).join(' · ');
    return line.charAt(0).toLocaleUpperCase('tr') + line.slice(1);
}

export function bilgiBilgisi(state) {
    const sheets = layersOf(state);
    if (!sheets.length) return { baslik: '', kunye: '', liste: null, notlar: [] };
    const planNote = sheets.some(layer => layer.category === 'plan') ? [PLAN_NOTE] : [];
    if (coklu(state)) {
        const all = secimler(state);
        const anyPlan = all.some(secim => secim.layers.some(layer => layer.category === 'plan'));
        return {
            baslik: 'Ekrandaki görüntüler',
            kunye: '',
            liste: all.slice().reverse().map(secim => {
                const stop = secim.stop;
                if (butunYil(secim)) {
                    return {
                        id: stop.key,
                        ad: `${stop.label} · ${groupText(stop.layers)}`,
                        tur: groupNames(stop)
                    };
                }
                const [layer] = secim.layers;
                return {
                    id: stop.key,
                    ad: `${yearText(stop, layer)} · ${sheetName(layer)}`,
                    tur: ownName(layer) ? typeName(layer) : ''
                };
            }),
            notlar: [...(anyPlan ? [PLAN_NOTE] : []), GEOREF_NOTE]
        };
    }
    if (birlikte(state)) {
        const stop = stopOf(state);
        return {
            baslik: `${stop.label} · ${groupText(stop.layers)}`,
            kunye: '',
            liste: stop.layers.map(layer => ({
                id: layer.id,
                ad: sheetName(layer),
                tur: ownName(layer) ? typeName(layer) : ''
            })),
            notlar: [TOGETHER_NOTE, ...planNote, GEOREF_NOTE]
        };
    }
    const [layer] = sheets;
    const title = getLayerPresentation(layer).title.replace("'", '’');
    return {
        baslik: title,
        kunye: ekBilgi(layer, title),
        liste: null,
        notlar: [...planNote, GEOREF_NOTE]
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
