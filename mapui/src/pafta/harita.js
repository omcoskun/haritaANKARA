// The map behind the "Pafta" interface.
//
// One main map (satellite) and, only while comparing, a second map on top that holds the
// left side's sheets and is clipped by CSS at the divider. The main map then shows the right
// side: today, or the sheets of another year. Under an old right side the top map draws the
// satellite too, so nothing of the right side shows through a transparent left sheet.
//
// The sheets of the current ruler stop (one or several) are drawn in two steps, so that a fast
// drag on the ruler never waits for the network:
//   1. show (preview)  a small picture of each sheet and the sheets' outline appear at once,
//                      wherever the camera is;
//   2. commit          the full-resolution tiles are requested and fade in over the picture.
import maplibregl from './maplibre';

import { MAP_CONSTANTS } from '../Constants';
import { satelliteStyle, mapboxTileUrl } from '../components/Map/mapbox';
import { getMapboxToken } from '../services/mapSourceService';
import { TURKISH_MAP_LOCALE } from '../utils/maplibreLocale';
import { prefetchThumbs } from './kucukResim';
import { coverage as coverageOf, cameraWanted, fitPadding, startZoom, unionBounds, clampPitch, normalBearing, FIT_MAX_ZOOM, FIT_MS, LEVEL_MS, MAX_PITCH, metresBetween } from './kamera';
import { Yigin, sameSheets, FADE_MS } from './yigin';

export { Yigin, sameSheets };

const RING = 44; // px: a sheet smaller than this on screen gets a ring
const PRESS_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'dblclick']; // kept from the map under a button

const retina = () => typeof window !== 'undefined' && window.devicePixelRatio >= 1.5;

// ---- the adapter ----------------------------------------------------------------------------

/*
 * createHarita({ container, overlayContainer, view, reducedMotion, onStatus, onMove })
 *   view      { center, zoom } to open at (a link with a camera), otherwise the start view
 *   onStatus  ({ loading, error }) of the map that holds the sheets
 *   onCamera  () on every frame of a camera move
 *   onMove    ({ programmatic, resized }) after every camera move; programmatic moves are the
 *             camera rule, "Göster", search and location, never a move by hand. resized: the map
 *             only changed size (a phone's address bar, a turned screen)
 */
export function createHarita({ container, overlayContainer, view, reducedMotion, onStatus, onMove, onCamera }) {
    // The map opens flat and north-up; a shared link may carry its own turn and tilt.
    const start = view || {
        center: MAP_CONSTANTS.START_VIEW.center,
        zoom: startZoom(container.clientWidth, MAP_CONSTANTS.START_VIEW.zoom)
    };

    const transformRequest = (url, resourceType) => {
        // Only the satellite base goes through here; the sheets' addresses are final already.
        if (resourceType === 'Tile' && url.indexOf('mapbox.satellite') !== -1) {
            return { url: mapboxTileUrl(url, retina()) };
        }
        return undefined;
    };

    const common = {
        center: start.center,
        zoom: start.zoom,
        pitch: clampPitch(start.pitch),
        bearing: normalBearing(start.bearing),
        maxPitch: MAX_PITCH,
        maxBounds: [
            [MAP_CONSTANTS.MAX_BOUNDS[0], MAP_CONSTANTS.MAX_BOUNDS[1]],
            [MAP_CONSTANTS.MAX_BOUNDS[2], MAP_CONSTANTS.MAX_BOUNDS[3]]
        ],
        attributionControl: false,
        locale: TURKISH_MAP_LOCALE,
        fadeDuration: reducedMotion ? 0 : 200,
        transformRequest
    };

    const map = new maplibregl.Map({ container, style: satelliteStyle(getMapboxToken()), ...common });

    const fadeMs = reducedMotion ? 0 : FADE_MS;
    let overlay = null;
    let overlayReady = null;
    let overlayLoad = null;
    let finishOverlayReady = null;
    let mainStack = null;
    let overlayStack = null;
    let current = [];
    let right = []; // the right side's sheets while comparing
    let compare = false;
    let compareToken = 0;
    let opacity = 1; // a number for every sheet, or a fraction by sheet id
    let ringed = []; // sheets that get a ring while they are too small to see
    let ringsLater = null; // sheets whose rings wait for the end of our own camera move
    const rings = [];
    let pin = null;
    let me = null;
    let destroyed = false;
    // Parts of the map hidden under an open card or the drawer (pixels from each edge).
    let insets = { top: 0, right: 0, bottom: 0, left: 0 };
    // True while one of our camera moves is being started, see runProgrammatic.
    let programmaticCall = false;

    const status = next => {
        if (onStatus) onStatus(next);
    };
    const IDLE = { loading: false, error: false, failed: 0, failedIds: [] };

    // One status for everything on the map: both sides while comparing.
    function report() {
        if (destroyed) return;
        const parts = [];
        if (compare) {
            if (overlayStack && current.length) parts.push(overlayStack.status);
            if (mainStack && right.length) parts.push(mainStack.status);
        } else if (mainStack && current.length) {
            parts.push(mainStack.status);
        }
        if (!parts.length) {
            status(IDLE);
            return;
        }
        const failedIds = parts.flatMap(part => part.failedIds);
        const failed = failedIds.length;
        status({ loading: !failed && parts.some(part => part.loading), error: failed > 0, failed, failedIds });
    }

    let finishReady = null;
    const ready = new Promise(resolve => { finishReady = resolve; });
    const onMainLoad = () => {
        map.off('load', onMainLoad);
        if (destroyed) return;
        mainStack = new Yigin(map, { fadeMs, onStatus: report });
        applyOpacity(mainStack);
        if (finishReady) finishReady();
        finishReady = null;
    };
    map.on('load', onMainLoad);

    // A resting map reports a new size as a move of its own: resize first, then moveend.
    let resized = false;
    map.on('resize', () => { resized = !map.isMoving(); });
    map.on('moveend', event => {
        const onlyResized = resized;
        resized = false;
        if (destroyed) return;
        if (ringsLater && !programmaticCall) setRings(ringsLater);
        // MapLibre ends the drag it interrupts from inside the new call, without our event data.
        if (onMove) onMove({ programmatic: programmaticCall || Boolean(event && event.pafta), ...(onlyResized && { resized: true }) });
    });
    map.on('move', () => {
        if (destroyed) return;
        if (compare && overlay) overlay.jumpTo(camera());
        placeRings();
        if (onCamera) onCamera();
    });

    const activeStack = () => (compare ? overlayStack : mainStack);
    const rightSide = sag => (sag || []).filter(Boolean);

    // The satellite of the top map: only under an old right side.
    function overlayBase() {
        if (!overlay || !overlayStack) return;
        const visibility = compare && right.length ? 'visible' : 'none';
        ['background', 'satellite'].forEach(id => {
            if (overlay.getLayer(id) && overlay.getLayoutProperty(id, 'visibility') !== visibility) {
                overlay.setLayoutProperty(id, 'visibility', visibility);
            }
        });
    }

    // The right side's sheets go to the main map; outside a comparison it has none.
    function showRight({ commit: full, focus, hold }) {
        if (!compare || !mainStack) return;
        overlayBase();
        mainStack.show(right);
        if (focus) mainStack.frame(focus, { hold });
        if (full) mainStack.commit(right);
    }

    // The whole camera, so the divider's map turns and tilts with the main one.
    function camera() {
        return { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    }

    function applyOpacity(stack) {
        if (!stack) return;
        stack.setOpacity(opacity);
        stack.opacity = opacity;
    }

    function ensureOverlay() {
        if (overlayReady) return overlayReady;
        const base = satelliteStyle(getMapboxToken());
        base.layers = base.layers.map(layer => ({ ...layer, layout: { visibility: 'none' } }));
        overlay = new maplibregl.Map({
            container: overlayContainer,
            style: base,
            ...common,
            center: map.getCenter(),
            zoom: map.getZoom(),
            interactive: false,
            maxBounds: undefined
        });
        overlayReady = new Promise(resolve => {
            finishOverlayReady = resolve;
            overlayLoad = () => {
                overlay.off('load', overlayLoad);
                overlayLoad = null;
                finishOverlayReady = null;
                if (destroyed) {
                    resolve();
                    return;
                }
                overlayStack = new Yigin(overlay, { fadeMs, onStatus: report });
                overlayStack.enabled = false;
                applyOpacity(overlayStack);
                resolve();
            };
            overlay.on('load', overlayLoad);
        });
        return overlayReady;
    }

    // What the visitor can actually see: the map minus whatever lies under a card or drawer.
    function viewBounds() {
        if (destroyed) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        const right = Math.max(insets.left + 1, width - insets.right);
        const bottom = Math.max(insets.top + 1, height - insets.bottom);
        // All four corners: a turned or tilted map shows no north-up rectangle.
        const corners = [[insets.left, insets.top], [right, insets.top], [right, bottom], [insets.left, bottom]]
            .map(point => map.unproject(point));
        const lngs = corners.map(corner => corner.lng);
        const lats = corners.map(corner => corner.lat);
        return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
    }

    function coverage(layers) {
        if (destroyed) return;
        return coverageOf((layers || []).map(layer => layer && layer.bounds), viewBounds());
    }

    // From where to where the sheets reach across the map, in percent of its width. Sheets out
    // of sight end up at the edge they lie behind.
    function span(layers) {
        const box = destroyed ? null : unionBounds((layers || []).map(layer => layer && layer.bounds));
        const width = container.clientWidth;
        if (!box || !width) return [0, 100];
        const lat = map.getCenter().lat;
        if (!map.getBearing() && !map.getPitch()) {
            return [box[0], box[2]].map(lng => Math.min(100, Math.max(0, (map.project([lng, lat]).x / width) * 100)));
        }
        // Turned or tilted, the sheets' corners land anywhere: take the outermost two.
        const xs = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]
            .map(corner => Math.min(100, Math.max(0, (map.project(corner).x / width) * 100)));
        return [Math.min(...xs), Math.max(...xs)];
    }

    // Starting a camera move also ends the move it replaces; that end belongs to this call.
    function runProgrammatic(run) {
        programmaticCall = true;
        try {
            run();
        } finally {
            programmaticCall = false;
        }
    }

    function fit(layers) {
        if (destroyed) return;
        const box = unionBounds((layers || []).map(layer => layer && layer.bounds));
        if (!box) return;
        runProgrammatic(() => map.fitBounds([[box[0], box[1]], [box[2], box[3]]], {
            padding: fitPadding({ width: container.clientWidth, height: container.clientHeight }, insets),
            maxZoom: FIT_MAX_ZOOM,
            // Keep the visitor's turn and tilt: only the place and zoom change.
            bearing: map.getBearing(),
            pitch: map.getPitch(),
            duration: reducedMotion ? 0 : FIT_MS,
            essential: true
        }, { pafta: true }));
    }

    // Rings mark sheets too small to see at the current zoom. Sheets whose rings would touch
    // share one ring, placed at the mean of their centres. Pressing a ring goes to its sheets.
    function placeRings() {
        const spots = [];
        // While hidden, keep the ring data for restoration but place no marker.
        (opacity === 0 ? [] : ringed).forEach(layer => {
            const [w, s, e, n] = layer.bounds;
            const a = map.project([w, n]);
            const b = map.project([e, s]);
            if (Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) >= RING) return;
            const x = (a.x + b.x) / 2;
            const y = (a.y + b.y) / 2;
            const near = spots.find(spot => Math.hypot(spot.x - x, spot.y - y) < RING);
            if (near) {
                near.x = (near.x * near.n + x) / (near.n + 1);
                near.y = (near.y * near.n + y) / (near.n + 1);
                near.n += 1;
                near.layers.push(layer);
            } else {
                spots.push({ x, y, n: 1, layers: [layer] });
            }
        });
        while (rings.length < spots.length) {
            rings.push(makeRing());
        }
        rings.forEach((ring, index) => {
            const spot = spots[index];
            if (!spot) {
                if (ring.on) ring.marker.remove();
                ring.on = false;
                return;
            }
            const at = map.unproject([spot.x, spot.y]);
            const label = spot.n > 1 ? `${spot.n} görüntüye yaklaş` : 'Görüntüye yaklaş';
            ring.layers = spot.layers;
            if (ring.label !== label) {
                ring.label = label;
                ring.el.setAttribute('aria-label', label);
                ring.el.setAttribute('title', label);
            }
            ring.marker.setLngLat([at.lng, at.lat]);
            if (!ring.on) ring.marker.addTo(map);
            ring.on = true;
        });
    }

    function makeRing() {
        const el = document.createElement('button');
        el.className = 'isaret-halka';
        el.setAttribute('type', 'button');
        const ring = { el, marker: new maplibregl.Marker({ element: el }), on: false, layers: [], label: '' };
        PRESS_EVENTS.forEach(type => el.addEventListener(type, event => event.stopPropagation()));
        el.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            if (destroyed || !ring.on) return;
            // The ring goes away once its sheets are large enough: the keyboard stays on the map.
            focusMap();
            fit(ring.layers);
        });
        return ring;
    }

    function focusMap() {
        const canvas = typeof map.getCanvas === 'function' ? map.getCanvas() : null;
        if (canvas && typeof canvas.focus === 'function') canvas.focus({ preventScroll: true });
    }

    function setRings(layers) {
        ringsLater = null;
        ringed = (layers || []).filter(layer => layer && layer.bounds);
        placeRings();
    }

    function marker(className, children, options, lngLat) {
        const el = document.createElement('div');
        el.className = className;
        children.forEach(child => el.appendChild(child));
        return { el, marker: new maplibregl.Marker({ element: el, ...options }).setLngLat(lngLat).addTo(map) };
    }

    function removePin() {
        if (!pin) return;
        const current = pin;
        pin = null;
        current.cleanup();
        current.marker.remove();
    }

    return {
        map,
        ready,

        // Instant feedback while the needle moves.
        preview(layers, { odak, sag } = {}) {
            if (destroyed) return;
            current = (layers || []).filter(Boolean);
            right = rightSide(sag);
            if (!mainStack) return;
            const stack = activeStack();
            if (!stack) return;
            const focus = (odak || current).filter(Boolean);
            const rightFocus = focus.filter(layer => right.includes(layer));
            stack.show(current);
            stack.frame(focus.filter(layer => !rightFocus.includes(layer) || !compare), { hold: true });
            showRight({ commit: false, focus: rightFocus, hold: true });
            // The outline is enough here: a ring would jump about under a moving needle.
            setRings([]);
        },

        // Full resolution, and a move of the camera if the sheets would not be seen otherwise.
        // camera: 'auto' | 'rescue' | 'always' | 'never' (see kamera.js). Returns true if it moved.
        // rest: false while the visitor still drags the ruler.
        commit(layers, { camera = 'auto', odak, rest = true, sag } = {}) {
            if (destroyed) return false;
            current = (layers || []).filter(Boolean);
            right = rightSide(sag);
            if (!mainStack) return false;
            const stack = activeStack();
            if (!stack) return false;
            const focus = (odak || current).filter(Boolean);
            const rightFocus = compare ? focus.filter(layer => right.includes(layer)) : [];
            const moved = (current.length > 0 || rightFocus.length > 0) && focus.length > 0 && cameraWanted(camera, coverage(focus));
            if (moved) fit(focus);
            stack.show(current);
            stack.frame(focus.filter(layer => !rightFocus.includes(layer)));
            showRight({ commit: true, focus: rightFocus });
            // Rings are for sheets that are still too small at rest, so they wait for our own move.
            const ringing = compare ? [...current, ...right] : current;
            if (!rest) {
                setRings([]);
            } else if (moved && map.isMoving()) {
                setRings([]);
                ringsLater = ringing;
            } else {
                setRings(ringing);
            }
            stack.commit(current);
            report();
            return moved;
        },

        prefetch(layers) {
            if (destroyed) return;
            return prefetchThumbs(layers);
        },

        setInsets(next) {
            if (destroyed) return;
            insets = { top: 0, right: 0, bottom: 0, left: 0, ...next };
        },

        retry() {
            if (destroyed) return;
            const stack = activeStack();
            if (stack) stack.retry();
            if (compare && right.length && mainStack) mainStack.retry();
        },

        fit,
        coverage,
        span,
        viewBounds,

        setOpacity(value) {
            if (destroyed) return;
            const wasHidden = opacity === 0;
            opacity = value;
            applyOpacity(mainStack);
            applyOpacity(overlayStack);
            if ((opacity === 0) !== wasHidden) placeRings();
        },

        // The divider: the left sheets move to the clipped map on top; the main map shows the
        // right side.
        async setCompare(on) {
            if (destroyed) return;
            const token = ++compareToken;
            await ready;                          // the main stack must exist
            if (destroyed) return;
            if (on) await ensureOverlay();
            if (destroyed || token !== compareToken) return;   // a newer call decides
            if (on === compare) return;
            compare = on;
            overlayContainer.hidden = !on;
            if (on) {
                // Made in a hidden container: take the real size now, before moving into place.
                overlay.resize();
                overlay.jumpTo(camera());
            }
            if (overlayStack) {
                applyOpacity(overlayStack);
                overlayStack.setEnabled(on);
            }
            applyOpacity(mainStack);
            overlayBase();
            const stack = activeStack();
            stack.show(current);
            stack.commit(current);
            if (on) {
                mainStack.show(right);
                mainStack.commit(right);
            }
            report();
        },

        setPin(place) {
            if (destroyed) return;
            removePin();
            if (!place) return;
            const dot = document.createElement('span');
            dot.className = 'isaret-yer__nokta';
            const name = document.createElement('span');
            name.className = 'isaret-yer__ad';
            name.textContent = place.name;
            const button = document.createElement('button');
            button.setAttribute('type', 'button');
            button.className = 'isaret-yer__kapat';
            button.setAttribute('aria-label', 'İşareti kaldır');
            button.setAttribute('title', 'İşareti kaldır');
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'ikon');
            svg.setAttribute('aria-hidden', 'true');
            svg.setAttribute('focusable', 'false');
            const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
            use.setAttribute('href', '#i-kapat');
            svg.appendChild(use);
            button.appendChild(svg);
            name.appendChild(button);

            const current = { marker: null };
            const stopPropagation = event => event.stopPropagation();
            const onClick = event => {
                event.preventDefault();
                event.stopPropagation();
                if (pin !== current) return;
                removePin();
                focusMap();
            };
            PRESS_EVENTS.forEach(type => button.addEventListener(type, stopPropagation));
            button.addEventListener('click', onClick);
            current.cleanup = () => {
                PRESS_EVENTS.forEach(type => button.removeEventListener(type, stopPropagation));
                button.removeEventListener('click', onClick);
            };
            current.marker = marker('isaret-yer', [dot, name], { anchor: 'left', offset: [-7, 0] }, place.center).marker;
            pin = current;
        },

        setMe(lngLat) {
            if (destroyed) return;
            if (me) {
                me.marker.remove();
                me = null;
            }
            if (!lngLat) return;
            me = marker('isaret-ben', [], {}, lngLat);
            me.el.setAttribute('role', 'img');
            me.el.setAttribute('aria-label', 'Konumunuz');
        },

        go(center, zoom) {
            if (destroyed) return;
            runProgrammatic(() => {
                if (reducedMotion) map.jumpTo({ center, zoom }, { pafta: true });
                else map.flyTo({ center, zoom, duration: 1100, essential: true }, { pafta: true });
            });
        },

        home() {
            if (destroyed) return;
            const target = {
                center: MAP_CONSTANTS.START_VIEW.center,
                zoom: startZoom(container.clientWidth, MAP_CONSTANTS.START_VIEW.zoom),
                bearing: 0,
                pitch: 0
            };
            runProgrammatic(() => {
                if (reducedMotion) map.jumpTo(target, { pafta: true });
                else map.flyTo({ ...target, duration: 1100, essential: true }, { pafta: true });
            });
        },

        zoomBy(delta) {
            if (destroyed) return;
            if (reducedMotion) map.jumpTo({ zoom: map.getZoom() + delta });
            else map.easeTo({ zoom: map.getZoom() + delta, duration: 260 });
        },

        view() {
            if (destroyed) return;
            const center = map.getCenter();
            return { center: [center.lng, center.lat], zoom: map.getZoom(), bearing: normalBearing(map.getBearing()), pitch: clampPitch(map.getPitch()) };
        },

        // Metres per pixel across the middle row of the map, for the scale bar.
        metresPerPx() {
            if (destroyed) return null;
            const width = container.clientWidth;
            const y = container.clientHeight / 2;
            if (!width || !y) return null;
            const half = Math.min(50, width / 2);
            const a = map.unproject([width / 2 - half, y]);
            const b = map.unproject([width / 2 + half, y]);
            return metresBetween(a, b) / (2 * half);
        },

        // North up and flat again, around the same centre.
        level() {
            if (destroyed) return;
            const flat = { bearing: 0, pitch: 0 };
            if (reducedMotion) map.jumpTo(flat);
            else map.easeTo({ ...flat, duration: LEVEL_MS, essential: true });
        },

        onceIdle(callback) {
            if (destroyed) return;
            map.once('idle', callback);
        },

        isInsideCity(lngLat) {
            if (destroyed) return false;
            const [w, s, e, n] = MAP_CONSTANTS.MAX_BOUNDS;
            return lngLat[0] >= w && lngLat[0] <= e && lngLat[1] >= s && lngLat[1] <= n;
        },

        destroy() {
            if (destroyed) return;
            destroyed = true;
            map.off('load', onMainLoad);
            if (finishReady) {
                finishReady();
                finishReady = null;
            }
            if (overlay && overlayLoad) {
                overlay.off('load', overlayLoad);
                overlayLoad = null;
            }
            if (finishOverlayReady) {
                finishOverlayReady();
                finishOverlayReady = null;
            }
            if (mainStack) mainStack.destroy();
            if (overlayStack) overlayStack.destroy();
            removePin();
            if (me) {
                me.marker.remove();
                me = null;
            }
            rings.forEach(ring => { if (ring.on) ring.marker.remove(); });
            rings.length = 0;
            if (overlay) overlay.remove();
            map.remove();
        }
    };
}
