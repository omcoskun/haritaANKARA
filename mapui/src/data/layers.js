// Single source of truth for the layers shown on the map.
// The layer ids and Mapbox tileset ids are the ones the live site uses; do not change them.
// Optional metadata fields (description, source, institution, scale, originalImage,
// georefNotes, accuracyNotes) are intentionally left undefined until the repository states
// verified facts for a layer.
import { MAP_CONSTANTS } from '../Constants';
import layerBounds from './layerBounds.json';

export const LAYER_CATEGORIES = [
    { id: MAP_CONSTANTS.MAP_TXT, label: "Haritalar" },
    { id: MAP_CONSTANTS.PLAN_TXT, label: "Planlar" },
    { id: MAP_CONSTANTS.AERIAL_TXT, label: "Hava fotoğrafları" }
];

export function parseLayerYear(displayName) {
    const match = /\b(\d{4})\b/.exec(displayName || '');
    return match ? Number(match[1]) : null;
}

const layerDefinitions = [
    {
        id: "ibrahimsaricicek-1924",
        source: "mapbox://ibrahimsaricicek.9ngn7hoy",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1924",
        shortName: "1924",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1934",
        source: "mapbox://ibrahimsaricicek.0weu0xrh",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1934",
        shortName: "1934",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/1934.jpg",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1940",
        source: "mapbox://ibrahimsaricicek.42fn4k4w",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1940",
        shortName: "1940",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/1940_inonu.jpg",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1960",
        source: "mapbox://ibrahimsaricicek.1ye7icnp",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1960",
        shortName: "1960",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1967",
        source: "mapbox://ibrahimsaricicek.8lf50ct8",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1967",
        shortName: "1967",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/1967.jpg",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1972",
        source: "mapbox://ibrahimsaricicek.6ur7v89f",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1972",
        shortName: "1972",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1982",
        source: "mapbox://ibrahimsaricicek.9f9huxo4",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1982",
        shortName: "1982",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/1982_CIA.jpg",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1998",
        source: "mapbox://ibrahimsaricicek.271ogmjx",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1998",
        shortName: "1998",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-2000",
        source: "mapbox://ibrahimsaricicek.3gthe4bm",
        minzoom: 0,
        maxzoom: 22,
        displayName: "2000",
        shortName: "2000",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/2000.jpg",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-jansen2k",
        source: "mapbox://ibrahimsaricicek.6q2job56",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1937 Jansen 1/2k",
        shortName: "Jansen 1/2k",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/jansen2000.jpg",
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ibrahimsaricicek-jansen10k",
        source: "mapbox://ibrahimsaricicek.af8xz8o4",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1937 Jansen 1/10k",
        shortName: "Jansen 1/10k",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/jansen10000.jpg",
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ibrahimsaricicek-1950",
        source: "mapbox://ibrahimsaricicek.b1wu32q2",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1950",
        shortName: "1950",
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ibrahimsaricicek-uybadin",
        source: "mapbox://ibrahimsaricicek.4m7bqzvr",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1957 Uybadin - Yücel",
        shortName: "Uybadin - Yücel",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/uybadin.jpg",
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "clbshfshp005214o7ad5sw4pi",
        source: "mapbox://ibrahimsaricicek.c4y1chmh",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1934 Kızılay",
        shortName: "Kızılay 1934",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ibrahimsaricicek-havaUlus",
        source: "mapbox://ibrahimsaricicek.55rjw10l",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Ulus",
        shortName: "Ulus 1939",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/havaUlus.jpeg",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ibrahimsaricicek-havaYenisehir",
        source: "mapbox://ibrahimsaricicek.1q7gsalu",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Yenişehir",
        shortName: "Yenişehir 1939",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/havaYenisehir.jpg",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ibrahimsaricicek-havaKizilay",
        source: "mapbox://ibrahimsaricicek.2lfjm4l2",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Kızılay",
        shortName: "Kızılay 1939",
        originalImage: "https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/havaKizilay.jpg",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "clbmjmh92000e14rx6s6rq7gz",
        source: "mapbox://ibrahimsaricicek.4nntm00c",
        minzoom: 0,
        maxzoom: 22,
        displayName: "2011",
        shortName: "2011",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "clbmhv89d000d14pg66gc1vz9",
        source: "mapbox://ibrahimsaricicek.8gmmk331",
        minzoom: 0,
        maxzoom: 22,
        displayName: "2018",
        shortName: "2018",
        category: MAP_CONSTANTS.AERIAL_TXT
    }
];

export const layers = layerDefinitions.map(layer => ({
    ...layer,
    // Kept for the existing components and tests that group layers by `type`.
    type: layer.category,
    year: parseLayerYear(layer.displayName),
    bounds: Object.prototype.hasOwnProperty.call(layerBounds, layer.id) ? layerBounds[layer.id] : null
}));
