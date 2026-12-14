// Ankara place search. Everything is local: the curated places list in data/places.json is
// searched in the browser, so no geocoding service is called and no query leaves the device.
import placesData from '../data/places.json';
import { MAP_CONSTANTS } from '../Constants';

export const PLACES = placesData.places;
export const PLACES_ABOUT = placesData._about;

export const PLACE_KIND_LABELS = {
    'ilçe': 'İlçe',
    'semt': 'Semt',
    'mahalle': 'Mahalle',
    'yapı': 'Yapı',
    'alan': 'Alan',
    'dere': 'Dere'
};

// Kinds that describe a wider area open at a wider zoom.
const DISTRICT_ZOOM = 12.5;
const PLACE_ZOOM = 15;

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

export function placesWithinBounds(places = PLACES, bounds = MAP_CONSTANTS.MAX_BOUNDS) {
    return places.filter(place => place && isInsideBounds(place.center, bounds));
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

function bestRank(place, foldedQuery) {
    const candidates = [place.name, ...(Array.isArray(place.aliases) ? place.aliases : [])];
    return candidates.reduce((best, candidate) => {
        const rank = matchRank(foldTurkish(candidate), foldedQuery);
        return rank < best ? rank : best;
    }, Infinity);
}

// Matches the name and the aliases. Ties go to the shorter, then alphabetically earlier name.
export function searchPlaces(places = PLACES, query, {
    maxResults = 8,
    bounds = MAP_CONSTANTS.MAX_BOUNDS
} = {}) {
    const foldedQuery = foldTurkish(query);
    if (!foldedQuery) return [];

    return placesWithinBounds(places, bounds)
        .map(place => ({ place, rank: bestRank(place, foldedQuery) }))
        .filter(result => Number.isFinite(result.rank))
        .sort((a, b) => {
            if (a.rank !== b.rank) return a.rank - b.rank;
            if (a.place.name.length !== b.place.name.length) {
                return a.place.name.length - b.place.name.length;
            }
            return a.place.name.localeCompare(b.place.name, 'tr');
        })
        .slice(0, Math.max(0, maxResults))
        .map(result => result.place);
}

// Semts, neighbourhoods and buildings are viewed close up; a whole district needs a wider view.
export function zoomForPlaceKind(kind) {
    return kind === 'ilçe' ? DISTRICT_ZOOM : PLACE_ZOOM;
}

export function placeKindLabel(kind) {
    return PLACE_KIND_LABELS[kind] || 'Yer';
}
