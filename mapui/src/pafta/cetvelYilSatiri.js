// r18 (AYARLAR.cetvelYilSatiri): the row of the time ruler names the years alone.
//
// With every map a stop of its own (r13) the row had 38 names to print, "1939 1939 II 1939 III",
// and at any size they stood edge to edge. Here a year is written once, whole, and its maps are
// the ticks under its name, side by side: 1939 is one name over five ticks. Every tick is still
// a stop. The name of the stop the needle is on is the handle's, "1939 III", larger and in ink:
// the year where the row had it and the numeral after it, so the year does not move while the
// needle counts through its maps. No numeral is ever printed without its year.
//
// This file is the arithmetic of that row, free of the DOM: which stops make a year, how much
// room a year needs, and which years give up their names where there is no room for all of
// them. cetvelCizimi.js draws by it.
import { adParcalari } from './romen';
import { PAD, fitPositions } from './cetvelYerleri';

// The sizes the row tries in turn, the first that fits: the years at `size`, the active name at
// `active`, two names `gap` apart at rest and `near` from the active one, the ticks of one year
// `step` apart.
//   tam: true   every name has its room as the active one, numeral and all: nothing in the row
//               is ever covered and nothing moves (r12).
//   tam: false  every year has that room, but not the numeral after it: "1939 III" covers the
//               year to its right while the needle is on it.
// A track too narrow for the last keeps its sizes, and years give up their names
// (vazgecmeSirasi): the row grows thinner, never smaller than this.
// With the catalogue of 2026 (23 years, 38 maps) the windows they serve are, in turn, those
// from 1436, 1378, 1340, 1313, 1274, 1248, 1195, 1131, 1039 and 1016 px wide.
export const YIL_TIERS = [
    { size: 15, active: 20, gap: 11, near: 6, step: 13, tam: true },
    { size: 15, active: 19, gap: 10, near: 5, step: 12, tam: true },
    { size: 14, active: 18, gap: 9, near: 6, step: 12, tam: true },
    { size: 14, active: 18, gap: 9, near: 5, step: 11, tam: true },
    { size: 14, active: 17, gap: 8, near: 5, step: 11, tam: true },
    { size: 13, active: 17, gap: 8, near: 5, step: 10, tam: true },
    { size: 13, active: 16, gap: 7, near: 4, step: 10, tam: true },
    { size: 12, active: 15, gap: 6, near: 4, step: 9, tam: true },
    { size: 12, active: 15, gap: 6, near: 4, step: 8, tam: false },
    { size: 12, active: 15, gap: 6, near: 3, step: 8, tam: false }
];

// The ticks of two years stand at least this many steps apart: nearer, the maps of one year
// would read as the maps of the next.
const AYRIK = 2;

// The years of the row, each with the stops that are its maps: consecutive stops of one year
// are one group; Tarihsiz and Bugün are groups of their own.
//   { ilk, son, adet, kind, year, ad }   ad: what the row prints ("1939", "~1930", "?", "Bugün")
export function yilObekleri(stops) {
    const obekler = [];
    stops.forEach((stop, i) => {
        const [ad, ek] = adParcalari(stop);
        const yazi = ek || stop.tick === undefined ? ad : stop.tick;
        const onceki = obekler[obekler.length - 1];
        if (onceki && stop.kind === 'year' && onceki.kind === 'year' && onceki.year === stop.year) {
            onceki.son = i;
            onceki.adet += 1;
            // "~1930" beside "1930 II": the row keeps to the bare year.
            if (yazi !== onceki.ad) onceki.ad = String(stop.year);
            return;
        }
        obekler.push({ ilk: i, son: i, adet: 1, kind: stop.kind, year: stop.year, ad: yazi });
    });
    return obekler;
}

// The order in which the years give up their names on a track with no room for all of them:
// the year that stands nearest in time to a neighbour that still has its name goes first
// (1938 between 1937 and 1939 says least), a year with fewer maps before one with more, then
// the one with the least time about it, then the later. The first year, Tarihsiz and Bugün
// never go. Returns group indexes.
export function vazgecmeSirasi(obekler, thisYear) {
    const son = obekler.length - 1;
    const ilkYil = obekler.findIndex(o => o.kind === 'year');
    const kalir = u => obekler[u].kind !== 'year' || u === ilkYil || u === son;
    const yil = u => (obekler[u].kind === 'today' ? thisYear : obekler[u].year);
    const adli = obekler.map(() => true);
    // How far the nearest named neighbour on one side is, in years.
    const uzak = (u, yon) => {
        for (let v = u + yon; v >= 0 && v <= son; v += yon) {
            if (adli[v] && obekler[v].kind !== 'undated') return Math.abs(yil(v) - yil(u));
        }
        return Infinity;
    };
    const once = (a, b) => a.findIndex((value, k) => value !== b[k]);
    const sira = [];
    for (;;) {
        let giden = -1;
        let enAz = null;
        obekler.forEach((o, u) => {
            if (!adli[u] || kalir(u)) return;
            const geri = uzak(u, -1);
            const ileri = uzak(u, 1);
            const puan = [Math.min(geri, ileri), o.adet, geri + ileri, -u];
            const fark = enAz ? once(puan, enAz) : 0;
            if (!enAz || (fark !== -1 && puan[fark] < enAz[fark])) {
                enAz = puan;
                giden = u;
            }
        });
        if (giden === -1) return sira;
        adli[giden] = false;
        sira.push(giden);
    }
}

// What a year takes on the track at a size, to the left and to the right of the middle of its
// ticks: at rest (`dur`: its name, centred) and as the active one (`etkin`: the year centred,
// the widest numeral of its maps after it when `ekli`). Never less than its ticks.
function yerler(stops, obekler, t, olc, ekli) {
    const son = obekler.length - 1;
    return obekler.map((o, u) => {
        const yari = ((o.adet - 1) * t.step) / 2;
        // A name at an end of the track is pushed inwards where it would pass the edge.
        const kutu = (sol, sag) => {
            const kay = (u === 0 ? Math.max(0, sol + 1 - PAD - yari) : 0) - (u === son ? Math.max(0, sag + 1 - PAD - yari) : 0);
            return { sol: Math.max(yari, sol - kay), sag: Math.max(yari, sag + kay) };
        };
        const w = olc.satir(o.ad, t);
        let yil = 0;
        let ek = 0;
        for (let i = o.ilk; i <= o.son; i++) {
            const [ad, sayi] = adParcalari(stops[i]);
            const yalniz = olc.etkin([ad, ''], t);
            yil = Math.max(yil, yalniz);
            if (ekli && sayi) ek = Math.max(ek, olc.etkin([ad, sayi], t) - yalniz);
        }
        return { yari, w, dur: kutu(w / 2, w / 2), etkin: kutu(yil / 2, yil / 2 + ek) };
    });
}

// The room of every gap between two years when the years in `adli` keep their names: two names
// stand `gap` apart, and with `etkinli` `near` from either of them as the active one. Years
// without a name between two that have one share the room and keep their ticks apart.
function odalar(yer, t, adli, etkinli) {
    const oda = [];
    for (let k = 1; k < adli.length; k++) {
        const a = adli[k - 1];
        const b = adli[k];
        let gerek = yer[a].dur.sag + yer[b].dur.sol + t.gap;
        if (etkinli) {
            gerek = Math.max(gerek, yer[a].etkin.sag + yer[b].dur.sol + t.near, yer[a].dur.sag + yer[b].etkin.sol + t.near);
        }
        for (let u = a; u < b; u++) oda.push(Math.max(yer[u].yari + yer[u + 1].yari + AYRIK * t.step, gerek / (b - a)));
    }
    return oda;
}

// The middle of every year's ticks on a track `width` wide, or null where the rooms do not
// fit: the first and the last tick keep PAD from the ends, what is left over follows the years
// that passed (fitPositions).
function merkezler(obekler, yer, width, thisYear, oda) {
    const bas = yer[0].yari;
    const uc = yer[yer.length - 1].yari;
    const orta = fitPositions(obekler, width - bas - uc, thisYear, oda);
    return orta && orta.map(x => x + bas);
}

// The row of years on a track `width` wide.
//   olc    how wide the writing is: satir(text, tier) a name of the row, etkin([ad, ek], tier)
//          a name on the handle
// Returns
//   tier       the sizes in use
//   tam        every name has its room as the active one: nothing is ever covered
//   merkezler  the middle of every year's ticks (where its name is centred)
//   xs         where every stop's tick stands
//   adli       the years that have their name at rest (group indexes, in order)
export function yilYerlesimi({ stops, obekler = yilObekleri(stops), width, thisYear, olc, tiers = YIL_TIERS }) {
    const hepsi = obekler.map((o, u) => u);
    const ekVar = stops.some(stop => adParcalari(stop)[1]);
    const kur = (t, merkez, adli, tam) => ({
        tier: t,
        tam,
        adli,
        merkezler: merkez,
        xs: stops.map((stop, i) => {
            const u = obekler.findIndex(o => i >= o.ilk && i <= o.son);
            return merkez[u] + (i - obekler[u].ilk - (obekler[u].adet - 1) / 2) * t.step;
        })
    });
    for (const t of tiers) {
        const yer = yerler(stops, obekler, t, olc, t.tam);
        const merkez = merkezler(obekler, yer, width, thisYear, odalar(yer, t, hepsi, true));
        if (merkez) return kur(t, merkez, hepsi, t.tam || !ekVar);
    }
    // No size leaves every year its room: the last one, and only as many names as it has room
    // for. The names that never go stand first; the others come back in turn, the last to give
    // way first, each where it still has room (the name of a year with many maps costs little:
    // its ticks take the room anyway). The years that have a name keep it beside the active
    // one, as above; a year without one is named by the handle alone.
    const t = tiers[tiers.length - 1];
    const yer = yerler(stops, obekler, t, olc, false);
    const sira = vazgecmeSirasi(obekler, thisYear);
    const kalan = hepsi.filter(u => !sira.includes(u));
    const sigar = adli => merkezler(obekler, yer, width, thisYear, odalar(yer, t, adli, true));
    let merkez = sigar(kalan);
    if (merkez) {
        let adli = kalan;
        sira.slice().reverse().forEach(u => {
            const aday = [...adli, u].sort((a, b) => a - b);
            const yeni = sigar(aday);
            if (yeni) {
                adli = aday;
                merkez = yeni;
            }
        });
        return kur(t, merkez, adli, false);
    }
    // Narrower than any window that shows the ruler with this catalogue: not even the ticks
    // have their room. Everything comes down together, the steps of a year too, and of the
    // names that never go those that do not meet stay.
    const oda = odalar(yer, t, kalan, false);
    const uclar = yer[0].yari + yer[yer.length - 1].yari;
    const oran = Math.max(1, width - PAD * 2) / (oda.reduce((sum, value) => sum + value, uclar) || 1);
    merkez = [PAD + yer[0].yari * oran];
    oda.forEach((value, k) => merkez.push(merkez[k] + value * oran));
    const adli = [];
    [kalan[kalan.length - 1], ...kalan].forEach(u => {
        const uzak = v => Math.abs(merkez[u] - merkez[v]) >= (yer[u].w + yer[v].w) / 2 + t.gap;
        if (!adli.includes(u) && adli.every(uzak)) adli.push(u);
    });
    return kur({ ...t, step: t.step * oran }, merkez, adli.sort((a, b) => a - b), false);
}
