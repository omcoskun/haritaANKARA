// The time ruler ("zaman cetveli"): the scale is the archive, the needle is the visitor.
// Framework-free; Cetvel.jsx wraps it for React.
//
// stops: [{ key, kind: 'undated' | 'year' | 'today', label, tick?, year, count }]
//   label  what the handle says when the needle is on the stop ("1940", "~1928", "Tarihsiz")
//   tick   what the scale prints under the stop when it differs from the label ("?")
// Options:
//   index                       the stop the needle starts on (default: the last, "Bugün")
//   yilSatiri                   the row names the years alone and the maps of a year are the
//                               ticks under its name (r18, cetvelYilSatiri.js; default: the
//                               site's AYARLAR.cetvelYilSatiri)
// Callbacks:
//   onPreview(index)            the needle is over another stop (fires while dragging)
//   onCommit(index, { final })  the visitor has settled on a stop
//   onEngage()                  first touch of the ruler in this gesture
//   onOpen()                    a tap on the handle of a year with several images, or Enter /
//                               Space on the range: open that year's image selector. A drag,
//                               a dwell or a key step never opens it.
import { titret } from './titresim';
import { ROMEN, adParcalari } from './romen';
import { AYARLAR } from './ayarlar';
import { PAD, BREAK, fitPositions, tightPositions } from './cetvelYerleri';
import { yilObekleri, yilYerlesimi } from './cetvelYilSatiri';

export { stopPositions, fitPositions, tightPositions } from './cetvelYerleri';

const SVG = 'http://www.w3.org/2000/svg';

// r10: every year keeps its name on the scale. The ruler tries these sizes in turn and takes
// the first at which all the years stand side by side; the last ones write 1936 as ’36 (the
// first year stays whole, so the century is never in doubt). A track too narrow for even that
// is set for the names at rest (restPositions): the active year is no larger than the others
// there, and only a name wider than its place in the row ("’28 III") covers a neighbour or two.
// r12: the active year stands in the row itself, on the same line as the others, larger
// (`active` px) and in ink (ACTIVE_WEIGHT; CSS reads --etkin), written as the row writes it.
// Every gap is wide enough for either of its two years to be the active one, so nothing is
// covered and nothing moves (`near`: the least space between the active year and a neighbour).
const LABEL_TIERS = [
    { size: 15, active: 20, gap: 8, near: 6, short: false },
    { size: 14, active: 19, gap: 7, near: 6, short: false },
    { size: 13, active: 18, gap: 6, near: 5, short: false },
    { size: 13, active: 17, gap: 5, near: 5, short: true },
    { size: 12, active: 16, gap: 4, near: 4, short: true },
    { size: 12, active: 14, gap: 4, near: 2, short: true },
    { size: 11, active: 13, gap: 4, near: 2, short: true }
];
// r13 (AYARLAR.haritaBasinaDurak): a year with several maps has a stop for each. Written out
// they rarely fit, so the row writes the next maps of a year by their number alone, first with
// the years whole, then as ’28.
// r14: the number is the lesser of the two: it stands smaller than the years, so the year is
// read first and its maps after it. The room it gives back goes to the years.
// r15: the number is a Roman numeral, "1928 II III IV V", set as a small capital of the year
// (ROMEN in romen.js: its size is the year's times `oran`, never under EK_MIN); the active one
// is written with its year, the numeral after it: 1928 III, ’28 III.
const EK_MIN = 10;
const EK_TIERS = [
    { size: 15, active: 20, gap: 8, near: 6, short: false },
    { size: 14, active: 19, gap: 6, near: 5, short: false },
    { size: 13, active: 18, gap: 5, near: 5, short: false },
    { size: 12, active: 16, gap: 5, near: 4, short: false },
    { size: 13, active: 17, gap: 5, near: 4, short: true },
    { size: 12, active: 16, gap: 4, near: 4, short: true },
    { size: 12, active: 14, gap: 4, near: 2, short: true },
    { size: 11, active: 13, gap: 3, near: 2, short: true },
    // The tightest row that still names every stop (a 1024 px window): the active one is told
    // by its weight and ink more than by its size.
    { size: 11, active: 12, gap: 3, near: 2, short: true }
];
const ACTIVE_WEIGHT = 600;
const RISE = 9; // the years stand this far over the baseline, clear of the 5 px ticks
const BELOW = 19; // the baseline sits this far over the bottom: the row is centred in the band
const HAIR = 0.01; // px: what rounding may take from a gap
// Two numerals side by side ("II III") stand at least this far apart: nearer, they read as one.
const EK_APART = 5;
const STEP = 10; // the least distance between two ticks when one of them has lost its name
const HANDLE_PAD = 4; // the handle's padding beside its writing (.cetvel__tutamak in pafta.css)
// r18: in the row of years the kiremit bar lies under the active year, from its first tick to
// its last and BAR_OVER past both, never narrower than the bar of a year with one map (BAR).
const BAR = 30;
const BAR_OVER = 6;
const DWELL_MS = 140;
const KEY_COMMIT_MS = 220;
const DRAG_PX = 5; // movement that turns a handle press into a drag
const REPEAT_MS = 900; // second tap within this time keeps the handle direction
const REPEAT_PX = 16; // and this far from the last tap
const WHEEL_LINE_PX = 16; // a wheel that counts in lines: about one line of text per line
const WHEEL_NOTCH_PX = 50; // a turn that starts with this much at once is a notch of a mouse wheel
const WHEEL_STEP_PX = 60; // this much of a trackpad (or a smooth wheel) moves the needle one year
const WHEEL_GAP_MS = 250; // a pause this long starts a new turn of the wheel

function svg(tag, attrs = {}) {
    const node = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(name => node.setAttribute(name, attrs[name]));
    return node;
}

// The handle can be moving in a CSS transition, so hit-test its actual screen rectangle and split
// it at the visible midpoint. The right half owns the exact midpoint.
export function hitHandle(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function handleDirection(x, rect) {
    return x < (rect.left + rect.right) / 2 ? -1 : 1;
}

export function canRepeat(lastTap, x, y, time) {
    if (!lastTap) return false;
    const elapsed = time - lastTap.time;
    if (elapsed < 0 || elapsed > REPEAT_MS) return false;
    return Math.hypot(x - lastTap.x, y - lastTap.y) <= REPEAT_PX;
}

export function isDragMove(startX, startY, x, y) {
    return Math.hypot(x - startX, y - startY) >= DRAG_PX;
}

// A drag keeps the needle's original grab offset: pointer travel is added to the needle's
// position at the press, clamped to the stop range, then put back in viewport px for pointerTo().
export function dragPosition(needleX, startX, clientX, trackLeft, minX, maxX) {
    const localX = needleX + clientX - startX;
    return trackLeft + Math.min(Math.max(localX, minX), maxX);
}

// A wheel over the ruler steps the needle through the years. A mouse wheel comes in notches
// (lines, or many pixels at once at the start of a turn) and every notch is one year; a trackpad
// or a smooth wheel comes as a stream of small steps that add up to a year every WHEEL_STEP_PX,
// so the needle follows the fingers and their momentum runs out over a few years.
// turn: { px, time, notch } of the turn so far (null at first); returns the turn and the step
// (-1, 0 or 1) this event makes.
export function wheelTurn(turn, deltaMode, delta, time) {
    const px = deltaMode === 1 ? delta * WHEEL_LINE_PX : delta;
    const fresh = !turn || time - turn.time > WHEEL_GAP_MS;
    const notch = fresh ? deltaMode !== 0 || Math.abs(px) >= WHEEL_NOTCH_PX : turn.notch;
    const sum = (fresh ? 0 : turn.px) + px;
    // A wheel that counts in lines or pages steps with every event, whatever a line is worth.
    const need = deltaMode !== 0 ? 0 : notch ? WHEEL_NOTCH_PX : WHEEL_STEP_PX;
    if (Math.abs(sum) < need) return { turn: { px: sum, time, notch }, step: 0 };
    // A notch is one year however far the wheel says it went; a trackpad keeps what is left over.
    return { turn: { px: notch ? 0 : sum - Math.sign(sum) * need, time, notch }, step: Math.sign(sum) };
}

// 1936 -> ’36, ~1930 -> ~’30, 1924 II -> ’24 II; "Bugün" and "?" stay as they are.
export const shortYear = text => String(text).replace(/^(~?)\d{2}(\d{2})( [IVXLCDM]+)?$/, '$1’$2$3');

// The size of a numeral that goes with a year written at `px`: its small capital.
export const ekBoyu = px => Math.max(EK_MIN, Math.round(px * ROMEN.oran));

// What the row prints under a stop at a label size, in its two parts, the name and the numeral:
// the tick or the label, ’36 where the size is short (never the first year: `ilk`). The next
// map of a year is written by its numeral alone, ["", "III"], where it follows a map of its
// own year (`ardil`: r13, r15), and with its year, ["’28", "III"], where it does not: a ruler
// that shows the maps of one point only (NoktaSorgu.js) can begin a year at its third map.
export function satirParcalari(stop, t, ilk = false, ardil = stop.sira > 1) {
    const [ad, ek] = adParcalari(stop);
    if (ek && ardil) return ['', ek];
    const text = ek || stop.tick === undefined ? ad : stop.tick;
    return [t.short && !ilk ? shortYear(text) : text, ek];
}

// The sizes the ruler tries. With AYARLAR.yilKisaltma off every size writes the years whole
// (1936, never ’36): the row only grows smaller, and past the last size names give way.
export const kisaltmali = (list, kisalt = AYARLAR.yilKisaltma) => (kisalt ? list : list.map(t => (t.short ? { ...t, short: false } : t)));

// A year with several images: its handle names how many and opens the selector when tapped.
export const secilebilir = stop => Boolean(stop) && stop.count > 1;

export function createCetvel(root, {
    stops, onPreview, onCommit, onEngage, onOpen, thisYear, index: startIndex, yilSatiri = AYARLAR.cetvelYilSatiri
}) {
    const track = root.querySelector('.cetvel__iz');
    const input = root.querySelector('.cetvel__girdi');
    const drawing = root.querySelector('.cetvel__cizim');

    // The needle (r5: a 30x3 kiremit bar on the baseline) lies under the drawing; the handle lies
    // over it and prints the active year itself, in the row, larger and in ink.
    const needle = document.createElement('div');
    needle.className = 'cetvel__igne';
    needle.setAttribute('aria-hidden', 'true');
    track.insertBefore(needle, drawing);
    const handle = document.createElement('div');
    handle.className = 'cetvel__tutamak';
    handle.setAttribute('aria-hidden', 'true');
    const handleText = document.createElement('span');
    handleText.className = 'cetvel__tutamak-yazi';
    handle.appendChild(handleText);
    // r15: the numeral of a year's next map follows the year in its own, smaller hand.
    const handleEk = document.createElement('span');
    handleEk.className = 'cetvel__tutamak-ek romen';
    handleEk.hidden = true;
    handle.appendChild(handleEk);
    track.appendChild(handle);
    // r18: in the row of years the bar and the arrow part. The bar stays under the active year,
    // under all its ticks; the arrow (the needle) points at the map and follows the hand.
    const bar = yilSatiri ? document.createElement('div') : null;
    if (bar) {
        bar.className = 'cetvel__cubuk';
        bar.setAttribute('aria-hidden', 'true');
        track.insertBefore(bar, needle);
    }

    let width = 0;
    let height = 0;
    let xs = [];
    let index = Number.isInteger(startIndex) ? Math.min(Math.max(startIndex, 0), stops.length - 1) : stops.length - 1;
    const picks = stops.map(() => [0]); // which sheets of each pile are on the map
    let altta = new Map(); // stop index -> its sheets that lie on the map under another year
    let destroyed = false;
    let dragging = false;
    let dragX = null;
    let gesture = null; // { pointerId, handle, startX, startY, direction, needleX } while pressed
    let lastTap = null; // { x, y, time, direction } of the last successful handle tap
    let dwellTimer = null;
    let keyTimer = null;
    let wheel = null; // the turn of the wheel so far (wheelTurn)
    let committed = index;
    let nodes = [];
    let baseLabels = new Set();
    let labelBoxes = [];
    let handleWidths = [];
    let byKeyboard = false;
    let pointerFocus = false;
    let tier = LABEL_TIERS[0]; // the label size in use
    let apart = tier.gap; // the least space between two names of the row
    let planned = null; // the stops the layout has set the row to name (null: whichever fit)
    let allNamed = false; // every year has its label on the scale, beside the active one too
    let taban = 0; // the baseline of the scale, from the top of the track
    // r18: the row of years. Every year is one name over the ticks of its maps (obekler); the
    // layout keeps where each stands (yillar: null in the rows that name every stop).
    const obekler = yilSatiri ? yilObekleri(stops) : [];
    const obegi = stops.map((stop, i) => obekler.findIndex(o => i >= o.ilk && i <= o.son));
    let yillar = null; // { merkezler, adli, boxes, texts }
    root.classList.toggle('cetvel--yil', Boolean(yilSatiri));
    const measure = document.createElement('canvas').getContext('2d');
    const firstYearIndex = stops.findIndex(stop => stop.kind === 'year');
    const tiers = kisaltmali(stops.some(stop => stop.sira > 1) ? EK_TIERS : LABEL_TIERS);
    // A stop that is the next map of its year: its name ends in a numeral.
    const sonraki = i => stops[i].sira > 1;
    // One that follows a map of its own year: the row writes it by its numeral alone, unless
    // AYARLAR.ekYalniz is off (r17): then every name is whole, 1950 II, as on the phone.
    const ardil = i => AYARLAR.ekYalniz && sonraki(i) && i > 0 && stops[i - 1].year === stops[i].year;
    // A name that gives way before the years where room runs out: the numeral written alone, or
    // with the names whole (ekYalniz off) every next map of a year, so 1939 stays before 1939 IV.
    const ikincil = i => (AYARLAR.ekYalniz ? ardil(i) : sonraki(i));
    const rowParts = (i, t) => satirParcalari(stops[i], t, i === firstYearIndex, ardil(i));
    // What the handle prints on a stop: its name, short where the row is ("Tarihsiz", ’36), and
    // after it the numeral of a year's next map (["’28", "III"]).
    const activeParts = (i, t = tier) => {
        const [ad, ek] = adParcalari(stops[i]);
        return [t.short && i !== firstYearIndex ? shortYear(ad) : ad, ek];
    };

    input.min = '0';
    input.max = String(stops.length - 1);
    input.step = '1';
    input.value = String(index);

    // The width of a numeral at a size and weight, from its first stroke to its last: the
    // letters stand `aralik` apart.
    function ekWidth(ek, px, weight) {
        measure.font = `${weight} ${px}px Jost, sans-serif`;
        return measure.measureText(ek).width + (ek.length - 1) * ROMEN.aralik * px;
    }

    // The width of a name in its two parts: the year at `px` and `weight`, and the numeral at
    // its small capital, a thin space after the year. Widths are kept to the fraction of a
    // pixel: rounded up, 38 names take some 20 px the narrow rows do not have.
    function nameWidth([ad, ek], px, weight, ekWeight) {
        measure.font = `${weight} ${px}px Jost, sans-serif`;
        const w = ad ? measure.measureText(ad).width : 0;
        if (!ek) return w;
        const kucuk = ekBoyu(px);
        return (ad ? w + ROMEN.ara * kucuk : 0) + ekWidth(ek, kucuk, ekWeight);
    }

    // The width of a stop's name in the row, at the size the row prints it.
    const labelWidth = (i, t = tier) => nameWidth(rowParts(i, t), t.size, 400, ROMEN.agirlik);
    // The width of a stop's name when it is the active one: the year, and the numeral of a
    // next map after it.
    const activeWidth = (i, t = tier) => nameWidth(activeParts(i, t), t.active, ACTIVE_WEIGHT, ROMEN.koyu);

    // The space two names of the row keep: `gap`, and at least EK_APART where a numeral
    // follows a numeral.
    const spaced = (a, b, gap) => (sonraki(Math.min(a, b)) && ardil(Math.max(a, b)) ? Math.max(gap, EK_APART) : gap);
    // The room the names of stops a and b (wa and wb wide) need to stand `gap` apart. A name
    // at an end is pushed inwards when half of it is wider than the padding.
    const push = w => Math.max(0, w / 2 + 1 - PAD);
    const between = (a, b, wa, wb, gap) => (wa + wb) / 2 + gap
        + (a === 0 ? push(wa) : 0) + (b === stops.length - 1 ? push(wb) : 0);

    // The first size at which every year fits beside its neighbours, with the positions it gives.
    function fitLabels() {
        for (const t of tiers) {
            const widths = stops.map((stop, i) => labelWidth(i, t));
            const actives = stops.map((stop, i) => activeWidth(i, t));
            // Gap i holds its two years as they are, and with either of them as the active one.
            const room = widths.slice(1).map((w, i) => Math.max(
                between(i, i + 1, widths[i], w, spaced(i, i + 1, t.gap)),
                between(i, i + 1, actives[i], w, t.near),
                between(i, i + 1, widths[i], actives[i + 1], t.near)
            ));
            const positions = fitPositions(stops, width, thisYear, room);
            if (positions) return { tier: t, positions };
        }
        return null;
    }

    // r15: no size leaves every name room beside the active one. The row is then set in the
    // smallest size for the names as they stand at rest, as far apart as the track lets them
    // stand between `near` and `gap`; an active name that is wider than its place in the row
    // covers a neighbour or two there, and paint() takes those out. Where even that is too
    // much, the numerals give way, the highest first (every V, then every IV …): their ticks
    // stay, STEP from the next. A track narrower still names as many years as fit.
    // Returns the positions, the space the names keep, and the stops that have a name (null:
    // whichever fit, see chooseLabels).
    function restPositions(t) {
        const widths = stops.map((stop, i) => labelWidth(i, t));
        const last = stops.length - 1;
        const isBreak = i => stops[i].kind === 'undated' || stops[i + 1].kind === 'undated';
        // The room of every gap when the stops in `named` keep their names: two names that
        // follow each other share what they need among the gaps between them.
        const room = (named, gap) => {
            const out = [];
            for (let k = 1; k < named.length; k++) {
                const a = named[k - 1];
                const b = named[k];
                const need = between(a, b, widths[a], widths[b], spaced(a, b, gap)) / (b - a);
                const each = b - a > 1 ? Math.max(STEP, need) : need;
                // The break beside the undated pile sets it apart from the scale.
                for (let i = a; i < b; i++) out.push(isBreak(i) ? Math.max(BREAK, each) : each);
            }
            return out;
        };
        const place = (named, gap) => fitPositions(stops, width, thisYear, room(named, gap));
        const all = stops.map((stop, i) => i);
        const levels = [...new Set(all.filter(ikincil).map(i => stops[i].sira))].sort((a, b) => b - a);
        const tries = [all, ...levels.map(level => all.filter(i => i === last || !(ikincil(i) && stops[i].sira >= level)))];
        for (const named of tries) {
            let positions = place(named, t.near);
            if (!positions) continue;
            let gap = t.near;
            const widest = place(named, t.gap);
            if (widest) return { positions: widest, gap: t.gap, named };
            // The widest space between t.near and t.gap that still fits, to a hundredth of a pixel.
            for (let over = t.gap; over - gap > HAIR;) {
                const mid = (gap + over) / 2;
                const fit = place(named, mid);
                if (fit) {
                    gap = mid;
                    positions = fit;
                } else {
                    over = mid;
                }
            }
            return { positions, gap, named };
        }
        return { positions: tightPositions(room(tries[tries.length - 1], t.near), width), gap: t.near, named: null };
    }

    function boxFor(i) {
        const w = labelWidth(i);
        const centre = Math.min(Math.max(xs[i], w / 2 + 1), width - w / 2 - 1);
        return { left: centre - w / 2, right: centre + w / 2, centre };
    }

    // r18: where the active name is written in the row of years. Its year stands where the
    // row had it, over the middle of its ticks, and the numeral of a next map after it: the
    // year stays in its place while the needle goes through its maps. Never past the ends.
    function yilEtkinKutu(i) {
        const full = activeWidth(i);
        const yil = nameWidth([activeParts(i)[0], ''], tier.active, ACTIVE_WEIGHT, ROMEN.koyu);
        const left = Math.min(Math.max(yillar.merkezler[obegi[i]] - yil / 2, 1), Math.max(1, width - 1 - full));
        return { left, right: left + full, centre: left + full / 2 };
    }

    // Where the handle sits for a needle at x: centred, but never past the ends of the track.
    function handleBox(i, x) {
        if (yillar) {
            const box = yilEtkinKutu(i);
            return { left: box.left - HANDLE_PAD, right: box.right + HANDLE_PAD, centre: box.centre };
        }
        const w = handleWidths[i] || 56;
        const centre = Math.min(Math.max(x, w / 2 - 3), width - w / 2 + 3);
        return { left: centre - w / 2, right: centre + w / 2, centre };
    }

    // Two boxes nearer than `gap`. Positions are sums of fractions of a pixel, so names set
    // exactly `gap` apart (restPositions) may come out a hair short of it: that is no clash.
    const clash = (a, b, gap) => a.left < b.right + gap - HAIR && b.left < a.right + gap - HAIR;
    // Two names of the row that have no room side by side.
    const meet = (i, j) => clash(labelBoxes[i], labelBoxes[j], spaced(i, j, apart));

    // Labels that are always on: the ones the layout has set the row for (`planned`); on a
    // track with room for no such row the two ends first, then whichever stop is farthest from
    // the labels already placed, until nothing more fits.
    function chooseLabels() {
        labelBoxes = stops.map((stop, i) => boxFor(i));
        if (planned) {
            baseLabels = new Set(planned);
            return;
        }
        const chosen = [];
        const tryAdd = i => {
            if (chosen.some(j => meet(i, j))) return false;
            chosen.push(i);
            return true;
        };
        const last = stops.length - 1;
        tryAdd(last);
        if (stops[0].kind === 'undated') tryAdd(0);
        const firstYear = stops.findIndex(stop => stop.kind === 'year');
        if (firstYear !== -1) tryAdd(firstYear);
        // r13: the years first, then the next maps of a year ("II"), and each only after the
        // map before it: a numeral never stands where its year has no room, and the count is
        // never broken ("’28 III" without its II).
        const oncekiVar = i => chosen.includes(i - 1) && stops[i - 1].year === stops[i].year;
        for (const ikinci of [false, true]) for (;;) {
            let best = -1;
            let bestDistance = -1;
            for (let i = 0; i < stops.length; i++) {
                if (chosen.includes(i) || ikincil(i) !== ikinci || (ikinci && !oncekiVar(i))) continue;
                if (chosen.some(j => meet(i, j))) continue;
                const distance = Math.min(...chosen.map(j => Math.abs(xs[i] - xs[j])));
                if (distance > bestDistance) {
                    bestDistance = distance;
                    best = i;
                }
            }
            if (best === -1) break;
            chosen.push(best);
        }
        baseLabels = new Set(chosen);
    }

    function handleContent(stop) {
        const multi = secilebilir(stop);
        // r5: no count and no arrow; a year with images to choose from only says so to CSS.
        const [ad, ek] = activeParts(stops.indexOf(stop));
        handleText.textContent = ad;
        handleEk.textContent = ek;
        handleEk.hidden = !ek;
        handle.classList.toggle('cetvel__tutamak--secilebilir', multi);
    }

    function measureHandles() {
        handleWidths = stops.map(stop => {
            handleContent(stop);
            return Math.ceil(handle.getBoundingClientRect().width);
        });
        handleContent(stops[index]);
    }

    function layout() {
        if (destroyed) return;
        const rect = track.getBoundingClientRect();
        if (rect.width < 10) return;
        width = rect.width;
        height = rect.height;
        const fit = yilSatiri ? null : fitLabels();
        allNamed = Boolean(fit);
        if (yilSatiri) {
            const yer = yilYerlesimi({
                stops,
                obekler,
                width,
                thisYear,
                olc: {
                    satir: (text, t) => nameWidth([text, ''], t.size, 400, ROMEN.agirlik),
                    etkin: (parts, t) => nameWidth(parts, t.active, ACTIVE_WEIGHT, ROMEN.koyu)
                }
            });
            tier = yer.tier;
            xs = yer.xs;
            apart = tier.gap;
            planned = null;
            const boxes = obekler.map((o, u) => {
                const w = nameWidth([o.ad, ''], tier.size, 400, ROMEN.agirlik);
                const centre = Math.min(Math.max(yer.merkezler[u], w / 2 + 1), width - w / 2 - 1);
                return { left: centre - w / 2, right: centre + w / 2, centre };
            });
            yillar = { merkezler: yer.merkezler, adli: yer.adli, boxes, texts: [] };
        } else if (fit) {
            tier = fit.tier;
            xs = fit.positions;
            apart = tier.gap;
            planned = stops.map((stop, i) => i);
        } else {
            // The active year is no larger than the others there: it takes no room from them.
            const smallest = tiers[tiers.length - 1];
            tier = { ...smallest, active: smallest.size };
            const rest = restPositions(tier);
            xs = rest.positions;
            apart = rest.gap;
            planned = rest.named;
        }
        root.style.setProperty('--etiket', `${tier.size}px`);
        root.style.setProperty('--etkin', `${tier.active}px`);
        root.style.setProperty('--ek', `${ekBoyu(tier.size)}px`);
        root.style.setProperty('--etkin-ek', `${ekBoyu(tier.active)}px`);
        // The row of years reckons the handle's place itself (yilEtkinKutu).
        if (!yillar) {
            chooseLabels();
            measureHandles();
        }

        const base = Math.round(height - BELOW) + 0.5;
        taban = base;
        let narrowest = Infinity;
        for (let i = 1; i < xs.length; i++) narrowest = Math.min(narrowest, xs[i] - xs[i - 1]);
        // The mark of a year laid under the active one: a short line under the baseline, as
        // wide as the tightest gap allows (r5 shows no sheets otherwise).
        const sheetW = Math.max(5, Math.min(14, Math.floor(narrowest - 3)));
        root.style.setProperty('--taban', `${base}px`);

        drawing.setAttribute('viewBox', `0 0 ${width} ${height}`);
        drawing.setAttribute('width', width);
        drawing.setAttribute('height', height);
        while (drawing.firstChild) drawing.removeChild(drawing.firstChild);

        const firstYear = stops.findIndex(stop => stop.kind === 'year');
        const last = stops.length - 1;
        if (stops[0].kind === 'undated' && firstYear > 0) {
            drawing.appendChild(svg('line', {
                x1: xs[0], x2: xs[firstYear], y1: base, y2: base, class: 'cetvel__kopuk'
            }));
        }
        drawing.appendChild(svg('line', {
            x1: xs[Math.max(firstYear, 0)], x2: xs[last], y1: base, y2: base, class: 'cetvel__taban'
        }));

        nodes = stops.map((stop, i) => {
            const group = svg('g', {
                class: `cetvel__durak cetvel__durak--${stop.kind}${secilebilir(stop) ? ' cetvel__durak--coklu' : ''}`
            });
            const x = Math.round(xs[i]) + 0.5;
            // r5: a 5 px tick rising from the baseline under every year.
            group.appendChild(svg('line', { x1: x, x2: x, y1: base - 5, y2: base, class: 'cetvel__centik' }));
            const sheets = [];
            if (stop.count > 0) {
                const sheet = svg('rect', {
                    x: x - sheetW / 2,
                    y: base + 3.5,
                    width: sheetW,
                    height: 2,
                    class: 'cetvel__yaprak'
                });
                group.appendChild(sheet);
                sheets.push(sheet);
            }
            if (yillar) {
                drawing.appendChild(group);
                return { group, sheets, text: null };
            }
            // The year stands just over its tick. A name with a numeral is set from its left
            // edge: the space after its last letter (letter-spacing) is then no part of its place.
            const [ad, ek] = rowParts(i, tier);
            const text = svg('text', {
                x: ek ? labelBoxes[i].left : labelBoxes[i].centre,
                y: base - RISE,
                'text-anchor': ek ? 'start' : 'middle',
                class: `cetvel__etiket${ek && !ad ? ' cetvel__etiket--ek' : ''}`
            });
            text.textContent = ad || ek;
            if (ad && ek) {
                // "’28 III" where the numeral has no map of its year before it.
                const numeral = svg('tspan', { dx: ROMEN.ara * ekBoyu(tier.size), class: 'cetvel__etiket--ek' });
                numeral.textContent = ek;
                text.appendChild(numeral);
            }
            group.appendChild(text);
            drawing.appendChild(group);
            return { group, sheets, text };
        });
        // r18: the years, each once, over the middle of its ticks.
        if (yillar) {
            yillar.texts = obekler.map((o, u) => {
                const text = svg('text', {
                    x: yillar.boxes[u].centre,
                    y: base - RISE,
                    'text-anchor': 'middle',
                    class: 'cetvel__etiket'
                });
                text.textContent = o.ad;
                drawing.appendChild(text);
                return text;
            });
        }
        paint();
        placeCursor(false);
    }

    // r18: the row of years. The active year's name is the handle's; the others keep theirs
    // unless the active name (a numeral that has no room of its own on a narrow track) lies
    // over them. A year the track has no room to name (yilYerlesimi) is named only while one
    // of its maps lies under the active one.
    function paintYears() {
        const here = obegi[index];
        const active = yilEtkinKutu(index);
        const under = new Set([...altta.keys()].filter(i => i !== index).map(i => obegi[i]));
        const shown = [];
        const fits = u => u !== here && !shown.includes(u) && !clash(yillar.boxes[u], active, tier.near)
            && !shown.some(v => clash(yillar.boxes[u], yillar.boxes[v], apart));
        under.forEach(u => {
            if (fits(u)) shown.push(u);
        });
        yillar.adli.forEach(u => {
            if (fits(u)) shown.push(u);
        });
        yillar.texts.forEach((text, u) => {
            text.classList.toggle('gizli', !shown.includes(u));
            text.classList.toggle('altta', u !== here && under.has(u));
        });
        nodes.forEach((node, i) => {
            const isActive = i === index;
            const below = !isActive && altta.get(i);
            node.group.classList.toggle('etkin', isActive);
            node.group.classList.toggle('altta', Boolean(below));
            node.sheets.forEach(sheet => {
                sheet.classList.toggle('secili', isActive && picks[i].length > 0);
                sheet.classList.toggle('altta', Boolean(below) && below.length > 0);
            });
        });
    }

    function paint() {
        if (!nodes.length) return;
        handleContent(stops[index]);
        handle.classList.toggle('ilk', index === 0);
        handle.classList.toggle('son', index === stops.length - 1);
        if (yillar) {
            paintYears();
            return;
        }
        // r12: the handle prints the active year in the row, in the place of its own small
        // label; the layout has left it room, so it covers no other year. When the years do not
        // all fit (a very narrow track), the scale names the ones that do: those under the
        // active one first, then the always-on ones, then the nearest to the handle.
        const shown = [];
        // The place the active name takes in the row: its letters, and `near` clear of them on
        // either side, as in the rows that name every stop.
        const box = handleBox(index, xs[index]);
        const half = activeWidth(index) / 2;
        const active = { left: box.centre - half, right: box.centre + half };
        const fits = i => i !== index && !shown.includes(i)
            && (allNamed || (!clash(labelBoxes[i], active, tier.near) && !shown.some(j => meet(i, j))));
        altta.forEach((ordinals, i) => {
            if (fits(i)) shown.push(i);
        });
        stops.forEach((stop, i) => {
            if (baseLabels.has(i) && fits(i)) shown.push(i);
        });
        // The room the active year has taken goes to the years beside it. A numeral the row
        // has no room for at rest is not brought in here: it would come and go with the needle.
        const spare = i => i >= 0 && i < stops.length && !ardil(i) && fits(i);
        for (let step = 1; step < stops.length; step++) {
            if (spare(index + step)) shown.push(index + step);
            if (spare(index - step)) shown.push(index - step);
        }
        // r15: a numeral stands only by a year that has its name, in the row or on the handle
        // ("’33 · II" would read as a second map of 1933). The ones laid under the active year
        // keep their names whatever happens.
        const yili = i => stops[i].year === stops[index].year
            || shown.some(j => !ardil(j) && stops[j].year === stops[i].year);
        const named = new Set(shown.filter(i => !ardil(i) || altta.has(i) || yili(i)));
        nodes.forEach((node, i) => {
            const isActive = i === index;
            const under = !isActive && altta.get(i);
            node.group.classList.toggle('etkin', isActive);
            node.group.classList.toggle('altta', Boolean(under));
            node.text.classList.toggle('gizli', !named.has(i));
            node.sheets.forEach(sheet => {
                sheet.classList.toggle('secili', isActive && picks[i].length > 0);
                sheet.classList.toggle('altta', Boolean(under) && under.length > 0);
            });
        });
    }

    function placeCursor(animate) {
        if (!xs.length) return;
        // r18: at rest the arrow stands on the very pixels of its tick.
        const rest = yillar ? Math.round(xs[index]) + 0.5 : xs[index];
        const x = dragging && dragX !== null ? dragX : rest;
        // The needle follows the hand; the year stays in its place in the row.
        const box = handleBox(index, xs[index]);
        needle.classList.toggle('yerlesiyor', Boolean(animate));
        handle.classList.toggle('yerlesiyor', Boolean(animate));
        if (yillar) {
            const o = obekler[obegi[index]];
            const over = Math.round(Math.max(BAR_OVER, (BAR - (xs[o.son] - xs[o.ilk])) / 2));
            const left = Math.round(xs[o.ilk]) - over;
            bar.classList.toggle('yerlesiyor', Boolean(animate));
            bar.style.transform = `translate3d(${left}px, 0, 0)`;
            bar.style.width = `${Math.round(xs[o.son]) + 1 + over - left}px`;
        }
        needle.style.transform = `translate3d(${x}px, 0, 0)`;
        handle.style.transform = `translate3d(${box.left}px, 0, 0)`;
    }

    function nearest(x) {
        let best = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < xs.length; i++) {
            const distance = Math.abs(xs[i] - x);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = i;
            }
        }
        return best;
    }

    function setIndex(next, { announce = true } = {}) {
        const clamped = Math.min(Math.max(next, 0), stops.length - 1);
        if (clamped === index) return false;
        index = clamped;
        input.value = String(index);
        paint();
        if (announce && onPreview) onPreview(index);
        return true;
    }

    function commit(final) {
        window.clearTimeout(dwellTimer);
        window.clearTimeout(keyTimer);
        if (!final && committed === index) return;
        committed = index;
        if (onCommit) onCommit(index, { final });
    }

    function pointerTo(clientX) {
        const rect = track.getBoundingClientRect();
        const x = clientX - rect.left;
        dragX = Math.min(Math.max(x, xs[0]), xs[xs.length - 1]);
        const changed = setIndex(nearest(dragX));
        if (!changed) paint();
        placeCursor(false);
        if (changed) {
            titret(); // a short tick under a finger (a tablet); nothing under a mouse
            // Resting on a stop for a moment brings the sharp image in; the camera waits for
            // the release.
            window.clearTimeout(dwellTimer);
            dwellTimer = window.setTimeout(() => commit(false), DWELL_MS);
        }
    }

    const showFocus = () => root.classList.toggle('odakta', byKeyboard && document.activeElement === input);

    function releaseCapture(pointerId) {
        try {
            track.releasePointerCapture(pointerId);
        } catch (error) {
            // Already released.
        }
    }

    function beginDrag() {
        dragging = true;
        root.classList.add('suruklenirken');
        lastTap = null;
    }

    function dragHandleTo(event) {
        const rect = track.getBoundingClientRect();
        const clientX = dragPosition(gesture.needleX, gesture.startX, event.clientX, rect.left, xs[0], xs[xs.length - 1]);
        pointerTo(clientX);
    }

    const releaseDrag = event => {
        dragging = false;
        dragX = null;
        gesture = null;
        lastTap = null;
        root.classList.remove('suruklenirken');
        releaseCapture(event.pointerId);
        paint();
        placeCursor(true);
        commit(true);
    };

    const onDown = event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (gesture) return;
        event.preventDefault();
        const handleRect = handle.getBoundingClientRect();
        const repeated = canRepeat(lastTap, event.clientX, event.clientY, event.timeStamp);
        // r18: the ticks of the active year lie under its name. A press on them is a press on
        // the scale: it takes the needle to the map under it.
        const onTicks = Boolean(yillar) && obekler[obegi[index]].adet > 1
            && event.clientY >= track.getBoundingClientRect().top + taban - RISE;
        const onHandle = repeated || (!onTicks && hitHandle(event.clientX, event.clientY, handleRect));
        const direction = repeated ? lastTap.direction : onHandle ? handleDirection(event.clientX, handleRect) : 0;
        if (!repeated) lastTap = null;
        byKeyboard = false;
        if (onHandle) {
            gesture = {
                pointerId: event.pointerId,
                handle: true,
                startX: event.clientX,
                startY: event.clientY,
                direction,
                repeated,
                needleX: xs[index]
            };
        } else {
            gesture = { pointerId: event.pointerId, handle: false };
            beginDrag();
        }
        try {
            track.setPointerCapture(event.pointerId);
        } catch (error) {
            // Synthetic events have no capturable pointer.
        }
        if (onEngage) onEngage();
        pointerFocus = true;
        input.focus({ preventScroll: true });
        pointerFocus = false;
        showFocus();
        if (!onHandle) pointerTo(event.clientX);
    };

    const onMove = event => {
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        if (!gesture.handle) {
            pointerTo(event.clientX);
            return;
        }
        if (!dragging) {
            if (!isDragMove(gesture.startX, gesture.startY, event.clientX, event.clientY)) return;
            beginDrag();
        }
        dragHandleTo(event);
    };

    const onUp = event => {
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        if (!dragging && gesture.handle) {
            if (isDragMove(gesture.startX, gesture.startY, event.clientX, event.clientY)) {
                beginDrag();
            } else {
                const direction = gesture.direction;
                const repeated = gesture.repeated;
                gesture = null;
                releaseCapture(event.pointerId);
                // A tap on the handle of a year with images to choose from opens its selector;
                // quick taps that are stepping through the years keep stepping.
                if (!repeated && secilebilir(stops[index]) && onOpen) {
                    lastTap = null;
                    onOpen();
                    return;
                }
                if (setIndex(index + direction)) {
                    placeCursor(true);
                    commit(true);
                    lastTap = {
                        x: event.clientX,
                        y: event.clientY,
                        time: event.timeStamp,
                        direction
                    };
                }
                return;
            }
        }
        // The browser can skip the last pointermove; the release still settles the drag.
        if (gesture.handle) dragHandleTo(event);
        releaseDrag(event);
    };

    const onCancel = event => {
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        lastTap = null;
        if (!dragging) {
            gesture = null;
            releaseCapture(event.pointerId);
            return;
        }
        releaseDrag(event);
    };

    const KEY_STEPS = {
        ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5
    };
    const onKey = event => {
        byKeyboard = true;
        showFocus();
        let next = null;
        if ((event.key === 'Enter' || event.key === ' ') && secilebilir(stops[index]) && onOpen) {
            event.preventDefault();
            window.clearTimeout(keyTimer);
            if (committed !== index) commit(true);
            onOpen();
            return;
        }
        if (event.key in KEY_STEPS) next = index + KEY_STEPS[event.key];
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = stops.length - 1;
        if (next === null) return;
        event.preventDefault();
        lastTap = null;
        if (onEngage) onEngage();
        if (setIndex(next)) {
            placeCursor(true);
            window.clearTimeout(keyTimer);
            keyTimer = window.setTimeout(() => commit(true), KEY_COMMIT_MS);
        }
    };
    // The wheel turns the ruler, never the page (nor the browser's history): see wheelTurn. The
    // year the needle rests on comes onto the map once the wheel is still, as with the keys.
    const onWheel = event => {
        if (event.ctrlKey) return; // a pinch is the browser's
        const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (!delta) return;
        event.preventDefault();
        if (gesture) return;
        const turned = wheelTurn(wheel, event.deltaMode, delta, event.timeStamp);
        wheel = turned.turn;
        if (!turned.step) return;
        lastTap = null;
        if (onEngage) onEngage();
        if (setIndex(index + turned.step)) {
            placeCursor(true);
            window.clearTimeout(keyTimer);
            keyTimer = window.setTimeout(() => commit(true), KEY_COMMIT_MS);
        }
    };
    // Assistive technology changes the native range directly.
    const onInput = () => {
        lastTap = null;
        if (setIndex(Number(input.value))) {
            placeCursor(true);
            window.clearTimeout(keyTimer);
            keyTimer = window.setTimeout(() => commit(true), KEY_COMMIT_MS);
        }
    };
    const onFocus = () => {
        if (!pointerFocus) byKeyboard = true;
        showFocus();
        if (onEngage) onEngage();
    };

    const listeners = [
        [track, 'pointerdown', onDown],
        [track, 'pointermove', onMove],
        [track, 'pointerup', onUp],
        [track, 'pointercancel', onCancel],
        [track, 'wheel', onWheel, { passive: false }],
        [input, 'keydown', onKey],
        [input, 'input', onInput],
        [input, 'focus', onFocus],
        [input, 'blur', showFocus]
    ];
    listeners.forEach(([target, type, handler, options]) => target.addEventListener(type, handler, options));

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layout()) : null;
    if (observer) observer.observe(track);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layout());
    layout();

    return {
        get index() {
            return index;
        },
        get dragging() {
            return dragging;
        },
        positions: () => xs.slice(),
        set(next) {
            if (setIndex(next, { announce: false })) {
                lastTap = null;
                committed = index;
                placeCursor(true);
            }
        },
        // Which sheets of a stop's pile are on the map (positions in the stop's list).
        setPicks(stopIndex, ordinals) {
            if (!picks[stopIndex]) return;
            picks[stopIndex] = ordinals.slice();
            paint();
        },
        // The years laid under the active one: [{ index, picks }].
        setAltta(list) {
            altta = new Map(list.map(item => [item.index, item.picks.slice()]));
            paint();
        },
        setValueText(text) {
            input.setAttribute('aria-valuetext', text);
        },
        setLabel(text) {
            input.setAttribute('aria-label', text);
        },
        layout,
        focus() {
            input.focus({ preventScroll: true });
        },
        destroy() {
            destroyed = true;
            window.clearTimeout(dwellTimer);
            window.clearTimeout(keyTimer);
            gesture = null;
            dragging = false;
            dragX = null;
            lastTap = null;
            listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
            if (observer) observer.disconnect();
            needle.remove();
            handle.remove();
            if (bar) bar.remove();
            root.classList.remove('cetvel--yil');
            while (drawing.firstChild) drawing.removeChild(drawing.firstChild);
        }
    };
}
