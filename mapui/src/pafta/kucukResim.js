// One small picture per sheet, shown at once while the needle moves (spec 6.1).
//
// Preferred source: the files made at build time by scripts/build-thumbnails.mjs, listed in
// public/thumbs/index.json as { version: 1, sheets: { [id]: { file, coordinates } } }.
// Fallback (no file for a sheet, or the list is missing): the picture is stitched in the
// browser from at most four low-zoom tiles of the sheet.
import { loadTileJson } from './tilejson';
import { TILE, thumbGrid, thumbCrop, tileTemplate } from './karolar';

const base = () => {
    const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.BASE_URL : './';
    const value = env || './';
    return value.endsWith('/') ? value : `${value}/`;
};

let manifest = null;
const jobs = new Map(); // id -> Promise<thumb | null>
const ready = new Map(); // id -> { canvas, coordinates }
// One request per picture file for the whole visit: the map's preview, the layer list, the year
// selector and the point results all read the same downloaded file.
const files = new Map(); // id -> Promise<Blob | null>
const addresses = new Map(); // id -> object URL of that file, for <img>

function loadManifest() {
    if (!manifest) {
        manifest = fetch(`${base()}thumbs/index.json`)
            .then(response => (response.ok ? response.json() : null))
            .then(json => (json && json.sheets ? json.sheets : {}))
            .catch(() => ({}));
    }
    return manifest;
}

const blobOf = address => fetch(address).then(response => (response.ok ? response.blob() : null));

const bitmapOf = address => blobOf(address).then(blob => (blob ? createImageBitmap(blob) : null));

// The build's file of a sheet, fetched once; a failed request may be tried again later.
function fileOf(id, entry) {
    if (files.has(id)) return files.get(id);
    const file = blobOf(`${base()}thumbs/${entry.file}`).then(blob => {
        if (!blob) files.delete(id);
        return blob;
    }, () => {
        files.delete(id);
        return null;
    });
    files.set(id, file);
    return file;
}

function fromFile(id, entry) {
    return fileOf(id, entry).then(blob => (blob ? createImageBitmap(blob) : null)).then(bitmap => {
        if (!bitmap) return null;
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        if (bitmap.close) bitmap.close();
        return { canvas, coordinates: entry.coordinates };
    });
}

async function stitch(layer) {
    const tj = await loadTileJson(layer);
    const bounds = tj.bounds || layer.bounds;
    const grid = thumbGrid(bounds, tj);
    if (!grid) return null;
    const template = tj.mapbox === false ? tj.tiles[0] : tileTemplate(tj.tiles[0], false);
    const requests = [];
    for (let x = grid.x0; x <= grid.x1; x++) {
        for (let y = grid.y0; y <= grid.y1; y++) {
            const address = template.replace('{z}', grid.z).replace('{x}', x).replace('{y}', y);
            requests.push(bitmapOf(address).then(bitmap => ({ x, y, bitmap }), () => ({ x, y, bitmap: null })));
        }
    }
    const tiles = await Promise.all(requests);
    if (!tiles.some(tile => tile.bitmap)) return null;
    const crop = thumbCrop(bounds, grid);
    const canvas = document.createElement('canvas');
    canvas.width = crop.width;
    canvas.height = crop.height;
    const context = canvas.getContext('2d');
    tiles.forEach(tile => {
        if (!tile.bitmap) return;
        context.drawImage(tile.bitmap, (tile.x - grid.x0) * TILE - crop.left, (tile.y - grid.y0) * TILE - crop.top, TILE, TILE);
        if (tile.bitmap.close) tile.bitmap.close();
    });
    return { canvas, coordinates: crop.coordinates };
}

export function loadThumb(layer) {
    if (!layer || !layer.bounds) return Promise.resolve(null);
    if (jobs.has(layer.id)) return jobs.get(layer.id);
    const job = loadManifest()
        .then(sheets => (sheets[layer.id] ? fromFile(layer.id, sheets[layer.id]).catch(() => null) : null))
        .then(thumb => thumb || stitch(layer))
        .then(thumb => {
            if (thumb) ready.set(layer.id, thumb);
            else jobs.delete(layer.id);
            return thumb;
        })
        .catch(() => {
            jobs.delete(layer.id);
            return null;
        });
    jobs.set(layer.id, job);
    return job;
}

// The picture if it has arrived, synchronously (null otherwise).
export const thumbFor = id => ready.get(id) || null;

/*
 * The address of a sheet's picture for an <img>, from the same single download as the map's
 * preview; null when the build made no file for it or it could not be loaded.
 */
export function pictureAddress(layer) {
    if (!layer) return Promise.resolve(null);
    if (addresses.has(layer.id)) return Promise.resolve(addresses.get(layer.id));
    return loadManifest()
        .then(sheets => (sheets[layer.id] ? fileOf(layer.id, sheets[layer.id]) : null))
        .then(blob => {
            if (!blob) return null;
            if (!addresses.has(layer.id)) addresses.set(layer.id, URL.createObjectURL(blob));
            return addresses.get(layer.id);
        })
        .catch(() => null);
}

// The <img> address if the picture has arrived, synchronously (null otherwise).
export const readyAddress = id => addresses.get(id) || null;

/*
 * Fetches the pictures four at a time, in the given order. A newer call replaces the sheets an
 * older one has not started yet (design F.3): the last place the visitor went comes first, and
 * a fast drag over the ruler leaves no long queue behind it. Resolves once nothing is waiting.
 */
const AT_ONCE = 4;
let queue = [];
let running = 0;
let waiting = [];

function pump() {
    while (running < AT_ONCE && queue.length) {
        const layer = queue.shift();
        if (jobs.has(layer.id)) continue;
        running += 1;
        loadThumb(layer).then(() => {
            running -= 1;
            pump();
        });
    }
    if (!running && !queue.length) {
        const done = waiting;
        waiting = [];
        done.forEach(resolve => resolve());
    }
}

export function prefetchThumbs(layers) {
    const seen = new Set();
    queue = (layers || []).filter(layer => {
        if (!layer || !layer.bounds || jobs.has(layer.id) || seen.has(layer.id)) return false;
        seen.add(layer.id);
        return true;
    });
    const done = new Promise(resolve => waiting.push(resolve));
    pump();
    return done;
}
