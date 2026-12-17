// Single source of truth for the layers shown on the map.
// The layer ids and Mapbox tileset ids mirror upstream's Layers.jsx; do not change them.
// Optional metadata fields (description, institution, scale, originalImage, georefNotes,
// accuracyNotes) are left undefined unless the repository states a verified fact for a layer.
// Interface names, never shown with a scale or an institution:
//   ad       the name printed on the sheet itself
//   kisaAd   a short name for rows and captions when the sheet has none of its own
//   kiyasAd  what sets the sheet apart from the other sheets of its year in a comparison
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

// "~1928" and "1960'lar" are estimates rather than exact dates.
export function isApproximateYear(displayName) {
    const name = String(displayName || '').trim();
    return name.startsWith('~') || /\d{4}'lar/.test(name);
}

export function formatYearLabel(year, yearApproximate = false) {
    if (typeof year !== 'number' || !Number.isFinite(year)) return '';
    return `${yearApproximate ? '~' : ''}${year}`;
}

export function formatLayerYear(layer) {
    if (!layer) return '';
    return formatYearLabel(layer.year, Boolean(layer.yearApproximate));
}

const originalImage = file => `https://github.com/saricicekibrahim/haritaANKARA/blob/master/rawImages/${file}`;

const layerDefinitions = [
    {
        id: "ibrahimsaricicek-1924",
        kiyasAd: "Türkçe",
        ad: "Şehir Haritası (Türkçe)",
        source: "mapbox://omcoskun.ankara-1924-v2",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1924",
        shortName: "1924",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1934",
        ad: "Jansen Ankara Civarı Haritası",
        source: "mapbox://omcoskun.ankara-1934",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1934",
        shortName: "1934",
        originalImage: originalImage("1934.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1940",
        ad: "İnönü Ansiklopedisi",
        source: "mapbox://omcoskun.ankara-1940",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1940",
        shortName: "1940",
        originalImage: originalImage("1940_inonu.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1960",
        source: "mapbox://omcoskun.ankara-1960",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1960",
        shortName: "1960",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1967",
        source: "mapbox://omcoskun.ankara-1967",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1967",
        shortName: "1967",
        ad: "Ankara haritası",
        originalImage: originalImage("1967.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1972",
        source: "mapbox://omcoskun.ankara-1972",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1972",
        shortName: "1972",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1982",
        source: "mapbox://omcoskun.ankara-1982",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1982",
        shortName: "1982",
        originalImage: originalImage("1982_CIA.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-1998",
        source: "mapbox://omcoskun.ankara-1998",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1998",
        shortName: "1998",
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-2000",
        source: "mapbox://omcoskun.ankara-2000",
        minzoom: 0,
        maxzoom: 22,
        displayName: "2000",
        shortName: "2000",
        originalImage: originalImage("2000.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ibrahimsaricicek-jansen2k",
        kisaAd: "Jansen ayrıntı planı",
        source: "mapbox://omcoskun.ankara-1937-jansen-2000",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1937 Jansen 1/2k",
        shortName: "Jansen 1/2k",
        originalImage: originalImage("jansen2000.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ibrahimsaricicek-jansen10k",
        kisaAd: "Jansen genel planı",
        source: "mapbox://omcoskun.ankara-1937-jansen-10000",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1937 Jansen 1/10k",
        shortName: "Jansen 1/10k",
        originalImage: originalImage("jansen10000.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ibrahimsaricicek-1950",
        source: "mapbox://omcoskun.ankara-1950",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1950",
        shortName: "1950",
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ibrahimsaricicek-uybadin",
        source: "mapbox://omcoskun.ankara-1957-uybadin-yucel",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1957 Uybadin - Yücel",
        shortName: "Uybadin - Yücel",
        originalImage: originalImage("uybadin.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "clbshfshp005214o7ad5sw4pi",
        source: "mapbox://omcoskun.ankara-1934-hava-kizilay",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1934 Kızılay",
        shortName: "Kızılay 1934",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ibrahimsaricicek-havaUlus",
        source: "mapbox://omcoskun.ankara-1939-hava-ulus",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Ulus",
        shortName: "Ulus 1939",
        originalImage: originalImage("havaUlus.jpeg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ibrahimsaricicek-havaYenisehir",
        source: "mapbox://omcoskun.ankara-1939-hava-yenisehir",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Yenişehir",
        shortName: "Yenişehir 1939",
        originalImage: originalImage("havaYenisehir.jpg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ibrahimsaricicek-havaKizilay",
        source: "mapbox://omcoskun.ankara-1939-hava-kizilay",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Kızılay",
        shortName: "Kızılay 1939",
        originalImage: originalImage("havaKizilay.jpg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "clbmjmh92000e14rx6s6rq7gz",
        source: "mapbox://omcoskun.ankara-2011-hava",
        minzoom: 0,
        maxzoom: 22,
        displayName: "2011",
        shortName: "2011",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "clbmhv89d000d14pg66gc1vz9",
        source: "mapbox://omcoskun.ankara-2018-hava",
        minzoom: 0,
        maxzoom: 22,
        displayName: "2018",
        shortName: "2018",
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ankara-resimli-eglenceli",
        source: "mapbox://omcoskun.ankara-resimli-eglenceli",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1965 Resimli Ankara haritası (eğlenceli)",
        shortName: "Resimli Ankara",
        originalImage: originalImage("eglenceli.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ankara-gazi-ciftlikleri",
        source: "mapbox://ibrahimsaricicek.ankara-1929-gazi-ciftlikleri",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1929 Gazi Merkez Çiftlikleri haritası",
        shortName: "Gazi Çiftlikleri 1929",
        originalImage: originalImage("GaziCiftligiHarita1.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ankara-1924-orijinal",
        kiyasAd: "Osmanlıca",
        ad: "Şehir Haritası (Osmanlıca)",
        source: "mapbox://ibrahimsaricicek.ankara-1924-orijinal",
        minzoom: 0,
        maxzoom: 22,
        // The Ottoman original of the 1924 map, shown as 1925 (the user's decision, r6): a stop of
        // its own on the row of years. Its link name moved with it (baglantiAdi.js).
        displayName: "1925 (orijinal)",
        shortName: "1925 (orijinal)",
        originalImage: originalImage("1924_orj.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ankara-1960s",
        source: "mapbox://ibrahimsaricicek.ankara-1960s",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1950 Ankara haritası 1/15000",
        shortName: "Ankara haritası 1950",
        originalImage: originalImage("1960s.jpg"),
        category: MAP_CONSTANTS.MAP_TXT
    },
    {
        id: "ankara-jansen-22584",
        kisaAd: "Jansen Yenişehir",
        kiyasAd: "Yenişehir",
        source: "mapbox://omcoskun.ankara-1928-jansen-22584",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1928 Jansen — Yenişehir ve eski şehir 1/2000",
        shortName: "Jansen Yenişehir 1/2000",
        originalImage: originalImage("22584.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-4000",
        kisaAd: "Jansen genel imar planı",
        kiyasAd: "Genel imar",
        source: "mapbox://omcoskun.ankara-1928-jansen-4000",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1928 Jansen — genel imar planı 1/4000",
        shortName: "Jansen genel imar planı 1/4000",
        originalImage: originalImage("jansen4000.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-aoc",
        kisaAd: "Jansen Orman Çiftliği",
        source: "mapbox://omcoskun.ankara-1936-jansen-aoc-2500",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1936 Jansen — Orman Çiftliği planı 1/2500",
        shortName: "Jansen Orman Çiftliği 1/2500",
        originalImage: originalImage("aoc2000.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-angora",
        kiyasAd: "Angora",
        source: "mapbox://omcoskun.ankara-1928-jansen-angora",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1928 Jansen — 'Angora' bölgeleme planı (başka baskı)",
        shortName: "Jansen Angora bölgeleme",
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-22598",
        kiyasAd: "Bölgeleme",
        source: "mapbox://ibrahimsaricicek.ankara-1928-jansen-22598",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1928 Jansen — bölgeleme şeması",
        shortName: "Jansen bölgeleme şeması",
        originalImage: originalImage("22598.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-22581",
        kiyasAd: "Genel plan",
        source: "mapbox://ibrahimsaricicek.ankara-1928-jansen-22581",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1928 Jansen — genel plan",
        shortName: "Jansen genel plan",
        originalImage: originalImage("22581.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-1930-umumi-insaat",
        source: "mapbox://ibrahimsaricicek.ankara-1930-umumi-insaat",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1933 Ankara Umumi İnşaat Planı (şematik)",
        shortName: "Umumi İnşaat Planı 1933",
        originalImage: originalImage("1930_olabilir.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-500-kale",
        kisaAd: "Jansen Kale",
        source: "mapbox://ibrahimsaricicek.ankara-1936-jansen-500-kale",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1936 Jansen 1/500 — Kale, Eski Pazar, Ahi Elvan",
        shortName: "Jansen 1/500 Kale",
        originalImage: originalImage("jansen500.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-jansen-500-pazar",
        kisaAd: "Jansen Eski Pazar",
        source: "mapbox://ibrahimsaricicek.ankara-1938-jansen-500-pazar",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1938 Jansen 1/500 — Eski Pazar",
        shortName: "Jansen 1/500 Eski Pazar",
        originalImage: originalImage("jansen500_2.jpg"),
        category: MAP_CONSTANTS.PLAN_TXT
    },
    {
        id: "ankara-hacettepe",
        source: "mapbox://omcoskun.ankara-hava-hacettepe",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1975 Hacettepe",
        shortName: "Hacettepe 1975",
        originalImage: originalImage("1950_hacettepe.jpg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ankara-hava-gar-okan",
        source: "mapbox://ibrahimsaricicek.ankara-hava-gar-okan",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Gar",
        shortName: "Gar 1939",
        originalImage: originalImage("havaGar.jpg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ankara-hava-kale-okan",
        source: "mapbox://ibrahimsaricicek.ankara-hava-kale-okan",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1939 Kale",
        shortName: "Kale 1939",
        originalImage: originalImage("havaKale.jpg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ankara-1957-hava",
        source: "mapbox://ibrahimsaricicek.ankara-1957-hava",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1957 (hava fotoğrafı)",
        shortName: "1957 hava fotoğrafı",
        originalImage: originalImage("hava1957.jpeg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    },
    {
        id: "ankara-1932-hava",
        source: "mapbox://ibrahimsaricicek.ankara-1932-hava",
        minzoom: 0,
        maxzoom: 22,
        displayName: "1932 (hava fotoğrafı)",
        shortName: "1932 hava fotoğrafı",
        originalImage: originalImage("hava_1932.jpeg"),
        category: MAP_CONSTANTS.AERIAL_TXT
    }
];

function localBoundsFor(layerId) {
    if (!Object.prototype.hasOwnProperty.call(layerBounds, layerId)) return null;
    const bounds = layerBounds[layerId];
    if (!Array.isArray(bounds) || bounds.length !== 4) return null;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return null;
    const [west, south, east, north] = bounds;
    if (!(west < east && south < north)) return null;
    return bounds.slice();
}

export const layers = layerDefinitions.map(layer => {
    const year = parseLayerYear(layer.displayName);
    return {
        ...layer,
        // Kept for the existing components and tests that group layers by `type`.
        type: layer.category,
        year,
        yearApproximate: year !== null && isApproximateYear(layer.displayName),
        // Local TileJSON bounds from src/data/layerBounds.json (script: scripts/build-layer-bounds.mjs).
        bounds: localBoundsFor(layer.id)
    };
});
