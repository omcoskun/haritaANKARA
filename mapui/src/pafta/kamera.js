// The camera rule: "choosing a year must never leave the visitor looking at an unchanged
// satellite image", without taking the camera away when the sheet is already in sight.
//
// Bounds are [west, south, east, north] in degrees. The thresholds were tuned on real sheets
// from 0.2 km to 34 km across; keep them.
import { coveredShare } from './grup';

export const KEEP_COVER = 0.35;
export const KEEP_SHOWN = 0.85;
export const KEEP_SHOWN_COVER = 0.18;
export const OFF_COVER = 0.01;
export const OFF_SHOWN = 0.25;
export const FIT_MAX_ZOOM = 17.5;
export const FIT_MS = 900;

export function boundsArea(b) {
    return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
}

export function intersect(a, b) {
    const w = Math.max(a[0], b[0]);
    const s = Math.max(a[1], b[1]);
    const e = Math.min(a[2], b[2]);
    const n = Math.min(a[3], b[3]);
    return e > w && n > s ? [w, s, e, n] : null;
}

export function unionBounds(list) {
    const boxes = list.filter(Boolean);
    if (!boxes.length) return null;
    return [
        Math.min(...boxes.map(b => b[0])),
        Math.min(...boxes.map(b => b[1])),
        Math.max(...boxes.map(b => b[2])),
        Math.max(...boxes.map(b => b[3]))
    ];
}

/*
 * coverage(boundsList, view) -> { cover, shown, box }
 * cover  share of the view that lies under at least one sheet (ground under a group counts once)
 * shown  share of the sheets that lies on the visible map
 * box    share of the view the box around all the sheets takes (equal to cover for one sheet;
 *        larger for sheets that lie apart)
 * No bounds at all counts as fully in view: there is nothing to look for.
 */
export function coverage(boundsList, view) {
    const boxes = (boundsList || []).filter(Boolean);
    if (!boxes.length || !view) return { cover: 1, shown: 1, box: 1 };
    const viewArea = boundsArea(view);
    const cuts = [];
    let total = 0;
    let inView = 0;
    boxes.forEach(b => {
        total += boundsArea(b);
        const part = intersect(view, b);
        if (!part) return;
        cuts.push(part);
        inView += boundsArea(part);
    });
    if (!cuts.length || viewArea <= 0) return { cover: 0, shown: 0, box: 0 };
    const cover = cuts.length === 1 ? boundsArea(cuts[0]) / viewArea : coveredShare(view, cuts);
    const boxCut = intersect(view, unionBounds(boxes));
    return {
        cover,
        shown: total > 0 ? Math.min(1, inView / total) : 0,
        box: boxCut ? boundsArea(boxCut) / viewArea : 0
    };
}

// [R2] For a group the second test asks about the box around it: sheets that lie apart and
// are all in sight are framed already, even when they cover little of the screen.
export function needsFit({ cover, shown, box = cover }) {
    if (cover >= KEEP_COVER) return false;
    if (shown >= KEEP_SHOWN && box >= KEEP_SHOWN_COVER) return false;
    return true;
}

// 'always' fit; 'auto' fit if the sheet would be missed or seen too small; 'rescue' (mid-drag)
// fit only if nothing of the sheet is on screen; 'never' keep the camera (a link with a camera).
export function cameraWanted(mode, cov) {
    if (mode === 'always') return true;
    if (mode === 'auto') return needsFit(cov);
    if (mode === 'rescue') return cov.shown === 0;
    return false;
}

// After a move by hand: the sheet has slipped off the screen.
export function isOffscreen({ cover, shown }) {
    return cover < OFF_COVER && shown < OFF_SHOWN;
}

// fitBounds padding: the base margin, plus whatever lies under a card or the drawer, but never
// more than there is map.
export function fitPadding({ width, height }, insets = {}) {
    const inset = { top: 0, right: 0, bottom: 0, left: 0, ...insets };
    const small = width < 640 || height < 420;
    const base = small
        ? { top: 68, right: 16, bottom: 48, left: 16 }
        : { top: 72, right: 72, bottom: 64, left: 72 };
    const pad = {
        top: base.top + inset.top,
        right: base.right + inset.right,
        bottom: base.bottom + inset.bottom,
        left: base.left + inset.left
    };
    if (width - pad.left - pad.right < 120) {
        pad.left = inset.left + 8;
        pad.right = inset.right + 8;
    }
    if (height - pad.top - pad.bottom < 120) {
        pad.top = inset.top + 8;
        pad.bottom = inset.bottom + 8;
    }
    return pad;
}

export const startZoom = (stageWidth, zoom) => (stageWidth < 640 ? zoom - 1 : zoom);

// Which part of the stage an open card or drawer hides. A box wider than 60 % of the stage
// sits across the bottom; a narrower one hides the side it is docked to.
export function insetsFor(stage, box) {
    const insets = { top: 0, right: 0, bottom: 0, left: 0 };
    if (!stage || !box) return insets;
    if (box.width > stage.width * 0.6) insets.bottom = Math.max(0, stage.bottom - box.top);
    else if (box.left - stage.left < stage.right - box.right) insets.left = Math.max(0, box.right - stage.left);
    else insets.right = Math.max(0, stage.right - box.left);
    return insets;
}

// The sheet to show first for a stop with several: the one that covers most of the view (the
// larger one when several tie), or the nearest when none touches it.
export function bestSheet(layers, view, center) {
    let best = layers[0] || null;
    let bestScore = -Infinity;
    layers.forEach(layer => {
        const b = layer.bounds;
        const { cover } = coverage([b], view);
        let score = cover * 10 + Math.min(b ? boundsArea(b) : 0, 1);
        if (b && cover === 0) {
            score = -Math.hypot((b[0] + b[2]) / 2 - center[0], (b[1] + b[3]) / 2 - center[1]);
        }
        if (score > bestScore) {
            bestScore = score;
            best = layer;
        }
    });
    return best;
}
