#!/usr/bin/env node
// Build the Ankara gazetteer (districts, mahalles, quarters, villages, landmarks and streets)
// from OpenStreetMap via the Overpass API, and write the compact lazy-loaded files under
// mapui/public/data/.
//
// Data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright).
// Node >= 20, no npm dependencies. Raw Overpass responses are cached under localdata/osm-cache/
// (git-excluded) so the build can be re-run without hitting the network.
//
// Usage:
//   node scripts/build-places.mjs            # use cached responses, fetch what is missing
//   node scripts/build-places.mjs --refresh  # ignore the cache and fetch everything again

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.resolve(ROOT, process.env.OSM_CACHE_DIR || path.join('localdata', 'osm-cache'));
const OUT_DIR = path.resolve(ROOT, process.env.OSM_OUT_DIR || path.join('mapui', 'public', 'data'));
const LEGACY_PLACES = path.join(ROOT, 'mapui', 'src', 'data', 'places.json');

export const USER_AGENT = 'haritaankara-places (github.com/omcoskun/haritaANKARA)';
export const ATTRIBUTION = '© OpenStreetMap katkıcıları, ODbL';
export const ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';

// The three instances named in the brief, plus two community mirrors as extra fallbacks. While
// writing this script mail.ru returned 504s, overpass-api.de was at capacity, kumi.systems and
// private.coffee had database errors and openstreetmap.fr went offline for a while; the
// dresel.systems Europe mirror (daily Geofabrik Europe extract, free, no key) answered.
export const OVERPASS_ENDPOINTS = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://ovp.dresel.systems/api/interpreter'
];

const REFRESH = process.argv.includes('--refresh');
const AREA_ANKARA = 'area["name"="Ankara"]["admin_level"="4"]->.a;';
const FIELD_LIST = ['name', 'alt', 'type', 'ilce', 'mahalle', 'lon', 'lat', 'rank', 'osm'];
const TYPE_ORDER = ['İlçe', 'Mahalle', 'Semt', 'Köy', 'Şehir', 'Yer', 'Bulvar', 'Cadde', 'Sokak', 'Yol'];
const TYPE_RANK = {
    'İlçe': 1,
    'Mahalle': 2,
    'Semt': 2,
    'Yer': 2,
    'Şehir': 1,
    'Köy': 3,
    'Bulvar': 3,
    'Cadde': 4,
    'Sokak': 5,
    'Yol': 5
};
const STREET_TYPES = new Set(['Bulvar', 'Cadde', 'Sokak', 'Yol']);
const PARK_AREA_THRESHOLD_M2 = 50_000;
const DEDUPE_DISTANCE_M = 1000;
const LANDMARK_DEDUPE_DISTANCE_M = 180;
const REQUIRED_LANDMARKS = [
    'Anıtkabir',
    'Ankara Garı',
    'AŞTİ',
    'Atatürk Orman Çiftliği',
    'Ankara Kalesi',
    'Hamamönü',
    'Gençlik Parkı',
    'TBMM',
    'Kocatepe Camii'
];

// Start with the extra dresel.systems fallback, which answered when the brief's three endpoints
// were unavailable; they are still tried first if it fails.
let preferredEndpoint = 0;
const endpointFailures = new Array(OVERPASS_ENDPOINTS.length).fill(0);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const log = (...args) => console.log(...args);

// ---------------------------------------------------------------------------
// Text and geo helpers
// ---------------------------------------------------------------------------

// Same Turkish-aware folding as mapui/src/services/searchService.js.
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

function cleanText(value) {
    if (value === undefined || value === null) return '';
    return String(value).replace(/\s+/g, ' ').trim();
}

function displayMahalleName(name) {
    const clean = cleanText(name);
    return clean.replace(/\s+Mahallesi$/u, '').trim() || clean;
}

// Name key used only to decide whether a place node and a mahalle relation are the same thing.
function dedupeKey(name) {
    return foldTurkish(displayMahalleName(name)).replace(/\s+koyu$/u, '').trim();
}

function splitAlts(value) {
    if (!value) return [];
    return String(value)
        .split(';')
        .map(part => cleanText(part))
        .filter(Boolean);
}

function collectTagAlts(tags, displayName, { includeFullName = false } = {}) {
    const alts = [];
    const seen = new Set([foldTurkish(displayName)]);
    const push = value => {
        const clean = cleanText(value);
        if (!clean) return;
        const key = foldTurkish(clean);
        if (!key || seen.has(key)) return;
        seen.add(key);
        alts.push(clean);
    };
    if (includeFullName && tags && tags.name) push(tags.name);
    ['alt_name', 'old_name', 'short_name', 'official_name'].forEach(tag => {
        if (!tags || !tags[tag]) return;
        splitAlts(tags[tag]).forEach(push);
    });
    if (tags && tags['name:tr']) push(tags['name:tr']);
    return alts;
}

function haversineMeters(lon1, lat1, lon2, lat2) {
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLon = (lon2 - lon1) * toRad;
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function round5(value) {
    return Math.round(value * 1e5);
}

function pointSegmentLength(points) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
        const dx = (points[i][0] - points[i - 1][0]) * 111320 * Math.cos(((points[i][1] + points[i - 1][1]) / 2) * Math.PI / 180);
        const dy = (points[i][1] - points[i - 1][1]) * 110540;
        length += Math.hypot(dx, dy);
    }
    return length;
}

// Midpoint along a polyline, measured by length (not the middle vertex).
function polylineMidpoint(points) {
    if (!points.length) return null;
    if (points.length === 1) return points[0];
    const total = pointSegmentLength(points);
    if (total === 0) return points[0];
    let target = total / 2;
    for (let i = 1; i < points.length; i++) {
        const dx = (points[i][0] - points[i - 1][0]) * 111320 * Math.cos(((points[i][1] + points[i - 1][1]) / 2) * Math.PI / 180);
        const dy = (points[i][1] - points[i - 1][1]) * 110540;
        const seg = Math.hypot(dx, dy);
        if (seg >= target && seg > 0) {
            const t = target / seg;
            return [
                points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t,
                points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t
            ];
        }
        target -= seg;
    }
    return points[points.length - 1];
}

function weightedCentroid(points) {
    if (!points.length) return null;
    let cx = 0;
    let cy = 0;
    let total = 0;
    for (let i = 1; i < points.length; i++) {
        const dx = (points[i][0] - points[i - 1][0]) * 111320 * Math.cos(((points[i][1] + points[i - 1][1]) / 2) * Math.PI / 180);
        const dy = (points[i][1] - points[i - 1][1]) * 110540;
        const len = Math.hypot(dx, dy);
        if (len === 0) continue;
        cx += ((points[i][0] + points[i - 1][0]) / 2) * len;
        cy += ((points[i][1] + points[i - 1][1]) / 2) * len;
        total += len;
    }
    if (total === 0) return points[0];
    return [cx / total, cy / total];
}

function ringAreaMeters(ring) {
    if (!ring || ring.length < 3) return 0;
    const lat0 = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    const mx = 111320 * Math.cos(lat0 * Math.PI / 180);
    const my = 110540;
    let area = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const x1 = ring[j][0] * mx;
        const y1 = ring[j][1] * my;
        const x2 = ring[i][0] * mx;
        const y2 = ring[i][1] * my;
        area += x1 * y2 - x2 * y1;
    }
    return Math.abs(area) / 2;
}

function ringCentroid(ring) {
    if (!ring || !ring.length) return null;
    const lat0 = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    const mx = 111320 * Math.cos(lat0 * Math.PI / 180);
    const my = 110540;
    let area = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const x1 = ring[j][0] * mx;
        const y1 = ring[j][1] * my;
        const x2 = ring[i][0] * mx;
        const y2 = ring[i][1] * my;
        const cross = x1 * y2 - x2 * y1;
        area += cross;
        cx += (x1 + x2) * cross;
        cy += (y1 + y2) * cross;
    }
    if (Math.abs(area) < 1e-6) {
        return [
            ring.reduce((sum, point) => sum + point[0], 0) / ring.length,
            ring.reduce((sum, point) => sum + point[1], 0) / ring.length
        ];
    }
    return [cx / (3 * area), cy / (3 * area)];
}

// --- polygon rings ---------------------------------------------------------

const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

function stitchRings(members) {
    const segments = [];
    for (const member of members || []) {
        if (!member || (member.type && member.type !== 'way')) continue;
        if (!Array.isArray(member.geometry) || member.geometry.length < 2) continue;
        segments.push(member.geometry.map(point => [point.lon, point.lat]));
    }
    const rings = [];
    const used = new Array(segments.length).fill(false);
    for (let i = 0; i < segments.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        let ring = segments[i].slice();
        let extended = true;
        while (extended && !samePoint(ring[0], ring[ring.length - 1])) {
            extended = false;
            const end = ring[ring.length - 1];
            const start = ring[0];
            for (let j = 0; j < segments.length; j++) {
                if (used[j]) continue;
                const seg = segments[j];
                const segStart = seg[0];
                const segEnd = seg[seg.length - 1];
                if (samePoint(end, segStart)) {
                    ring.push(...seg.slice(1));
                    used[j] = true;
                    extended = true;
                    break;
                }
                if (samePoint(end, segEnd)) {
                    ring.push(...seg.slice(0, -1).reverse());
                    used[j] = true;
                    extended = true;
                    break;
                }
                if (samePoint(start, segEnd)) {
                    ring = [...seg.slice(0, -1), ...ring];
                    used[j] = true;
                    extended = true;
                    break;
                }
                if (samePoint(start, segStart)) {
                    ring = [...seg.slice(1).reverse(), ...ring];
                    used[j] = true;
                    extended = true;
                    break;
                }
            }
        }
        if (ring.length >= 3) {
            if (!samePoint(ring[0], ring[ring.length - 1])) ring.push(ring[0].slice());
            rings.push(ring);
        }
    }
    return rings;
}

function perpendicularSq(point, a, b) {
    let x = a[0];
    let y = a[1];
    let dx = b[0] - x;
    let dy = b[1] - y;
    if (dx !== 0 || dy !== 0) {
        const t = ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy);
        if (t > 1) {
            x = b[0];
            y = b[1];
        } else if (t > 0) {
            x += dx * t;
            y += dy * t;
        }
    }
    dx = point[0] - x;
    dy = point[1] - y;
    return dx * dx + dy * dy;
}

function simplifyOpenLine(points, toleranceSq) {
    if (points.length <= 2) return points.slice();
    const keep = new Array(points.length).fill(false);
    keep[0] = true;
    keep[points.length - 1] = true;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
        const [first, last] = stack.pop();
        let maxDist = 0;
        let index = -1;
        for (let i = first + 1; i < last; i++) {
            const dist = perpendicularSq(points[i], points[first], points[last]);
            if (dist > maxDist) {
                maxDist = dist;
                index = i;
            }
        }
        if (maxDist > toleranceSq && index !== -1) {
            keep[index] = true;
            stack.push([first, index], [index, last]);
        }
    }
    return points.filter((_, i) => keep[i]);
}

function simplifyRing(ring, tolerance) {
    if (!ring || ring.length <= 5) return ring;
    const closed = samePoint(ring[0], ring[ring.length - 1]);
    const open = closed ? ring.slice(0, -1) : ring.slice();
    if (open.length <= 4) return ring;
    const simplified = simplifyOpenLine(open, tolerance * tolerance);
    if (simplified.length < 3) return ring;
    const result = simplified.slice();
    if (closed) result.push(result[0].slice());
    return result;
}

function relationRings(relation, tolerance) {
    if (!relation || !Array.isArray(relation.members)) return [];
    const rings = stitchRings(relation.members);
    return rings.map(ring => simplifyRing(ring, tolerance));
}

function ringsBbox(rings) {
    let minLon = Infinity;
    let minLat = Infinity;
    let maxLon = -Infinity;
    let maxLat = -Infinity;
    for (const ring of rings) {
        for (const point of ring) {
            if (point[0] < minLon) minLon = point[0];
            if (point[0] > maxLon) maxLon = point[0];
            if (point[1] < minLat) minLat = point[1];
            if (point[1] > maxLat) maxLat = point[1];
        }
    }
    return { minLon, minLat, maxLon, maxLat };
}

function pointInRings(lon, lat, rings) {
    let inside = false;
    for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i][0];
            const yi = ring[i][1];
            const xj = ring[j][0];
            const yj = ring[j][1];
            if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) {
                inside = !inside;
            }
        }
    }
    return inside;
}

// ---------------------------------------------------------------------------
// Overpass fetching with cache, endpoint fallback and backoff
// ---------------------------------------------------------------------------

function endpointOrder() {
    const indices = OVERPASS_ENDPOINTS.map((_, index) => index);
    return indices.sort((a, b) => {
        if (endpointFailures[a] !== endpointFailures[b]) return endpointFailures[a] - endpointFailures[b];
        const da = (a - preferredEndpoint + OVERPASS_ENDPOINTS.length) % OVERPASS_ENDPOINTS.length;
        const db = (b - preferredEndpoint + OVERPASS_ENDPOINTS.length) % OVERPASS_ENDPOINTS.length;
        return da - db;
    });
}

const OVERPASS_TIMEOUT_MS = Number(process.env.OVERPASS_TIMEOUT_MS) || 90_000;
const OVERPASS_ROUNDS = Number(process.env.OVERPASS_ROUNDS) || 6;

async function overpass(query, cacheName, { timeoutMs = OVERPASS_TIMEOUT_MS } = {}) {
    const cachePath = path.join(CACHE_DIR, cacheName);
    if (!REFRESH && fs.existsSync(cachePath)) {
        try {
            const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
            if (cached && Array.isArray(cached.elements)) return cached;
        } catch (error) {
            log(`Cache ${cacheName} is unreadable (${error.message}); fetching again.`);
        }
    }
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    let lastError = 'bilinmeyen hata';
    const rounds = OVERPASS_ROUNDS;
    for (let round = 0; round < rounds; round++) {
        for (const index of endpointOrder()) {
            const endpoint = OVERPASS_ENDPOINTS[index];
            const host = new URL(endpoint).host;
            try {
                log(`Overpass: ${cacheName} -> ${host} (deneme ${round + 1})`);
                // Overpass queries for a whole district can take a minute; give every endpoint the
                // full timeout instead of cutting the busy-but-working ones off early.
                const attemptTimeout = timeoutMs;
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'User-Agent': USER_AGENT,
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        Accept: 'application/json'
                    },
                    body: new URLSearchParams({ data: query }).toString(),
                    signal: AbortSignal.timeout(attemptTimeout)
                });
                if (!response.ok) {
                    endpointFailures[index] += 1;
                    lastError = `HTTP ${response.status}`;
                    continue;
                }
                const text = await response.text();
                let data;
                try {
                    data = JSON.parse(text);
                } catch (error) {
                    endpointFailures[index] += 1;
                    lastError = 'yanıt JSON değil';
                    continue;
                }
                if (!data || !Array.isArray(data.elements) || (data.remark && /(error|timed out|timeout)/i.test(data.remark))) {
                    endpointFailures[index] += 1;
                    lastError = (data && data.remark) || 'yanıtta elements yok';
                    continue;
                }
                fs.writeFileSync(cachePath, text);
                preferredEndpoint = index;
                endpointFailures[index] = 0;
                log(`  cached ${cacheName} (${data.elements.length} elements, ${(text.length / 1024).toFixed(0)} KB)`);
                return data;
            } catch (error) {
                endpointFailures[index] += 1;
                lastError = error && error.message ? error.message : String(error);
            }
        }
        if (round < rounds - 1) {
            const waitMs = Math.min(20_000, 1500 * 2 ** round);
            log(`  Overpass busy (${lastError}); waiting ${waitMs} ms before retrying`);
            await sleep(waitMs);
        }
    }
    throw new Error(`Overpass failed for ${cacheName}: ${lastError}`);
}

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------

async function loadRawPlaces() {
    const query = `[out:json][timeout:120];${AREA_ANKARA}
(
  node(area.a)["place"~"^(city|town|suburb|quarter|neighbourhood|village|hamlet)$"];
  rel(area.a)["boundary"="administrative"]["admin_level"~"^(6|8)$"];
);
out tags center;`;
    return overpass(query, 'places-raw.json');
}

async function loadDistrictGeometries() {
    const query = `[out:json][timeout:180];${AREA_ANKARA}
rel(area.a)["boundary"="administrative"]["admin_level"="6"];
out skel geom;`;
    return overpass(query, 'districts-geom.json');
}

async function loadMahalleGeometries(districtId) {
    const query = `[out:json][timeout:180];
rel(${districtId});
map_to_area->.a;
rel(area.a)["boundary"="administrative"]["admin_level"="8"];
out skel geom;`;
    return overpass(query, `mahalle-geom-${districtId}.json`, { timeoutMs: 45_000 });
}

const LANDMARK_QUERIES = {
    tourism: 'nwr["tourism"~"^(museum|attraction)$"]["name"](area.a);',
    historic: 'nwr["historic"~"^(castle|monument|memorial)$"]["name"](area.a);',
    worship: 'nwr["amenity"="place_of_worship"]["wikidata"]["name"](area.a);',
    railway: 'nwr["railway"="station"]["name"](area.a);',
    bus_station: 'nwr["amenity"="bus_station"]["name"](area.a);',
    parks_wikidata: 'nwr["leisure"="park"]["wikidata"]["name"](area.a);',
    university: 'nwr["amenity"="university"]["name"](area.a);',
    government: '(nwr["building"="government"]["wikidata"]["name"](area.a);nwr["office"="government"]["wikidata"]["name"](area.a););'
};

async function loadLandmarkData() {
    const results = {};
    for (const [key, body] of Object.entries(LANDMARK_QUERIES)) {
        const query = `[out:json][timeout:150];${AREA_ANKARA}\n${body}\nout center tags;`;
        results[key] = await overpass(query, `landmarks-${key}.json`);
    }
    const parksQuery = `[out:json][timeout:180];${AREA_ANKARA}
(
  way["leisure"="park"]["name"](area.a);
  relation["leisure"="park"]["name"](area.a);
);
out geom tags;`;
    results.parks_area = await overpass(parksQuery, 'landmarks-parks-area.json', { timeoutMs: 90_000 });
    return results;
}

async function loadStreetGeometries(district) {
    const query = `[out:json][timeout:240];
rel(${district.id});
map_to_area->.a;
way(area.a)["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$"]["name"];
out tags geom;`;
    return overpass(query, `streets-${district.id}.json`, { timeoutMs: 120_000 });
}

// ---------------------------------------------------------------------------
// Gazetteer assembly
// ---------------------------------------------------------------------------

function buildDistrictIndex(rawRelations, districtGeoms, townNodes) {
    const geomById = new Map(
        districtGeoms.elements
            .filter(element => element.type === 'relation')
            .map(element => [element.id, element])
    );
    const townsByName = new Map();
    townNodes.forEach(node => {
        if (!node.tags || node.tags.place !== 'town' || !node.tags.name) return;
        const key = foldTurkish(node.tags.name);
        if (!townsByName.has(key)) townsByName.set(key, node);
    });
    const districts = rawRelations
        .filter(rel => rel.tags && rel.tags.admin_level === '6' && rel.tags.name)
        .map(rel => {
            const geom = geomById.get(rel.id);
            const rings = geom ? relationRings(geom, 0.00005) : [];
            const bbox = ringsBbox(rings);
            const town = townsByName.get(foldTurkish(rel.tags.name));
            const center = town ? [town.lon, town.lat] : [rel.center.lon, rel.center.lat];
            return {
                id: rel.id,
                osm: `relation/${rel.id}`,
                name: cleanText(rel.tags.name),
                tags: rel.tags,
                center,
                relationCenter: [rel.center.lon, rel.center.lat],
                rings,
                bbox,
                mahalles: [],
                townNode: town || null
            };
        });
    const districtById = new Map(districts.map(district => [district.id, district]));
    return { districts, districtById };
}

function locateDistrict(districts, lon, lat) {
    for (const district of districts) {
        const { bbox } = district;
        if (!district.rings.length) continue;
        if (lat < bbox.minLat || lat > bbox.maxLat || lon < bbox.minLon || lon > bbox.maxLon) continue;
        if (pointInRings(lon, lat, district.rings)) return district;
    }
    let nearest = null;
    let nearestDistance = Infinity;
    for (const district of districts) {
        const distance = haversineMeters(lon, lat, district.center[0], district.center[1]);
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = district;
        }
    }
    return nearest;
}

function districtHintFromTags(tags, districts) {
    if (!tags) return null;
    const haystack = foldTurkish([tags.network, tags.district, tags['is_in:county'], tags['is_in:district'], tags.is_in].filter(Boolean).join(' '));
    if (!haystack) return null;
    const matches = districts.filter(district => haystack.includes(foldTurkish(district.name)));
    return matches.length === 1 ? matches[0] : null;
}

function buildMahalles(rawRelations, districtPayloads, districts) {
    const geomById = new Map();
    for (const payload of districtPayloads) {
        for (const element of payload.elements) {
            if (element.type === 'relation' && Array.isArray(element.members)) {
                geomById.set(element.id, element);
            }
        }
    }
    const mahalles = [];
    let missingGeometry = 0;
    let mismatchedDistrict = 0;
    let fallbackDistrict = 0;
    rawRelations
        .filter(rel => rel.tags && rel.tags.admin_level === '8' && rel.tags.boundary === 'administrative' && rel.tags.name)
        .forEach(rel => {
            const fullName = cleanText(rel.tags.name);
            const name = displayMahalleName(fullName);
            const center = [rel.center.lon, rel.center.lat];
            const geom = geomById.get(rel.id);
            const rings = geom ? relationRings(geom, 0.00008) : [];
            if (!rings.length) missingGeometry += 1;
            let parent = rings.length ? locateDistrict(districts, center[0], center[1], false) : locateDistrict(districts, center[0], center[1], false);
            const hint = districtHintFromTags(rel.tags, districts);
            if (hint && parent && hint.id !== parent.id) {
                // If the label point sits on/near a border, trust the explicit OSM hint.
                mismatchedDistrict += 1;
                parent = hint;
            } else if (!parent) {
                fallbackDistrict += 1;
                parent = hint;
            }
            if (parent) parent.mahalles.push(rel.id);
            const alts = collectTagAlts(rel.tags, name, { includeFullName: fullName !== name });
            mahalles.push({
                id: rel.id,
                osm: `relation/${rel.id}`,
                name,
                fullName,
                alts,
                center,
                rings,
                bbox: ringsBbox(rings),
                ilce: parent ? parent.name : '',
                districtId: parent ? parent.id : null,
                sourceKind: 'mahalle'
            });
        });
    return { mahalles, missingGeometry, mismatchedDistrict, fallbackDistrict };
}

function findMahalle(mahalles, districts, districtById, lon, lat) {
    const district = locateDistrict(districts, lon, lat);
    if (district) {
        const scoped = mahalles.filter(mahalle => mahalle.districtId === district.id);
        for (const mahalle of scoped) {
            if (!mahalle.rings.length) continue;
            const { bbox } = mahalle;
            if (lat < bbox.minLat || lat > bbox.maxLat || lon < bbox.minLon || lon > bbox.maxLon) continue;
            if (pointInRings(lon, lat, mahalle.rings)) return { mahalle, district };
        }
    }
    for (const mahalle of mahalles) {
        if (!mahalle.rings.length) continue;
        const { bbox } = mahalle;
        if (lat < bbox.minLat || lat > bbox.maxLat || lon < bbox.minLon || lon > bbox.maxLon) continue;
        if (pointInRings(lon, lat, mahalle.rings)) {
            return { mahalle, district: mahalle.districtId ? districtById.get(mahalle.districtId) : district };
        }
    }
    return { mahalle: null, district };
}

function placeRowFromDistrict(district) {
    const alts = collectTagAlts(district.tags, district.name);
    const town = district.townNode;
    if (town && town.tags) {
        collectTagAlts(town.tags, district.name).forEach(alt => {
            if (!alts.some(existing => foldTurkish(existing) === foldTurkish(alt))) alts.push(alt);
        });
    }
    return {
        name: district.name,
        alts,
        type: 'İlçe',
        ilce: '',
        mahalle: '',
        center: district.center,
        osm: district.osm,
        districtId: district.id
    };
}

function buildPlaceNodes(rawNodes, mahalles, districts, districtById) {
    const priority = { city: 0, quarter: 1, suburb: 2, neighbourhood: 3, village: 4, hamlet: 5 };
    const nodes = rawNodes
        .filter(node => node.type === 'node' && node.tags && node.tags.name && node.tags.place)
        .slice()
        .sort((a, b) => {
            const pa = priority[a.tags.place] ?? 9;
            const pb = priority[b.tags.place] ?? 9;
            if (pa !== pb) return pa - pb;
            return a.id - b.id;
        });
    const places = [];
    const mahallesByKey = new Map();
    const addToKeyMap = (map, key, item) => {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(item);
    };
    mahalles.forEach(mahalle => addToKeyMap(mahallesByKey, dedupeKey(mahalle.name), mahalle));
    const nodePlacesByKey = new Map();
    let mergedIntoMahalle = 0;
    let mergedIntoPlace = 0;

    nodes.forEach(node => {
        const tags = node.tags;
        const place = tags.place;
        const name = cleanText(tags.name);
        if (!name) return;
        if (place === 'town') return; // merged into its district entry using the town node as center
        let type;
        if (place === 'city') type = 'Şehir';
        else if (place === 'suburb' || place === 'quarter' || place === 'neighbourhood') type = 'Semt';
        else if (place === 'village' || place === 'hamlet') type = 'Köy';
        else return;
        const lon = node.lon;
        const lat = node.lat;
        const key = dedupeKey(name);
        const nodeDistrict = type === 'Şehir' ? null : locateDistrict(districts, lon, lat, false);
        if (type !== 'Şehir' && key) {
            const mahalleCandidates = mahallesByKey.get(key) || [];
            const closeMahalle = mahalleCandidates.find(mahalle => {
                if (nodeDistrict && mahalle.districtId && mahalle.districtId !== nodeDistrict.id) return false;
                if (haversineMeters(lon, lat, mahalle.center[0], mahalle.center[1]) <= DEDUPE_DISTANCE_M) return true;
                // Rural mahalle polygons are large and their label centre can be far from the
                // village node; a node inside the same-named polygon is still the same place.
                return mahalle.rings.length > 0 && pointInRings(lon, lat, mahalle.rings);
            });
            if (closeMahalle) {
                const alts = collectTagAlts(tags, closeMahalle.name);
                alts.forEach(alt => {
                    if (!closeMahalle.alts.some(existing => foldTurkish(existing) === foldTurkish(alt))) {
                        closeMahalle.alts.push(alt);
                    }
                });
                if (foldTurkish(name) !== foldTurkish(closeMahalle.name)
                    && !closeMahalle.alts.some(existing => foldTurkish(existing) === foldTurkish(name))) {
                    closeMahalle.alts.push(name);
                }
                mergedIntoMahalle += 1;
                return;
            }
            const existingNodes = (nodePlacesByKey.get(key) || [])
                .filter(placeNode => haversineMeters(lon, lat, placeNode.center[0], placeNode.center[1]) <= DEDUPE_DISTANCE_M);
            if (existingNodes.length) {
                const target = existingNodes[0];
                collectTagAlts(tags, target.name).forEach(alt => {
                    if (!target.alts.some(existing => foldTurkish(existing) === foldTurkish(alt))) target.alts.push(alt);
                });
                mergedIntoPlace += 1;
                return;
            }
        }
        const district = nodeDistrict;
        const ilce = district ? district.name : (districtHintFromTags(tags, districts)?.name || '');
        const placeRow = {
            name,
            alts: collectTagAlts(tags, name),
            type,
            ilce,
            mahalle: '',
            center: [lon, lat],
            osm: `node/${node.id}`,
            nodeId: node.id
        };
        places.push(placeRow);
        if (key) addToKeyMap(nodePlacesByKey, key, placeRow);
    });
    return { places, mergedIntoMahalle, mergedIntoPlace };
}

function landmarkCenter(element) {
    if (element.type === 'node' && finite(element.lon) && finite(element.lat)) {
        return [element.lon, element.lat];
    }
    if (element.center && finite(element.center.lon) && finite(element.center.lat)) {
        return [element.center.lon, element.center.lat];
    }
    return null;
}

function finite(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function parkGeometryInfo(element) {
    // Returns { area, center } for a park element fetched with `out geom tags`.
    if (element.type === 'way' && Array.isArray(element.geometry) && element.geometry.length >= 4) {
        const ring = element.geometry.map(point => [point.lon, point.lat]);
        const closed = samePoint(ring[0], ring[ring.length - 1]);
        if (!closed) ring.push(ring[0].slice());
        return { area: ringAreaMeters(ring), center: ringCentroid(ring) };
    }
    if (element.type === 'relation' && Array.isArray(element.members)) {
        const rings = stitchRings(element.members);
        if (!rings.length) return { area: 0, center: null };
        let area = 0;
        let largest = rings[0];
        let largestArea = -1;
        rings.forEach(ring => {
            const ringArea = ringAreaMeters(ring);
            area += ringArea;
            if (ringArea > largestArea) {
                largestArea = ringArea;
                largest = ring;
            }
        });
        return { area, center: ringCentroid(largest) };
    }
    if (element.type === 'node' && finite(element.lon) && finite(element.lat)) {
        return { area: 0, center: [element.lon, element.lat] };
    }
    return { area: 0, center: null };
}

function pickBetterElement(current, candidate) {
    // Prefer an element that carries a wikidata tag, then a relation/way over a node.
    const rank = item => (item.tags && item.tags.wikidata ? 2 : 0) + (item.type === 'node' ? 0 : 1);
    return rank(candidate) > rank(current) ? candidate : current;
}

function shouldKeepLandmark(element, category) {
    const tags = element.tags || {};
    const name = cleanText(tags.name);
    if (!name) return false;
    const hasWikidata = Boolean(tags.wikidata);
    const hasWikipedia = Boolean(tags.wikipedia);
    const folded = foldTurkish(name);
    const required = REQUIRED_LANDMARKS.some(item => foldTurkish(item) === folded);
    if (required) return true;
    if (category === 'parks_area') return true;
    if (tags.tourism === 'museum') return true;
    if (tags.tourism === 'attraction') return hasWikidata || hasWikipedia;
    if (tags.historic === 'castle') return true;
    if (tags.historic === 'monument' || tags.historic === 'memorial') return hasWikidata || hasWikipedia;
    if (tags.amenity === 'place_of_worship') return hasWikidata;
    if (tags.railway === 'station') return true;
    if (tags.amenity === 'bus_station') return true;
    if (tags.leisure === 'park') return hasWikidata;
    if (tags.amenity === 'university') {
        return hasWikidata || /(üniversite|university)/iu.test(name);
    }
    if (tags.building === 'government' || tags.office === 'government') return hasWikidata;
    return false;
}

function buildLandmarks(landmarkData, mahalles, districts, districtById, existingPlaces = []) {
    const byOsm = new Map();
    const categories = ['tourism', 'historic', 'worship', 'railway', 'bus_station', 'parks_wikidata', 'university', 'government'];
    categories.forEach(category => {
        const payload = landmarkData[category];
        if (!payload) return;
        payload.elements.forEach(element => {
            if (!element.tags || !element.tags.name) return;
            if (!shouldKeepLandmark(element, category)) return;
            const key = `${element.type}/${element.id}`;
            const center = landmarkCenter(element);
            if (!center) return;
            const candidate = { ...element, centerLonLat: center };
            if (byOsm.has(key)) {
                const current = byOsm.get(key);
                const better = pickBetterElement(current, candidate);
                better.tags = { ...current.tags, ...candidate.tags };
                byOsm.set(key, better);
            } else {
                byOsm.set(key, candidate);
            }
        });
    });
    // Named parks without wikidata: keep only those larger than the area threshold.
    const parkPayload = landmarkData.parks_area;
    if (parkPayload) {
        parkPayload.elements.forEach(element => {
            if (!element.tags || !element.tags.name) return;
            const info = parkGeometryInfo(element);
            if (!info.center || info.area < PARK_AREA_THRESHOLD_M2) return;
            if (!shouldKeepLandmark({ ...element, tags: { ...element.tags, wikidata: element.tags.wikidata } }, 'parks_area')) return;
            const key = `${element.type}/${element.id}`;
            if (byOsm.has(key)) {
                const current = byOsm.get(key);
                if (!current.tags.wikidata && element.tags.wikidata) {
                    current.tags = { ...current.tags, ...element.tags };
                }
                return;
            }
            byOsm.set(key, {
                ...element,
                centerLonLat: info.center,
                tags: { ...element.tags }
            });
        });
    }

    // Deduplicate same feature mapped twice (same wikidata or same name nearby).
    const candidates = [];
    const seenWikidata = new Map();
    for (const element of byOsm.values()) {
        const tags = element.tags || {};
        const name = cleanText(tags.name);
        if (!name) continue;
        const wikidata = tags.wikidata || '';
        if (wikidata && seenWikidata.has(wikidata)) {
            const target = seenWikidata.get(wikidata);
            collectTagAlts(tags, target.name).forEach(alt => {
                if (!target.alts.some(existing => foldTurkish(existing) === foldTurkish(alt))) target.alts.push(alt);
            });
            continue;
        }
        const lon = element.centerLonLat[0];
        const lat = element.centerLonLat[1];
        const sameName = candidates.find(item => foldTurkish(item.name) === foldTurkish(name)
            && haversineMeters(lon, lat, item.center[0], item.center[1]) <= LANDMARK_DEDUPE_DISTANCE_M);
        if (sameName) {
            collectTagAlts(tags, sameName.name).forEach(alt => {
                if (!sameName.alts.some(existing => foldTurkish(existing) === foldTurkish(alt))) sameName.alts.push(alt);
            });
            if (tags.wikidata && !sameName.wikidata) sameName.wikidata = tags.wikidata;
            continue;
        }
        const row = {
            name,
            alts: collectTagAlts(tags, name),
            type: 'Yer',
            ilce: '',
            mahalle: '',
            center: [lon, lat],
            osm: `${element.type}/${element.id}`,
            wikidata,
            tags
        };
        candidates.push(row);
        if (wikidata) seenWikidata.set(wikidata, row);
    }

    // Drop landmarks that duplicate an area/settlement already in core (same name, close by),
    // e.g. "Hamamönü" as a quarter and as a tourism attraction.
    return candidates.filter(landmark => {
        const key = dedupeKey(landmark.name);
        const duplicate = existingPlaces.find(place => place.name && dedupeKey(place.name) === key
            && haversineMeters(landmark.center[0], landmark.center[1], place.center[0], place.center[1]) <= LANDMARK_DEDUPE_DISTANCE_M);
        if (duplicate) {
            collectTagAlts({ alt_name: landmark.alts.join(';') }, duplicate.name).forEach(alt => {
                if (!duplicate.alts.some(existing => foldTurkish(existing) === foldTurkish(alt))) duplicate.alts.push(alt);
            });
            return false;
        }
        return true;
    }).map(landmark => {
        const { mahalle, district } = findMahalle(mahalles, districts, districtById, landmark.center[0], landmark.center[1]);
        return {
            name: landmark.name,
            alts: landmark.alts,
            type: 'Yer',
            ilce: mahalle ? mahalle.ilce : (district ? district.name : ''),
            mahalle: mahalle ? mahalle.name : '',
            center: landmark.center,
            osm: landmark.osm
        };
    });
}

function streetTypeFromName(name) {
    const folded = foldTurkish(name);
    if (/(bulvari|bulvar)$/.test(folded)) return 'Bulvar';
    if (/(caddesi|cadde)$/.test(folded)) return 'Cadde';
    if (/(sokagi|sokak)$/.test(folded)) return 'Sokak';
    return 'Yol';
}

function buildStreets(streetPayloads, mahalles, districts, districtById) {
    const waysById = new Map();
    for (const payload of streetPayloads) {
        for (const element of payload.elements) {
            if (element.type === 'way' && element.tags && element.tags.name && Array.isArray(element.geometry)) {
                if (!waysById.has(element.id)) waysById.set(element.id, element);
            }
        }
    }
    const entries = new Map();
    let assignedMahalle = 0;
    let assignedIlceOnly = 0;
    let unassigned = 0;
    for (const way of waysById.values()) {
        const tags = way.tags;
        const name = cleanText(tags.name);
        if (!name) continue;
        const points = [];
        for (const point of way.geometry) {
            if (!finite(point.lon) || !finite(point.lat)) continue;
            points.push([point.lon, point.lat]);
        }
        if (points.length < 2) continue;
        const midpoint = polylineMidpoint(points);
        const { mahalle, district } = findMahalle(mahalles, districts, districtById, midpoint[0], midpoint[1]);
        let ilce = '';
        let mahalleName = '';
        let contextKey;
        if (mahalle) {
            assignedMahalle += 1;
            ilce = mahalle.ilce;
            mahalleName = mahalle.name;
            contextKey = `m${mahalle.id}`;
        } else if (district) {
            assignedIlceOnly += 1;
            ilce = district.name;
            contextKey = `d${district.id}`;
        } else {
            unassigned += 1;
            contextKey = 'x';
        }
        const normalizedName = foldTurkish(name);
        const key = `${normalizedName}|${contextKey}`;
        const length = pointSegmentLength(points);
        let entry = entries.get(key);
        if (!entry) {
            entry = {
                name,
                normalizedName,
                alts: [],
                type: streetTypeFromName(name),
                ilce,
                mahalle: mahalleName,
                points: [],
                centroidWeighted: [0, 0],
                totalLength: 0,
                longestWayId: way.id,
                longestLength: length
            };
            entries.set(key, entry);
        }
        // Keep the most common/first spelling; alt names come from all segments.
        const seenAlts = new Set([foldTurkish(entry.name), ...entry.alts.map(foldTurkish)]);
        collectTagAlts(tags, entry.name).forEach(alt => {
            const altKey = foldTurkish(alt);
            if (!seenAlts.has(altKey)) {
                seenAlts.add(altKey);
                entry.alts.push(alt);
            }
        });
        for (const point of points) entry.points.push(point);
        const centroid = weightedCentroid(points);
        if (centroid && length > 0) {
            entry.centroidWeighted[0] += centroid[0] * length;
            entry.centroidWeighted[1] += centroid[1] * length;
            entry.totalLength += length;
        }
        if (length > entry.longestLength) {
            entry.longestLength = length;
            entry.longestWayId = way.id;
        }
    }
    const streets = [];
    for (const entry of entries.values()) {
        const centroid = entry.totalLength > 0
            ? [entry.centroidWeighted[0] / entry.totalLength, entry.centroidWeighted[1] / entry.totalLength]
            : entry.points[0];
        const cosLat = Math.cos(centroid[1] * Math.PI / 180);
        let best = entry.points[0];
        let bestDistance = Infinity;
        for (const point of entry.points) {
            const dx = (point[0] - centroid[0]) * cosLat;
            const dy = point[1] - centroid[1];
            const dist = dx * dx + dy * dy;
            if (dist < bestDistance) {
                bestDistance = dist;
                best = point;
            }
        }
        streets.push({
            name: entry.name,
            alts: entry.alts,
            type: entry.type,
            ilce: entry.ilce,
            mahalle: entry.mahalle,
            center: best,
            osm: `way/${entry.longestWayId}`,
            normalizedName: entry.normalizedName
        });
    }
    return { streets, ways: waysById.size, assignedMahalle, assignedIlceOnly, unassigned };
}

function mergeLegacyPlaces(corePlaces, mahalles, districts, districtById) {
    if (!fs.existsSync(LEGACY_PLACES)) {
        log('Legacy places.json bulunamadı; yedek birleştirme atlandı.');
        return { added: [], mergedAliases: 0 };
    }
    let legacy;
    try {
        legacy = JSON.parse(fs.readFileSync(LEGACY_PLACES, 'utf8'));
    } catch (error) {
        log(`Legacy places.json okunamadı (${error.message}); yedek birleştirme atlandı.`);
        return { added: [], mergedAliases: 0 };
    }
    const legacyPlaces = Array.isArray(legacy.places) ? legacy.places : [];
    const typeFromLegacy = { 'ilçe': 'İlçe', 'mahalle': 'Mahalle', 'semt': 'Semt', 'yapı': 'Yer', 'alan': 'Yer', 'dere': 'Yer' };
    const added = [];
    let mergedAliases = 0;
    legacyPlaces.forEach(oldPlace => {
        if (!oldPlace || !oldPlace.name || !Array.isArray(oldPlace.center) || oldPlace.center.length !== 2) return;
        const oldNameKey = foldTurkish(oldPlace.name);
        const [lon, lat] = oldPlace.center;
        const matches = corePlaces.filter(place => {
            const names = [place.name, ...(place.alts || [])].map(foldTurkish);
            if (!names.includes(oldNameKey)) return false;
            return haversineMeters(lon, lat, place.center[0], place.center[1]) <= 3000;
        });
        if (matches.length) {
            const target = matches[0];
            const oldType = typeFromLegacy[oldPlace.kind] || 'Yer';
            const oldName = cleanText(oldPlace.name);
            // Hand-verified short names (e.g. "AŞTİ", "ODTÜ") read better in results than a
            // long OSM official name; keep the OSM name as an alias.
            if (oldType === 'Yer' && target.type === 'Yer'
                && oldName.length < target.name.length
                && foldTurkish(oldName) !== foldTurkish(target.name)) {
                const previousName = target.name;
                target.name = oldName;
                if (!target.alts.some(alias => foldTurkish(alias) === foldTurkish(previousName))) {
                    target.alts.unshift(previousName);
                }
            }
            (oldPlace.aliases || []).forEach(alias => {
                const aliasClean = cleanText(alias);
                if (!aliasClean) return;
                const keys = [target.name, ...(target.alts || [])].map(foldTurkish);
                if (!keys.includes(foldTurkish(aliasClean))) {
                    target.alts.push(aliasClean);
                    mergedAliases += 1;
                }
            });
            return;
        }
        const type = typeFromLegacy[oldPlace.kind] || 'Yer';
        let ilce = '';
        let mahalle = '';
        let osm;
        const sourceMatch = typeof oldPlace.source === 'string' ? oldPlace.source.match(/(node|way|relation)\/(\d+)/) : null;
        if (sourceMatch) osm = `${sourceMatch[1]}/${sourceMatch[2]}`;
        else osm = `legacy/${oldNameKey.replace(/[^a-z0-9]+/g, '-')}`;
        if (type === 'Mahalle' || type === 'Semt' || type === 'Yer' || type === 'Köy') {
            const found = findMahalle(mahalles, districts, districtById, lon, lat);
            if (found.mahalle && type === 'Yer') {
                ilce = found.mahalle.ilce;
                mahalle = found.mahalle.name;
            } else {
                ilce = found.mahalle ? found.mahalle.ilce : (found.district ? found.district.name : '');
            }
        }
        added.push({
            name: cleanText(oldPlace.name),
            alts: (oldPlace.aliases || []).map(cleanText).filter(Boolean),
            type,
            ilce,
            mahalle,
            center: [lon, lat],
            osm
        });
    });
    return { added, mergedAliases };
}

function requiredLandmarkMissing(corePlaces, name) {
    const key = foldTurkish(name);
    return !corePlaces.some(place => {
        if (place.type !== 'Yer' && place.type !== 'Semt' && place.type !== 'Mahalle') return false;
        const names = [place.name, ...(place.alts || [])].map(foldTurkish);
        return names.some(item => item === key || item.includes(key) || key.includes(item));
    });
}

function buildDictionary(values) {
    return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr'));
}

function encodeRows(records, { extra = {}, typeList = TYPE_ORDER } = {}) {
    const ilceler = buildDictionary(records.map(record => record.ilce));
    const mahalleler = buildDictionary(records.map(record => record.mahalle));
    const types = typeList.filter(type => records.some(record => record.type === type));
    const ilceIndex = new Map(ilceler.map((name, index) => [name, index]));
    const mahalleIndex = new Map(mahalleler.map((name, index) => [name, index]));
    const typeIndex = new Map(types.map((name, index) => [name, index]));
    const rows = records.map(record => {
        const seenAlts = new Set([foldTurkish(record.name)]);
        const alts = [];
        (record.alts || []).forEach(alt => {
            const clean = cleanText(alt);
            const key = foldTurkish(clean);
            if (!key || seenAlts.has(key)) return;
            seenAlts.add(key);
            alts.push(clean);
        });
        return [
            record.name,
            alts.join('|'),
            typeIndex.get(record.type),
        record.ilce ? ilceIndex.get(record.ilce) : -1,
        record.mahalle ? mahalleIndex.get(record.mahalle) : -1,
            round5(record.center[0]),
            round5(record.center[1]),
            TYPE_RANK[record.type] ?? 2,
            record.osm
        ];
    });
    const countsByType = {};
    records.forEach(record => {
        countsByType[record.type] = (countsByType[record.type] || 0) + 1;
    });
    return {
        format: 1,
        fields: FIELD_LIST,
        types,
        ilceler,
        mahalleler,
        attribution: ATTRIBUTION,
        attributionUrl: ATTRIBUTION_URL,
        source: 'OpenStreetMap (Overpass API)',
        generated: new Date().toISOString().slice(0, 10),
        counts: { total: records.length, byType: countsByType, ...extra },
        rows
    };
}

function sortCoreRecords(records) {
    return records.slice().sort((a, b) => {
        const ra = TYPE_RANK[a.type] ?? 9;
        const rb = TYPE_RANK[b.type] ?? 9;
        if (ra !== rb) return ra - rb;
        const ta = TYPE_ORDER.indexOf(a.type);
        const tb = TYPE_ORDER.indexOf(b.type);
        if (ta !== tb) return ta - tb;
        const nameCmp = a.name.localeCompare(b.name, 'tr');
        if (nameCmp !== 0) return nameCmp;
        const ilceCmp = (a.ilce || '').localeCompare(b.ilce || '', 'tr');
        if (ilceCmp !== 0) return ilceCmp;
        return (a.osm || '').localeCompare(b.osm || '');
    });
}

function sortStreetRecords(records) {
    return records.slice().sort((a, b) => {
        if (a.normalizedName !== b.normalizedName) return a.normalizedName < b.normalizedName ? -1 : 1;
        const ilceCmp = (a.ilce || '').localeCompare(b.ilce || '', 'tr');
        if (ilceCmp !== 0) return ilceCmp;
        const mahalleCmp = (a.mahalle || '').localeCompare(b.mahalle || '', 'tr');
        if (mahalleCmp !== 0) return mahalleCmp;
        return (a.osm || '').localeCompare(b.osm || '');
    });
}

async function main() {
    log('Ankara gazetteer quruluyor (OpenStreetMap / Overpass)...');
    const raw = await loadRawPlaces();
    const rawRelations = raw.elements.filter(element => element.type === 'relation');
    const rawNodes = raw.elements.filter(element => element.type === 'node');
    const districtGeoms = await loadDistrictGeometries();
    const rawDistricts = rawRelations.filter(rel => rel.tags && rel.tags.admin_level === '6' && rel.tags.name);
    log(`İlçe: ${rawDistricts.length}, mahalle relation: ${rawRelations.filter(rel => rel.tags && rel.tags.admin_level === '8' && rel.tags.name).length}, yer node: ${rawNodes.length}`);

    const { districts, districtById } = buildDistrictIndex(rawRelations, districtGeoms, rawNodes);
    const districtPayloads = [];
    for (const district of districts) {
        const payload = await loadMahalleGeometries(district.id);
        districtPayloads.push(payload);
    }
    const mahalleBuild = buildMahalles(rawRelations, districtPayloads, districts);
    const { mahalles } = mahalleBuild;
    log(`Mahalle: ${mahalles.length} (geometrisiz ${mahalleBuild.missingGeometry}, ilçe ipucu düzeltmesi ${mahalleBuild.mismatchedDistrict})`);

    const landmarkData = await loadLandmarkData();
    const placeNodeBuild = buildPlaceNodes(rawNodes, mahalles, districts, districtById);
    const landmarkRows = buildLandmarks(landmarkData, mahalles, districts, districtById, [
        ...mahalles,
        ...placeNodeBuild.places
    ]);

    const corePlaces = [];
    districts.forEach(district => {
        corePlaces.push(placeRowFromDistrict(district));
    });
    mahalles.forEach(mahalle => {
        corePlaces.push({
            name: mahalle.name,
            alts: mahalle.alts,
            type: 'Mahalle',
            ilce: mahalle.ilce,
            mahalle: '',
            center: mahalle.center,
            osm: mahalle.osm
        });
    });
    placeNodeBuild.places.forEach(place => corePlaces.push(place));
    landmarkRows.forEach(landmark => corePlaces.push(landmark));

    const afterLandmarks = corePlaces.slice();
    let legacy = mergeLegacyPlaces(corePlaces, mahalles, districts, districtById);
    legacy.added.forEach(place => corePlaces.push(place));
    // Merge landmarks that duplicate a place added by the legacy fallback as well.
    log(`Yer işaretleri: ${landmarkRows.length}; Semt/Köy node: ${placeNodeBuild.places.length} (mahalleye birleşen ${placeNodeBuild.mergedIntoMahalle}, node birleşen ${placeNodeBuild.mergedIntoPlace})`);
    log(`Eski places.json yedeği: ${legacy.added.length} yeni kayıt, ${legacy.mergedAliases} takma ad eklendi`);

    // Ensure required landmarks are present.
    const missingRequired = REQUIRED_LANDMARKS.filter(name => requiredLandmarkMissing(corePlaces, name));
    if (missingRequired.length) {
        log(`UYARI: zorunlu yer işaretleri eksik: ${missingRequired.join(', ')}`);
    } else {
        log('Zorunlu yer işaretleri tamam.');
    }

    // Streets need the full mahalle polygons. Fetch per district, then assign every way.
    const streetPayloads = [];
    for (const district of districts) {
        const payload = await loadStreetGeometries(district);
        streetPayloads.push(payload);
    }
    const streetBuild = buildStreets(streetPayloads, mahalles, districts, districtById);
    log(`Sokak: ${streetBuild.streets.length} kayıt, ${streetBuild.ways} way (mahalle ${streetBuild.assignedMahalle}, sadece ilçe ${streetBuild.assignedIlceOnly}, boşta ${streetBuild.unassigned})`);

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const coreSorted = sortCoreRecords(corePlaces);
    const coreJson = encodeRows(coreSorted);
    const streetsJson = encodeRows(sortStreetRecords(streetBuild.streets), {
        extra: { ways: streetBuild.ways },
        typeList: ['Bulvar', 'Cadde', 'Sokak', 'Yol']
    });

    const coreText = JSON.stringify(coreJson);
    const streetsText = JSON.stringify(streetsJson);
    fs.writeFileSync(path.join(OUT_DIR, 'places-core.json'), coreText);
    fs.writeFileSync(path.join(OUT_DIR, 'places-streets.json'), streetsText);

    const report = (label, text) => {
        const rawKb = (Buffer.byteLength(text) / 1024).toFixed(1);
        const gzipKb = (zlib.gzipSync(Buffer.from(text)).length / 1024).toFixed(1);
        log(`${label}: ${rawKb} KB raw, ${gzipKb} KB gzip`);
    };
    log(`Çekirdek kayıtlar: ${coreSorted.length} (${JSON.stringify(coreJson.counts.byType)})`);
    log(`Sokak kayıtları: ${streetBuild.streets.length} (${JSON.stringify(streetsJson.counts.byType)})`);
    report('places-core.json', coreText);
    report('places-streets.json', streetsText);
    if (missingRequired.length) process.exitCode = 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        console.error(error);
        process.exit(1);
    });
}
