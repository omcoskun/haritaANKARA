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

function loadManifest() {
    if (!manifest) {
        manifest = fetch(`${base()}thumbs/index.json`)
            .then(response => (response.ok ? response.json() : null))
            .then(json => (json && json.sheets ? json.sheets : {}))
            .catch(() => ({}));
    }
    return manifest;
}

const bitmapOf = address => fetch(address)
    .then(response => (response.ok ? response.blob() : null))
    .then(blob => (blob ? createImageBitmap(blob) : null));

function fromFile(entry) {
    return bitmapOf(`${base()}thumbs/${entry.file}`).then(bitmap => {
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
        .then(sheets => (sheets[layer.id] ? fromFile(sheets[layer.id]).catch(() => null) : null))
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

// Fetches the pictures four at a time, in the given order.
export function prefetchThumbs(layers) {
    const queue = layers.filter(layer => layer && !jobs.has(layer.id));
    const next = () => {
        const layer = queue.shift();
        if (!layer) return Promise.resolve();
        return loadThumb(layer).then(next);
    };
    return Promise.all([next(), next(), next(), next()]);
}
