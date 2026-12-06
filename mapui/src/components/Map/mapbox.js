// The map is drawn by MapLibre, but the imagery still lives on Mapbox. MapLibre does not
// understand mapbox:// addresses, so this file turns them into the plain HTTPS ones.

const MAPBOX_API = 'https://api.mapbox.com/v4';
const MAPBOX_SCHEME = 'mapbox://';

// Mapbox's terms require these credits on any map that shows its satellite imagery.
const SATELLITE_ATTRIBUTION = [
    '<a href="https://www.mapbox.com/about/maps" target="_blank" rel="noopener noreferrer">&copy; Mapbox</a>',
    '<a href="https://www.openstreetmap.org/copyright/" target="_blank" rel="noopener noreferrer">&copy; OpenStreetMap</a>',
    '<a href="https://www.mapbox.com/contribute/" target="_blank" rel="noopener noreferrer">Improve this map</a>',
    '<a href="https://www.maxar.com/" target="_blank" rel="noopener noreferrer">&copy; Maxar</a>'
].join(' ');

// The TileJSON address of a tileset: it lists the tile URLs and the extent of the layer.
// A source that is not on Mapbox is already such an address.
export function tileJsonUrl(source, token) {
    if (!source.startsWith(MAPBOX_SCHEME)) return source;
    return `${MAPBOX_API}/${source.slice(MAPBOX_SCHEME.length)}.json?secure&access_token=${token}`;
}

// A tile on Mapbox, up to its extension: .../v4/<tileset>/<z>/<x>/<y>[@2x].<extension>
const MAPBOX_TILE = /^(https:\/\/[a-z]+\.(?:tiles\.)?mapbox\.com\/v4\/[^/]+\/\d+\/\d+\/\d+)(?:@2x)?\.(\w+)/;

// A TileJSON from Mapbox lists plain JPEG tiles. Mapbox's own library asked for WebP instead,
// which keeps the transparent surround of a scanned sheet, and for double-density tiles on
// retina screens; MapLibre takes the address as it is, so every tile is fitted here.
export function mapboxTileUrl(url, retina) {
    return url.replace(MAPBOX_TILE, (tile, path) => `${path}${retina ? '@2x' : ''}.webp`);
}

// What mapbox://styles/mapbox/satellite-v9 draws: satellite imagery over a dark background.
export function satelliteStyle(token) {
    return {
        version: 8,
        sources: {
            satellite: {
                type: 'raster',
                tiles: [`${MAPBOX_API}/mapbox.satellite/{z}/{x}/{y}.webp?access_token=${token}`],
                // Mapbox counts every tile request made outside its own library, and 512 px
                // tiles would need fewer of them. They were tried and dropped: the imagery
                // turns visibly soft on retina screens.
                tileSize: 256,
                maxzoom: 22,
                attribution: SATELLITE_ATTRIBUTION
            }
        },
        layers: [
            { id: 'background', type: 'background', paint: { 'background-color': 'rgb(4,7,14)' } },
            { id: 'satellite', type: 'raster', source: 'satellite' }
        ]
    };
}
