// Where the stops of the time ruler stand on its track: arithmetic only, no drawing.
// cetvelCizimi.js draws by these and hands them on under their old names; cetvelYilSatiri.js
// sets the row of years (r18) with them.

export const PAD = 16; // the first and last stop keep this distance from the ends of the track
export const BREAK = 24; // least gap that sets the undated pile apart from the scale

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

// Stop positions for a track that fitPositions has no room on (r15): every gap still gets what
// its two names need (`room`) as far as the track goes. The widest gaps give way first, all of
// them down to one width, so the names that are short of room are as few as can be.
export function tightPositions(room, width) {
    const usable = Math.max(1, width - PAD * 2);
    const sorted = room.slice().sort((a, b) => a - b);
    let left = usable;
    let cap = Infinity;
    for (let k = 0; k < sorted.length; k++) {
        const rest = sorted.length - k;
        if (sorted[k] * rest >= left) {
            cap = left / rest;
            break;
        }
        left -= sorted[k];
    }
    const positions = [PAD];
    room.forEach((least, i) => positions.push(positions[i] + Math.min(least, cap)));
    return positions;
}
