#!/usr/bin/env node
// Builds public/thumbs/<sheet>.webp and public/thumbs/index.json: one small picture per map sheet
// so the app can show the sheet at once while its real tiles load.
//
// Why: fetching and stitching tiles in the browser before the first glimpse is slow. A handful of
// tiles at a low zoom, cropped to the sheet's bounds and encoded once here, gives every sheet a
// small preview image with transparent margins.
//
// Tokens come from the environment (process.env) or mapui/.env.local:
//   VITE_MAPBOX_TOKEN_OMCOSKUN  omcoskun.* tilesets (falls back to the default token)
//   VITE_MAPBOX_TOKEN           optional override for the default token
//   (default token otherwise comes from MAP_CONSTANTS.MAPBOX_TOKEN in src/Constants.jsx)
// Tokens are never printed. Output is only public/thumbs/*.webp and index.json (file + coordinates).
//
// Needs: dwebp and cwebp on PATH (WebP command line tools).
// Usage: node scripts/build-thumbnails.mjs   (from mapui/)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    parseEnvFile,
    parseCatalogSources,
    parseDefaultToken,
    tokenForSource,
    tileJsonUrlForSource
} from './build-layer-bounds.mjs';
import { TILE, thumbGrid, thumbCrop, tileTemplate } from '../src/pafta/karolar.js';

const execFileAsync = promisify(execFile);

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const defaultOutDir = path.join(rootDir, 'public/thumbs');

class SheetError extends Error {}

const round6 = value => Math.round(value * 1e6) / 1e6;

export function parsePam(buffer) {
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
    if (bytes.length < 2 || bytes[0] !== 0x50 || bytes[1] !== 0x37) {
        throw new Error('Geçersiz PAM dosyası');
    }
    const lines = [];
    let offset = 0;
    let foundEnd = false;
    while (offset < bytes.length) {
        const newline = bytes.indexOf(0x0a, offset);
        const end = newline === -1 ? bytes.length : newline;
        let line = bytes.toString('ascii', offset, end);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        lines.push(line);
        offset = newline === -1 ? bytes.length : newline + 1;
        if (line === 'ENDHDR') {
            foundEnd = true;
            break;
        }
        if (lines.length > 32) break;
    }
    if (lines[0] !== 'P7' || !foundEnd) {
        throw new Error('Geçersiz PAM dosyası');
    }
    const header = {};
    for (let i = 1; i < lines.length - 1; i += 1) {
        const line = lines[i];
        if (!line || line.startsWith('#')) continue;
        const match = /^([A-Z]+)\s+(.+)$/.exec(line);
        if (!match) throw new Error('Geçersiz PAM başlığı');
        header[match[1]] = match[2].trim();
    }
    const depth = Number(header.DEPTH);
    if (depth !== 4) throw new Error('PAM DEPTH 4 olmalı');
    const width = Number(header.WIDTH);
    const height = Number(header.HEIGHT);
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        throw new Error('Geçersiz PAM başlığı');
    }
    if (Number(header.MAXVAL) !== 255) throw new Error('PAM MAXVAL 255 olmalı');
    if (header.TUPLTYPE && header.TUPLTYPE !== 'RGB_ALPHA') {
        throw new Error('PAM TUPLTYPE RGB_ALPHA olmalı');
    }
    const length = width * height * 4;
    if (bytes.length - offset < length) throw new Error('PAM verisi eksik');
    return {
        width,
        height,
        data: bytes.subarray(offset, offset + length)
    };
}

export function writePam({ width, height, data }) {
    const length = width * height * 4;
    if (!data || data.length < length) throw new Error('PAM verisi eksik');
    const header = Buffer.from(
        `P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`,
        'ascii'
    );
    const pixels = Buffer.isBuffer(data)
        ? data.subarray(0, length)
        : Buffer.from(data.buffer, data.byteOffset, length);
    return Buffer.concat([header, pixels]);
}

export function stitch(tiles, columns, rows) {
    const width = columns * TILE;
    const height = rows * TILE;
    const data = new Uint8Array(width * height * 4);
    for (const tile of tiles) {
        if (!tile || !tile.image) continue;
        const { column, row, image } = tile;
        if (image.width !== TILE || image.height !== TILE) {
            throw new Error('karo boyutu uyumsuz');
        }
        if (column < 0 || column >= columns || row < 0 || row >= rows) continue;
        for (let y = 0; y < TILE; y += 1) {
            const sourceStart = y * TILE * 4;
            const destStart = ((row * TILE + y) * width + column * TILE) * 4;
            data.set(image.data.subarray(sourceStart, sourceStart + TILE * 4), destStart);
        }
    }
    return { width, height, data };
}

export function crop(image, { left, top, width, height }) {
    const outWidth = Math.max(0, Math.trunc(width));
    const outHeight = Math.max(0, Math.trunc(height));
    const data = new Uint8Array(outWidth * outHeight * 4);
    if (outWidth === 0 || outHeight === 0) return { width: outWidth, height: outHeight, data };
    const sourceX = Math.max(0, left);
    const sourceY = Math.max(0, top);
    const destX = Math.max(0, -left);
    const destY = Math.max(0, -top);
    const copyWidth = Math.min(outWidth - destX, image.width - sourceX);
    const copyHeight = Math.min(outHeight - destY, image.height - sourceY);
    if (copyWidth <= 0 || copyHeight <= 0) return { width: outWidth, height: outHeight, data };
    const rowBytes = copyWidth * 4;
    for (let y = 0; y < copyHeight; y += 1) {
        const sourceStart = ((sourceY + y) * image.width + sourceX) * 4;
        const destStart = ((destY + y) * outWidth + destX) * 4;
        data.set(image.data.subarray(sourceStart, sourceStart + rowBytes), destStart);
    }
    return { width: outWidth, height: outHeight, data };
}

export function fitSize(width, height, longest = 512) {
    const maxSide = Math.max(width, height);
    if (!(maxSide > longest)) return null;
    if (width >= height) {
        return [longest, Math.max(1, Math.round((height * longest) / width))];
    }
    return [Math.max(1, Math.round((width * longest) / height)), longest];
}

async function decodeTile(buffer) {
    const dir = await mkdtemp(path.join(tmpdir(), 'pafta-thumb-'));
    try {
        await writeFile(path.join(dir, 'tile.webp'), buffer);
        await execFileAsync('dwebp', ['tile.webp', '-pam', '-o', 'tile.pam'], { cwd: dir });
        return parsePam(await readFile(path.join(dir, 'tile.pam')));
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

async function encodeTile(image, filePath) {
    const dir = await mkdtemp(path.join(tmpdir(), 'pafta-thumb-'));
    try {
        await writeFile(path.join(dir, 'crop.pam'), writePam(image));
        const args = ['-quiet', '-q', '72', '-alpha_q', '80', '-m', '6'];
        const size = fitSize(image.width, image.height);
        if (size) args.push('-resize', String(size[0]), String(size[1]));
        args.push('crop.pam', '-o', filePath);
        await execFileAsync('cwebp', args, { cwd: dir });
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

function isWebp(buffer) {
    return buffer.length >= 12
        && buffer.toString('ascii', 0, 4) === 'RIFF'
        && buffer.toString('ascii', 8, 12) === 'WEBP';
}

async function fetchWithTimeout(fetchImpl, url) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 30000) : null;
    try {
        return await fetchImpl(url, controller ? { signal: controller.signal } : undefined);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function processSheet(entry, options) {
    const { env, defaultToken, fetchImpl, decode, encode, outDir } = options;
    const token = tokenForSource(entry.source, env, defaultToken);
    const tileJsonUrl = tileJsonUrlForSource(entry.source, token);
    let tj;
    try {
        const response = await fetchWithTimeout(fetchImpl, tileJsonUrl);
        if (!response.ok) throw new SheetError(`HTTP ${response.status}`);
        try {
            tj = await response.json();
        } catch {
            throw new SheetError('TileJSON okunamadı');
        }
    } catch (error) {
        if (error instanceof SheetError) throw error;
        throw new SheetError('ağ hatası');
    }
    if (
        !tj
        || typeof tj !== 'object'
        || !Array.isArray(tj.tiles)
        || typeof tj.tiles[0] !== 'string'
        || !Array.isArray(tj.bounds)
        || tj.bounds.length !== 4
        || !tj.bounds.every(number => typeof number === 'number' && Number.isFinite(number))
    ) {
        throw new SheetError('TileJSON geçersiz');
    }
    const grid = thumbGrid(tj.bounds, tj, 3);
    if (!grid) throw new SheetError('sığan karo yok');
    const template = tileTemplate(tj.tiles[0], false);
    const columns = grid.x1 - grid.x0 + 1;
    const rows = grid.y1 - grid.y0 + 1;
    const tiles = [];
    for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
            const x = grid.x0 + column;
            const y = grid.y0 + row;
            const tileUrl = template
                .replace(/\{z\}/g, String(grid.z))
                .replace(/\{x\}/g, String(x))
                .replace(/\{y\}/g, String(y));
            let buffer = null;
            try {
                const response = await fetchWithTimeout(fetchImpl, tileUrl);
                if (response.status === 404) {
                    buffer = null;
                } else if (!response.ok) {
                    throw new SheetError(`HTTP ${response.status}`);
                } else {
                    try {
                        buffer = Buffer.from(await response.arrayBuffer());
                    } catch {
                        throw new SheetError('ağ hatası');
                    }
                }
            } catch (error) {
                if (error instanceof SheetError) throw error;
                throw new SheetError('ağ hatası');
            }
            let image = null;
            if (buffer) {
                if (!isWebp(buffer)) throw new SheetError('WebP değil');
                try {
                    image = await decode(buffer);
                } catch {
                    throw new SheetError('karo çözülemedi');
                }
                if (!image || typeof image.width !== 'number' || typeof image.height !== 'number' || !image.data) {
                    throw new SheetError('karo çözülemedi');
                }
                if (image.width !== TILE || image.height !== TILE) {
                    throw new SheetError('karo boyutu uyumsuz');
                }
            }
            tiles.push({ column, row, image });
        }
    }
    if (!tiles.some(tile => tile.image)) {
        throw new SheetError('hiç karo alınamadı');
    }
    let cropped;
    const cropBox = thumbCrop(tj.bounds, grid);
    try {
        const stitched = stitch(tiles, columns, rows);
        cropped = crop(stitched, cropBox);
    } catch {
        throw new SheetError('karo boyutu uyumsuz');
    }
    let visible = false;
    for (let i = 3; i < cropped.data.length; i += 4) {
        if (cropped.data[i] !== 0) {
            visible = true;
            break;
        }
    }
    if (!visible) throw new SheetError('görüntü tamamen saydam');
    const file = `${entry.id}.webp`;
    try {
        await encode(cropped, path.join(outDir, file));
    } catch {
        throw new SheetError('kodlanamadı');
    }
    return {
        file,
        coordinates: cropBox.coordinates.map(pair => pair.map(round6))
    };
}

export async function buildThumbnails({
    root = rootDir,
    outDir = path.join(root, 'public/thumbs'),
    env,
    fetchImpl = fetch,
    decode = decodeTile,
    encode = encodeTile,
    layers
} = {}) {
    const [layersText, constantsText, envLocalText] = await Promise.all([
        layers ? Promise.resolve('') : readFile(path.join(root, 'src/data/layers.js'), 'utf8'),
        readFile(path.join(root, 'src/Constants.jsx'), 'utf8').catch(() => ''),
        readFile(path.join(root, '.env.local'), 'utf8').catch(() => '')
    ]);
    const entries = layers || parseCatalogSources(layersText);
    if (!Array.isArray(entries) || entries.length === 0) throw new Error('Katman bulunamadı');
    const fileEnv = parseEnvFile(envLocalText);
    // process.env (or an injected env) wins over .env.local.
    const mergedEnv = { ...fileEnv, ...(env === undefined ? process.env : env) };
    const defaultToken = parseDefaultToken(constantsText);
    await mkdir(outDir, { recursive: true });
    const resultById = new Map();
    const failureById = new Map();
    const queue = entries.slice();
    const shared = { env: mergedEnv, defaultToken, fetchImpl, decode, encode, outDir };

    async function worker() {
        while (queue.length > 0) {
            const entry = queue.shift();
            try {
                const result = await processSheet(entry, shared);
                resultById.set(entry.id, result);
            } catch (error) {
                const message = error instanceof SheetError && error.message ? error.message : 'bilinmeyen hata';
                failureById.set(entry.id, message);
            }
        }
    }

    const workers = [];
    for (let i = 0; i < Math.min(3, entries.length); i += 1) workers.push(worker());
    await Promise.all(workers);

    // Keep catalog order in the index, and report failures in catalog order too.
    const index = {};
    const failures = [];
    entries.forEach(entry => {
        if (resultById.has(entry.id)) {
            index[entry.id] = resultById.get(entry.id);
        } else if (failureById.has(entry.id)) {
            failures.push({ id: entry.id, message: failureById.get(entry.id) });
        }
    });
    return { index, failures };
}

async function main() {
    await mkdir(defaultOutDir, { recursive: true });
    const { index, failures } = await buildThumbnails({ root: rootDir, outDir: defaultOutDir });
    if (failures.length > 0) {
        failures.forEach(failure => {
            console.error(`Küçük resim oluşturulamadı: ${failure.id} (${failure.message})`);
        });
        console.error('Bazı küçük resimler oluşturulamadı; index.json yazılmadı.');
        process.exitCode = 1;
        return;
    }
    const payload = { version: 1, sheets: index };
    await writeFile(path.join(defaultOutDir, 'index.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    const files = Object.keys(index).map(id => index[id].file);
    let totalBytes = 0;
    for (const file of files) {
        const info = await stat(path.join(defaultOutDir, file));
        totalBytes += info.size;
    }
    console.log(`Küçük resimler yazıldı: ${files.length} resim, ${(totalBytes / 1024).toFixed(1)} KB -> public/thumbs/index.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        // Avoid printing the error object raw: a URL with a token may be attached.
        console.error('Küçük resimler oluşturulamadı:', error && error.message ? error.message : 'bilinmeyen hata');
        process.exitCode = 1;
    });
}
