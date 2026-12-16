// Maps the Pafta interface state to and from the app's existing version-1 share link.
// Reading a link yields the flat camera, up to three year selections with their own opacities,
// the swipe divider and the place-names switch; writing builds the same format through
// serializeMapUrlState. A single selection keeps the old format (including y= for a together
// year); several selections list one token per year in l, bottom first, the ruler's last.
import { parseMapUrlState, serializeMapUrlState } from '../utils/mapUrlState';
import { EN_COK } from './durum';
import { KATALOG, STOPS, layerById, stopIndexOf, stopIndexByKey } from './katalog';
import { adOf, kimlikOf } from './baglantiAdi';

// One sheet is written by its short name (`l=1939-kizilay`), which also says its year. Links
// from before the short names list catalog ids; both are read. A whole together year in a
// multi-year link is written `yil-1939`, which only a together stop accepts.
const YIL_PREFIX = 'yil-';
const YAZILAN = KATALOG.map(layer => adOf(layer.id));
const YIL_TOKENS = STOPS.filter(stop => stop.together).map(stop => `${YIL_PREFIX}${stop.key}`);
const OKUNAN = [...YAZILAN, ...YIL_TOKENS, ...KATALOG.map(layer => layer.id)];
const OKUNAN_SET = new Set(OKUNAN);

// [R2] Alone, a year shown together is written as the year alone (`y=1939`), never as a list
// of its sheets: the group is the catalog's, and the link must survive a sheet added to that
// year. Its opacity and divider then travel in two keys of their own, `o=70` and `c=s40`,
// because the version-1 format ties both to listed layers.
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

// Raw l tokens in listed order, with each token's own opacity. parseMapUrlState drops a repeated
// exact token, but a repeated stop must keep its last occurrence and opacity.
function readTokenList(hash) {
    const raw = rawParam(hash, 'l');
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
        if (index === -1 || !STOPS[index].together) return null;
        return { index, whole: true, sheetId: null, opacity: token.opacity };
    }
    const layer = layerById(kimlikOf(token.name));
    if (!layer) return null;
    const index = stopIndexOf(layer);
    if (index === -1) return null;
    return { index, whole: false, sheetId: layer.id, opacity: token.opacity };
}

function selectionOfGroup(group) {
    const stop = STOPS[group.index];
    const whole = group.whole || (stop.together && group.listed.size > 1);
    const sheets = whole ? stop.pile.map(layer => layer.id) : [group.lastSheet];
    return { index: group.index, sheets, opacity: group.opacity };
}

// One selection per stop, placed where its last token stands and with that token's opacity.
function readSelections(hash) {
    const groups = new Map();
    readTokenList(hash).map(tokenEntry).filter(Boolean).forEach((entry, position) => {
        let group = groups.get(entry.index);
        if (!group) {
            group = {
                index: entry.index,
                position,
                opacity: entry.opacity,
                whole: false,
                listed: new Set(),
                lastSheet: null
            };
            groups.set(entry.index, group);
        }
        group.position = position;
        group.opacity = entry.opacity;
        if (entry.whole) {
            group.whole = true;
        } else {
            group.listed.add(entry.sheetId);
            group.lastSheet = entry.sheetId;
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

function legacyResult(hash, parsed, view, labels, { stop, sheets }) {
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
    return { view, stop, sheets, opacity, divider, labels, altta: [] };
}

function multiResult(parsed, view, labels, selections) {
    const top = selections[selections.length - 1];
    const stop = top ? top.index : null;
    let divider = null;
    if (parsed.viewMode === 'swipe' && stop !== null) {
        divider = clampedDivider(parsed.comparePosition);
    }
    return {
        view,
        stop,
        sheets: top ? top.sheets : [],
        opacity: top && top.opacity !== 100 ? top.opacity : null,
        divider,
        labels,
        altta: selections
            .slice(0, -1)
            .map(({ index, sheets, opacity }) => ({ index, sheets, opacity }))
    };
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
    const labels = Boolean(parsed.labelsVisible);

    // Today has no sheets of its own, so c=t must win over any layers listed in the old link.
    if (parsed.viewMode === 'today') {
        return { view, stop: null, sheets: [], opacity: null, divider: null, labels, altta: [] };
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
        return legacyResult(hash, parsed, view, labels, legacy);
    }
    return multiResult(parsed, view, labels, readSelections(hash));
}

function multiToken(selection) {
    const stop = STOPS[selection.index];
    if (stop && stop.together && selection.sheets.length > 1) return `${YIL_PREFIX}${stop.key}`;
    return adOf(selection.sheets[selection.sheets.length - 1]);
}

function writeMulti(view, selections, { compare, divider, labels }) {
    const tokens = selections.map(multiToken);
    const opacity = {};
    selections.forEach((selection, position) => {
        const value = selection.opacity === undefined ? 100 : selection.opacity;
        if (value !== 100) opacity[tokens[position]] = value;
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
        comparePosition: Math.round(divider),
        labelsVisible: Boolean(labels)
    }, { layerIds: tokens });
}

export function yazBaglanti({
    view,
    stop,
    sheets = [],
    opacity = 100,
    altta = [],
    compare = false,
    divider = 50,
    labels = false
} = {}) {
    const lower = sheets.length ? altta.filter(secim => secim.index !== stop) : [];
    if (lower.length > 0) {
        return writeMulti(view, [...lower, { index: stop, sheets, opacity }], { compare, divider, labels });
    }

    const opacityById = {};
    if (opacity !== 100) {
        sheets.forEach(id => {
            opacityById[adOf(id)] = opacity;
        });
    }

    const stopData = stop === null || stop === undefined ? null : STOPS[stop];
    if (sheets.length > 1 && stopData && stopData.kind === 'year') {
        const base = serializeMapUrlState({
            zoom: view.zoom,
            lat: view.center[1],
            lng: view.center[0],
            bearing: view.bearing || 0,
            pitch: view.pitch || 0,
            openLayers: [],
            opacity: {},
            activeYear: stopData.year,
            viewMode: 'normal',
            comparePosition: 50,
            labelsVisible: false
        });
        return [
            base,
            opacity !== 100 ? `o=${opacity}` : null,
            compare ? `c=s${Math.round(divider)}` : null,
            labels ? 'n=1' : null
        ].filter(Boolean).join('&');
    }
    const viewMode = compare && sheets.length > 0 ? 'swipe' : 'normal';

    return serializeMapUrlState({
        zoom: view.zoom,
        lat: view.center[1],
        lng: view.center[0],
        bearing: view.bearing || 0,
        pitch: view.pitch || 0,
        openLayers: sheets.map(adOf),
        opacity: opacityById,
        activeYear: !sheets.length && stopData && stopData.kind === 'year' ? stopData.year : null,
        viewMode,
        comparePosition: Math.round(divider),
        labelsVisible: Boolean(labels)
    }, { layerIds: YAZILAN });
}
