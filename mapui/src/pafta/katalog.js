// The catalog as the time ruler sees it: one stop per distinct year, an undated pile in front
// and "Bugün" at the end, plus the words the interface prints and speaks about a sheet.
import { layers as KATALOG, LAYER_CATEGORIES, formatLayerYear } from '../data/layers';
import { buildTimeline, categoryShortLabel, candidateDisplayName } from '../utils/timeline';
import { pileOf } from './grup';
import { AYARLAR } from './ayarlar';
import { siraliAd } from './romen';

export { KATALOG };

export const TODAY_KEY = 'bugun';
export const UNDATED_KEY = 'tarihsiz';

/*
 * stop: { key, kind: 'undated' | 'year' | 'today', label, tick?, year, layers, count }
 *   label  what the handle and the caption say ("1940", "~1930", "Tarihsiz", "Bugün")
 *   tick   what the scale prints under the stop when it differs from the label ("?")
 *   pile   the sheets in drawing order: largest first (lowest), smallest on top
 *   together  a year whose sheets show different ground opens with all of them at once (grup.js);
 *          the undated sheets share no moment and always take turns
 *   sira   r13 (haritaBasina): every sheet is a stop of its own, in catalog order within its
 *          year; the first keeps the year ("1924"), the next ones count on (sira 2, 3 …).
 *          A year's first stop has sira 1 when the year has more than one sheet, else none.
 *          r15: the count is printed as a Roman numeral, "1924 II" (romen.js); the key, and
 *          with it the share link, stays "1924-2".
 */
export function buildStops(catalog, haritaBasina = AYARLAR.haritaBasinaDurak) {
    const stops = [];
    const undated = catalog.filter(layer => layer.year === null);
    if (undated.length) {
        stops.push({ key: UNDATED_KEY, kind: 'undated', label: 'Tarihsiz', tick: '?', year: null, layers: undated, count: undated.length, pile: pileOf(undated).sheets, together: false });
    }
    buildTimeline(catalog).forEach(group => {
        if (haritaBasina) {
            group.layers.forEach((layer, n) => {
                stops.push({
                    key: n === 0 ? String(group.year) : `${group.year}-${n + 1}`,
                    kind: 'year',
                    year: group.year,
                    label: siraliAd(`${layer.yearApproximate ? '~' : ''}${group.year}`, n + 1),
                    layers: [layer],
                    count: 1,
                    pile: [layer],
                    together: false,
                    ...(group.layers.length > 1 ? { sira: n + 1 } : {})
                });
            });
            return;
        }
        const pile = pileOf(group.layers);
        stops.push({
            key: String(group.year),
            kind: 'year',
            year: group.year,
            label: `${group.layers.every(layer => layer.yearApproximate) ? '~' : ''}${group.year}`,
            layers: group.layers,
            count: group.layers.length,
            pile: pile.sheets,
            together: pile.together
        });
    });
    stops.push({ key: TODAY_KEY, kind: 'today', label: 'Bugün', year: null, layers: [], count: 0, pile: [], together: false });
    return stops;
}

export const STOPS = buildStops(KATALOG);
export const TODAY = STOPS.length - 1;

const BY_ID = new Map(KATALOG.map(layer => [layer.id, layer]));

export const layerById = id => BY_ID.get(id) || null;

export function stopIndexOf(layer, stops = STOPS) {
    return layer ? stops.findIndex(stop => stop.layers.includes(layer)) : -1;
}

export function stopIndexByKey(key, stops = STOPS) {
    return stops.findIndex(stop => stop.key === key);
}

// ---- words ----------------------------------------------------------------------------------

export const typeName = layer => categoryShortLabel(layer.category);

// The sheet's own name without its year, or '' when it has none ("1967" is just "Harita"). A
// name read off the sheet itself (`ad` in data/layers.js) comes first.
export function ownName(layer) {
    if (layer.ad) return layer.ad;
    if (layer.kisaAd) return layer.kisaAd;
    const display = String(layer.displayName || '');
    if (/\d{4}'lar/.test(display)) return display.replace("'", '’');
    const name = candidateDisplayName(layer);
    return name === typeName(layer) ? '' : name;
}

// What a row or the caption calls the sheet: its own name, otherwise its type.
export const sheetName = layer => ownName(layer) || typeName(layer);

// The line under the name: the type, but only when the name above is not the type already.
export const sheetSub = layer => (ownName(layer) ? typeName(layer) : '');

// [r6] Words that only say what a sheet is and where: "Ankara haritası", "Plan", "Hava
// fotoğrafı" name nothing in a list that is already sorted by kind.
const GENEL_SOZCUKLER = new Set([
    'ankara', 'ankara’nın', 'harita', 'haritası', 'haritaları', 'plan', 'planı', 'planları',
    'hava', 'fotoğraf', 'fotoğrafı', 'fotoğrafları'
]);

const yalnizYil = name => /^~?\s*\d{4}(’|')?(lar|ler|lı|li|lu|lü)?$/i.test(name);
const genelAd = name => name
    .toLocaleLowerCase('tr-TR')
    .split(/\s+/)
    .every(word => GENEL_SOZCUKLER.has(word));

// [r6] The name a row of the layers list prints after the date: the sheet's own name, or ''
// when its name only repeats the year ("1960’lar") or says the kind and the city ("Ankara
// haritası"). The type is never printed as a name; the list's tabs already say it.
export function listeAdi(layer) {
    const name = ownName(layer).trim();
    if (!name || yalnizYil(name) || genelAd(name)) return '';
    return name;
}

export function yearText(stop, layer) {
    if (stop.kind === 'today') return 'Bugün';
    if (stop.kind === 'undated') return 'Tarihsiz';
    return layer ? formatLayerYear(layer) : stop.label;
}

// The year as it is spoken: "~1930" is printed, "yaklaşık 1930" is read out.
export function spokenYear(stop, layer) {
    return yearText(stop, layer).replace(/^~\s*/, 'yaklaşık ');
}

const lower = text => text.toLocaleLowerCase('tr-TR');
const capital = text => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

// [R2] What a group is made of: "3 hava fotoğrafı", "2 plan", "Harita ve hava fotoğrafı".
export function groupText(layers) {
    const parts = LAYER_CATEGORIES
        .map(category => layers.filter(layer => layer.category === category.id))
        .filter(list => list.length);
    if (!parts.length) return '';
    if (parts.length === 1) return `${parts[0].length} ${lower(typeName(parts[0][0]))}`;
    const words = parts.map(list => `${list.length > 1 ? `${list.length} ` : ''}${lower(typeName(list[0]))}`);
    return capital(`${words.slice(0, -1).join(', ')} ve ${words[words.length - 1]}`);
}

// [R2] The sheets of a group by name, in list order: "Ulus · Yenişehir · Kızılay". Takes the
// sheets that are open, or a whole stop.
export const groupNames = sheets => (Array.isArray(sheets) ? sheets : sheets.layers).map(sheetName).join(' · ');

// More than one sheet on the map can only be a year shown together (R2.3).
const isGroup = sheets => Boolean(sheets) && sheets.length > 1;

// What the ruler says to a screen reader for a stop and the sheets shown on it.
export function valueText(stop, sheets) {
    if (stop.kind === 'today' || !sheets || !sheets.length) return 'Bugün, uydu görüntüsü';
    if (isGroup(sheets)) return `${stop.label.replace(/^~\s*/, 'yaklaşık ')}, ${lower(groupText(sheets))} birlikte.`;
    const layer = sheets[0];
    const name = ownName(layer);
    let text = `${spokenYear(stop, layer)}, ${typeName(layer)}${name ? `: ${name}` : ''}`;
    if (stop.count > 1) text += `, ${stop.count} görüntüden ${stop.layers.indexOf(layer) + 1}.`;
    return text;
}

export function documentTitle(stop, sheets) {
    if (stop.kind === 'today' || !sheets || !sheets.length) return 'Harita ANKARA';
    // Only the year changes in the tab: "1957 · Harita ANKARA".
    return `${isGroup(sheets) ? stop.label : yearText(stop, sheets[0])} · Harita ANKARA`;
}

// "37 görüntü, en eskisi 1924." Some sheets have no date, so no range
// is claimed for all of them.
export function hintText(stops = STOPS, total = KATALOG.length) {
    const years = stops.filter(stop => stop.kind === 'year');
    if (!years.length) return '';
    return `${total} görüntü, en eskisi ${years[0].year}.`;
}

// ---- names for the two sides of a comparison --------------------------------------------

// The short type a comparison label uses: "Harita", "Plan", "Fotoğraf".
export const shortType = layer => (layer.category === LAYER_CATEGORIES[2].id ? 'Fotoğraf' : typeName(layer));

const mixedTypes = stop => new Set(stop.layers.map(layer => layer.category)).size > 1;

// What tells one sheet of a year from the others when the other side shows another year:
// a photograph's place, the type where a year mixes them, otherwise nothing ("1924").
export function sideWord(stop, layer) {
    if (stop.count < 2) return '';
    if (layer.category === LAYER_CATEGORIES[2].id && ownName(layer)) return ownName(layer);
    return mixedTypes(stop) ? shortType(layer) : '';
}

// What tells two sheets of the same year apart: the catalog's own comparison name first, then
// the place of a photograph, the type where they differ, the sheet's name, and last its place in
// the year's list ("Harita 2").
export function sameYearWord(stop, layer, other) {
    if (layer.kiyasAd) return layer.kiyasAd;
    if (layer.category === LAYER_CATEGORIES[2].id && ownName(layer)) return ownName(layer);
    if (other && other.category !== layer.category) return shortType(layer);
    if (ownName(layer) && (!other || ownName(other) !== ownName(layer))) return ownName(layer);
    return `${typeName(layer)} ${stop.layers.indexOf(layer) + 1}`;
}

// Sheets are drawn largest first, so that a small sheet is never buried under a large one.
export function drawOrder(sheets) {
    const area = layer => (layer.bounds ? (layer.bounds[2] - layer.bounds[0]) * (layer.bounds[3] - layer.bounds[1]) : 0);
    return sheets.slice().sort((a, b) => area(b) - area(a));
}

// ---- the selector ---------------------------------------------------------------------------

const EYLEMLER = {
    [LAYER_CATEGORIES[0].id]: 'Harita seç',
    [LAYER_CATEGORIES[1].id]: 'Plan seç',
    [LAYER_CATEGORIES[2].id]: 'Bölge seç'
};

// [r5] What the caption offers under the name of a year with several images: "Bölge seç" for
// aerial photographs, "Harita seç" for maps, "Plan seç" for plans; null for a year with a single
// image (nothing to pick). A year that mixes kinds is named by its first sheet's kind. Takes a
// stop, a stop's key ("1939") or a year (1939).
export function seciciEylemi(yil, stops = STOPS) {
    const stop = yil && typeof yil === 'object' ? yil : stops.find(item => item.key === String(yil));
    if (!stop || !stop.layers || stop.layers.length < 2) return null;
    return EYLEMLER[stop.layers[0].category] || null;
}
