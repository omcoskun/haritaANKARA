// The map's own controls. Everything here is a MapLibre IControl, added to the top-right corner
// from Map.jsx; keeping them out of the React tree means they survive re-renders and keep
// MapLibre's keyboard and touch behaviour.
//
// Controls: zoom in/out and the compass (NavigationControl), locate (GeolocateControl), full
// screen, "Düz görünüm", "Başlangıç görünümüne dön" and the "Güncel yer isimleri" switch.
// The switch only reports its state; the labels layer itself is built elsewhere.
import * as maplibregl from 'maplibre-gl';
import { MAP_CONSTANTS } from '../../Constants';
import { flyToView } from '../../services/mapController';
import { closeInOnFirstPosition } from './geolocate';
import {
    GEOLOCATION_MESSAGES,
    geolocationErrorMessage
} from '../../utils/geolocationMessages';

export const MAP_CONTROL_LABELS = Object.freeze({
    flatView: 'Düz görünüm',
    flatViewHint: 'Haritayı kuzey yönelimli ve eğimsiz göster',
    homeView: 'Başlangıç görünümüne dön',
    homeViewHint: 'Haritayı ilk açıldığı konuma döndür',
    labels: 'Güncel yer isimleri',
    labelsHint: 'Günümüz yer isimlerini harita üzerinde göster'
});

const ICONS = {
    // A horizon with hills: the map seen straight on, without the tilt.
    flatView: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18h18"/><path d="m3 14 5-6 4 5 3-4 6 7"/></svg>',
    homeView: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 11 9-7 9 7"/><path d="M6 9.5V20h12V9.5"/></svg>',
    labels: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h8l9 9-8 8-9-9V4z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>'
};

function prefersReducedMotion() {
    try {
        return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (error) {
        return false;
    }
}

// "Düz görünüm": pitch 0, bearing 0, same center and zoom.
export function showFlatView(map) {
    if (!map || typeof map.easeTo !== 'function') return false;
    map.easeTo({ pitch: 0, bearing: 0, duration: prefersReducedMotion() ? 0 : 500 });
    return true;
}

// "Başlangıç görünümüne dön": the view the app opens with.
export function showHomeView(map) {
    return flyToView(map, MAP_CONSTANTS.START_VIEW);
}

function createButton({ className, label, title, icon }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `appControlButton ${className}`;
    button.title = title || label;
    button.setAttribute('aria-label', label);
    // The icons are constant markup written above, never user content.
    button.innerHTML = icon;
    return button;
}

// A single button in its own control group, so it lines up with MapLibre's own groups.
class MapButtonControl {
    constructor({ className, label, title, icon, onClick, pressed = false }) {
        this.className = className;
        this.label = label;
        this.title = title;
        this.icon = icon;
        this.onClick = onClick;
        this.pressed = Boolean(pressed);
        this.map = null;
        this.container = null;
        this.button = null;
        this.handleClick = () => {
            if (this.onClick) this.onClick(this.map);
        };
    }

    onAdd(map) {
        this.map = map;
        this.container = document.createElement('div');
        this.container.className = 'maplibregl-ctrl maplibregl-ctrl-group appControlGroup';
        this.button = createButton({
            className: this.className,
            label: this.label,
            title: this.title,
            icon: this.icon
        });
        this.button.addEventListener('click', this.handleClick);
        this.container.appendChild(this.button);
        this.syncPressed();
        return this.container;
    }

    onRemove() {
        if (this.button) this.button.removeEventListener('click', this.handleClick);
        if (this.container) this.container.remove();
        this.container = null;
        this.button = null;
        this.map = null;
    }

    setPressed(pressed) {
        this.pressed = Boolean(pressed);
        this.syncPressed();
    }

    syncPressed() {
        if (!this.button) return;
        this.button.classList.toggle('isActive', this.pressed);
        this.button.setAttribute('aria-pressed', this.pressed ? 'true' : 'false');
    }
}

// Adds all map controls to the top-right corner. Returns a handle used to sync and remove them.
export function addMapControls(map, {
    container,
    labelsVisible = false,
    onLabelsToggle,
    onGeolocationMessage
} = {}) {
    if (!map) return null;
    const controls = {};

    controls.navigation = new maplibregl.NavigationControl({ visualizePitch: true });
    map.addControl(controls.navigation, 'top-right');

    // The button is a switch: while it is on, the dot and the map follow the user.
    const locateButton = new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
        zoomToUserAccuracy: false
    });
    closeInOnFirstPosition(map, locateButton);
    const announce = (message) => {
        if (onGeolocationMessage && message) onGeolocationMessage(message);
    };
    locateButton.on('error', event => announce(geolocationErrorMessage(event)));
    locateButton.on('outofmaxbounds', () => announce(GEOLOCATION_MESSAGES.outOfBounds));
    controls.locate = locateButton;
    map.addControl(locateButton, 'top-right');

    // Full screen takes the side panel along with the map.
    controls.fullscreen = new maplibregl.FullscreenControl({ container });
    map.addControl(controls.fullscreen, 'top-right');

    controls.flatView = new MapButtonControl({
        className: 'appControlButton-flatView',
        label: MAP_CONTROL_LABELS.flatView,
        title: MAP_CONTROL_LABELS.flatViewHint,
        icon: ICONS.flatView,
        onClick: showFlatView
    });
    map.addControl(controls.flatView, 'top-right');

    controls.homeView = new MapButtonControl({
        className: 'appControlButton-homeView',
        label: MAP_CONTROL_LABELS.homeView,
        title: MAP_CONTROL_LABELS.homeViewHint,
        icon: ICONS.homeView,
        onClick: showHomeView
    });
    map.addControl(controls.homeView, 'top-right');

    controls.labels = new MapButtonControl({
        className: 'appControlButton-labels',
        label: MAP_CONTROL_LABELS.labels,
        title: MAP_CONTROL_LABELS.labelsHint,
        icon: ICONS.labels,
        pressed: labelsVisible,
        onClick: () => {
            const next = !controls.labels.pressed;
            controls.labels.setPressed(next);
            if (onLabelsToggle) onLabelsToggle(next);
        }
    });
    map.addControl(controls.labels, 'top-right');

    controls.setLabelsVisible = (visible) => controls.labels.setPressed(visible);
    controls.remove = () => {
        [controls.navigation, controls.locate, controls.fullscreen, controls.flatView, controls.homeView, controls.labels]
            .forEach(control => {
                if (!control) return;
                try {
                    map.removeControl(control);
                } catch (error) {
                    // MapLibre already removed it with the map; nothing left to do.
                }
            });
    };
    return controls;
}
