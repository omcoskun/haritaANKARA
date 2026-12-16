// Web Mercator tile maths for the sheets' small pictures. Pure functions, shared by the browser
// (kucukResim.js) and the build script (scripts/build-thumbnails.mjs).

export const TILE = 256;

export const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
export const latToY = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
export const xToLon = (x, z) => (x / 2 ** z) * 360 - 180;
export const yToLat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

/*
 * The deepest zoom at which the sheet still fits in a block of at most `side` × `side` tiles
 * (2 × 2 in the browser; the build script may ask for a larger block and a sharper picture).
 * tj: { minzoom, maxzoom } from the sheet's TileJSON.
 */
export function thumbGrid(bounds, tj, side = 2) {
    const [w, s, e, n] = bounds;
    for (let z = Math.min(tj.maxzoom, 18); z >= tj.minzoom; z--) {
        const x0 = Math.floor(lonToX(w, z));
        const x1 = Math.floor(lonToX(e, z) - 1e-9);
        const y0 = Math.floor(latToY(n, z));
        const y1 = Math.floor(latToY(s, z) - 1e-9);
        if (x1 - x0 < side && y1 - y0 < side) return { z, x0, x1, y0, y1 };
    }
    return null;
}

/*
 * Where the sheet lies inside the stitched block, on whole pixels, and the corners of that crop
 * as [[west, north], [east, north], [east, south], [west, south]] (the order MapLibre's image
 * and canvas sources expect).
 */
export function thumbCrop(bounds, grid) {
    const [w, s, e, n] = bounds;
    const { z, x0, y0 } = grid;
    const left = Math.floor((lonToX(w, z) - x0) * TILE);
    const right = Math.ceil((lonToX(e, z) - x0) * TILE);
    const top = Math.floor((latToY(n, z) - y0) * TILE);
    const bottom = Math.ceil((latToY(s, z) - y0) * TILE);
    const west = xToLon(x0 + left / TILE, z);
    const east = xToLon(x0 + right / TILE, z);
    const north = yToLat(y0 + top / TILE, z);
    const south = yToLat(y0 + bottom / TILE, z);
    return {
        left,
        top,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top),
        coordinates: [[west, north], [east, north], [east, south], [west, south]]
    };
}

// "…/{z}/{x}/{y}.jpg?access_token=…" -> WebP (keeps the transparent surround), 1x or 2x.
export function tileTemplate(template, hiDpi) {
    return template.replace(/\/\{z\}\/\{x\}\/\{y\}(?:@2x)?\.\w+/, `/{z}/{x}/{y}${hiDpi ? '@2x' : ''}.webp`);
}
