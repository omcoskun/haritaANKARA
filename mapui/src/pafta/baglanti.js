// Maps the Pafta interface state to and from the app's existing version-1 share link.
// Reading a link yields the flat camera, up to three year selections with their own opacities
// and the swipe divider; writing builds the same format through serializeMapUrlState. A single
// sheet is listed by its short name; every other selection lists one token per sheet in l,
// bottom first, a whole together year as yil-<key>. Each token carries its own sheet's
// strength. The right side of a comparison of two old years is listed the same way in r.
import { parseMapUrlState, serializeMapUrlState } from '../utils/mapUrlState';
import { EN_COK } from './durum';
import { KATALOG, STOPS, layerById, stopIndexOf, stopIndexByKey } from './katalog';
import { ESKI_AD_LISTESI, adOf, kimlikOf } from './baglantiAdi';

// One sheet is written by its short name (`l=1939-kizilay`), which also says its year. Links
// from before the short names list catalog ids; both are read. A whole together year is
// written `yil-1939`, which only a together stop accepts.
const YIL_PREFIX = 'yil-';
const YAZILAN = KATALOG.map(layer => adOf(layer.id));
// r13: where every sheet has a stop of its own, an old whole-year link opens the year's first.
const YIL_TOKENS = [...new Set(STOPS.filter(stop => stop.together || stop.sira === 1).map(stop => `${YIL_PREFIX}${stop.key}`))];
const OKUNAN = [...YAZILAN, ...ESKI_AD_LISTESI, ...YIL_TOKENS, ...KATALOG.map(layer => layer.id)];
const OKUNAN_SET = new Set(OKUNAN);

// Old year-only links wrote a year alone as `y=1939`, with its opacity and divider in keys of
// their own, `o=70` and `c=s40`, because the version-1 format ties both to listed layers. They
// stay readable through rawParam; new links never write `y=` or `o=`.
function rawParam(hash, key) {
    const body = String(hash || '').replace(/^#/, '');
    const found = body.split('&').find(part => part.split('=')[0] === key);
    return found === undefined ? null : decodeURIComponent(found.slice(key.length + 1));
}

const roundOpacity = value => Math.round(Math.min(100, Math.max(10, value)) / 5) * 5;
const clampedDivider = value => Math.round(Math.min(95, Math.max(5, value)));

const shareOpacity = raw => {
    const value = Number(raw);
    if (raw === null || raw === '' || !Number.isFinite(value)) return null;
    const rounded = roundOpacity(value);
    return rounded === 100 ? null : rounded;
};

function readOpacity(parsed, sheets) {
    if (sheets.length === 0) return null;
    const lastId = sheets[sheets.length - 1];
    const token = Object.keys(parsed.opacity).find(name => kimlikOf(name) === lastId);
    const raw = token === undefined ? 100 : parsed.opacity[token];
    const rounded = roundOpacity(raw);
    return rounded === 100 ? null : rounded;
}

// Raw l (or r) tokens in listed order, with each token's own opacity. parseMapUrlState drops a
// repeated exact token, but a repeated stop must keep its last occurrence and opacity.
function readTokenList(hash, key = 'l') {
    const raw = rawParam(hash, key);
    if (typeof raw !== 'string' || raw === '') return [];
    const tokens = [];
    raw.split(',').forEach(entry => {
        const trimmed = entry.trim();
        if (!trimmed) return;
        const star = trimmed.indexOf('*');
        const name = star === -1 ? trimmed : trimmed.slice(0, star).trim();
        if (!name || !OKUNAN_SET.has(name)) return;
        let opacity = 100;
        if (star !== -1) {
            const rawOpacity = trimmed.slice(star + 1).trim();
            const value = rawOpacity === '' ? NaN : Number(rawOpacity);
            // A broken opacity is ignored (back to 100); out-of-range numbers are clamped.
            if (Number.isFinite(value)) opacity = roundOpacity(value);
        }
        tokens.push({ name, opacity });
    });
    return tokens;
}

function tokenEntry(token) {
    if (token.name.startsWith(YIL_PREFIX)) {
        const index = stopIndexByKey(token.name.slice(YIL_PREFIX.length));
        if (index === -1) return null;
        const stop = STOPS[index];
        if (stop.sira === 1) return { index, whole: false, sheetId: stop.layers[0].id, opacity: token.opacity };
        if (!stop.together) return null;
        return { index, whole: true, sheetId: null, opacity: token.opacity };
    }
    const layer = layerById(kimlikOf(token.name));
    if (!layer) return null;
    const index = stopIndexOf(layer);
    if (index === -1) return null;
    return { index, whole: false, sheetId: layer.id, opacity: token.opacity };
}

// The listed sheets of a stop once each: pile order when it is a whole together stop, else
// catalog order, the same order the year keeps them in.
function orderedSheets(stop, ids) {
    const listed = new Set(ids);
    if (stop.together && listed.size === stop.layers.length) {
        return stop.pile.map(layer => layer.id);
    }
    return stop.layers.map(layer => layer.id).filter(id => listed.has(id));
}

function selectionOfGroup(group) {
    const stop = STOPS[group.index];
    const sheets = group.whole
        ? stop.pile.map(layer => layer.id)
        : orderedSheets(stop, Array.from(group.listed));
    return { index: group.index, sheets, opacity: group.opacity, opak: group.opak };
}

// One selection per stop, placed where its last token stands and with that token's opacity;
// opak holds every listed sheet's own strength (100 included, a later token wins).
function readSelections(hash, key = 'l') {
    const groups = new Map();
    readTokenList(hash, key).map(tokenEntry).filter(Boolean).forEach((entry, position) => {
        let group = groups.get(entry.index);
        if (!group) {
            group = {
                index: entry.index,
                position,
                opacity: entry.opacity,
                whole: false,
                listed: new Set(),
                opak: {}
            };
            groups.set(entry.index, group);
        }
        group.position = position;
        group.opacity = entry.opacity;
        if (entry.whole) {
            group.whole = true;
            STOPS[entry.index].layers.forEach(layer => { group.opak[layer.id] = entry.opacity; });
        } else {
            group.listed.add(entry.sheetId);
            group.opak[entry.sheetId] = entry.opacity;
        }
    });
    return Array.from(groups.values())
        .sort((a, b) => a.position - b.position)
        .map(selectionOfGroup)
        .slice(-EN_COK);
}

// Old single-year links pick one year: an explicit cl sheet, a matching active year, or the top
// listed layer. `byYear` says y= chose the stop, so such links stay single-year as before.
function legacyChoice(openLayers, activeYear, leftLayer) {
    let stop = null;
    let sheets = [];
    let byYear = false;

    const leftStop = stopIndexOf(leftLayer);
    if (leftStop !== -1) {
        stop = leftStop;
        sheets = [leftLayer.id];
    }

    if (stop === null && activeYear !== null) {
        const yearStop = stopIndexByKey(String(activeYear));
        if (yearStop !== -1) {
            const matching = openLayers.filter(id => stopIndexOf(layerById(id)) === yearStop);
            if (matching.length > 0) {
                stop = yearStop;
                sheets = matching;
                byYear = true;
            }
        }
    }

    if (stop === null && openLayers.length > 0) {
        const topStop = stopIndexOf(layerById(openLayers[openLayers.length - 1]));
        if (topStop !== -1) {
            stop = topStop;
            sheets = openLayers.filter(id => stopIndexOf(layerById(id)) === topStop);
        }
    }

    if (stop === null && activeYear !== null) {
        const yearStop = stopIndexByKey(String(activeYear));
        if (yearStop !== -1) {
            stop = yearStop;
            sheets = [];
            byYear = true;
        }
    }

    // A year that takes turns shows only its top (last listed) sheet; a together year keeps
    // the URL order so linkedSheets() expands it into the complete pile.
    if (stop !== null && sheets.length > 1 && !STOPS[stop].together) {
        sheets = [sheets[sheets.length - 1]];
    }
    return { stop, sheets, byYear };
}

function legacyResult(hash, parsed, view, { stop, sheets }) {
    let divider = null;
    if (parsed.viewMode === 'swipe' && stop !== null) {
        divider = clampedDivider(parsed.comparePosition);
    }
    let opacity = readOpacity(parsed, sheets);
    if (stop !== null && !sheets.length) {
        opacity = shareOpacity(rawParam(hash, 'o'));
        const swipe = /^s(\d+(\.\d+)?)?$/.exec(rawParam(hash, 'c') || '');
        if (swipe) divider = clampedDivider(swipe[1] === undefined ? 50 : Number(swipe[1]));
    }
    return { view, stop, sheets, opacity, divider, altta: [] };
}

// The right side of a comparison: one year, the last one listed in r.
function readRight(hash) {
    const selections = readSelections(hash, 'r');
    const last = selections[selections.length - 1];
    if (!last || !last.sheets.length) return null;
    return { index: last.index, sheets: last.sheets, opak: last.opak };
}

function multiResult(hash, parsed, view, selections) {
    const top = selections[selections.length - 1];
    const stop = top ? top.index : null;
    let divider = null;
    if (parsed.viewMode === 'swipe' && stop !== null) {
        divider = clampedDivider(parsed.comparePosition);
    }
    const opak = {};
    selections.forEach(selection => Object.assign(opak, selection.opak));
    const result = {
        view,
        stop,
        sheets: top ? top.sheets : [],
        opacity: top && top.opacity !== 100 ? top.opacity : null,
        divider,
        altta: selections
            .slice(0, -1)
            .map(({ index, sheets, opacity }) => ({ index, sheets, opacity })),
        opak
    };
    const right = divider === null ? null : readRight(hash);
    if (right) {
        result.sag = { index: right.index, sheets: right.sheets };
        Object.assign(opak, right.opak);
    }
    return result;
}

export function okuBaglanti(hash) {
    const parsed = parseMapUrlState(hash, { layerIds: OKUNAN });
    if (!parsed) return null;

    // A flat, north-up view carries no turn or tilt at all.
    const view = {
        center: [parsed.lng, parsed.lat],
        zoom: parsed.zoom,
        ...(parsed.bearing && { bearing: parsed.bearing }),
        ...(parsed.pitch && { pitch: parsed.pitch })
    };

    // Today has no sheets of its own, so c=t must win over any layers listed in the old link.
    if (parsed.viewMode === 'today') {
        return { view, stop: null, sheets: [], opacity: null, divider: null, altta: [] };
    }

    const openLayers = Array.from(new Set(
        parsed.openLayers.filter(name => !name.startsWith(YIL_PREFIX)).map(kimlikOf)
    ));

    // An explicit cl is the visited side of an old swipe; compareLeftLayerId also defaults to
    // the top layer when cl is absent, so the raw parameter tells the two cases apart.
    const explicitLeft = rawParam(hash, 'cl');
    const rawLeft = parsed.viewMode === 'swipe' ? explicitLeft : null;
    const leftLayer = rawLeft === null ? null : layerById(kimlikOf(rawLeft));
    const legacy = legacyChoice(openLayers, parsed.activeYear, leftLayer);

    if (explicitLeft !== null || legacy.byYear) {
        return legacyResult(hash, parsed, view, legacy);
    }
    return multiResult(hash, parsed, view, readSelections(hash));
}

// A sheet's strength: its own entry, else the one value its year had in older links.
const strengthOf = (opak, fallback) => id => {
    if (opak && Number.isFinite(opak[id])) return opak[id];
    return fallback === undefined ? 100 : fallback;
};

// The tokens of one year with each sheet's strength: the whole of a together year as yil-<key>
// when all its sheets are equally strong, else a token per sheet.
function yearTokens(selection, strength) {
    const stop = STOPS[selection.index];
    const sheets = Array.isArray(selection.sheets) ? selection.sheets : [];
    const listed = new Set(sheets);
    const whole = stop && stop.together && sheets.length === stop.layers.length
        && stop.layers.every(layer => listed.has(layer.id));
    const values = sheets.map(strength);
    if (whole && values.every(value => value === values[0])) {
        return [{ token: `${YIL_PREFIX}${stop.key}`, value: values[0] }];
    }
    return sheets.map((id, position) => ({ token: adOf(id), value: values[position] }));
}

const rightParam = (sag, opak) => yearTokens(sag, strengthOf(opak))
    .map(({ token, value }) => (value === 100 ? token : `${token}*${roundOpacity(value)}`))
    .join(',');

function writeMulti(view, selections, { compare, divider, opak }) {
    const tokens = [];
    const opacity = {};
    selections.forEach(selection => {
        const strength = strengthOf(opak, selection.opacity);
        yearTokens(selection, strength).forEach(({ token, value }) => {
            tokens.push(token);
            if (value !== 100) opacity[token] = value;
        });
    });
    return serializeMapUrlState({
        zoom: view.zoom,
        lat: view.center[1],
        lng: view.center[0],
        bearing: view.bearing || 0,
        pitch: view.pitch || 0,
        openLayers: tokens,
        opacity,
        activeYear: null,
        viewMode: compare ? 'swipe' : 'normal',
        comparePosition: Math.round(divider)
    }, { layerIds: tokens });
}

/*
 * yazBaglanti({ view, stop, sheets, altta, opak, compare, divider, sag })
 *   opak     percent by sheet id (missing: 100); older callers may give one opacity for the
 *            ruler's year and one per lower year instead
 *   sag      the right side of a comparison, { index, sheets }, or null for today
 */
export function yazBaglanti(options = {}) {
    const hash = writeLeft(options);
    const { sag, compare = false, sheets = [], opak } = options;
    if (!compare || !sheets.length || !sag || !Array.isArray(sag.sheets) || !sag.sheets.length || !STOPS[sag.index]) {
        return hash;
    }
    return `${hash}&r=${rightParam(sag, opak)}`;
}

function writeLeft({
    view,
    stop,
    sheets = [],
    opacity = 100,
    altta = [],
    compare = false,
    divider = 50,
    opak
} = {}) {
    const lower = sheets.length ? altta.filter(secim => secim.index !== stop) : [];
    if (lower.length > 0 || sheets.length > 1) {
        return writeMulti(view, [...lower, { index: stop, sheets, opacity }], { compare, divider, opak });
    }

    const strength = strengthOf(opak, opacity);
    const opacityById = {};
    sheets.forEach(id => {
        if (strength(id) !== 100) opacityById[adOf(id)] = strength(id);
    });

    const viewMode = compare && sheets.length > 0 ? 'swipe' : 'normal';

    return serializeMapUrlState({
        zoom: view.zoom,
        lat: view.center[1],
        lng: view.center[0],
        bearing: view.bearing || 0,
        pitch: view.pitch || 0,
        openLayers: sheets.map(adOf),
        opacity: opacityById,
        activeYear: null,
        viewMode,
        comparePosition: Math.round(divider)
    }, { layerIds: YAZILAN });
}
