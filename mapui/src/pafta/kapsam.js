// [r5] Where each sheet really lies: the corners of the image itself, read off the clear edges
// of its small picture (public/thumbs), not the box around it. A photograph turned on the ground
// leaves empty corners in its box; "Ekranda" must not count them. Four corners for a cut sheet,
// a few more where the edge is not a quadrilateral. [lng, lat], clockwise from the north-west.
// Read once from the thumbnails' alpha (convex hull cut to its corners); a sheet missing here
// falls back to its box.
import { layerById } from './katalog';

export const KOSELER = {
    'ibrahimsaricicek-1924': [[32.836676, 39.949162], [32.875815, 39.952583], [32.879591, 39.929485], [32.839079, 39.926128]],
    'ibrahimsaricicek-1934': [[32.77977, 40.073269], [32.927198, 40.075957], [32.934921, 39.802783], [32.786088, 39.801703]],
    'ibrahimsaricicek-1940': [[32.832985, 39.957649], [32.892037, 39.957386], [32.89135, 39.875229], [32.832641, 39.874702]],
    'ibrahimsaricicek-1960': [[32.763633, 39.94291], [32.819595, 39.994219], [32.920189, 39.930011], [32.863884, 39.878654]],
    'ibrahimsaricicek-1967': [[32.772216, 39.975015], [32.915039, 39.975015], [32.914695, 39.882869], [32.772216, 39.882869]],
    'ibrahimsaricicek-1972': [[32.772903, 39.974226], [32.911949, 39.973173], [32.911605, 39.885504], [32.774276, 39.884186]],
    'ibrahimsaricicek-1982': [[32.775144, 39.997867], [32.950012, 39.997569], [32.948847, 39.846309], [32.773979, 39.846607]],
    'ibrahimsaricicek-1998': [[32.759171, 39.857383], [32.773962, 40.024197], [32.920532, 40.016295], [32.905741, 39.848429]],
    'ibrahimsaricicek-2000': [[32.566318, 40.053754], [32.962724, 40.053754], [32.965069, 39.838813], [32.5671, 39.837614]],
    'ibrahimsaricicek-jansen2k': [[32.821312, 39.958175], [32.840881, 39.961859], [32.872982, 39.961596], [32.891521, 39.957912], [32.89135, 39.900519], [32.821655, 39.900124]],
    'ibrahimsaricicek-jansen10k': [[32.701492, 39.920269], [32.702179, 39.96607], [32.784576, 40.021305], [32.959671, 40.021831], [32.961044, 39.853356], [32.784576, 39.853356], [32.701492, 39.908156]],
    'ibrahimsaricicek-1950': [[32.816092, 39.971297], [32.896454, 39.969967], [32.89211, 39.886627], [32.814789, 39.886627]],
    'ibrahimsaricicek-uybadin': [[32.733765, 39.970798], [32.842306, 40.010524], [32.917566, 40.010524], [32.927021, 39.94904], [32.927021, 39.905794], [32.880125, 39.866298], [32.785199, 39.866298], [32.733765, 39.905794]],
    'clbshfshp005214o7ad5sw4pi': [[32.844057, 39.929814], [32.863455, 39.929682], [32.863112, 39.90684], [32.844143, 39.907367]],
    'ibrahimsaricicek-havaUlus': [[32.852554, 39.946809], [32.861567, 39.946447], [32.860644, 39.939372], [32.851996, 39.940014]],
    'ibrahimsaricicek-havaYenisehir': [[32.851761, 39.918673], [32.852405, 39.926424], [32.862403, 39.925799], [32.861438, 39.918459]],
    'ibrahimsaricicek-havaKizilay': [[32.852046, 39.923478], [32.861866, 39.922315], [32.86017, 39.914757], [32.850864, 39.915937]],
    'clbmjmh92000e14rx6s6rq7gz': [[32.82526, 39.939356], [32.87281, 39.939356], [32.87281, 39.902757], [32.825432, 39.902757]],
    'clbmhv89d000d14pg66gc1vz9': [[32.825432, 39.939093], [32.872638, 39.939224], [32.872638, 39.902889], [32.825432, 39.90302]],
    'ankara-resimli-eglenceli': [[32.767753, 39.940541], [32.820625, 39.989484], [32.915039, 39.929221], [32.861824, 39.880235]],
    'ankara-gazi-ciftlikleri': [[32.638383, 40.009209], [32.84413, 40.008279], [32.84494, 39.876067], [32.639193, 39.876688]],
    'ankara-1924-orijinal': [[32.836933, 39.948898], [32.875815, 39.95232], [32.879162, 39.929616], [32.840538, 39.926194]],
    'ankara-1960s': [[32.76329, 39.94291], [32.819252, 39.994745], [32.920189, 39.930011], [32.864227, 39.878127]],
    'ankara-jansen-22584': [[32.835219, 39.932183], [32.840157, 39.951133], [32.88019, 39.944231], [32.875428, 39.92521]],
    'ankara-jansen-4000': [[32.819767, 39.893663], [32.821475, 39.966859], [32.904206, 39.964677], [32.90098, 39.892499]],
    'ankara-jansen-aoc': [[32.786436, 39.942153], [32.815233, 39.941935], [32.815461, 39.925349], [32.786607, 39.925523]],
    'ankara-jansen-angora': [[32.821005, 39.968423], [32.907123, 39.967109], [32.905409, 39.893948], [32.8191, 39.895409]],
    'ankara-jansen-22598': [[32.819252, 39.896064], [32.821323, 39.968306], [32.90644, 39.967006], [32.904557, 39.894474]],
    'ankara-jansen-22581': [[32.821312, 39.965938], [32.902507, 39.964622], [32.901649, 39.927115], [32.821312, 39.927641]],
    'ankara-1930-umumi-insaat': [[32.820055, 39.969862], [32.899732, 39.968787], [32.899532, 39.891453], [32.819252, 39.892683]],
    'ankara-jansen-500-kale': [[32.86089, 39.939175], [32.864185, 39.9392], [32.864002, 39.935285], [32.860719, 39.93526]],
    'ankara-jansen-500-pazar': [[32.860847, 39.939056], [32.863605, 39.939069], [32.863611, 39.937288], [32.860869, 39.937279]],
    'ankara-hacettepe': [[32.855516, 39.933597], [32.86678, 39.933546], [32.86678, 39.928728], [32.855516, 39.928779]],
    'ankara-hava-gar-okan': [[32.84028, 39.942219], [32.849121, 39.940311], [32.845645, 39.933269], [32.836847, 39.935178]],
    'ankara-hava-kale-okan': [[32.858476, 39.941035], [32.862918, 39.945247], [32.868948, 39.941775], [32.864484, 39.93753]],
    'ankara-1957-hava': [[32.852415, 39.943485], [32.85587, 39.943502], [32.85588, 39.940023], [32.852426, 39.940006]],
    'ankara-1932-hava': [[32.852429, 39.94016], [32.858737, 39.942295], [32.863323, 39.93459], [32.857015, 39.932416]]
};

// The sheet's outline as [lng, lat] corners: its own, otherwise its bounds, otherwise null.
export function kapsam(layer) {
    const sheet = typeof layer === 'string' ? layerById(layer) : layer;
    if (!sheet) return null;
    if (KOSELER[sheet.id]) return KOSELER[sheet.id];
    const b = sheet.bounds;
    if (!b || b.length < 4) return null;
    return [[b[0], b[3]], [b[2], b[3]], [b[2], b[1]], [b[0], b[1]]];
}

// The area of a polygon of [x, y] points (shoelace), always positive.
export function alan(poly) {
    let sum = 0;
    for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % poly.length];
        sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) / 2;
}

// What is left of a polygon inside the box { x0, y0, x1, y1 } (Sutherland-Hodgman).
export function kirp(poly, kutu) {
    const kenarlar = [
        [p => p[0] >= kutu.x0, (a, b) => kes(a, b, 0, kutu.x0)],
        [p => p[0] <= kutu.x1, (a, b) => kes(a, b, 0, kutu.x1)],
        [p => p[1] >= kutu.y0, (a, b) => kes(a, b, 1, kutu.y0)],
        [p => p[1] <= kutu.y1, (a, b) => kes(a, b, 1, kutu.y1)]
    ];
    let out = poly;
    for (const [icinde, kesis] of kenarlar) {
        if (!out.length) break;
        const input = out;
        out = [];
        for (let i = 0; i < input.length; i++) {
            const cur = input[i];
            const prev = input[(i + input.length - 1) % input.length];
            if (icinde(cur)) {
                if (!icinde(prev)) out.push(kesis(prev, cur));
                out.push(cur);
            } else if (icinde(prev)) {
                out.push(kesis(prev, cur));
            }
        }
    }
    return out;
}

function kes(a, b, eksen, deger) {
    const t = (deger - a[eksen]) / (b[eksen] - a[eksen]);
    return eksen === 0 ? [deger, a[1] + t * (b[1] - a[1])] : [a[0] + t * (b[0] - a[0]), deger];
}

// A sheet is "Ekranda" when enough of it shows in the frame: a fiftieth of the frame, or half of
// the sheet itself when the whole sheet is small on the screen.
export const EKRAN_PAYI = 0.02;

/*
 * The ids of the sheets that show in a frame on the screen.
 *   ids      the open sheets to look at
 *   project  ([lng, lat]) => [x, y] on the screen (map.project)
 *   kutu     { x0, y0, x1, y1 }: the part of the map that is seen
 */
export function ekrandakiler(ids, project, kutu) {
    if (!kutu || kutu.x1 - kutu.x0 < 1 || kutu.y1 - kutu.y0 < 1) return [];
    const cerceve = (kutu.x1 - kutu.x0) * (kutu.y1 - kutu.y0);
    return ids.filter(id => {
        const koseler = kapsam(id);
        if (!koseler) return false;
        const poly = koseler.map(project).filter(p => p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
        if (poly.length < 3) return false;
        const butun = alan(poly);
        const gorunen = alan(kirp(poly, kutu));
        if (gorunen <= 0) return false;
        return gorunen >= cerceve * EKRAN_PAYI || gorunen >= butun * 0.5;
    });
}
