// What the interface says about a state: the words and rows that the presentational components
// print. Pure functions from a state (durum.js) to props; no events, no map.
import {
    STOPS, documentTitle, groupNames, groupText, listeAdi, sameYearWord, sheetName, sheetSub, shortType,
    sideWord, spokenYear, typeName, valueText, yearText
} from './katalog';
import { kapsam } from './kapsam';
import {
    EN_COK, acikGoruntuler, cizilenler, coklu, comparing, duzen, layersOf, noticeOf, opakOf, sagda,
    secimler, stopOf
} from './durum';
import { LAYER_CATEGORIES } from '../data/layers';

export const UYARI_METNI = {
    hata: { metin: 'Görüntü yüklenemedi.', dugme: 'Yeniden dene' },
    disarida: { metin: 'Bu görüntü ekranın dışında kaldı.', dugme: 'Göster' }
};

// A selection is a whole year when it has more than one sheet.
const butunYil = secim => secim.sheets.length > 1;

const spoke = text => text.replace(/^~\s*/, 'yaklaşık ');
const lower = text => text.toLocaleLowerCase('tr-TR');

// "1’i", "2’si", "4’ü": the possessive a Turkish number takes ("5 görüntüden 4’ü açık").
const BIRLER = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'];
const ONLAR = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
export function iyelik(n) {
    if (n === 0) return '0’ı';
    let ek = 'ü'; // yüz, bin
    if (n % 10) ek = BIRLER[n % 10];
    else if (n % 100) ek = ONLAR[Math.floor(n / 10) % 10];
    return `${n}’${ek}`;
}

// "2 görüntüden 1’i açık": how many of a year's images are on the map (of toplam offered).
export const sayacMetni = (stop, acik, toplam = stop.count) => `${toplam} görüntüden ${iyelik(acik)} açık`;

// The images of a year the selector offers: all of them, or while a point query is open only
// those that hold the point (E.6: "Eşleşmeyen görüntü yıl seçicisinde gösterilmez").
export function sunulanlar(state, stop) {
    if (!stop || !stop.layers) return [];
    const idler = state && state.nokta && Array.isArray(state.nokta.idler) ? new Set(state.nokta.idler) : null;
    return idler ? stop.layers.filter(layer => idler.has(layer.id)) : stop.layers;
}

// How many of the offered images are open.
const acikSunulan = (sunulan, sheets) => sheets.filter(sheet => sunulan.some(layer => layer.id === sheet.id)).length;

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
    return state.sheets.length > 1 ? stop.label : yearText(stop, layersOf(state)[0]);
}

// ---- the two sides of a comparison ---------------------------------------------------------

// The years of each side, bottom first: the left is the ordinary state, the right one year or
// none (today).
function taraflar(state) {
    const sag = comparing(state) && state.sag
        ? [{
            index: state.sag.index,
            sheets: state.sag.sheets,
            stop: STOPS[state.sag.index],
            layers: state.sag.sheets.map(id => STOPS[state.sag.index].layers.find(layer => layer.id === id)).filter(Boolean)
        }].filter(secim => secim.layers.length)
        : [];
    return { sol: secimler(state), sag };
}

// What sets one side's year apart: the same year on both sides asks for the catalog's
// comparison names ("Türkçe", "Osmanlıca"), two years only for what tells a sheet of a year
// with several kinds apart ("Kızılay", "Plan"). Several sheets of a year are just the year
// (r5: "1939", never "1939 · 5 fotoğraf").
function ayirici(secim, karsi) {
    const { stop, layers } = secim;
    if (layers.length > 1) return '';
    const [layer] = layers;
    if (karsi && karsi.index === secim.index) {
        return sameYearWord(stop, layer, karsi.layers.length === 1 ? karsi.layers[0] : null);
    }
    return sideWord(stop, layer);
}

const tekYil = side => (side.length === 1 ? side[0] : null);

// The short label by the divider: "1924", "1924 · Türkçe", "1939", "1924 + 1925" (every year
// open on that side, oldest first; never a count such as "+ 1 yıl").
function kisaEtiket(side, other) {
    if (!side.length) return 'Bugün';
    const top = side[side.length - 1];
    if (side.length > 1) return side.map(secimYili).join(' + ');
    const word = ayirici(top, tekYil(other));
    return word ? `${secimYili(top)} · ${word}` : secimYili(top);
}

// A side as the ruler reads it out: "1924 Türkçe", "1939 · 4 hava fotoğrafı", "1924 + 1939".
function baslikParcasi(side, other) {
    if (!side.length) return 'Bugün';
    if (side.length > 1) return side.map(secimYili).join(' + ');
    const [secim] = side;
    if (secim.layers.length > 1) return `${secim.stop.label} · ${groupText(secim.layers)}`;
    const word = ayirici(secim, tekYil(other));
    return word ? `${secimYili(secim)} ${word}` : secimYili(secim);
}

// A side read out: "1924, Şehir Haritası (Türkçe)", "Bugün".
function uzunAd(side) {
    if (!side.length) return 'Bugün';
    const top = side[side.length - 1];
    const ad = top.layers.length > 1 ? groupText(top.layers) : sheetName(top.layers[0]);
    const alt = side.length > 1 ? `, altta ${birlestir(side.slice(0, -1).reverse().map(secimYiliSesli))}` : '';
    return `${secimYiliSesli(top)}, ${ad}${alt}`;
}

// A side in the divider's spoken value: "1924 Türkçe", "Bugün".
const sesliParca = (side, other) => spoke(baslikParcasi(side, other)).replace(' · ', ' ');

/*
 * The divider's words: the two side labels, what each says to a screen reader, and the
 * slider's value.
 *   { sol: { kisa, etiket }, sag: { kisa, etiket }, taraf, degerMetni(divider) }
 */
export function ayracBilgisi(state) {
    const { sol, sag } = taraflar(state);
    const taraf = state.taraf === 'sag' ? 'sag' : 'sol';
    const etiket = (ad, side, kendi) => `${ad} taraf, ${uzunAd(side)}. ${taraf === kendi
        ? 'Cetvel bu tarafı değiştiriyor.'
        : 'Bu tarafı değiştir.'}`;
    const solSesli = sesliParca(sol, sag);
    const sagSesli = sesliParca(sag, sol);
    return {
        sol: { kisa: kisaEtiket(sol, sag), etiket: etiket('Sol', sol, 'sol') },
        sag: { kisa: kisaEtiket(sag, sol), etiket: etiket('Sağ', sag, 'sag'), bugun: !sag.length },
        taraf,
        degerMetni: divider => {
            const solPay = Math.round(divider);
            return `Sol ${solSesli} yüzde ${solPay}, sağ ${sagSesli} yüzde ${100 - solPay}`;
        }
    };
}

// ---- title, ruler, caption -----------------------------------------------------------------

// A side in the tab title is its year only: "1924", "1924 + 1939", "Bugün".
const baslikYili = side => (side.length ? side.map(secimYili).join(' + ') : 'Bugün');

export function baslikMetni(state) {
    if (comparing(state)) {
        const { sol, sag } = taraflar(state);
        return `${baslikYili(sol)} ↔ ${baslikYili(sag)} · Harita ANKARA`;
    }
    if (!coklu(state)) return documentTitle(stopOf(state), layersOf(state));
    return `${secimler(state).map(secimYili).join(' + ')} · Harita ANKARA`;
}

// The spoken value of the ruler for the side it changes, with the lower years as a closing
// sentence. A year of several images says how many of them are open.
export function cetvelMetni(state) {
    const duz = duzen(state);
    const stop = stopOf(duz);
    const sheets = layersOf(duz);
    let taban = valueText(stop, sheets);
    const sunulan = sunulanlar(state, stop);
    if (sheets.length && sunulan.length > 1) {
        const ad = sheets.length > 1 ? groupText(sheets) : sheetName(sheets[0]);
        const yil = sheets.length > 1 ? spoke(stop.label) : spokenYear(stop, sheets[0]);
        taban = `${yil}, ${ad}. ${sayacMetni(stop, acikSunulan(sunulan, sheets), sunulan.length)}.`;
    }
    if (!coklu(duz)) return taban;
    return `${taban.replace(/\.?$/, '.')} ${alttaCumlesi(duz, true)}`;
}

// The caption in the band, for the side the ruler changes. Several images of a year: what
// they are, then their names. secilebilir: the year has images to choose from (the selector).
export function kunyeBilgisi(state) {
    const duz = duzen(state);
    const stop = stopOf(duz);
    const sheets = layersOf(duz);
    const taraf = comparing(state) ? (sagda(state) ? 'Sağ' : 'Sol') : '';
    if (!sheets.length) {
        return { yil: 'Bugün', ad: 'Uydu görüntüsü', alt: 'Günümüz Ankara’sı', secilebilir: false, taraf, etiket: '' };
    }
    const cok = coklu(duz);
    const sonuna = metin => (cok ? `${metin} ${alttaCumlesi(duz, true)}` : metin);
    const sunulan = sunulanlar(state, stop);
    const secilebilir = sunulan.length > 1;
    const sayac = secilebilir ? ` ${sayacMetni(stop, acikSunulan(sunulan, sheets), sunulan.length)}. Görüntü seç.` : '';
    if (sheets.length > 1) {
        const ad = groupText(sheets);
        return {
            yil: stop.label,
            ad,
            // In the catalogue's order, whatever order the sheets are drawn in (D.6).
            alt: cok ? alttaMetni(duz) : groupNames(stop.layers.filter(layer => sheets.some(sheet => sheet.id === layer.id))),
            secilebilir,
            taraf,
            etiket: sonuna(`${spoke(stop.label)}, ${lower(ad)}.${sayac}`)
        };
    }
    const [first] = sheets;
    const ad = sheetName(first);
    return {
        yil: yearText(stop, first),
        ad,
        alt: cok ? alttaMetni(duz) : sheetSub(first),
        secilebilir,
        taraf,
        etiket: sonuna(`${spokenYear(stop, first)}, ${ad}.${sayac}`)
    };
}

// ---- the year selector ---------------------------------------------------------------------

// [r5] A whole year shown together is a strip of pictures, north to south; a year whose sheets
// take turns is a row of cards in the catalogue's order.
const kuzey = layer => {
    const koseler = kapsam(layer);
    return koseler ? koseler.reduce((sum, point) => sum + point[1], 0) / koseler.length : 0;
};

// The strip's heading: the kind of its pictures ("Hava fotoğrafları"), or the mix without its
// numbers ("Harita ve hava fotoğrafı").
function seritBasligi(layers) {
    const kinds = new Set(layers.map(layer => layer.category));
    if (kinds.size === 1) {
        const kind = LAYER_CATEGORIES.find(category => kinds.has(category.id));
        if (kind) return kind.label;
    }
    const sade = groupText(layers).replace(/\d+\s+/g, '').trim();
    return sade.charAt(0).toLocaleUpperCase('tr-TR') + sade.slice(1);
}

// The cards' heading after the year: the name the year's first sheet shares with its comparison
// names ("Şehir Haritası (Türkçe)"), otherwise the kind ("Planlar").
function kartBasligi(stop) {
    const [first] = stop.layers;
    if (first && first.ad && first.kiyasAd) return first.ad;
    return seritBasligi(stop.layers);
}

// A card's name: the name read off the sheet where it is not the heading ("Şehir Haritası (Osmanlıca)"),
// otherwise its comparison name ("Türkçe", "Yenişehir"), otherwise its own name or kind.
function kartAdi(layer, baslik) {
    if (layer.ad && layer.ad !== baslik) return layer.ad;
    return layer.kiyasAd || sheetName(layer);
}

// "İki haritayı karşılaştır": the object of the button.
const BELIRTME = { harita: 'haritayı', plan: 'planı', 'fotoğraf': 'fotoğrafı' };
const ikisi = layers => (new Set(layers.map(layer => layer.category)).size === 1
    ? BELIRTME[lower(shortType(layers[0]))] || 'görüntüyü'
    : 'görüntüyü');

/*
 * The year selector of the side being edited, or null when its year offers one image:
 *   { index, tur: 'serit' | 'kart', baslik, baslikYil, baslikAd, sayac, acik,
 *     tumu: { acik, ids } | null, tumuAc, bugun, kiyas: { metin, id } | null, satirlar: [row] }
 *   row  { id, ad, kart, tur, secili, kapali, ekranda, disarida, kiyas: { metin, pasif } | null }
 * baslik is the whole heading ("Hava fotoğrafları", "1924 · Şehir Haritası (Türkçe)"); baslikYil
 * and baslikAd its two parts ('' and the name on a strip). tumuAc: "Tümünü aç" is offered (a
 * strip with a closed picture). ekranda: the sheet is open and shows on the map (state.ekranda,
 * kept by denetim.js). kiyas: the cards' "İki haritayı karşılaştır", the other sheet of a year of
 * two. sayac is only spoken. disarida(layer) says whether an image lies out of sight (the map
 * knows). While a point query is open only the images that hold the point are offered, and
 * tumu.ids names them (E.6).
 */
export function seciciBilgisi(state, { disarida = () => false } = {}) {
    const duz = duzen(state);
    const stop = STOPS[duz.index];
    if (!stop) return null;
    const sunulan = sunulanlar(state, stop);
    if (sunulan.length < 2) return null;
    const suzulmus = sunulan.length !== stop.layers.length;
    const sagTaraf = sagda(state);
    const { sol, sag } = taraflar(state);
    const karsiIds = new Set((sagTaraf ? sol : sag).flatMap(secim => secim.sheets));
    const karsiMetni = sagTaraf ? 'Solda açık' : 'Sağda açık';
    const acik = sunulan.filter(layer => duz.sheets.includes(layer.id)).length;
    const ekranda = new Set(Array.isArray(state.ekranda) ? state.ekranda : []);
    const tur = stop.together ? 'serit' : 'kart';
    const baslikYil = tur === 'kart' ? stop.label : '';
    const baslikAd = tur === 'kart' ? kartBasligi(stop) : seritBasligi(stop.layers);
    const sirali = tur === 'serit'
        ? sunulan.slice().sort((a, b) => kuzey(b) - kuzey(a))
        : sunulan;
    let kiyas = null;
    if (tur === 'kart' && sunulan.length === 2) {
        const secili = sunulan.filter(layer => duz.sheets.includes(layer.id));
        const other = sunulan.find(layer => !duz.sheets.includes(layer.id));
        if (secili.length === 1 && other && !karsiIds.has(other.id)) {
            kiyas = { metin: `İki ${ikisi(sunulan)} karşılaştır`, id: other.id };
        }
    }
    return {
        index: duz.index,
        tur,
        baslik: baslikYil ? `${baslikYil} · ${baslikAd}` : baslikAd,
        baslikYil,
        baslikAd,
        sayac: sayacMetni(stop, acik, sunulan.length),
        acik,
        tumu: stop.together
            ? { acik: acik === sunulan.length && duz.sheets.length === acik, ids: suzulmus ? sunulan.map(layer => layer.id) : null }
            : null,
        tumuAc: stop.together && acik < sunulan.length,
        bugun: sagTaraf && Boolean(state.sag),
        kiyas,
        satirlar: sirali.map(layer => {
            const secili = duz.sheets.includes(layer.id);
            const yil = yearText(stop, layer);
            let satirKiyas = null;
            if (karsiIds.has(layer.id)) satirKiyas = { metin: karsiMetni, pasif: true };
            else if (!secili) satirKiyas = { metin: 'Karşılaştır', pasif: false };
            return {
                id: layer.id,
                ad: sheetName(layer),
                kart: kartAdi(layer, baslikAd),
                tur: yil === stop.label ? typeName(layer) : `${typeName(layer)} · ${yil}`,
                secili,
                kapali: !secili,
                ekranda: secili && ekranda.has(layer.id),
                disarida: Boolean(disarida(layer)),
                kiyas: satirKiyas
            };
        })
    };
}

// ---- notices -------------------------------------------------------------------------------

function tekUyariMetni(tur, sayi, basarisiz) {
    if (sayi <= 1) return UYARI_METNI[tur].metin;
    if (tur === 'disarida') return 'Görüntüler ekranın dışında kaldı.';
    return basarisiz >= sayi ? 'Görüntüler yüklenemedi.' : `${basarisiz} görüntü yüklenemedi.`;
}

export function uyariBilgisi(state) {
    const tur = noticeOf(state);
    if (!tur) return { tur: null, metin: '', dugme: '' };
    const dugme = UYARI_METNI[tur].dugme;
    const { sol, sag } = taraflar(state);
    const listed = [...sol, ...sag];
    if (listed.length <= 1) {
        return { tur, metin: tekUyariMetni(tur, acikGoruntuler(state).length, state.failed), dugme };
    }
    if (tur === 'disarida') {
        return { tur, metin: 'Görüntüler ekranın dışında kaldı.', dugme };
    }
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

// ---- the layers button and list ------------------------------------------------------------

// The layers button: how many images are open on both sides, and what it says.
export function araclarBilgisi(state) {
    const sayi = acikGoruntuler(state).length;
    if (comparing(state)) {
        return {
            sayi,
            etiket: `Katmanlar, toplam ${sayi} görüntü açık. ${sagda(state) ? 'Sağ' : 'Sol'} tarafı düzenle.`
        };
    }
    return { sayi, etiket: sayi ? `Katmanlar, ${sayi} görüntü açık.` : 'Katmanlar' };
}

// The heading of the list: the side being edited while comparing, and (r6) the limit of years,
// said only once it is reached ('' otherwise; the list prints it by "Hepsini kapat").
export function katmanBasligi(state) {
    const karsilastir = comparing(state);
    const duz = duzen(state);
    const taraf = karsilastir ? (sagda(state) ? 'Sağ taraf' : 'Sol taraf') : '';
    return {
        taraf,
        alt: secimler(duz).length >= EN_COK ? `En fazla ${EN_COK} yıl birlikte açılabilir.` : ''
    };
}

/*
 * The list of layers (Katmanlar.jsx): the three kinds as tabs, one row per sheet by date, the
 * undated ones last. Rows belong to the side being edited; a sheet open on the other side says
 * so. Every row carries its own sheet's strength; etkin marks the topmost open image.
 *   row { id, yil, yilSesli, ad, tur, tarihsiz, secili, opak, index, etkin, digerTaraf }
 * [r6] The date leads the row; ad is the sheet's own name or '' (katalog.js listeAdi), tur the
 * kind in lower case, spoken where there is no name ("1960 harita"). Within one stop the exact
 * dates come before the approximate ones, so a date reads as one block.
 */
export const PLAN_KISA = 'İmar planları önerilen düzenlemeyi gösterir, gerçekleşmiş kenti değil.';

export function katmanGruplari(state) {
    const duz = duzen(state);
    const visible = secimler(duz);
    const secimOf = id => visible.find(secim => secim.sheets.includes(id)) || null;
    const drawn = cizilenler(duz);
    const ustteki = drawn.length ? drawn[drawn.length - 1].id : null;
    const { sol, sag } = taraflar(state);
    const sagTaraf = sagda(state);
    const karsiIds = new Set(comparing(state) ? (sagTaraf ? sol : sag).flatMap(secim => secim.sheets) : []);
    const karsiMetni = sagTaraf ? 'Solda açık' : 'Sağda açık';
    const rows = STOPS.flatMap((stop, index) => stop.layers.map((layer, sira) => ({ stop, index, layer, sira })));
    const undatedLast = (a, b) => (a.stop.kind === 'undated') - (b.stop.kind === 'undated')
        || a.index - b.index
        || Boolean(a.layer.yearApproximate) - Boolean(b.layer.yearApproximate)
        || a.sira - b.sira;
    return LAYER_CATEGORIES.map(category => ({
        id: category.id,
        ad: category.label,
        not: category.id === 'plan' ? PLAN_KISA : null,
        satirlar: rows
            .filter(row => row.layer.category === category.id)
            .sort(undatedLast)
            .map(({ stop, index, layer }) => {
                const tarihsiz = stop.kind === 'undated';
                return {
                    id: layer.id,
                    yil: tarihsiz ? null : yearText(stop, layer),
                    yilSesli: tarihsiz ? null : spokenYear(stop, layer),
                    ad: listeAdi(layer),
                    tur: lower(typeName(layer)),
                    tarihsiz,
                    secili: Boolean(secimOf(layer.id)),
                    opak: opakOf(state, layer.id),
                    index,
                    etkin: layer.id === ustteki,
                    digerTaraf: karsiIds.has(layer.id) ? karsiMetni : null
                };
            })
    })).filter(group => group.satirlar.length);
}
