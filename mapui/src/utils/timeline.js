// Builds the timeline from the layer catalog instead of hard-coding years in the interface.
// Pure helpers keep the year grouping and selection rules easy to test.
export const TODAY_KEY = 'today';
export const TODAY_LABEL = 'Bugün';

export const PLAN_NOTE = 'Bu bir imar planıdır: önerilen düzenlemeyi gösterir, gerçekleşmiş kent dokusunu değil.';
export const OUT_OF_COVERAGE_MESSAGE = 'Bu yıl için bulunduğunuz bölgede görüntü bulunmuyor.';
export const GO_TO_COVERAGE_LABEL = 'Haritanın kapsadığı alana git';
export const UNKNOWN_COVERAGE_NOTE = 'Kapsamı bilinmiyor; bu görüntü bulunduğunuz alanı kapsıyor olabilir.';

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

export function categoryLabel(categoryId, categories = []) {
    const found = categories.find(category => category.id === categoryId);
    return found ? found.label : '';
}

// In swipe compare mode the chosen year becomes the historical (left) side against today's
// satellite image (null right side).
export function compareLayersForSelection(viewMode, layerId) {
    return viewMode === 'swipe' && layerId ? [layerId, null] : null;
}
