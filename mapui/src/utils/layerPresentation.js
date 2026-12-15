// Pure presentation helpers for the layer catalog and active-layer UI (spec 6.5–6.7, 7.5).
// Keeps titles, chronological sorting, reordering and half-sheet fit calculations testable.
import { formatLayerYear } from '../data/layers';

export const CATEGORY_PRESENTATION = Object.freeze({
    map: Object.freeze({ label: 'Haritalar', singular: 'Harita', icon: 'layers' }),
    plan: Object.freeze({ label: 'Planlar', singular: 'Plan', icon: 'flatView' }),
    aerialPhoto: Object.freeze({
        label: 'Hava fotoğrafları',
        singular: 'Hava fotoğrafı',
        icon: 'opacity'
    })
});

export const QUICK_CHOICE_IDS = Object.freeze([
    'clbshfshp005214o7ad5sw4pi', // 1934 · Kızılay — Hava fotoğrafı
    'ibrahimsaricicek-1940', // 1940 · Harita
    'ibrahimsaricicek-jansen2k' // 1937 · Jansen 1/2k — Plan
]);

export const QUICK_CHOICE_COPY = Object.freeze({
    heading: 'Hızlı seçim',
    showAll: 'Tümünü göster'
});

export const HALF_SHEET = Object.freeze({
    headerHeight: 64,
    compareActionsHeight: 52,
    categoryHeight: 52,
    categoryShortHeight: 44,
    quickRowHeight: 48,
    quickHeadingHeight: 28,
    showAllHeight: 44,
    maxQuickChoices: 3,
    headingMinHalfHeight: 300
});

export function getCategoryLabel(categoryId) {
    const category = CATEGORY_PRESENTATION[categoryId];
    return category ? category.label : '';
}

export function getCategorySingular(categoryId) {
    const category = CATEGORY_PRESENTATION[categoryId];
    return category ? category.singular : 'Görüntü';
}

export function getCategoryIcon(categoryId) {
    const category = CATEGORY_PRESENTATION[categoryId];
    return category ? category.icon : 'layers';
}

function cleanRemainder(text) {
    return String(text || '')
        .replace(/^[\s:–—-]+/, '')
        .replace(/\s+—\s+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// Readable presentation title from verified catalog metadata (spec 6.6):
//   1940 in Haritalar            -> 1940 · Harita
//   1950 in Planlar              -> 1950 · Plan
//   2018 in Hava fotoğrafları    -> 2018 · Hava fotoğrafı
//   1934 Kızılay                 -> 1934 · Kızılay
//   ~1928 Jansen — genel plan    -> ~1928 · Jansen genel plan
// Unknown years use the original short name with "Tarihi bilinmiyor" metadata.
export function getLayerPresentation(layer) {
    if (!layer) return null;
    const categorySingular = getCategorySingular(layer.category);
    const categoryLabel = getCategoryLabel(layer.category);
    const name = String(layer.displayName || '').trim();
    const shortName = String(layer.shortName || name).trim();
    const yearLabel = formatLayerYear(layer);
    const hasYear = layer.year !== null
        && layer.year !== undefined
        && Number.isFinite(Number(layer.year))
        && Boolean(yearLabel);

    if (!hasYear) {
        const unknownTitle = shortName || name;
        return {
            title: unknownTitle,
            rowTitle: unknownTitle,
            yearBadge: '—',
            categorySingular,
            categoryLabel,
            metadata: 'Tarihi bilinmiyor',
            unknownYear: true
        };
    }

    const yearDigits = String(layer.year);
    let remainder = null;
    if (name.startsWith(yearLabel)) {
        remainder = name.slice(yearLabel.length);
    } else if (name.startsWith(yearDigits)) {
        remainder = name.slice(yearDigits.length);
    } else {
        const withoutTilde = name.replace(/^~\s*/, '');
        if (withoutTilde !== name && withoutTilde.startsWith(yearDigits)) {
            remainder = withoutTilde.slice(yearDigits.length);
        }
    }

    let title;
    let rowTitle;
    if (remainder === null) {
        title = name || `${yearLabel} · ${categorySingular}`;
        rowTitle = title;
    } else {
        const cleaned = cleanRemainder(remainder);
        if (!cleaned) {
            title = `${yearLabel} · ${categorySingular}`;
            rowTitle = categorySingular;
        } else if (/^'lar$/i.test(cleaned)) {
            // "1960'lar" keeps its own wording instead of "~1960 · 'lar".
            title = name;
            rowTitle = name;
        } else if (/^\(hava fotoğrafı\)$/i.test(cleaned)) {
            title = `${yearLabel} · Hava fotoğrafı`;
            rowTitle = 'Hava fotoğrafı';
        } else {
            let display = cleaned;
            const parenthetical = /^\((.+)\)$/.exec(cleaned);
            if (parenthetical) {
                const inner = parenthetical[1].trim();
                display = inner.charAt(0).toLocaleUpperCase('tr-TR') + inner.slice(1);
            }
            title = `${yearLabel} · ${display}`;
            rowTitle = display;
        }
    }

    return {
        title,
        rowTitle,
        yearBadge: yearLabel,
        categorySingular,
        categoryLabel,
        metadata: null,
        unknownYear: false
    };
}

export function getLayerTitle(layer) {
    const presentation = getLayerPresentation(layer);
    return presentation ? presentation.title : '';
}

// Copies and sorts by year, undated layers last, retaining catalog order within a year.
export function sortLayersChronologically(layers) {
    if (!Array.isArray(layers)) return [];
    return layers
        .map((layer, index) => ({ layer, index }))
        .sort((a, b) => {
            const ay = a.layer && Number.isFinite(a.layer.year) ? a.layer.year : null;
            const by = b.layer && Number.isFinite(b.layer.year) ? b.layer.year : null;
            if (ay === null && by === null) return a.index - b.index;
            if (ay === null) return 1;
            if (by === null) return -1;
            if (ay !== by) return ay - by;
            return a.index - b.index;
        })
        .map(item => item.layer);
}

export function sortedLayersForCategory(layers, categoryId) {
    if (!Array.isArray(layers)) return [];
    return sortLayersChronologically(layers.filter(layer => layer.category === categoryId));
}

// openLayers is stored bottom-to-top. "up" moves one position toward the top (the end of the
// array); "down" moves toward the bottom. Returns the same array when the move is not possible.
export function moveLayerInOrder(openLayers, layerId, direction) {
    if (!Array.isArray(openLayers)) return openLayers;
    const index = openLayers.indexOf(layerId);
    if (index === -1) return openLayers;
    const delta = direction === 'down' || direction === -1 ? -1 : 1;
    const target = index + delta;
    if (target < 0 || target >= openLayers.length) return openLayers;
    const next = openLayers.slice();
    next.splice(index, 1);
    next.splice(target, 0, layerId);
    return next;
}

const TURKISH_ORDINALS = [
    '',
    'birinci',
    'ikinci',
    'üçüncü',
    'dördüncü',
    'beşinci',
    'altıncı',
    'yedinci',
    'sekizinci',
    'dokuzuncu',
    'onuncu'
];

export function turkishOrdinal(position) {
    const numeric = Math.round(Number(position));
    if (!Number.isFinite(numeric) || numeric < 1) return '';
    return TURKISH_ORDINALS[numeric] || `${numeric}.`;
}

export function reorderAnnouncement(layer, openLayers) {
    if (!layer || !Array.isArray(openLayers)) return '';
    const index = openLayers.indexOf(layer.id);
    if (index === -1) return '';
    const name = layer.displayName || layer.shortName || layer.id;
    if (index === openLayers.length - 1) return `${name} en üste taşındı.`;
    const positionFromTop = openLayers.length - index;
    return `${name} ${turkishOrdinal(positionFromTop)} sıraya taşındı.`;
}

// Fits the half-sheet content to its actual body height (spec 7.5): all three category rows,
// up to three 48 px quick choices (or active summaries), and a Tümünü göster fallback only
// when no complete quick row fits.
export function halfSheetLayout({
    halfHeight = 0,
    safeBottom = 0,
    hasOpenLayers = false,
    openLayerCount = 0,
    compareActive = false
} = {}) {
    const height = Math.max(0, Number(halfHeight) || 0);
    const safe = Math.max(0, Number(safeBottom) || 0);
    const compareReserve = compareActive ? HALF_SHEET.compareActionsHeight : 0;
    const bodyHeight = Math.max(0, height - safe - HALF_SHEET.headerHeight - compareReserve);
    let categoryRowHeight = bodyHeight >= HALF_SHEET.categoryHeight * 3
        ? HALF_SHEET.categoryHeight
        : HALF_SHEET.categoryShortHeight;
    if (compareActive && categoryRowHeight === HALF_SHEET.categoryHeight) {
        // The comparison action row takes 52 px out of the half sheet: drop category rows to
        // 44 px when the tall rows would otherwise leave no room for a quick row.
        const tallRemaining = bodyHeight - HALF_SHEET.categoryHeight * 3;
        const shortRemaining = bodyHeight - HALF_SHEET.categoryShortHeight * 3;
        if (tallRemaining < HALF_SHEET.quickRowHeight
            && shortRemaining >= HALF_SHEET.quickRowHeight) {
            categoryRowHeight = HALF_SHEET.categoryShortHeight;
        }
    }
    const remaining = Math.max(0, bodyHeight - categoryRowHeight * 3);
    const base = {
        bodyHeight,
        categoryRowHeight,
        quickChoiceCount: 0,
        activeSummaryCount: 0,
        showQuickHeading: false,
        showShowAll: false
    };
    if (hasOpenLayers) {
        const activeSummaryCount = Math.min(
            Math.max(0, Math.round(Number(openLayerCount) || 0)),
            Math.floor(remaining / HALF_SHEET.quickRowHeight)
        );
        return {
            ...base,
            activeSummaryCount,
            showShowAll: activeSummaryCount === 0 && remaining >= HALF_SHEET.showAllHeight
        };
    }
    const canShowHeading = height > HALF_SHEET.headingMinHalfHeight
        && remaining >= HALF_SHEET.quickHeadingHeight + HALF_SHEET.quickRowHeight;
    const rowsSpace = remaining - (canShowHeading ? HALF_SHEET.quickHeadingHeight : 0);
    const quickChoiceCount = Math.min(
        HALF_SHEET.maxQuickChoices,
        Math.max(0, Math.floor(rowsSpace / HALF_SHEET.quickRowHeight))
    );
    const showQuickHeading = canShowHeading && quickChoiceCount > 0;
    return {
        ...base,
        quickChoiceCount,
        showQuickHeading,
        showShowAll: quickChoiceCount === 0 && remaining >= HALF_SHEET.showAllHeight
    };
}
