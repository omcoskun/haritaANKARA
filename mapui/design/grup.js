// Which sheets of one year can lie on the table together, and in what order.
//
// Rule: sheets that show different ground are shown together; sheets that show the same
// ground take turns.
//
//  - Two sheets show the same ground when one lies inside the other and takes a real part of
//    it: the same place drawn a second time (a plan at two scales, the same map scanned
//    twice). One of them would only hide the other.
//  - A small inset is not that. An air photo of one square inside a city map hides nothing
//    worth mentioning, and sheets that only share an edge each bring ground of their own.
//  - Laid as a pile, smallest on top (the smaller sheet is the more detailed one), every sheet
//    must still show a fair part of itself.
//
// Pure geometry on the sheets' bounds: no map, no network.

const INSIDE = 0.9; // "lies inside": this much of the smaller sheet is within the larger one
const INSET = 0.05; // "a small inset": takes less than this share of the sheet it lies in
const IN_SIGHT = 1 / 3; // in the pile, every sheet keeps at least this share of itself uncovered
const GRID = 48;

const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const inside = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

function shared(a, b) {
    const w = Math.max(a[0], b[0]);
    const s = Math.max(a[1], b[1]);
    const e = Math.min(a[2], b[2]);
    const n = Math.min(a[3], b[3]);
    return e > w && n > s ? (e - w) * (n - s) : 0;
}

// Do two sheets show the same ground? `small` is the one with the smaller area.
export function sameGround(small, large) {
    const common = shared(small, large);
    return common >= INSIDE * area(small) && common >= INSET * area(large);
}

// The share of `bounds` that lies under at least one of `covers` (sampled on a grid).
export function coveredShare(bounds, covers) {
    if (!covers.length) return 0;
    const [w, s, e, n] = bounds;
    let hit = 0;
    for (let i = 0; i < GRID; i++) {
        const x = w + ((i + 0.5) / GRID) * (e - w);
        for (let j = 0; j < GRID; j++) {
            const y = s + ((j + 0.5) / GRID) * (n - s);
            if (covers.some(cover => inside(cover, x, y))) hit += 1;
        }
    }
    return hit / (GRID * GRID);
}

// The box around several sheets.
export function unionBounds(layers) {
    const boxes = layers.map(layer => layer.bounds).filter(Boolean);
    if (!boxes.length) return null;
    return [
        Math.min(...boxes.map(b => b[0])),
        Math.min(...boxes.map(b => b[1])),
        Math.max(...boxes.map(b => b[2])),
        Math.max(...boxes.map(b => b[3]))
    ];
}

// The pile of one year. `sheets` is in drawing order: the largest first (lowest), the smallest
// last (on top). `together` says whether the year can be shown as that pile.
export function pileOf(layers) {
    const withBounds = layers.filter(layer => layer.bounds);
    const topDown = withBounds
        .map((layer, index) => ({ layer, index, area: area(layer.bounds) }))
        .sort((a, b) => a.area - b.area || a.index - b.index)
        .map(item => item.layer);
    let together = withBounds.length === layers.length && layers.length > 1;
    const above = [];
    topDown.forEach(layer => {
        // `above` holds the smaller sheets, which lie on top of this one.
        if (above.some(small => sameGround(small, layer.bounds))) together = false;
        if (1 - coveredShare(layer.bounds, above) < IN_SIGHT) together = false;
        above.push(layer.bounds);
    });
    return { sheets: topDown.slice().reverse(), together };
}
