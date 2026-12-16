// The map behind the "Pafta" interface.
//
// One main map (satellite and today's labels) and, only while comparing, a second transparent
// map on top that holds the historical sheets and is clipped by CSS at the divider.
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
import { ensureLabels, removeLabels } from '../services/labelsService';
import { TURKISH_MAP_LOCALE } from '../utils/maplibreLocale';
import { prefetchThumbs } from './kucukResim';
import { coverage as coverageOf, cameraWanted, fitPadding, startZoom, unionBounds, FIT_MAX_ZOOM, FIT_MS } from './kamera';
import { Yigin, sameSheets, FADE_MS } from './yigin';

export { Yigin, sameSheets };

const RING = 44; // px: a sheet smaller than this on screen gets a ring
const PRESS_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'dblclick']; // kept from the map under a button
const LABEL_RETRY_EVENTS = ['data', 'styledata', 'idle']; // events that can mark a style ready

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
        pitch: 0,
        bearing: 0,
        maxBounds: [
            [MAP_CONSTANTS.MAX_BOUNDS[0], MAP_CONSTANTS.MAX_BOUNDS[1]],
            [MAP_CONSTANTS.MAX_BOUNDS[2], MAP_CONSTANTS.MAX_BOUNDS[3]]
        ],
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        locale: TURKISH_MAP_LOCALE,
        fadeDuration: reducedMotion ? 0 : 200,
        transformRequest
    };

    const map = new maplibregl.Map({ container, style: satelliteStyle(getMapboxToken()), ...common });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();

    const fadeMs = reducedMotion ? 0 : FADE_MS;
    let overlay = null;
    let overlayReady = null;
    let overlayLoad = null;
    let finishOverlayReady = null;
    let mainStack = null;
    let overlayStack = null;
    let current = [];
    let compare = false;
    let compareToken = 0;
    let labels = false;
    let places = [];
    let opacity = 1;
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
    const labelWaits = new Map(); // map -> pending readiness handler

    const status = next => {
        if (onStatus) onStatus(next);
    };

    let finishReady = null;
    const ready = new Promise(resolve => { finishReady = resolve; });
    const onMainLoad = () => {
        map.off('load', onMainLoad);
        if (destroyed) return;
        mainStack = new Yigin(map, { fadeMs, onStatus: s => { if (!compare) status(s); } });
        applyOpacity(mainStack);
        // Labels may have been switched on while the style was still loading.
        syncLabels(map);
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
        if (compare && overlay) overlay.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: 0, pitch: 0 });
        placeRings();
        if (onCamera) onCamera();
    });

    const activeStack = () => (compare ? overlayStack : mainStack);

    function applyOpacity(stack) {
        if (!stack) return;
        stack.setOpacity(opacity);
        stack.opacity = opacity;
    }

    function ensureOverlay() {
        if (overlayReady) return overlayReady;
        overlay = new maplibregl.Map({
            container: overlayContainer,
            style: { version: 8, sources: {}, layers: [] },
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
                overlayStack = new Yigin(overlay, { fadeMs, onStatus: s => { if (compare) status(s); } });
                overlayStack.enabled = false;
                applyOpacity(overlayStack);
                // The overlay may already be wanted for labels when its own load finishes.
                syncLabels(overlay);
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
        const a = map.unproject([insets.left, insets.top]);
        const b = map.unproject([Math.max(insets.left + 1, width - insets.right), Math.max(insets.top + 1, height - insets.bottom)]);
        return [Math.min(a.lng, b.lng), Math.min(a.lat, b.lat), Math.max(a.lng, b.lng), Math.max(a.lat, b.lat)];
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
        return [box[0], box[2]].map(lng => Math.min(100, Math.max(0, (map.project([lng, lat]).x / width) * 100)));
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
            duration: reducedMotion ? 0 : FIT_MS,
            essential: true
        }, { pafta: true }));
    }

    // Rings mark sheets too small to see at the current zoom. Sheets whose rings would touch
    // share one ring, placed at the mean of their centres. Pressing a ring goes to its sheets.
    function placeRings() {
        const spots = [];
        ringed.forEach(layer => {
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

    function detachLabelWait(target) {
        const handler = labelWaits.get(target);
        if (!handler) return;
        labelWaits.delete(target);
        LABEL_RETRY_EVENTS.forEach(type => target.off(type, handler));
    }

    function syncLabels(target) {
        if (destroyed || !target) return;
        if (target === map ? !mainStack : !overlayStack) return;
        // Detach first: ensureLabels/removeLabels can emit data events themselves.
        detachLabelWait(target);
        if (!target.isStyleLoaded()) {
            const handler = () => {
                if (destroyed || labelWaits.get(target) !== handler) return;
                if (!target.isStyleLoaded()) return;
                syncLabels(target);
            };
            labelWaits.set(target, handler);
            LABEL_RETRY_EVENTS.forEach(type => target.on(type, handler));
            return;
        }
        // Read the current preference, places and comparison state on every attempt.
        if (labels && (target === map || compare)) ensureLabels(target, { places });
        else removeLabels(target);
    }

    function applyLabels() {
        syncLabels(map);
        syncLabels(overlay);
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
        preview(layers, { odak } = {}) {
            if (destroyed) return;
            current = (layers || []).filter(Boolean);
            if (!mainStack) return;
            const stack = activeStack();
            if (!stack) return;
            const focus = (odak || current).filter(Boolean);
            stack.show(current);
            stack.frame(focus, { hold: true });
            // The outline is enough here: a ring would jump about under a moving needle.
            setRings([]);
        },

        // Full resolution, and a move of the camera if the sheets would not be seen otherwise.
        // camera: 'auto' | 'rescue' | 'always' | 'never' (see kamera.js). Returns true if it moved.
        // rest: false while the visitor still drags the ruler.
        commit(layers, { camera = 'auto', odak, rest = true } = {}) {
            if (destroyed) return false;
            current = (layers || []).filter(Boolean);
            if (!mainStack) return false;
            const stack = activeStack();
            if (!stack) return false;
            const focus = (odak || current).filter(Boolean);
            const moved = current.length > 0 && focus.length > 0 && cameraWanted(camera, coverage(focus));
            if (moved) fit(focus);
            stack.show(current);
            stack.frame(focus);
            // Rings are for sheets that are still too small at rest, so they wait for our own move.
            if (!rest) {
                setRings([]);
            } else if (moved && map.isMoving()) {
                setRings([]);
                ringsLater = current;
            } else {
                setRings(current);
            }
            stack.commit(current);
            if (!current.length) status({ loading: false, error: false, failed: 0, failedIds: [] });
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
        },

        fit,
        coverage,
        span,
        viewBounds,

        setOpacity(value) {
            if (destroyed) return;
            opacity = value;
            applyOpacity(mainStack);
            applyOpacity(overlayStack);
        },

        // The divider: the sheets move to the clipped map on top; the main map shows today.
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
                overlay.jumpTo({ center: map.getCenter(), zoom: map.getZoom() });
            }
            if (overlayStack) {
                applyOpacity(overlayStack);
                overlayStack.setEnabled(on);
            }
            applyOpacity(mainStack);
            mainStack.setEnabled(!on);
            const stack = activeStack();
            stack.show(current);
            stack.commit(current);
            if (!current.length) status({ loading: false, error: false, failed: 0, failedIds: [] });
            else status(stack.status);
            applyLabels();
        },

        setLabels(on, loadedPlaces) {
            if (destroyed) return;
            labels = on;
            if (loadedPlaces) places = loadedPlaces;
            applyLabels();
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

        zoomBy(delta) {
            if (destroyed) return;
            if (reducedMotion) map.jumpTo({ zoom: map.getZoom() + delta });
            else map.easeTo({ zoom: map.getZoom() + delta, duration: 260 });
        },

        view() {
            if (destroyed) return;
            const center = map.getCenter();
            return { center: [center.lng, center.lat], zoom: map.getZoom() };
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
            Array.from(labelWaits.keys()).forEach(detachLabelWait);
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
