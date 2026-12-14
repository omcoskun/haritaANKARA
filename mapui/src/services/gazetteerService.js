// The Ankara gazetteer (districts, mahalles, quarters, villages, landmarks and streets) is
// generated from OpenStreetMap by scripts/build-places.mjs and served as two compact JSON
// files from public/data/. It is loaded lazily with fetch() so none of it is bundled into the
// initial JavaScript. Data © OpenStreetMap contributors, ODbL.

export const OSM_ATTRIBUTION = '© OpenStreetMap katkıcıları, ODbL';
export const OSM_ATTRIBUTION_SHORT = '© OpenStreetMap katkıcıları';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
export const OSM_ATTRIBUTION_LINK = `<a href="${OSM_COPYRIGHT_URL}" target="_blank" rel="noopener noreferrer">${OSM_ATTRIBUTION_SHORT}</a>`;
export const STREET_TYPES = new Set(['Bulvar', 'Cadde', 'Sokak', 'Yol']);

const CORE_FILE = 'places-core.json';
const STREETS_FILE = 'places-streets.json';

const KIND_BY_TYPE = {
    'İlçe': 'ilçe',
    'Mahalle': 'mahalle',
    'Semt': 'semt',
    'Köy': 'köy',
    'Şehir': 'şehir',
    'Yer': 'yer',
    'Bulvar': 'bulvar',
    'Cadde': 'cadde',
    'Sokak': 'sokak',
    'Yol': 'yol'
};

export function kindForType(type) {
    return KIND_BY_TYPE[type] || 'yer';
}

export function isStreetType(type) {
    return STREET_TYPES.has(type);
}

// Relative to the document (Vite base is './'), so the data also resolves under /haritaankara/.
export function dataFileUrl(file, baseUrl) {
    const fallbackBase = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL
        ? import.meta.env.BASE_URL
        : './';
    const base = baseUrl === undefined ? fallbackBase : baseUrl;
    const withSlash = String(base || './').endsWith('/') ? String(base || './') : `${base}/`;
    return `${withSlash}data/${file}`;
}

// Decodes the compact array-of-arrays format written by scripts/build-places.mjs.
export function decodeGazetteer(payload) {
    if (!payload || !Array.isArray(payload.fields) || !Array.isArray(payload.rows)) {
        throw new Error('Geçersiz yer verisi');
    }
    const column = {};
    payload.fields.forEach((field, index) => {
        column[field] = index;
    });
    const required = ['name', 'alt', 'type', 'ilce', 'mahalle', 'lon', 'lat', 'rank', 'osm'];
    required.forEach(field => {
        if (typeof column[field] !== 'number') throw new Error(`Yer verisi alanı eksik: ${field}`);
    });
    const types = Array.isArray(payload.types) ? payload.types : [];
    const ilceler = Array.isArray(payload.ilceler) ? payload.ilceler : [];
    const mahalleler = Array.isArray(payload.mahalleler) ? payload.mahalleler : [];
    const places = payload.rows.map(row => {
        const type = types[row[column.type]] || '';
        const altText = row[column.alt];
        const aliases = typeof altText === 'string' && altText
            ? altText.split('|').map(item => item.trim()).filter(Boolean)
            : [];
        const ilceIndex = row[column.ilce];
        const mahalleIndex = row[column.mahalle];
        const osm = String(row[column.osm]);
        return {
            name: String(row[column.name]),
            aliases,
            type,
            kind: kindForType(type),
            ilce: ilceIndex >= 0 ? (ilceler[ilceIndex] || '') : '',
            mahalle: mahalleIndex >= 0 ? (mahalleler[mahalleIndex] || '') : '',
            center: [row[column.lon] / 1e5, row[column.lat] / 1e5],
            rank: row[column.rank],
            osm,
            source: osm.startsWith('legacy/')
                ? `Harita Ankara elle doğrulanmış kayıt (${osm})`
                : `OpenStreetMap ${osm}`
        };
    });
    return {
        places,
        meta: {
            attribution: payload.attribution || OSM_ATTRIBUTION,
            source: payload.source || 'OpenStreetMap',
            generated: payload.generated || '',
            counts: payload.counts || { total: places.length }
        }
    };
}

// "Mahalle · Çankaya", "Cadde · Kızılay, Çankaya", "İlçe".
export function placeContext(place) {
    if (!place) return '';
    const type = place.type || '';
    if (type === 'İlçe') return 'İlçe';
    const parts = [];
    if (place.mahalle) parts.push(place.mahalle);
    if (place.ilce) parts.push(place.ilce);
    const location = parts.join(', ');
    if (type && location) return `${type} · ${location}`;
    return type || location || 'Yer';
}

let corePromise = null;
let streetsPromise = null;
let loadedCore = null;
let loadedStreets = null;

async function fetchJson(url, fetchImpl) {
    const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!doFetch) throw new Error('fetch kullanılamıyor');
    const response = await doFetch(url);
    if (!response || !response.ok) {
        throw new Error(`Yer verisi yüklenemedi (${response ? response.status : 'ağ hatası'})`);
    }
    return response.json();
}

export function loadCorePlaces({ fetchImpl, baseUrl } = {}) {
    if (!corePromise) {
        corePromise = fetchJson(dataFileUrl(CORE_FILE, baseUrl), fetchImpl)
            .then(payload => {
                const decoded = decodeGazetteer(payload);
                loadedCore = decoded;
                return decoded;
            })
            .catch(error => {
                corePromise = null;
                throw error;
            });
    }
    return corePromise;
}

export function loadStreetPlaces({ fetchImpl, baseUrl } = {}) {
    if (!streetsPromise) {
        streetsPromise = fetchJson(dataFileUrl(STREETS_FILE, baseUrl), fetchImpl)
            .then(payload => {
                const decoded = decodeGazetteer(payload);
                loadedStreets = decoded;
                return decoded;
            })
            .catch(error => {
                streetsPromise = null;
                throw error;
            });
    }
    return streetsPromise;
}

export function getLoadedCorePlaces() {
    return loadedCore;
}

export function getLoadedStreetPlaces() {
    return loadedStreets;
}

// For tests: forget promises and data loaded so far.
export function resetGazetteerCache() {
    corePromise = null;
    streetsPromise = null;
    loadedCore = null;
    loadedStreets = null;
}
