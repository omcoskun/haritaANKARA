// The time ruler ("zaman cetveli"): the scale is the archive, the needle is the visitor.
// Framework-free; Cetvel.jsx wraps it for React.
//
// stops: [{ key, kind: 'undated' | 'year' | 'today', label, tick?, year, count }]
//   label  what the handle says when the needle is on the stop ("1940", "~1928", "Tarihsiz")
//   tick   what the scale prints under the stop when it differs from the label ("?")
// Options:
//   index                       the stop the needle starts on (default: the last, "Bugün")
// Callbacks:
//   onPreview(index)            the needle is over another stop (fires while dragging)
//   onCommit(index, { final })  the visitor has settled on a stop
//   onEngage()                  first touch of the ruler in this gesture
//   onOpen()                    a tap on the handle of a year with several images, or Enter /
//                               Space on the range: open that year's image selector. A drag,
//                               a dwell or a key step never opens it.
import { titret } from './titresim';

const SVG = 'http://www.w3.org/2000/svg';

const PAD = 16; // the first and last stop keep this distance from the ends of the track
// r10: every year keeps its name on the scale. The ruler tries these sizes in turn and takes
// the first at which all the years stand side by side; the last ones write 1936 as ’36 (the
// first year stays whole, so the century is never in doubt). Only a track too narrow for even
// that falls back to naming as many years as fit.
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
// r13 (AYARLAR.haritaBasinaDurak): a year with several maps has a stop for each, 1924 and 1924-2.
// Written out they rarely fit, so the row writes the next maps of a year by their number alone
// ("1928 2 3", `ek`), first with the years whole, then as ’28; the active one is always
// written as its label says (1928-3, ’28-3).
// r14: the number is the lesser of the two: it stands without its hyphen and smaller than the
// years (`ek` is its size in px, never under EK_MIN), so the year is read first and its maps
// after it. The room it gives back goes to the years.
const EK_MIN = 10;
const EK_TIERS = [
    { size: 15, active: 20, gap: 8, near: 6, short: false },
    { size: 14, active: 19, gap: 6, near: 5, short: false, ek: 11 },
    { size: 13, active: 18, gap: 5, near: 5, short: false, ek: 10 },
    { size: 12, active: 16, gap: 5, near: 4, short: false, ek: 10 },
    { size: 13, active: 17, gap: 5, near: 4, short: true, ek: 10 },
    { size: 12, active: 16, gap: 4, near: 4, short: true, ek: 10 },
    { size: 12, active: 14, gap: 4, near: 2, short: true, ek: 10 },
    { size: 11, active: 13, gap: 3, near: 2, short: true, ek: 10 },
    // The tightest row that still names every stop (a 1024 px window): the active one is told
    // by its weight and ink more than by its size.
    { size: 11, active: 12, gap: 3, near: 2, short: true, ek: 10 }
];
const LABEL_GAP = 8;
const ACTIVE_WEIGHT = 600;
const RISE = 9; // the years stand this far over the baseline, clear of the 5 px ticks
const BELOW = 19; // the baseline sits this far over the bottom: the row is centred in the band
const BREAK = 24; // least gap that sets the undated pile apart from the scale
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

// Stop positions: every gap gets a guaranteed minimum (so each stop can be hit), and what is
// left of the width is shared out in proportion to the years that passed between two stops.
export function stopPositions(stops, width, thisYear, breakGap = BREAK) {
    const count = stops.length;
    if (count === 0) return [];
    const usable = Math.max(1, width - PAD * 2);
    if (count === 1) return [PAD + usable / 2];
    const gaps = count - 1;
    // The undated pile sits apart from the scale: a fixed break, no elapsed time.
    const isBreak = i => stops[i].kind === 'undated' || stops[i + 1].kind === 'undated';
    let breaks = 0;
    for (let i = 0; i < gaps; i++) if (isBreak(i)) breaks += 1;
    const timed = gaps - breaks;
    if (timed === 0) return stops.map((stop, i) => PAD + (usable * i) / gaps);
    const breakWidth = Math.min(breakGap, usable / gaps + 16);
    const scale = usable - breakWidth * breaks;
    const even = scale / timed;
    // Narrow rulers stay close to even spacing; wide ones show the real passage of time.
    const share = even <= 16 ? 0.85 : even >= 32 ? 0.55 : 0.85 - ((even - 16) / 16) * 0.3;
    const minimum = even * share;
    const yearOf = stop => (stop.kind === 'today' ? thisYear : stop.year);
    const weights = [];
    for (let i = 0; i < gaps; i++) {
        weights.push(isBreak(i) ? 0 : Math.max(0, yearOf(stops[i + 1]) - yearOf(stops[i])));
    }
    const total = weights.reduce((sum, value) => sum + value, 0) || 1;
    const spare = scale - minimum * timed;
    const positions = [PAD];
    for (let i = 0; i < gaps; i++) {
        const gap = isBreak(i) ? breakWidth : minimum + (spare * weights[i]) / total;
        positions.push(positions[i] + gap);
    }
    return positions;
}

// Stop positions that leave every label room of its own: gap i is at least room[i] (half of
// each neighbouring label plus the space between them), and only what is left over follows the
// years that passed. Returns null when the labels do not fit side by side at all.
export function fitPositions(stops, width, thisYear, room, breakGap = BREAK) {
    const count = stops.length;
    if (count < 2) return stopPositions(stops, width, thisYear, breakGap);
    const usable = Math.max(1, width - PAD * 2);
    const gaps = count - 1;
    const isBreak = i => stops[i].kind === 'undated' || stops[i + 1].kind === 'undated';
    const yearOf = stop => (stop.kind === 'today' ? thisYear : stop.year);
    const least = [];
    const weights = [];
    for (let i = 0; i < gaps; i++) {
        least.push(isBreak(i) ? Math.max(breakGap, room[i]) : room[i]);
        weights.push(isBreak(i) ? 0 : Math.max(0, yearOf(stops[i + 1]) - yearOf(stops[i])));
    }
    const spare = usable - least.reduce((sum, value) => sum + value, 0);
    if (spare < 0) return null;
    const total = weights.reduce((sum, value) => sum + value, 0);
    const positions = [PAD];
    for (let i = 0; i < gaps; i++) {
        const share = total ? (spare * weights[i]) / total : spare / gaps;
        positions.push(positions[i] + least[i] + share);
    }
    return positions;
}

// 1936 -> ’36, ~1930 -> ~’30, 1924-2 -> ’24-2; "Bugün" and "?" stay as they are.
export const shortYear = text => String(text).replace(/^(~?)\d{2}(\d{2})(-\d+)?$/, '$1’$2$3');

// What the row prints under a stop at a label size: the tick or the label, ’36 where the size
// is short (never the first year), and the next maps of a year by their number alone ("2")
// where the size says `ek` (r13, r14).
const ekMi = (stop, t) => Boolean(t.ek) && stop.sira > 1;

export function satirYazisi(stop, t, ilk = false) {
    if (ekMi(stop, t)) return String(stop.sira);
    const text = stop.tick === undefined ? stop.label : stop.tick;
    return t.short && !ilk ? shortYear(text) : text;
}

// The size the row prints a stop at: the years at `size`, the numbers of their next maps at `ek`.
export const yaziBoyu = (stop, t) => (ekMi(stop, t) ? Math.max(EK_MIN, t.ek) : t.size);

// A year with several images: its handle names how many and opens the selector when tapped.
export const secilebilir = stop => Boolean(stop) && stop.count > 1;

export function createCetvel(root, { stops, onPreview, onCommit, onEngage, onOpen, thisYear, index: startIndex }) {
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
    track.appendChild(handle);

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
    let allNamed = false; // every year has its label on the scale
    const measure = document.createElement('canvas').getContext('2d');
    const firstYearIndex = stops.findIndex(stop => stop.kind === 'year');
    const tiers = stops.some(stop => stop.sira > 1) ? EK_TIERS : LABEL_TIERS;
    const tickText = (i, t) => satirYazisi(stops[i], t, i === firstYearIndex);
    // What the handle prints on a stop: its label, short where the row is ("Tarihsiz", ’36).
    const activeText = (i, t = tier) => (t.short && i !== firstYearIndex ? shortYear(stops[i].label) : stops[i].label);

    input.min = '0';
    input.max = String(stops.length - 1);
    input.step = '1';
    input.value = String(index);

    // The width of a stop's name in the row, at the size the row prints it. Widths are kept to
    // the fraction of a pixel: rounded up, 38 names take some 20 px the narrow rows do not have.
    function labelWidth(i, t = tier) {
        measure.font = `400 ${yaziBoyu(stops[i], t)}px Jost, sans-serif`;
        return measure.measureText(tickText(i, t)).width;
    }

    // The width of a stop's name when it is the active one.
    function activeWidth(i, t = tier) {
        measure.font = `${ACTIVE_WEIGHT} ${t.active}px Jost, sans-serif`;
        return measure.measureText(activeText(i, t)).width;
    }

    // The first size at which every year fits beside its neighbours, with the positions it gives.
    function fitLabels() {
        for (const t of tiers) {
            const widths = stops.map((stop, i) => labelWidth(i, t));
            const actives = stops.map((stop, i) => activeWidth(i, t));
            const last = widths.length - 1;
            // A label at an end is pushed inwards when half of it is wider than the padding.
            const push = w => Math.max(0, w / 2 + 1 - PAD);
            const between = (i, a, b, gap) => (a + b) / 2 + gap
                + (i === 0 ? push(a) : 0) + (i === last - 1 ? push(b) : 0);
            // Gap i holds its two years as they are, and with either of them as the active one.
            const room = widths.slice(1).map((w, i) => Math.max(
                between(i, widths[i], w, t.gap),
                between(i, actives[i], w, t.near),
                between(i, widths[i], actives[i + 1], t.near)
            ));
            const positions = fitPositions(stops, width, thisYear, room);
            if (positions) return { tier: t, positions };
        }
        return null;
    }

    function boxFor(i) {
        const w = labelWidth(i);
        const centre = Math.min(Math.max(xs[i], w / 2 + 1), width - w / 2 - 1);
        return { left: centre - w / 2, right: centre + w / 2, centre };
    }

    // Where the handle sits for a needle at x: centred, but never past the ends of the track.
    function handleBox(i, x) {
        const w = handleWidths[i] || 56;
        const centre = Math.min(Math.max(x, w / 2 - 3), width - w / 2 + 3);
        return { left: centre - w / 2, right: centre + w / 2, centre };
    }

    const clash = (a, b, gap = tier.gap) => a.left < b.right + gap && b.left < a.right + gap;

    // Labels that are always on: the two ends first, then whichever stop is farthest from the
    // labels already placed, until nothing more fits.
    function chooseLabels() {
        const boxes = stops.map((stop, i) => boxFor(i));
        const chosen = [];
        const tryAdd = i => {
            if (chosen.some(j => clash(boxes[i], boxes[j]))) return false;
            chosen.push(i);
            return true;
        };
        const last = stops.length - 1;
        tryAdd(last);
        if (stops[0].kind === 'undated') tryAdd(0);
        const firstYear = stops.findIndex(stop => stop.kind === 'year');
        if (firstYear !== -1) tryAdd(firstYear);
        // r13: the years first, then the next maps of a year ("-2"), and those only beside a
        // year that has its name, so a number never stands where its year has no room.
        const sonraki = i => stops[i].sira > 1;
        const yiliVar = i => chosen.some(j => stops[j].year === stops[i].year && !sonraki(j));
        for (const ikinci of [false, true]) for (;;) {
            let best = -1;
            let bestDistance = -1;
            for (let i = 0; i < stops.length; i++) {
                if (chosen.includes(i) || sonraki(i) !== ikinci || (ikinci && !yiliVar(i))) continue;
                if (chosen.some(j => clash(boxes[i], boxes[j]))) continue;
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
        labelBoxes = boxes;
    }

    function handleContent(stop) {
        const multi = secilebilir(stop);
        // r5: no count and no arrow; a year with images to choose from only says so to CSS.
        handleText.textContent = activeText(stops.indexOf(stop));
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
        const fit = fitLabels();
        allNamed = Boolean(fit);
        if (fit) {
            tier = fit.tier;
            xs = fit.positions;
        } else {
            tier = tiers[tiers.length - 1];
            // The break beside the undated pile is wide enough to print "?" next to the first year.
            let breakGap = BREAK;
            if (stops.length > 1 && stops[0].kind === 'undated') {
                breakGap = Math.max(BREAK, Math.ceil(labelWidth(0) / 2 + labelWidth(1) / 2 + LABEL_GAP + 2));
            }
            xs = stopPositions(stops, width, thisYear, breakGap);
        }
        root.style.setProperty('--etiket', `${tier.size}px`);
        root.style.setProperty('--etkin', `${tier.active}px`);
        root.style.setProperty('--ek', `${tier.ek ? Math.max(EK_MIN, tier.ek) : tier.size}px`);
        chooseLabels();
        measureHandles();

        const base = Math.round(height - BELOW) + 0.5;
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
            // The year stands just over its tick.
            const text = svg('text', {
                x: labelBoxes[i].centre,
                y: base - RISE,
                'text-anchor': 'middle',
                class: `cetvel__etiket${ekMi(stop, tier) ? ' cetvel__etiket--ek' : ''}`
            });
            text.textContent = tickText(i, tier);
            group.appendChild(text);
            drawing.appendChild(group);
            return { group, sheets, text };
        });
        paint();
        placeCursor(false);
    }

    function paint() {
        if (!nodes.length) return;
        handleContent(stops[index]);
        handle.classList.toggle('ilk', index === 0);
        handle.classList.toggle('son', index === stops.length - 1);
        // r12: the handle prints the active year in the row, in the place of its own small
        // label; the layout has left it room, so it covers no other year. When the years do not
        // all fit (a very narrow track), the scale names the ones that do: those under the
        // active one first, then the always-on ones, then the nearest to the handle.
        const shown = [];
        const active = handleBox(index, xs[index]);
        const fits = i => i !== index && !shown.includes(i)
            && (allNamed || (!clash(labelBoxes[i], active, 0)
                && !shown.some(j => clash(labelBoxes[i], labelBoxes[j]))));
        altta.forEach((ordinals, i) => {
            if (fits(i)) shown.push(i);
        });
        stops.forEach((stop, i) => {
            if (baseLabels.has(i) && fits(i)) shown.push(i);
        });
        for (let step = 1; step < stops.length; step++) {
            if (index + step < stops.length && fits(index + step)) shown.push(index + step);
            if (index - step >= 0 && fits(index - step)) shown.push(index - step);
        }
        nodes.forEach((node, i) => {
            const isActive = i === index;
            const under = !isActive && altta.get(i);
            node.group.classList.toggle('etkin', isActive);
            node.group.classList.toggle('altta', Boolean(under));
            node.text.classList.toggle('gizli', !shown.includes(i));
            node.sheets.forEach(sheet => {
                sheet.classList.toggle('secili', isActive && picks[i].length > 0);
                sheet.classList.toggle('altta', Boolean(under) && under.length > 0);
            });
        });
    }

    function placeCursor(animate) {
        if (!xs.length) return;
        const x = dragging && dragX !== null ? dragX : xs[index];
        // The needle follows the hand; the year stays in its place in the row.
        const box = handleBox(index, xs[index]);
        needle.classList.toggle('yerlesiyor', Boolean(animate));
        handle.classList.toggle('yerlesiyor', Boolean(animate));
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
        const onHandle = repeated || hitHandle(event.clientX, event.clientY, handleRect);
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
            while (drawing.firstChild) drawing.removeChild(drawing.firstChild);
        }
    };
}
