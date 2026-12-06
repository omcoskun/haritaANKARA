import { describe, expect, test } from 'vitest';
import { mapboxTileUrl, satelliteStyle, tileJsonUrl } from './mapbox';

describe('tileJsonUrl', () => {
    test('turns a mapbox:// tileset into its TileJSON address', () => {
        expect(tileJsonUrl('mapbox://ibrahimsaricicek.9ngn7hoy', 'pk.test'))
            .toBe('https://api.mapbox.com/v4/ibrahimsaricicek.9ngn7hoy.json?secure&access_token=pk.test');
    });

    test('leaves a source hosted elsewhere alone', () => {
        expect(tileJsonUrl('https://example.org/1924.json', 'pk.test')).toBe('https://example.org/1924.json');
    });
});

describe('satelliteStyle', () => {
    const style = satelliteStyle('pk.test');
    const source = style.sources.satellite;

    test('asks Mapbox for satellite tiles over HTTPS, in the size its own style used', () => {
        expect(style.version).toBe(8);
        expect(source.type).toBe('raster');
        expect(source.tiles).toEqual(['https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}.webp?access_token=pk.test']);
        expect(source.tileSize).toBe(256);
        expect(source.maxzoom).toBe(22);
    });

    test('credits Mapbox, OpenStreetMap and Maxar', () => {
        ['Mapbox', 'OpenStreetMap', 'Maxar'].forEach(name => expect(source.attribution).toContain(name));
    });

    test('draws the satellite layer over a dark background', () => {
        expect(style.layers.map(layer => layer.type)).toEqual(['background', 'raster']);
        expect(style.layers[0].paint['background-color']).toBe('rgb(4,7,14)');
    });
});

describe('mapboxTileUrl', () => {
    // Mapbox's TileJSON lists its tiles like this.
    const listed = 'https://a.tiles.mapbox.com/v4/ibrahimsaricicek.9ngn7hoy/14/9686/6205.jpg?access_token=pk.test';

    test('asks for WebP, which keeps the transparent surround of a sheet', () => {
        expect(mapboxTileUrl(listed, false))
            .toBe('https://a.tiles.mapbox.com/v4/ibrahimsaricicek.9ngn7hoy/14/9686/6205.webp?access_token=pk.test');
    });

    test('asks for double-density tiles on a retina screen', () => {
        expect(mapboxTileUrl(listed, true))
            .toBe('https://a.tiles.mapbox.com/v4/ibrahimsaricicek.9ngn7hoy/14/9686/6205@2x.webp?access_token=pk.test');
    });

    test('fits a tile that is already WebP to the screen as well', () => {
        const plain = 'https://api.mapbox.com/v4/mapbox.satellite/13/4843/3103.webp?access_token=pk.test';
        const double = 'https://api.mapbox.com/v4/mapbox.satellite/13/4843/3103@2x.webp?access_token=pk.test';
        expect(mapboxTileUrl(plain, true)).toBe(double);
        expect(mapboxTileUrl(plain, false)).toBe(plain);
        expect(mapboxTileUrl(double, false)).toBe(plain);
    });

    test('leaves a tile hosted elsewhere alone', () => {
        const elsewhere = 'https://example.org/tiles/14/9686/6205.jpg';
        expect(mapboxTileUrl(elsewhere, true)).toBe(elsewhere);
    });
});
