// Ankara place search. Everything runs locally on the lazily loaded OpenStreetMap gazetteer
// (see gazetteerService.js): no query leaves the device and no geocoding service is called.
import { MAP_CONSTANTS } from '../Constants';

export const DEFAULT_MAX_RESULTS = 12;

const STREET_TYPE_SET = new Set(['Bulvar', 'Cadde', 'Sokak', 'Yol']);

// Turkish-aware case folding: ı/i/İ/I, ş/s, ğ/g, ü/u, ö/o, ç/c and the circumflexed vowels all
// collapse to their plain ASCII letters. NFD removes the accents (â, î, û) and the dot on İ;
// toLocaleLowerCase('tr') then turns a capital I into ı, which the last map turns into i.
export function foldTurkish(value) {
    if (value === undefined || value === null) return '';
    return String(value)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('tr')
        .replace(/ı/g, 'i')
        .replace(/\s+/g, ' ')
        .trim();
}

// "Karanfil Sokağı" and "Karanfil Sokak" are the same to whoever is looking for it. Works on
// folded text, on whole words only, so a word still being typed is left alone.
const STREET_WORDS = { sokagi: 'sokak', caddesi: 'cadde', bulvari: 'bulvar', yolu: 'yol' };
const plainStreetWords = folded => folded.replace(/(^| )(sokagi|caddesi|bulvari|yolu)(?= |$)/g, (all, before, word) => before + STREET_WORDS[word]);

// Among equals the one nearest to the old city, which the sheets show, comes first.
const CITY = MAP_CONSTANTS.START_VIEW.center;
const distanceToCity = center => (isFinitePoint(center) ? Math.hypot((center[0] - CITY[0]) * 0.77, center[1] - CITY[1]) : Infinity);

function isFinitePoint(center) {
    return Array.isArray(center)
        && center.length === 2
        && center.every(value => typeof value === 'number' && Number.isFinite(value));
}

function isValidBounds(bounds) {
    return Array.isArray(bounds)
        && bounds.length === 4
        && bounds.every(value => typeof value === 'number' && Number.isFinite(value))
        && bounds[0] < bounds[2]
        && bounds[1] < bounds[3];
}

export function isInsideBounds(center, bounds = MAP_CONSTANTS.MAX_BOUNDS) {
    if (!isFinitePoint(center) || !isValidBounds(bounds)) return false;
    const [lng, lat] = center;
    return lng >= bounds[0] && lng <= bounds[2] && lat >= bounds[1] && lat <= bounds[3];
}

export function placesWithinBounds(places = [], bounds = MAP_CONSTANTS.MAX_BOUNDS) {
    return (Array.isArray(places) ? places : []).filter(place => place && isInsideBounds(place.center, bounds));
}

// 0 exact, 1 whole-name prefix, 2 word prefix, 3 substring, Infinity no match.
export function matchRank(foldedText, foldedQuery) {
    if (!foldedText || !foldedQuery) return Infinity;
    if (foldedText === foldedQuery) return 0;
    if (foldedText.startsWith(foldedQuery)) return 1;
    const words = foldedText.split(/[\s\-–—.'’()/]+/).filter(Boolean);
    if (words.some(word => word.startsWith(foldedQuery))) return 2;
    if (foldedText.includes(foldedQuery)) return 3;
    return Infinity;
}

// Same rules as matchRank, written for the hot loop (no split/regex per candidate).
function isWordSeparator(code) {
    return code === 32 // space
        || code === 45 // -
        || code === 46 // .
        || code === 39 // '
        || code === 40 // (
        || code === 41 // )
        || code === 47 // /
        || code === 8211 // –
        || code === 8212 // —
        || code === 8217; // ’
}

function rankKey(key, query) {
    if (key === query) return 0;
    if (key.startsWith(query)) return 1;
    let index = key.indexOf(query);
    if (index === -1) return 4;
    while (index !== -1) {
        if (index > 0 && isWordSeparator(key.charCodeAt(index - 1))) return 2;
        index = key.indexOf(query, index + 1);
    }
    return 3;
}

// Precompute the folded keys (name + alt names) once per loaded entry. Searching then only
// compares plain folded strings.
export function preparePlaces(places = []) {
    return (Array.isArray(places) ? places : []).map(place => {
        const candidates = [place.name, ...(Array.isArray(place.aliases) ? place.aliases : [])];
        const keys = [];
        const seen = new Set();
        candidates.forEach(candidate => {
            const folded = foldTurkish(candidate);
            if (!folded || seen.has(folded)) return;
            seen.add(folded);
            keys.push(folded);
        });
        const nameKey = keys[0] || '';
        const type = place.type || '';
        const street = STREET_TYPE_SET.has(type);
        if (street) {
            keys.slice().forEach(key => {
                const plain = plainStreetWords(key);
                if (!seen.has(plain)) {
                    seen.add(plain);
                    keys.push(plain);
                }
            });
        }
        const rankNumber = typeof place.rank === 'number' && Number.isFinite(place.rank) ? place.rank : 99;
        const nameLength = (street ? plainStreetWords(nameKey) : String(place.name || '')).length;
        return {
            place,
            keys,
            nameKey,
            street,
            rankNumber,
            nameLength,
            distance: distanceToCity(place.center),
            inBounds: isInsideBounds(place.center, MAP_CONSTANTS.MAX_BOUNDS)
        };
    });
}

const preparedArrayCache = new WeakMap();

function toPrepared(places) {
    if (!Array.isArray(places)) return [];
    let prepared = preparedArrayCache.get(places);
    if (!prepared) {
        prepared = preparePlaces(places);
        preparedArrayCache.set(places, prepared);
    }
    return prepared;
}

function cheapLess(a, b) {
    if (a.entry.rankNumber !== b.entry.rankNumber) return a.entry.rankNumber < b.entry.rankNumber;
    if (a.entry.nameLength !== b.entry.nameLength) return a.entry.nameLength < b.entry.nameLength;
    if (a.entry.distance !== b.entry.distance) return a.entry.distance < b.entry.distance;
    return a.entry.nameKey < b.entry.nameKey;
}

function insertTopK(list, item, limit) {
    if (list.length >= limit && !cheapLess(item, list[list.length - 1])) return;
    let low = 0;
    let high = list.length;
    while (low < high) {
        const mid = (low + high) >> 1;
        if (cheapLess(list[mid], item)) low = mid + 1;
        else high = mid;
    }
    list.splice(low, 0, item);
    if (list.length > limit) list.pop();
}

function compareCandidates(a, b) {
    if (a.match !== b.match) return a.match - b.match;
    if (a.entry.rankNumber !== b.entry.rankNumber) return a.entry.rankNumber - b.entry.rankNumber;
    if (a.entry.nameLength !== b.entry.nameLength) return a.entry.nameLength - b.entry.nameLength;
    if (a.entry.distance !== b.entry.distance) return a.entry.distance - b.entry.distance;
    return a.entry.place.name.localeCompare(b.entry.place.name, 'tr');
}

function candidateInBounds(entry, bounds) {
    if (bounds === MAP_CONSTANTS.MAX_BOUNDS) return entry.inBounds;
    return isInsideBounds(entry.place.center, bounds);
}

// Search a prepared index. Ranking: exact > prefix > word-prefix > substring, then rank
// (districts and places before streets), then the shorter name, then the nearer one. Results are capped and at most
// half of them may be streets when non-street matches exist, so streets cannot hide a mahalle.
export function searchPrepared(prepared, query, {
    maxResults = DEFAULT_MAX_RESULTS,
    bounds = MAP_CONSTANTS.MAX_BOUNDS
} = {}) {
    const foldedQuery = foldTurkish(query);
    const streetQuery = plainStreetWords(foldedQuery);
    const limit = Math.max(0, Math.floor(Number(maxResults) || 0));
    if (!foldedQuery || limit === 0 || !Array.isArray(prepared) || prepared.length === 0) return [];

    // Top matches per (match rank 0..3, street / non-street). Only the best `limit` of each
    // bucket can ever reach the final list, which keeps broad queries fast on ~50k entries.
    const buckets = [
        [[], []],
        [[], []],
        [[], []],
        [[], []]
    ];
    for (let index = 0; index < prepared.length; index++) {
        const entry = prepared[index];
        if (!entry.keys.length || !candidateInBounds(entry, bounds)) continue;
        let best = 4;
        const keys = entry.keys;
        const wanted = entry.street ? streetQuery : foldedQuery;
        for (let keyIndex = 0; keyIndex < keys.length; keyIndex++) {
            const rank = rankKey(keys[keyIndex], wanted);
            if (rank < best) {
                best = rank;
                if (best === 0) break;
            }
        }
        if (best === 4) continue;
        insertTopK(buckets[best][entry.street ? 1 : 0], { entry, match: best }, limit);
    }

    const candidates = [];
    for (let rank = 0; rank < 4; rank++) {
        for (let family = 0; family < 2; family++) {
            const list = buckets[rank][family];
            for (let i = 0; i < list.length; i++) candidates.push(list[i]);
        }
    }
    candidates.sort(compareCandidates);

    const hasNonStreet = candidates.some(candidate => !candidate.entry.street);
    const maxStreets = hasNonStreet ? Math.max(1, Math.floor(limit / 2)) : limit;
    const selected = [];
    const skippedStreets = [];
    let streetCount = 0;
    for (let i = 0; i < candidates.length && selected.length < limit; i++) {
        const candidate = candidates[i];
        if (candidate.entry.street) {
            if (streetCount < maxStreets) {
                selected.push(candidate);
                streetCount += 1;
            } else if (skippedStreets.length < limit) {
                skippedStreets.push(candidate);
            }
        } else {
            selected.push(candidate);
        }
    }
    // Places are never hidden by the street limit; if there were fewer places than that limit,
    // top up with the best remaining streets and restore the sorted order.
    if (selected.length < limit) {
        for (let i = 0; i < skippedStreets.length && selected.length < limit; i++) {
            selected.push(skippedStreets[i]);
        }
        selected.sort(compareCandidates);
    }
    return selected.map(candidate => candidate.entry.place);
}

// Convenience wrapper for raw place arrays (tests, one-off searches). Hot paths should call
// preparePlaces() once and use searchPrepared().
export function searchPlaces(places = [], query, options = {}) {
    return searchPrepared(toPrepared(places), query, options);
}

export const ZOOM_BY_TYPE = {
    'İlçe': 12,
    'Şehir': 12,
    'Mahalle': 14.5,
    'Semt': 14.5,
    'Köy': 14.5,
    'Yer': 15.5,
    'Bulvar': 16,
    'Cadde': 16,
    'Sokak': 16,
    'Yol': 16
};

export function zoomForPlaceType(type) {
    return ZOOM_BY_TYPE[type] || 15;
}

export function zoomForPlace(place) {
    if (!place) return 15;
    return zoomForPlaceType(place.type || place.kind);
}

export function placeKindLabel(type) {
    return type || 'Yer';
}
