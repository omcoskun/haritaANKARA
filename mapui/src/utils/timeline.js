// Builds the timeline from the layer catalog instead of hard-coding years in the interface.
// Pure helpers keep the year grouping, selection, scrolling and presentation rules easy to test.
import { formatYearLabel } from '../data/layers';

export const TODAY_KEY = 'today';
export const TODAY_LABEL = 'Bugün';
export const TODAY_DESCRIPTION = 'Uydu görüntüsü';
export const ALL_CATEGORIES_LABEL = 'Tümü';
export const FILTER_TITLE = 'Görüntü türü';
export const PREVIOUS_YEAR_LABEL = 'Önceki yıl';
export const NEXT_YEAR_LABEL = 'Sonraki yıl';
export const CLOSE_TIMELINE_LABEL = 'Zaman çizelgesini kapat';
export const COMPARE_LABEL = 'Karşılaştır';
export const END_COMPARE_LABEL = 'Bitir';
export const CLOSE_COMPARE_LABEL = 'Karşılaştırmayı kapat';
export const TIMELINE_LABEL = 'Zaman çizelgesi';
export const YEARS_LABEL = 'Yıllar';

export const PLAN_NOTICE_LABEL = 'İmar planı · Önerilen düzenleme';
export const PLAN_NOTE = 'Bu bir imar planıdır: önerilen düzenlemeyi gösterir, gerçekleşmiş kent dokusunu değil.';
export const OUT_OF_COVERAGE_MESSAGE = 'Bu yıl için bulunduğunuz bölgede görüntü bulunmuyor.';
export const GO_TO_COVERAGE_LABEL = 'Haritanın kapsadığı alana git';
export const UNKNOWN_COVERAGE_NOTE = 'Bu konumdaki kapsam bilinmiyor.';
export const LOADING_MESSAGE = 'Görüntü yükleniyor…';
export const FAILED_MESSAGE = 'Görüntü yüklenemedi.';
export const RETRY_LABEL = 'Tekrar dene';

// Playback decision (spec 8.12): no automatic year playback in this redesign.
export const TIMELINE_PLAYBACK_ENABLED = false;

// Geometry and gesture constants (spec 8.8-8.11, 8.15, 7.8-7.9).
export const TIMELINE_CONTENT_HEIGHT = 112;
export const TIMELINE_SHORT_HEIGHT = 56;
export const TIMELINE_SHORT_USABLE_THRESHOLD = 340;
export const SCROLL_EDGE_EPSILON = 2;
export const TIMELINE_RAIL_GAP = 4;
export const TIMELINE_DRAG_THRESHOLD = 6;
export const TIMELINE_VELOCITY_WINDOW_MS = 80;
export const TIMELINE_SNAP_PROJECTION_MS = 160;

const CATEGORY_SINGULAR = Object.freeze({
    map: 'Harita',
    plan: 'Plan',
    aerialPhoto: 'Hava fotoğrafı'
});

// Groups layers by year, ascending. Layers without a year are ignored. Several layers can share
// a year (for example the 1934 map and the 1934 Kızılay aerial photo); they keep catalog order.
export function buildTimeline(layers = []) {
    const byYear = new Map();
    layers.forEach(layer => {
        if (!layer || typeof layer.year !== 'number' || !Number.isFinite(layer.year)) return;
        if (!byYear.has(layer.year)) byYear.set(layer.year, []);
        byYear.get(layer.year).push(layer);
    });
    return Array.from(byYear.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([year, yearLayers]) => ({
            year,
            yearApproximate: yearLayers.some(layer => Boolean(layer.yearApproximate)),
            layers: yearLayers
        }));
}

// Layers available for one year in the selected category (null = all categories).
export function candidatesFor(group, category = null) {
    if (!group || !Array.isArray(group.layers)) return [];
    if (!category) return group.layers.slice();
    return group.layers.filter(layer => layer.category === category);
}

// Filters the years to those with at least one layer in the category; "Bugün" is kept by the UI.
export function timelineForCategory(timeline, category = null) {
    if (!category) return timeline;
    return timeline
        .map(group => ({
            year: group.year,
            yearApproximate: Boolean(group.yearApproximate),
            layers: candidatesFor(group, category)
        }))
        .filter(group => group.layers.length > 0);
}

// The layer to switch on for a year: keep the layer already chosen for that year when it is
// still available, otherwise prefer the active category (candidates are already filtered).
export function pickLayerForYear(group, category = null, { keepLayerId = null } = {}) {
    const candidates = candidatesFor(group, category);
    if (candidates.length === 0) return null;
    if (keepLayerId) {
        const kept = candidates.find(layer => layer.id === keepLayerId);
        if (kept) return kept;
    }
    return candidates[0];
}

// The candidate shown in the context row and chooser for a year. Prefer the layer already
// selected for the year, then an independently open candidate (topmost first), then the first
// candidate in the active filter. When the filter excludes the whole year, keep describing the
// current map layer instead of jumping to a different year.
export function chosenLayerForGroup(group, {
    category = null,
    selectedLayerId = null,
    openLayers = []
} = {}) {
    if (!group || !Array.isArray(group.layers)) return null;
    const candidates = candidatesFor(group, category);
    const pool = candidates.length > 0 ? candidates : group.layers;
    if (selectedLayerId) {
        const selected = pool.find(layer => layer.id === selectedLayerId);
        if (selected) return selected;
        if (candidates.length === 0) {
            const current = group.layers.find(layer => layer.id === selectedLayerId);
            if (current) return current;
        }
    }
    if (Array.isArray(openLayers)) {
        for (let index = openLayers.length - 1; index >= 0; index -= 1) {
            const open = pool.find(layer => layer.id === openLayers[index]);
            if (open) return open;
        }
    }
    if (candidates.length === 0) return null;
    return pool[0] || null;
}

export function planNoteForLayer(layer) {
    return layer && layer.category === 'plan' ? PLAN_NOTE : null;
}

export function timelineYearKeys(timeline, category = null) {
    return timelineForCategory(timeline, category).map(group => group.year);
}

// Neighbouring year key within the filtered timeline, used by the previous/next buttons.
export function adjacentYearKey(timeline, category, currentKey, step) {
    const keys = timelineYearKeys(timeline, category);
    if (keys.length === 0) return null;
    if (step > 0) {
        if (currentKey === null || currentKey === undefined) return keys[0];
        const next = keys.find(key => key > currentKey);
        return next === undefined ? null : next;
    }
    if (currentKey === null || currentKey === undefined) return keys[keys.length - 1];
    const previous = [...keys].reverse().find(key => key < currentKey);
    return previous === undefined ? null : previous;
}

export function activeTimelineKey(selectedYear) {
    return selectedYear === null || selectedYear === undefined ? TODAY_KEY : selectedYear;
}

// Previous/next behaviour from spec 8.11: "Bugün" follows the last historical year and
// previous from "Bugün" selects the latest historical year. Returns null when disabled.
export function timelineNavKey(timeline, category, currentKey, step) {
    const keys = timelineYearKeys(timeline, category);
    const isToday = currentKey === null || currentKey === undefined || currentKey === TODAY_KEY;
    if (step > 0) {
        if (isToday) return null;
        const next = adjacentYearKey(timeline, category, currentKey, 1);
        if (next !== null) return next;
        return keys.length > 0 ? TODAY_KEY : null;
    }
    if (step < 0) {
        if (isToday) return keys.length > 0 ? keys[keys.length - 1] : null;
        return adjacentYearKey(timeline, category, currentKey, -1);
    }
    return null;
}

export function orderedYearKeys(filteredTimeline = []) {
    return [...filteredTimeline.map(group => group.year), TODAY_KEY];
}

export function categoryLabel(categoryId, categories = []) {
    const found = categories.find(category => category.id === categoryId);
    return found ? found.label : '';
}

export function categoryShortLabel(categoryId) {
    return CATEGORY_SINGULAR[categoryId] || '';
}

export function categoryMenuItems(categories = [], activeCategory = null) {
    return [
        { id: null, label: ALL_CATEGORIES_LABEL, selected: !activeCategory },
        ...categories.map(category => ({
            id: category.id,
            label: category.label,
            selected: activeCategory === category.id
        }))
    ];
}

function stripYearTokens(value) {
    return String(value || '')
        .trim()
        .replace(/^~?\s*\d{4}(?:'lar)?(?:\s*[·•\-—–:]\s*|\s+)/u, '')
        .replace(/(?:\s*[·•\-—–:]\s*|\s+)~?\s*\d{4}(?:'lar)?$/u, '')
        .trim();
}

// Human name for a candidate without repeating the year shown beside it in the context row.
export function candidateDisplayName(layer) {
    if (!layer) return '';
    const raw = String(layer.shortName || layer.displayName || '').trim();
    let label = stripYearTokens(raw);
    const parenthetical = /^\((.+)\)$/u.exec(label);
    if (parenthetical) label = parenthetical[1].trim();
    if (!label || /^~?\s*\d{4}(?:'lar)?$/u.test(label)) {
        label = categoryShortLabel(layer.category);
    }
    if (!label) label = raw;
    if (!label) return '';
    return label.charAt(0).toLocaleUpperCase('tr-TR') + label.slice(1);
}

// Option label inside the year chooser: "Kızılay · Hava fotoğrafı", "Harita".
export function candidateOptionLabel(layer) {
    const base = candidateDisplayName(layer);
    const category = categoryShortLabel(layer && layer.category);
    if (!base) return category;
    if (!category) return base;
    const baseLower = base.toLocaleLowerCase('tr-TR');
    const categoryLower = category.toLocaleLowerCase('tr-TR');
    const firstWord = categoryLower.split(' ')[0];
    if (baseLower === categoryLower || baseLower.includes(firstWord)) return base;
    return `${base} · ${category}`;
}

// Up to three category dots for a year chip. The active chip shows the selected candidate's
// category (with a dark outline in CSS).
export function categoryDots(group, {
    category = null,
    selectedLayerId = null,
    isActive = false
} = {}) {
    if (!group || !Array.isArray(group.layers)) return [];
    const candidates = candidatesFor(group, category);
    if (candidates.length === 0) return [];
    if (isActive) {
        const selected = candidates.find(layer => layer.id === selectedLayerId) || candidates[0];
        return selected && selected.category ? [selected.category] : [];
    }
    const dots = [];
    candidates.forEach(layer => {
        if (!layer || !layer.category || dots.includes(layer.category)) return;
        if (dots.length < 3) dots.push(layer.category);
    });
    return dots;
}

// Screen-reader labels from spec 8.5:
// "1924, 2 görüntü", "Yaklaşık 1928, 5 görüntü", "1934, 2 görüntü, seçili",
// "1940, harita", "Bugün, uydu görüntüsü".
export function yearAriaLabel({
    year,
    yearApproximate = false,
    count = 0,
    categoryId = null,
    selected = false
} = {}) {
    const prefix = yearApproximate ? `Yaklaşık ${year}` : String(year);
    let text;
    if (count > 1) {
        text = `${prefix}, ${count} görüntü`;
    } else if (count === 1) {
        const category = categoryShortLabel(categoryId).toLocaleLowerCase('tr-TR');
        text = category ? `${prefix}, ${category}` : prefix;
    } else {
        text = `${prefix}, görüntü yok`;
    }
    return selected ? `${text}, seçili` : text;
}

export function todayAriaLabel(selected = false) {
    const base = `${TODAY_LABEL}, ${TODAY_DESCRIPTION.toLocaleLowerCase('tr-TR')}`;
    return selected ? `${base}, seçili` : base;
}

export function yearVisualLabel(group) {
    if (!group) return '';
    return formatYearLabel(group.year, Boolean(group.yearApproximate));
}

// In swipe compare mode the chosen year becomes the historical (left) side against today's
// satellite image (null right side).
export function compareLayersForSelection(viewMode, layerId) {
    return viewMode === 'swipe' && layerId ? [layerId, null] : null;
}

// Edge fade flags (spec 8.9): the fade is hidden when that rail edge is reached.
export function scrollEdgeFlags({ scrollLeft = 0, scrollWidth = 0, clientWidth = 0 } = {}) {
    const left = Number.isFinite(Number(scrollLeft)) ? Number(scrollLeft) : 0;
    const width = Number.isFinite(Number(scrollWidth)) ? Number(scrollWidth) : 0;
    const view = Number.isFinite(Number(clientWidth)) ? Number(clientWidth) : 0;
    return {
        canScrollLeft: left > SCROLL_EDGE_EPSILON,
        canScrollRight: width - view - left > SCROLL_EDGE_EPSILON
    };
}

export const TIMELINE_EDGE_RAMP = TIMELINE_RAIL_GAP;
export const TIMELINE_EDGE_FADE = 18;

// Edge fade geometry (spec 8.9): an 18 px fade at each scrollable edge. A chip of which only
// a small clipped fragment is visible (less than half) stays fully hidden; a fully or mostly
// visible neighbouring chip is kept readable under the edge fade instead of being masked out.
export function edgeFadeGeometry({
    railLeft = 0,
    railRight = 0,
    chips = [],
    fade = TIMELINE_EDGE_FADE,
    ramp = TIMELINE_EDGE_RAMP,
    canScrollLeft,
    canScrollRight
} = {}) {
    const left = Number(railLeft) || 0;
    const right = Number(railRight) || 0;
    const fadeSize = Math.max(0, Number(fade) || 0);
    const rampSize = Math.max(0, Number(ramp) || 0);
    let leftHide = 0;
    let rightHide = 0;
    let leftClipped = false;
    let rightClipped = false;
    if (Array.isArray(chips) && right > left) {
        chips.forEach(chip => {
            if (!chip) return;
            const chipLeft = Number(chip.left);
            const chipRight = Number(chip.right);
            if (!Number.isFinite(chipLeft) || !Number.isFinite(chipRight)) return;
            const width = chipRight - chipLeft;
            if (!(width > 0)) return;
            if (chipLeft < left - 0.5 && chipRight > left + 0.5) {
                leftClipped = true;
                const visible = chipRight - left;
                if (visible < width * 0.5) leftHide = Math.max(leftHide, visible);
            }
            if (chipRight > right + 0.5 && chipLeft < right - 0.5) {
                rightClipped = true;
                const visible = right - chipLeft;
                if (visible < width * 0.5) rightHide = Math.max(rightHide, visible);
            }
        });
    }
    const scrollingLeft = canScrollLeft === undefined ? leftClipped : Boolean(canScrollLeft);
    const scrollingRight = canScrollRight === undefined ? rightClipped : Boolean(canScrollRight);
    const rampFor = (hide, scrolling) => {
        if (!scrolling && hide <= 0) return 0;
        if (hide > 0) return Math.max(rampSize, fadeSize - hide);
        return fadeSize;
    };
    return {
        leftHide,
        leftRamp: rampFor(leftHide, scrollingLeft),
        rightHide,
        rightRamp: rampFor(rightHide, scrollingRight)
    };
}

// Spacer widths (spec 8.10): half the visible rail minus half the corresponding edge chip.
// The flex gap sits between a spacer and its chip, so it is removed from the spacer span to
// let the first and last chips center at the exact scroll boundaries (and hide the fades).
export function spacerWidths({
    railWidth = 0,
    firstChipWidth = 0,
    lastChipWidth = 0,
    gap = TIMELINE_RAIL_GAP
} = {}) {
    const rail = Math.max(0, Number(railWidth) || 0);
    const spacing = Math.max(0, Number(gap) || 0);
    return {
        start: Math.max(0, (rail - Math.max(0, Number(firstChipWidth) || 0)) / 2 - spacing),
        end: Math.max(0, (rail - Math.max(0, Number(lastChipWidth) || 0)) / 2 - spacing)
    };
}

// Exact centering formula from spec 8.10, clamped to the scrollable range.
export function centerScrollTarget({
    railScrollLeft = 0,
    railClientWidth = 0,
    railLeft = 0,
    chipLeft = 0,
    chipWidth = 0,
    scrollWidth = 0
} = {}) {
    const scrollLeft = Number(railScrollLeft) || 0;
    const clientWidth = Number(railClientWidth) || 0;
    const chipW = Number(chipWidth) || 0;
    const target = scrollLeft + (Number(chipLeft) || 0) - (Number(railLeft) || 0)
        - (clientWidth - chipW) / 2;
    const max = Math.max(0, (Number(scrollWidth) || 0) - clientWidth);
    return Math.max(0, Math.min(target, max));
}

// Short landscape detection (spec 8.15). Layout publishes the total panel height including the
// bottom safe area; the content height is 56 px short or 112 px normal.
export function isShortTimelineHeight(height, safeBottom = 0) {
    const numeric = Number(height);
    if (!Number.isFinite(numeric)) return false;
    const safe = Math.max(0, Number(safeBottom) || 0);
    return numeric - safe < (TIMELINE_CONTENT_HEIGHT + TIMELINE_SHORT_HEIGHT) / 2;
}

// Velocity from recent pointer samples in px/ms. Samples older than the 80 ms window are
// discarded; a stationary release (no recent sample) gives zero velocity.
export function pointerVelocity(samples = [], now = 0, windowMs = TIMELINE_VELOCITY_WINDOW_MS) {
    if (!Array.isArray(samples) || samples.length < 2) return 0;
    const list = samples.filter(sample => sample
        && Number.isFinite(Number(sample.x))
        && Number.isFinite(Number(sample.time)));
    if (list.length < 2) return 0;
    const releaseTime = Number.isFinite(Number(now)) ? Number(now) : list[list.length - 1].time;
    const latest = list[list.length - 1];
    if (releaseTime - latest.time > windowMs) return 0;
    const cutoff = releaseTime - windowMs;
    const recent = list.filter(sample => sample.time >= cutoff);
    if (recent.length < 2) return 0;
    const oldest = recent[0];
    const newest = recent[recent.length - 1];
    const dt = Math.max(1, newest.time - oldest.time);
    return (newest.x - oldest.x) / dt;
}

// Where a mouse-drag release should settle: project the scroll velocity over 160 ms, then
// choose the year chip whose centered scroll position is closest. Ties keep the earlier chip.
export function timelineSnapTarget({
    scrollLeft = 0,
    clientWidth = 0,
    maxScroll = 0,
    chipCenters = [],
    velocity = 0,
    projectionMs = TIMELINE_SNAP_PROJECTION_MS
} = {}) {
    const max = Math.max(0, Number(maxScroll) || 0);
    const current = Math.min(max, Math.max(0, Number(scrollLeft) || 0));
    const projected = Math.min(
        max,
        Math.max(0, current + (Number(velocity) || 0) * (Number(projectionMs) || 0))
    );
    if (!Array.isArray(chipCenters) || chipCenters.length === 0) return current;
    const view = Number(clientWidth) || 0;
    const targets = chipCenters
        .filter(center => Number.isFinite(Number(center)))
        .map(center => Math.min(max, Math.max(0, Number(center) - view / 2)));
    if (targets.length === 0) return current;
    let best = targets[0];
    targets.forEach(target => {
        if (Math.abs(target - projected) < Math.abs(best - projected)) best = target;
    });
    return best;
}
