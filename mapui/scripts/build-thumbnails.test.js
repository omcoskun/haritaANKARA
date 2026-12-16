import { describe, it, expect, vi } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
    parsePam,
    writePam,
    stitch,
    crop,
    fitSize,
    buildThumbnails
} from './build-thumbnails.mjs';
import { TILE, thumbGrid, thumbCrop } from '../src/pafta/karolar.js';

function makeImage(width, height, pixelAt) {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const index = (y * width + x) * 4;
            const [r, g, b, a] = pixelAt(x, y);
            data[index] = r;
            data[index + 1] = g;
            data[index + 2] = b;
            data[index + 3] = a;
        }
    }
    return { width, height, data };
}

function pixel(image, x, y) {
    const index = (y * image.width + x) * 4;
    return Array.from(image.data.slice(index, index + 4));
}

describe('PAM', () => {
    it('round-trips a small RGBA image', () => {
        const image = {
            width: 2,
            height: 1,
            data: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])
        };
        const buffer = writePam(image);
        expect(Buffer.isBuffer(buffer)).toBe(true);
        expect(buffer.toString('latin1')).toContain(
            'P7\nWIDTH 2\nHEIGHT 1\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n'
        );
        const parsed = parsePam(buffer);
        expect(parsed.width).toBe(2);
        expect(parsed.height).toBe(1);
        expect(Array.from(parsed.data)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });

    it('rejects a wrong magic', () => {
        const buffer = writePam({
            width: 1,
            height: 1,
            data: Uint8Array.from([1, 2, 3, 4])
        });
        buffer[1] = 0x36;
        expect(() => parsePam(buffer)).toThrow(/PAM/);
    });

    it('rejects DEPTH other than 4', () => {
        const buffer = Buffer.from(
            'P7\nWIDTH 1\nHEIGHT 1\nDEPTH 3\nMAXVAL 255\nTUPLTYPE RGB\nENDHDR\nabc',
            'ascii'
        );
        expect(() => parsePam(buffer)).toThrow(/DEPTH/);
    });

    it('rejects too few bytes', () => {
        const header = Buffer.from(
            'P7\nWIDTH 2\nHEIGHT 1\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n',
            'ascii'
        );
        const buffer = Buffer.concat([header, Buffer.from([1, 2, 3, 4])]);
        expect(() => parsePam(buffer)).toThrow(/PAM/);
    });
});

describe('stitch', () => {
    it('stitches 2 × 1 tiles with one null tile left transparent', () => {
        const left = makeImage(TILE, TILE, () => [10, 20, 30, 255]);
        const result = stitch([
            { column: 0, row: 0, image: left },
            { column: 1, row: 0, image: null }
        ], 2, 1);
        expect(result.width).toBe(TILE * 2);
        expect(result.height).toBe(TILE);
        expect(result.data.length).toBe(TILE * 2 * TILE * 4);
        expect(pixel(result, 0, 0)).toEqual([10, 20, 30, 255]);
        expect(pixel(result, TILE - 1, TILE - 1)).toEqual([10, 20, 30, 255]);
        expect(pixel(result, TILE, 0)).toEqual([0, 0, 0, 0]);
        expect(pixel(result, TILE * 2 - 1, TILE - 1)).toEqual([0, 0, 0, 0]);
    });
});

describe('crop', () => {
    const source = makeImage(4, 3, (x, y) => [x * 10, y * 10, x + y, 255]);

    it('crops a region inside the image', () => {
        const result = crop(source, { left: 1, top: 1, width: 2, height: 2 });
        expect(result.width).toBe(2);
        expect(result.height).toBe(2);
        expect(pixel(result, 0, 0)).toEqual([10, 10, 2, 255]);
        expect(pixel(result, 1, 0)).toEqual([20, 10, 3, 255]);
        expect(pixel(result, 0, 1)).toEqual([10, 20, 3, 255]);
        expect(pixel(result, 1, 1)).toEqual([20, 20, 4, 255]);
    });

    it('leaves the part outside the image transparent', () => {
        const result = crop(source, { left: -1, top: -1, width: 6, height: 5 });
        expect(result.width).toBe(6);
        expect(result.height).toBe(5);
        expect(pixel(result, 0, 0)).toEqual([0, 0, 0, 0]);
        expect(pixel(result, 1, 1)).toEqual([0, 0, 0, 255]);
        expect(pixel(result, 4, 3)).toEqual([30, 20, 5, 255]);
        expect(pixel(result, 4, 4)).toEqual([0, 0, 0, 0]);
        expect(pixel(result, 5, 0)).toEqual([0, 0, 0, 0]);
    });
});

describe('fitSize', () => {
    it('returns the resized dimensions only when the longest side is over 512', () => {
        expect(fitSize(1024, 512)).toEqual([512, 256]);
        expect(fitSize(512, 100)).toBeNull();
        expect(fitSize(2000, 1)).toEqual([512, 1]);
    });
});

const WEBP = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.from([0x00, 0x00, 0x00, 0x00]),
    Buffer.from('WEBP'),
    Buffer.from('VP8 ')
]);

function jsonResponse(value) {
    return { ok: true, status: 200, json: async () => value };
}

function bufferResponse() {
    return { ok: true, status: 200, arrayBuffer: async () => WEBP };
}

function statusResponse(status) {
    return { ok: false, status };
}

function makeTileImage(pixelAt = () => [0, 0, 0, 255]) {
    return makeImage(TILE, TILE, pixelAt);
}

function expectedCoordinates(tj) {
    const grid = thumbGrid(tj.bounds, tj, 3);
    return thumbCrop(tj.bounds, grid).coordinates.map(pair =>
        pair.map(value => Math.round(value * 1e6) / 1e6)
    );
}

async function makeFixture() {
    const base = await mkdtemp(path.join(tmpdir(), 'pafta-thumb-test-'));
    const root = path.join(base, 'root');
    const outDir = path.join(base, 'thumbs');
    await mkdir(path.join(root, 'src/data'), { recursive: true });
    await writeFile(path.join(root, 'src/data/layers.js'), '');
    await writeFile(
        path.join(root, 'src/Constants.jsx'),
        "export const MAP_CONSTANTS = { MAPBOX_TOKEN: 'pk.varsayilan' };\n"
    );
    return { base, root, outDir };
}

describe('buildThumbnails', () => {
    const env = {
        VITE_MAPBOX_TOKEN: 'pk.gizli',
        VITE_MAPBOX_TOKEN_OMCOSKUN: 'pk.gizli'
    };

    it('builds two thumbnails in catalog order and tolerates a 404 tile', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tjA = {
                bounds: [-10, 10, 10, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/a/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const tjB = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/b/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const urls = [];
            const fetchImpl = vi.fn(async url => {
                urls.push(url);
                if (url.includes('omcoskun.test-a.json')) return jsonResponse(tjA);
                if (url.includes('ibrahimsaricicek.test-b.json')) return jsonResponse(tjB);
                if (url.includes('/a/1/0/0.webp')) return bufferResponse();
                if (url.includes('/a/1/1/0.webp')) return statusResponse(404);
                if (url.includes('/b/1/1/0.webp')) return bufferResponse();
                return statusResponse(404);
            });
            const decode = vi.fn(async () => makeTileImage());
            const encodedFiles = [];
            const encode = vi.fn(async (image, filePath) => {
                encodedFiles.push(path.basename(filePath));
            });
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [
                    { id: 'a', source: 'mapbox://omcoskun.test-a' },
                    { id: 'b', source: 'mapbox://ibrahimsaricicek.test-b' }
                ]
            });
            expect(result.failures).toEqual([]);
            expect(Object.keys(result.index)).toEqual(['a', 'b']);
            expect(result.index.a).toEqual({ file: 'a.webp', coordinates: expectedCoordinates(tjA) });
            expect(result.index.b).toEqual({ file: 'b.webp', coordinates: expectedCoordinates(tjB) });
            expect(encodedFiles.slice().sort()).toEqual(['a.webp', 'b.webp']);
            expect(decode).toHaveBeenCalledTimes(2);
            expect(urls.some(url => url.includes('/a/1/1/0.webp'))).toBe(true);
            expect(urls.every(url => !/\{z\}|\{x\}|\{y\}/.test(url))).toBe(true);
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('records a failure naming the sheet when a tile answers 500', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tj = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/bozuk/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.bozuk.json')) return jsonResponse(tj);
                if (url.includes('/bozuk/1/1/0.webp')) return statusResponse(500);
                return statusResponse(404);
            });
            const decode = vi.fn(async () => makeTileImage());
            const encode = vi.fn(async () => {});
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [{ id: 'bozuk-sheet', source: 'mapbox://omcoskun.bozuk' }]
            });
            expect(result.failures).toHaveLength(1);
            expect(result.failures[0].id).toBe('bozuk-sheet');
            expect(result.failures[0].message).toBe('HTTP 500');
            expect(result.index).toEqual({});
            expect(decode).not.toHaveBeenCalled();
            expect(encode).not.toHaveBeenCalled();
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('never puts the token in a failure message when fetch throws an error containing the URL', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tj = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/b/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.sizinti-a.json')) {
                    throw new Error('ağ hatası: https://api.mapbox.com/v4/omcoskun.sizinti-a.json?access_token=pk.gizli');
                }
                if (url.includes('omcoskun.sizinti-b.json')) return jsonResponse(tj);
                if (url.includes('/b/1/1/0.webp')) {
                    throw new Error('karo indirilemedi: https://tiles.test/b/1/1/0.webp?access_token=pk.gizli');
                }
                return statusResponse(404);
            });
            const decode = vi.fn(async () => makeTileImage());
            const encode = vi.fn(async () => {});
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [
                    { id: 'sizinti-a', source: 'mapbox://omcoskun.sizinti-a' },
                    { id: 'sizinti-b', source: 'mapbox://omcoskun.sizinti-b' }
                ]
            });
            expect(result.failures.map(failure => failure.id)).toEqual(['sizinti-a', 'sizinti-b']);
            expect(result.failures.every(failure => failure.message === 'ağ hatası')).toBe(true);
            const failureText = JSON.stringify(result.failures);
            expect(failureText).not.toContain('pk.gizli');
            expect(failureText).not.toContain('https://');
            expect(result.index).toEqual({});
            expect(decode).not.toHaveBeenCalled();
            expect(encode).not.toHaveBeenCalled();
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('rejects a sheet when every requested tile answers 404', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tj = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/bos/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.bos.json')) return jsonResponse(tj);
                return statusResponse(404);
            });
            const decode = vi.fn(async () => makeTileImage());
            const encode = vi.fn(async () => {});
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [{ id: 'bos', source: 'mapbox://omcoskun.bos' }]
            });
            expect(result.failures).toEqual([{ id: 'bos', message: 'hiç karo alınamadı' }]);
            expect(result.index).toEqual({});
            expect(decode).not.toHaveBeenCalled();
            expect(encode).not.toHaveBeenCalled();
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('rejects a decoded tile whose alpha is zero everywhere', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tj = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/saydam/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.saydam.json')) return jsonResponse(tj);
                if (url.includes('.webp')) return bufferResponse();
                return statusResponse(404);
            });
            const decode = vi.fn(async () => makeTileImage(() => [200, 100, 50, 0]));
            const encode = vi.fn(async () => {});
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [{ id: 'saydam', source: 'mapbox://omcoskun.saydam' }]
            });
            expect(result.failures).toEqual([{ id: 'saydam', message: 'görüntü tamamen saydam' }]);
            expect(result.index).toEqual({});
            expect(encode).not.toHaveBeenCalled();
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('rejects a crop that is transparent even when pixels outside the crop are opaque', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tj = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/kropar/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const grid = thumbGrid(tj.bounds, tj, 3);
            expect(grid.x1).toBe(grid.x0);
            expect(grid.y1).toBe(grid.y0);
            const box = thumbCrop(tj.bounds, grid);
            let outside = null;
            for (let y = 0; y < TILE && !outside; y += 1) {
                for (let x = 0; x < TILE; x += 1) {
                    const inCrop = x >= box.left && x < box.left + box.width
                        && y >= box.top && y < box.top + box.height;
                    if (!inCrop) {
                        outside = [x, y];
                        break;
                    }
                }
            }
            expect(outside).not.toBeNull();
            const [outsideX, outsideY] = outside;
            const tile = makeTileImage((x, y) => [
                10,
                20,
                30,
                x === outsideX && y === outsideY ? 255 : 0
            ]);
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.kropar.json')) return jsonResponse(tj);
                if (url.includes('.webp')) return bufferResponse();
                return statusResponse(404);
            });
            const decode = vi.fn(async () => tile);
            const encode = vi.fn(async () => {});
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [{ id: 'kropar', source: 'mapbox://omcoskun.kropar' }]
            });
            expect(result.failures).toEqual([{ id: 'kropar', message: 'görüntü tamamen saydam' }]);
            expect(result.index).toEqual({});
            expect(encode).not.toHaveBeenCalled();
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('accepts a crop with a single alpha-1 pixel', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const tj = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/gorunur/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const grid = thumbGrid(tj.bounds, tj, 3);
            const box = thumbCrop(tj.bounds, grid);
            const insideX = box.left + Math.floor(box.width / 2);
            const insideY = box.top + Math.floor(box.height / 2);
            const tile = makeTileImage((x, y) => [
                0,
                0,
                0,
                x === insideX && y === insideY ? 1 : 0
            ]);
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.gorunur.json')) return jsonResponse(tj);
                if (url.includes('.webp')) return bufferResponse();
                return statusResponse(404);
            });
            const decode = vi.fn(async () => tile);
            const encode = vi.fn(async () => {});
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [{ id: 'gorunur', source: 'mapbox://omcoskun.gorunur' }]
            });
            expect(result.failures).toEqual([]);
            expect(Object.keys(result.index)).toEqual(['gorunur']);
            expect(result.index.gorunur).toEqual({
                file: 'gorunur.webp',
                coordinates: expectedCoordinates(tj)
            });
            expect(encode).toHaveBeenCalledTimes(1);
            const encoded = encode.mock.calls[0][0];
            const relativeX = insideX - box.left;
            const relativeY = insideY - box.top;
            expect(encoded.data[(relativeY * encoded.width + relativeX) * 4 + 3]).toBe(1);
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });

    it('returns only valid entries when a batch mixes valid and empty sheets', async () => {
        const { base, root, outDir } = await makeFixture();
        try {
            const valid = {
                bounds: [10, 10, 20, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/gecerli/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const empty = {
                bounds: [-10, 10, 10, 20],
                minzoom: 1,
                maxzoom: 1,
                tiles: ['https://tiles.test/bos/{z}/{x}/{y}.png?access_token=pk.gizli']
            };
            const fetchImpl = vi.fn(async url => {
                if (url.includes('omcoskun.gecerli.json')) return jsonResponse(valid);
                if (url.includes('omcoskun.bos.json')) return jsonResponse(empty);
                if (url.includes('/gecerli/') && /\.webp(?:\?|$)/.test(url)) return bufferResponse();
                return statusResponse(404);
            });
            const decode = vi.fn(async () => makeTileImage());
            const encodedFiles = [];
            const encode = vi.fn(async (image, filePath) => {
                encodedFiles.push(path.basename(filePath));
            });
            const result = await buildThumbnails({
                root,
                outDir,
                env,
                fetchImpl,
                decode,
                encode,
                layers: [
                    { id: 'bos', source: 'mapbox://omcoskun.bos' },
                    { id: 'gecerli', source: 'mapbox://omcoskun.gecerli' }
                ]
            });
            expect(Object.keys(result.index)).toEqual(['gecerli']);
            expect(result.index.gecerli).toEqual({
                file: 'gecerli.webp',
                coordinates: expectedCoordinates(valid)
            });
            expect(result.failures).toEqual([{ id: 'bos', message: 'hiç karo alınamadı' }]);
            expect(encodedFiles).toEqual(['gecerli.webp']);
            expect(encode).toHaveBeenCalledTimes(1);
        } finally {
            await rm(base, { recursive: true, force: true });
        }
    });
});
