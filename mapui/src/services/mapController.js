// MapLibre operations that take the map instance directly. React components call these helpers
// instead of touching MapLibre APIs themselves, so other features can reuse them.

export function removeLayer(map, layerId) {
    if (!map) return;
    if (map.getLayer(layerId)) map.removeLayer(layerId);
    if (map.getSource(layerId)) map.removeSource(layerId);
}

export function ensureLayer(map, layer, { source, opacity = 1, recreate = false } = {}) {
    if (!map) throw new Error('Harita hazır değil.');
    if (!source || !source.spec) throw new Error('Katman kaynağı tanımlı değil.');
    const sourceId = source.sourceId || layer.id;

    if (!recreate && map.getLayer(layer.id) && map.getSource(sourceId)) {
        setLayerVisible(map, layer.id, true);
        setLayerOpacity(map, layer.id, opacity);
        return;
    }

    if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    if (map.getSource(sourceId)) map.removeSource(sourceId);

    map.addSource(sourceId, source.spec);
    map.addLayer({
        id: layer.id,
        type: 'raster',
        source: sourceId,
        minzoom: layer.minzoom,
        maxzoom: layer.maxzoom,
        layout: {
            visibility: 'visible'
        },
        paint: {
            'raster-opacity': opacity
        }
    });
}

export function setLayerVisible(map, layerId, visible) {
    if (!map || !map.getLayer(layerId)) return false;
    map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
    return true;
}

export function setLayerOpacity(map, layerId, opacity) {
    if (!map || !map.getLayer(layerId)) return false;
    const value = Number(opacity);
    if (!Number.isFinite(value)) return false;
    map.setPaintProperty(layerId, 'raster-opacity', Math.min(1, Math.max(0, value)));
    return true;
}

export function moveLayerToTop(map, layerId) {
    if (!map || !map.getLayer(layerId)) return false;
    map.moveLayer(layerId);
    return true;
}

export function zoomToLayerBounds(map, bounds, {
    minZoom = 0,
    padding = null,
    bearing,
    stayIfInView = false,
    speed = 1.4
} = {}) {
    if (!map || !Array.isArray(bounds) || bounds.length !== 4) return false;
    if (!bounds.every(value => typeof value === 'number' && Number.isFinite(value))) return false;

    const resolvedBearing = bearing === undefined ? map.getBearing() : bearing;
    const [west, south, east, north] = bounds;
    const center = map.getCenter();

    if (stayIfInView
        && center.lng >= west && center.lng <= east
        && center.lat >= south && center.lat <= north) {
        if (map.getZoom() < minZoom) {
            map.easeTo({ zoom: minZoom + 0.1 });
        }
        return true;
    }

    const camera =
        (padding ? map.cameraForBounds(bounds, { bearing: resolvedBearing, padding }) : null)
        || map.cameraForBounds(bounds, { bearing: resolvedBearing });
    if (!camera) return false;

    map.flyTo({
        center: camera.center,
        zoom: Math.max(camera.zoom, minZoom + 0.1),
        bearing: resolvedBearing,
        pitch: map.getPitch(),
        speed
    });
    return true;
}

export function flyToView(map, view = {}) {
    if (!map || !view || typeof view !== 'object') return false;
    const options = {};
    if (Array.isArray(view.center) && view.center.length === 2) options.center = view.center;
    ['zoom', 'bearing', 'pitch'].forEach(key => {
        if (view[key] !== undefined && view[key] !== null && Number.isFinite(Number(view[key]))) {
            options[key] = Number(view[key]);
        }
    });
    if (Object.keys(options).length === 0) return false;
    map.flyTo(options);
    return true;
}

export function getView(map) {
    if (!map) return null;
    const center = map.getCenter();
    return {
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch()
    };
}

export function resetNorthPitch(map) {
    if (!map) return false;
    map.easeTo({ bearing: 0, pitch: 0 });
    return true;
}

// Screen-space insets that stay out of the way of a panel or a bottom sheet. MapLibre then
// centres flyTo/zoom-to-layer results in the visible part of the map. MapLibre's setPadding()
// calls jumpTo() internally, so unchanged padding is never re-applied: that would interrupt
// an in-flight camera animation (for example the Kızılay welcome flight).
export function setMapPadding(map, padding = {}) {
    if (!map || typeof map.setPadding !== 'function') return false;
    const next = {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        ...padding
    };
    if (typeof map.getPadding === 'function') {
        try {
            const current = map.getPadding();
            if (current
                && ['top', 'right', 'bottom', 'left'].every(key => (
                    Math.abs(Number(current[key] || 0) - Number(next[key] || 0)) < 0.01
                ))) {
                return false;
            }
        } catch (error) {
            // Measuring failed: fall through and apply the padding.
        }
    }
    map.setPadding(next);
    return true;
}
