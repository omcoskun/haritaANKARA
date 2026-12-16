#!/usr/bin/env node
// Builds src/data/layerBounds.json from the Mapbox TileJSON of every catalog layer.
//
// Why: the tile extent of a layer is needed before the layer is ever opened (coverage chips in
// search, timeline notices, zoom-to-layer). Fetching TileJSON at startup would add requests for
// layers the visitor never looks at, so the bounds are fetched once here and shipped as data.
//
// Tokens come from the environment (process.env) or mapui/.env.local:
//   VITE_MAPBOX_TOKEN_OMCOSKUN  omcoskun.* tilesets (falls back to the default token)
//   VITE_MAPBOX_TOKEN           optional override for the default token
//   (default token otherwise comes from MAP_CONSTANTS.MAPBOX_TOKEN in src/Constants.jsx)
// Tokens are never printed. Output is only { layerId: [w, s, e, n], _generated, _source }.
//
// Usage: node scripts/build-layer-bounds.mjs   (from mapui/)
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const layersPath = path.join(rootDir, 'src/data/layers.js');
const constantsPath = path.join(rootDir, 'src/Constants.jsx');
const envLocalPath = path.join(rootDir, '.env.local');
const outPath = path.join(rootDir, 'src/data/layerBounds.json');

const MAPBOX_API = 'https://api.mapbox.com/v4/';
const MAPBOX_SCHEME = 'mapbox://';

export function parseEnvFile(text) {
    const env = {};
    String(text || '').split(/\r?\n/).forEach(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
        if (!match) return;
        let value = match[2].trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        env[match[1]] = value;
    });
    return env;
}

// Reads id/source pairs from the catalog's layerDefinitions without executing browser modules.
export function parseCatalogSources(sourceText) {
    const entries = [];
    const pattern = /\{\s*id:\s*["']([^"']+)["']\s*,\s*source:\s*["']([^"']+)["']/g;
    let match;
    while ((match = pattern.exec(sourceText)) !== null) {
        entries.push({ id: match[1], source: match[2] });
    }
    return entries;
}

export function parseDefaultToken(constantsText) {
    const match = /MAPBOX_TOKEN\s*:\s*['"]([^'"]+)['"]/.exec(constantsText);
    return match ? match[1] : '';
}

export function tokenForSource(source, env, defaultToken) {
    if (source.startsWith(`${MAPBOX_SCHEME}omcoskun.`)) {
        return env.VITE_MAPBOX_TOKEN_OMCOSKUN || defaultToken;
    }
    return env.VITE_MAPBOX_TOKEN || defaultToken;
}

export function tileJsonUrlForSource(source, token) {
    if (!source.startsWith(MAPBOX_SCHEME)) return source;
    const tileset = source.slice(MAPBOX_SCHEME.length);
    return `${MAPBOX_API}${tileset}.json?secure&access_token=${encodeURIComponent(token)}`;
}

function cleanBounds(value) {
    if (!Array.isArray(value) || value.length !== 4) return null;
    if (!value.every(number => typeof number === 'number' && Number.isFinite(number))) return null;
    const [west, south, east, north] = value;
    if (west < -180 || east > 180 || south < -90 || north > 90) return null;
    if (!(west < east && south < north)) return null;
    return [west, south, east, north].map(number => Math.round(number * 1e6) / 1e6);
}

export async function buildLayerBounds({ root = rootDir, fetchImpl = fetch } = {}) {
    const [layersText, constantsText, envLocalText] = await Promise.all([
        readFile(path.join(root, 'src/data/layers.js'), 'utf8'),
        readFile(path.join(root, 'src/Constants.jsx'), 'utf8'),
        readFile(path.join(root, '.env.local'), 'utf8').catch(() => '')
    ]);
    const entries = parseCatalogSources(layersText);
    if (entries.length === 0) throw new Error('No layers found in src/data/layers.js');
    const fileEnv = parseEnvFile(envLocalText);
    // process.env wins over .env.local.
    const env = { ...fileEnv, ...process.env };
    const defaultToken = parseDefaultToken(constantsText);
    const result = {};
    const failures = [];
    const queue = entries.slice();

    async function worker() {
        while (queue.length > 0) {
            const entry = queue.shift();
            try {
                const token = tokenForSource(entry.source, env, defaultToken);
                const url = tileJsonUrlForSource(entry.source, token);
                const controller = typeof AbortController === 'function' ? new AbortController() : null;
                const timer = controller ? setTimeout(() => controller.abort(), 30000) : null;
                let bounds;
                try {
                    const response = await fetchImpl(url, controller ? { signal: controller.signal } : undefined);
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const json = await response.json();
                    bounds = cleanBounds(json && json.bounds);
                    if (!bounds) throw new Error('TileJSON has no valid bounds');
                } finally {
                    if (timer) clearTimeout(timer);
                }
                result[entry.id] = bounds;
            } catch (error) {
                failures.push({ id: entry.id, message: error && error.message ? error.message : String(error) });
            }
        }
    }

    const workers = [];
    for (let i = 0; i < Math.min(4, entries.length); i += 1) workers.push(worker());
    await Promise.all(workers);

    // Keep catalog order and omit layers whose TileJSON could not be read.
    const ordered = {};
    entries.forEach(entry => {
        if (Object.prototype.hasOwnProperty.call(result, entry.id)) ordered[entry.id] = result[entry.id];
    });
    ordered._generated = new Date().toISOString();
    ordered._source = 'Mapbox TileJSON bounds';
    return { result: ordered, failures, count: entries.length };
}

async function main() {
    const { result, failures, count } = await buildLayerBounds();
    if (failures.length > 0) {
        failures.forEach(failure => {
            console.error(`Bounds alınamadı: ${failure.id} (${failure.message})`);
        });
        if (process.env.ALLOW_PARTIAL_BOUNDS !== '1') {
            console.error('Tüm katman sınırları alınamadı; dosya yazılmadı.');
            process.exitCode = 1;
            return;
        }
    }
    await writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
    console.log(`Katman sınırları yazıldı: ${Object.keys(result).length - 2}/${count} katman -> src/data/layerBounds.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        // Avoid printing the error object raw: a URL with a token may be attached.
        console.error('Katman sınırları oluşturulamadı:', error && error.message ? error.message : 'bilinmeyen hata');
        process.exitCode = 1;
    });
}
