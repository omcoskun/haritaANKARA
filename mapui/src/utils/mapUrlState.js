// Shareable map state in the URL hash. Pure functions only: no DOM, no MapLibre, no globals,
// so the format is fully unit tested and can be reused by the share button and the map.
//
// Format (version 1, short and ordered):
//   #v=1&m=15.2/39.92155/32.85172/-20/40
//      &l=layerA*80,layerB              open layers bottom -> top, *opacity when not 100
//      &y=1934                          active timeline year
//      &c=s50 | c=o | c=t               compare: swipe (with divider %), opacity, today
//      &cl=layerA                       swipe left layer when it is not the top layer
//      &n=1                             present-day labels visible
//
// Camera order is zoom/lat/lng/bearing/pitch, each rounded to at most 5 decimals. Bearing and
// pitch are omitted when they are 0 (trailing zeros are dropped). Nothing about the visitor's
// location, GPS position or tracking state is ever written.
import { layers } from '../data/layers';
import { MAP_CONSTANTS } from '../Constants';
import { normalizeViewMode } from './viewState';

export const URL_STATE_VERSION = 1;

export const CAMERA_LIMITS = Object.freeze({
    minZoom: 0,
    maxZoom: 24,
    minPitch: 0,
    maxPitch: 60,
    maxLat: 85.05112878,
    minLng: -180,
    maxLng: 180
});

const START_VIEW = MAP_CONSTANTS.START_VIEW;

const round5 = value => {
    const rounded = Math.round(value * 1e5) / 1e5;
    return Object.is(rounded, -0) ? 0 : rounded;
};

export const DEFAULT_CAMERA = Object.freeze({
    zoom: round5(START_VIEW.zoom),
    lat: round5(START_VIEW.center[1]),
    lng: round5(START_VIEW.center[0]),
    bearing: round5(START_VIEW.bearing),
    pitch: round5(START_VIEW.pitch)
});

export const DEFAULT_URL_STATE = Object.freeze({
    zoom: DEFAULT_CAMERA.zoom,
    lat: DEFAULT_CAMERA.lat,
    lng: DEFAULT_CAMERA.lng,
    bearing: DEFAULT_CAMERA.bearing,
    pitch: DEFAULT_CAMERA.pitch,
    openLayers: Object.freeze([]),
    opacity: Object.freeze({}),
    activeYear: null,
    viewMode: 'normal',
    comparePosition: 50,
    compareLeftLayerId: null,
    labelsVisible: false
});

const MIN_YEAR = 1000;
const MAX_YEAR = 9999;

function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function roundTo(value, digits) {
    const factor = 10 ** digits;
    const rounded = Math.round(value * factor) / factor;
    return Object.is(rounded, -0) ? 0 : rounded;
}

function formatNumber(value, digits = 5) {
    const rounded = roundTo(value, digits);
    return String(rounded === 0 ? 0 : rounded);
}

function normalizeBearing(value) {
    if (!isFiniteNumber(value)) return 0;
    const wrapped = ((value + 180) % 360 + 360) % 360 - 180;
    // Keep a positive 180 instead of turning it into -180.
    return roundTo(wrapped === -180 && value > 0 ? 180 : wrapped, 5);
}

export function normalizeCamera(camera = {}) {
    const source = camera && typeof camera === 'object' ? camera : {};
    const zoom = isFiniteNumber(source.zoom) ? source.zoom : DEFAULT_CAMERA.zoom;
    const lat = isFiniteNumber(source.lat) ? source.lat : DEFAULT_CAMERA.lat;
    const lng = isFiniteNumber(source.lng) ? source.lng : DEFAULT_CAMERA.lng;
    const bearing = isFiniteNumber(source.bearing) ? source.bearing : DEFAULT_CAMERA.bearing;
    const pitch = isFiniteNumber(source.pitch) ? source.pitch : DEFAULT_CAMERA.pitch;
    return {
        zoom: roundTo(clamp(zoom, CAMERA_LIMITS.minZoom, CAMERA_LIMITS.maxZoom), 5),
        lat: roundTo(clamp(lat, -CAMERA_LIMITS.maxLat, CAMERA_LIMITS.maxLat), 5),
        lng: roundTo(clamp(lng, CAMERA_LIMITS.minLng, CAMERA_LIMITS.maxLng), 5),
        bearing: normalizeBearing(bearing),
        pitch: roundTo(clamp(pitch, CAMERA_LIMITS.minPitch, CAMERA_LIMITS.maxPitch), 5)
    };
}

function layerIdList(layerIds) {
    if (layerIds === undefined || layerIds === null) {
        return layers.map(layer => layer.id);
    }
    if (layerIds instanceof Set || Array.isArray(layerIds)) {
        return Array.from(layerIds).map(item => (
            typeof item === 'string' ? item : (item && typeof item.id === 'string' ? item.id : null)
        )).filter(Boolean);
    }
    return layers.map(layer => layer.id);
}

function normalizeOpacity(value) {
    if (!isFiniteNumber(value)) return 100;
    return roundTo(clamp(value, 0, 100), 2);
}

function normalizeYear(value) {
    if (!isFiniteNumber(value)) return null;
    if (!Number.isInteger(value)) return null;
    if (value < MIN_YEAR || value > MAX_YEAR) return null;
    return value;
}

function normalizeComparePosition(value) {
    if (!isFiniteNumber(value)) return 50;
    return roundTo(clamp(value, 0, 100), 2);
}

// Canonical state used by both parse and serialize. Accepts either flat compare fields
// (comparePosition / compareLeftLayerId) or the app's nested compare object.
export function normalizeMapUrlState(state = {}, { layerIds } = {}) {
    const source = state && typeof state === 'object' ? state : {};
    const validIds = new Set(layerIdList(layerIds));
    const camera = normalizeCamera(source);

    const openLayers = [];
    const seen = new Set();
    if (Array.isArray(source.openLayers)) {
        source.openLayers.forEach(id => {
            if (typeof id !== 'string' || !validIds.has(id) || seen.has(id)) return;
            seen.add(id);
            openLayers.push(id);
        });
    }

    const opacity = {};
    const rawOpacity = source.opacity && typeof source.opacity === 'object' ? source.opacity : {};
    openLayers.forEach(id => {
        const value = normalizeOpacity(rawOpacity[id]);
        if (value !== 100) opacity[id] = value;
    });

    const compare = source.compare && typeof source.compare === 'object' ? source.compare : {};
    const rawPosition = source.comparePosition !== undefined ? source.comparePosition : compare.position;
    let viewMode = normalizeViewMode(source.viewMode);
    const topLayerId = openLayers.length > 0 ? openLayers[openLayers.length - 1] : null;
    if (viewMode === 'swipe' && !topLayerId) viewMode = 'normal';

    let comparePosition = 50;
    let compareLeftLayerId = null;
    if (viewMode === 'swipe') {
        comparePosition = normalizeComparePosition(rawPosition);
        const rawLeft = source.compareLeftLayerId !== undefined
            ? source.compareLeftLayerId
            : compare.leftLayerId;
        compareLeftLayerId = typeof rawLeft === 'string' && seen.has(rawLeft) ? rawLeft : topLayerId;
    }

    return {
        ...camera,
        openLayers,
        opacity,
        activeYear: normalizeYear(source.activeYear),
        viewMode,
        comparePosition,
        compareLeftLayerId,
        labelsVisible: Boolean(source.labelsVisible)
    };
}

function layerToken(id, opacity) {
    return opacity === 100 ? id : `${id}*${formatNumber(opacity, 2)}`;
}

// Returns a hash string, e.g. "#v=1&m=15.2/39.92155/32.85172&l=layerA*80,layerB&n=1".
export function serializeMapUrlState(state = {}, { layerIds } = {}) {
    const normalized = normalizeMapUrlState(state, { layerIds });
    const parts = [`v=${URL_STATE_VERSION}`];

    let camera = `${formatNumber(normalized.zoom)}/${formatNumber(normalized.lat)}/${formatNumber(normalized.lng)}`;
    if (normalized.pitch !== 0) {
        camera += `/${formatNumber(normalized.bearing)}/${formatNumber(normalized.pitch)}`;
    } else if (normalized.bearing !== 0) {
        camera += `/${formatNumber(normalized.bearing)}`;
    }
    parts.push(`m=${camera}`);

    if (normalized.openLayers.length > 0) {
        const list = normalized.openLayers
            .map(id => layerToken(id, normalized.opacity[id] === undefined ? 100 : normalized.opacity[id]))
            .join(',');
        parts.push(`l=${list}`);
    }
    if (normalized.activeYear !== null) parts.push(`y=${normalized.activeYear}`);

    if (normalized.viewMode === 'swipe') {
        parts.push(`c=s${formatNumber(normalized.comparePosition, 2)}`);
        const topLayerId = normalized.openLayers[normalized.openLayers.length - 1];
        if (normalized.compareLeftLayerId && normalized.compareLeftLayerId !== topLayerId) {
            parts.push(`cl=${normalized.compareLeftLayerId}`);
        }
    } else if (normalized.viewMode === 'opacity') {
        parts.push('c=o');
    } else if (normalized.viewMode === 'today') {
        parts.push('c=t');
    }

    if (normalized.labelsVisible) parts.push('n=1');
    return `#${parts.join('&')}`;
}

function decodeValue(value) {
    try {
        return decodeURIComponent(value);
    } catch (error) {
        return null;
    }
}

function parseCameraValue(raw) {
    if (typeof raw !== 'string') return null;
    const parts = raw.split('/');
    if (parts.length < 3 || parts.length > 5) return null;
    const numbers = [];
    for (let i = 0; i < parts.length; i += 1) {
        const token = parts[i].trim();
        if (!token) return null;
        const value = Number(token);
        if (!Number.isFinite(value)) return null;
        numbers.push(value);
    }
    const [zoom, lat, lng, bearing = 0, pitch = 0] = numbers;
    // Camera numbers out of range are clamped, not rejected.
    return normalizeCamera({ zoom, lat, lng, bearing, pitch });
}

function parseOpenLayers(raw, validIds) {
    const openLayers = [];
    const opacity = {};
    if (typeof raw !== 'string' || raw === '') return { openLayers, opacity };
    const seen = new Set();
    raw.split(',').forEach(entry => {
        const trimmed = entry.trim();
        if (!trimmed) return;
        const star = trimmed.indexOf('*');
        const id = star === -1 ? trimmed : trimmed.slice(0, star).trim();
        if (!id || !validIds.has(id) || seen.has(id)) return;
        let value = 100;
        if (star !== -1) {
            const rawOpacity = trimmed.slice(star + 1).trim();
            // A broken opacity is ignored (back to 100); out-of-range numbers are clamped.
            value = normalizeOpacity(rawOpacity === '' ? NaN : Number(rawOpacity));
        }
        seen.add(id);
        openLayers.push(id);
        if (value !== 100) opacity[id] = value;
    });
    return { openLayers, opacity };
}

function parseCompare(raw, openLayers) {
    const topLayerId = openLayers.length > 0 ? openLayers[openLayers.length - 1] : null;
    if (typeof raw !== 'string' || raw === '') {
        return { viewMode: 'normal', comparePosition: 50, compareLeftLayerId: null };
    }
    if (raw === 'o') return { viewMode: 'opacity', comparePosition: 50, compareLeftLayerId: null };
    if (raw === 't') return { viewMode: 'today', comparePosition: 50, compareLeftLayerId: null };
    if (raw.startsWith('s')) {
        if (!topLayerId) return { viewMode: 'normal', comparePosition: 50, compareLeftLayerId: null };
        const rest = raw.slice(1).trim();
        const numeric = rest === '' ? 50 : Number(rest);
        return {
            viewMode: 'swipe',
            comparePosition: normalizeComparePosition(numeric),
            compareLeftLayerId: topLayerId
        };
    }
    return { viewMode: 'normal', comparePosition: 50, compareLeftLayerId: null };
}

// Parses location.hash (with or without the leading "#"). Returns null when the hash is not a
// version-1 map state or the camera cannot be read, so the app simply opens normally.
export function parseMapUrlState(hash, { layerIds } = {}) {
    if (typeof hash !== 'string') return null;
    const trimmed = hash.trim();
    if (!trimmed) return null;
    const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    if (!body) return null;

    const params = new Map();
    const segments = body.split('&');
    for (let i = 0; i < segments.length; i += 1) {
        const segment = segments[i];
        if (!segment) continue;
        const equals = segment.indexOf('=');
        const rawKey = equals === -1 ? segment : segment.slice(0, equals);
        const rawValue = equals === -1 ? '' : segment.slice(equals + 1);
        const key = decodeValue(rawKey);
        const value = decodeValue(rawValue);
        if (key === null || value === null) return null;
        if (!params.has(key)) params.set(key, value);
    }

    if (params.get('v') !== String(URL_STATE_VERSION)) return null;
    const camera = parseCameraValue(params.get('m'));
    if (!camera) return null;

    const validIds = new Set(layerIdList(layerIds));
    const { openLayers, opacity } = parseOpenLayers(params.get('l'), validIds);
    const compare = parseCompare(params.get('c'), openLayers);

    if (compare.viewMode === 'swipe') {
        const rawLeft = params.get('cl');
        if (typeof rawLeft === 'string' && openLayers.includes(rawLeft)) {
            compare.compareLeftLayerId = rawLeft;
        }
    }

    const rawYear = params.get('y');
    let activeYear = null;
    if (typeof rawYear === 'string' && /^-?\d+$/.test(rawYear.trim())) {
        activeYear = normalizeYear(Number(rawYear.trim()));
    }

    return {
        ...camera,
        openLayers,
        opacity,
        activeYear,
        viewMode: compare.viewMode,
        comparePosition: compare.comparePosition,
        compareLeftLayerId: compare.compareLeftLayerId,
        labelsVisible: params.get('n') === '1'
    };
}

// Full URL for sharing: keeps origin, path (including /haritaankara/) and query, adds the hash.
export function buildShareUrl(hash, locationLike) {
    const location = locationLike || (typeof window !== 'undefined' ? window.location : null);
    const raw = typeof hash === 'string' ? hash : '';
    const suffix = raw === '' ? '' : (raw.startsWith('#') ? raw : `#${raw}`);
    if (!location) return suffix;
    const origin = typeof location.origin === 'string' ? location.origin : '';
    const pathname = typeof location.pathname === 'string' ? location.pathname : '/';
    const search = typeof location.search === 'string' ? location.search : '';
    return `${origin}${pathname}${search}${suffix}`;
}
