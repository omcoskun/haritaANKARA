// The map's own controls. Everything here is built on MapLibre's IControls, added to the
// top-right corner from Map.jsx, but grouped into three compact blocks:
//   [+, −, pusula] · [konum, tam ekran] · [düz görünüm, başlangıç, yer isimleri]
// On short screens (see utils/layoutRects.js) the third group collapses into a single "Diğer"
// toggle that opens a labelled popover. Keeping MapLibre's native controls means keyboard,
// touch and geolocation behaviour stay intact.
import * as maplibregl from 'maplibre-gl';
import './MapControls.css';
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
    labelsHint: 'Günümüz yer isimlerini harita üzerinde göster',
    more: 'Diğer harita araçları',
    moreShort: 'Diğer'
});

const ICONS = {
    // A horizon with hills: the map seen straight on, without the tilt.
    flatView: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18h18"/><path d="m3 14 5-6 4 5 3-4 6 7"/></svg>',
    homeView: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 11 9-7 9 7"/><path d="M6 9.5V20h12V9.5"/></svg>',
    labels: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h8l9 9-8 8-9-9V4z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>'
};

let controlColumnCounter = 0;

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

// A single button; MapLibre renders it as its own control group, which is then moved into
// one of the three grouped blocks in the control column.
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

function createGroup(key) {
    const group = document.createElement('div');
    group.className = `mapControlGroup mapControlGroup-${key}`;
    return group;
}

function createPopoverButton({ key, label, icon, onClick }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mapControlPopoverButton';
    button.setAttribute('data-control', key);
    button.setAttribute('aria-label', label);
    if (icon) button.innerHTML = `${icon}<span>${label}</span>`;
    else button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
}

// Adds all map controls to the top-right corner. Returns a handle used to sync and remove them.
export function addMapControls(map, {
    container,
    labelsVisible = false,
    onLabelsToggle,
    onGeolocationMessage,
    onMenuOpenChange
} = {}) {
    if (!map) return null;
    const controls = {};
    const corner = map.getContainer().querySelector('.maplibregl-ctrl-top-right');
    const appendAndCapture = (control, position = 'top-right') => {
        map.addControl(control, position);
        if (!corner) return null;
        return corner.lastElementChild;
    };

    controls.navigation = new maplibregl.NavigationControl({ visualizePitch: true });
    const navElement = appendAndCapture(controls.navigation);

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
    const locateElement = appendAndCapture(locateButton);

    // Full screen takes the side panel along with the map.
    controls.fullscreen = new maplibregl.FullscreenControl({ container });
    const fullscreenElement = appendAndCapture(controls.fullscreen);

    let labelsPopoverButton = null;
    const applyLabelsState = (visible) => {
        const next = Boolean(visible);
        if (controls.labels) controls.labels.setPressed(next);
        if (labelsPopoverButton) labelsPopoverButton.setAttribute('aria-pressed', next ? 'true' : 'false');
    };
    const toggleLabels = () => {
        const next = !(controls.labels && controls.labels.pressed);
        applyLabelsState(next);
        if (onLabelsToggle) onLabelsToggle(next);
    };

    controls.flatView = new MapButtonControl({
        className: 'appControlButton-flatView',
        label: MAP_CONTROL_LABELS.flatView,
        title: MAP_CONTROL_LABELS.flatViewHint,
        icon: ICONS.flatView,
        onClick: showFlatView
    });
    const flatElement = appendAndCapture(controls.flatView);

    controls.homeView = new MapButtonControl({
        className: 'appControlButton-homeView',
        label: MAP_CONTROL_LABELS.homeView,
        title: MAP_CONTROL_LABELS.homeViewHint,
        icon: ICONS.homeView,
        onClick: showHomeView
    });
    const homeElement = appendAndCapture(controls.homeView);

    controls.labels = new MapButtonControl({
        className: 'appControlButton-labels',
        label: MAP_CONTROL_LABELS.labels,
        title: MAP_CONTROL_LABELS.labelsHint,
        icon: ICONS.labels,
        pressed: labelsVisible,
        onClick: toggleLabels
    });
    const labelsElement = appendAndCapture(controls.labels);

    // Build the grouped column inside MapLibre's top-right corner.
    const root = document.createElement('div');
    root.className = 'mapControlColumn';
    const groupNavigation = createGroup('navigation');
    const groupView = createGroup('view');
    const groupExtra = createGroup('extra');
    if (navElement) groupNavigation.appendChild(navElement);
    if (locateElement) groupView.appendChild(locateElement);
    if (fullscreenElement) groupView.appendChild(fullscreenElement);
    if (flatElement) groupExtra.appendChild(flatElement);
    if (homeElement) groupExtra.appendChild(homeElement);
    if (labelsElement) groupExtra.appendChild(labelsElement);
    root.appendChild(groupNavigation);
    root.appendChild(groupView);
    root.appendChild(groupExtra);

    controlColumnCounter += 1;
    const popoverId = `mapControlMore-${controlColumnCounter}`;
    const more = document.createElement('div');
    more.className = 'mapControlMore';
    const moreButton = document.createElement('button');
    moreButton.type = 'button';
    moreButton.className = 'mapControlMoreButton';
    moreButton.title = MAP_CONTROL_LABELS.moreShort;
    moreButton.setAttribute('aria-label', MAP_CONTROL_LABELS.more);
    moreButton.setAttribute('aria-expanded', 'false');
    moreButton.setAttribute('aria-controls', popoverId);
    moreButton.innerHTML = '<span class="mapControlMoreIcon" aria-hidden="true">⋯</span>'
        + `<span class="mapControlMoreLabel" aria-hidden="true">${MAP_CONTROL_LABELS.moreShort}</span>`;
    const popover = document.createElement('div');
    popover.id = popoverId;
    popover.className = 'mapControlPopover';
    popover.setAttribute('role', 'group');
    popover.setAttribute('aria-label', MAP_CONTROL_LABELS.more);
    popover.hidden = true;

    let menuOpen = false;
    let removed = false;
    const closeMenu = () => {
        if (!menuOpen) return;
        menuOpen = false;
        popover.hidden = true;
        moreButton.setAttribute('aria-expanded', 'false');
        if (!removed && onMenuOpenChange) onMenuOpenChange(false);
    };
    const openMenu = () => {
        if (menuOpen || removed) return;
        menuOpen = true;
        popover.hidden = false;
        moreButton.setAttribute('aria-expanded', 'true');
        if (onMenuOpenChange) onMenuOpenChange(true);
    };

    const popoverButtons = [];
    popoverButtons.push(createPopoverButton({
        key: 'flatView',
        label: MAP_CONTROL_LABELS.flatView,
        icon: ICONS.flatView,
        onClick: () => {
            showFlatView(map);
            closeMenu();
        }
    }));
    popoverButtons.push(createPopoverButton({
        key: 'homeView',
        label: MAP_CONTROL_LABELS.homeView,
        icon: ICONS.homeView,
        onClick: () => {
            showHomeView(map);
            closeMenu();
        }
    }));
    labelsPopoverButton = createPopoverButton({
        key: 'labels',
        label: MAP_CONTROL_LABELS.labels,
        icon: ICONS.labels,
        onClick: () => {
            toggleLabels();
            closeMenu();
        }
    });
    labelsPopoverButton.setAttribute('aria-pressed', controls.labels.pressed ? 'true' : 'false');
    popoverButtons.push(labelsPopoverButton);
    popoverButtons.forEach(button => popover.appendChild(button));

    moreButton.addEventListener('click', (event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (menuOpen) closeMenu();
        else openMenu();
    });
    more.appendChild(moreButton);
    more.appendChild(popover);
    root.appendChild(more);

    if (corner) corner.appendChild(root);
    else if (controls.navigation && controls.navigation.container) {
        // Should never happen with MapLibre, but keep the controls reachable.
        controls.navigation.container.appendChild(root);
    }

    const handleOutsidePointer = (event) => {
        if (!menuOpen) return;
        if (more.contains(event.target)) return;
        closeMenu();
    };
    document.addEventListener('pointerdown', handleOutsidePointer);

    controls.setLabelsVisible = applyLabelsState;
    let lastCollapsed = false;
    controls.setCollapsed = (collapsed) => {
        const next = Boolean(collapsed);
        root.classList.toggle('isCollapsed', next);
        if (!next && lastCollapsed) closeMenu();
        lastCollapsed = next;
    };
    controls.setHidden = (hidden) => {
        root.classList.toggle('isHidden', Boolean(hidden));
        if (hidden) closeMenu();
    };
    controls.closeMenu = closeMenu;
    controls.remove = () => {
        removed = true;
        closeMenu();
        document.removeEventListener('pointerdown', handleOutsidePointer);
        [controls.navigation, controls.locate, controls.fullscreen, controls.flatView, controls.homeView, controls.labels]
            .forEach(control => {
                if (!control) return;
                try {
                    map.removeControl(control);
                } catch (error) {
                    // MapLibre already removed it with the map; nothing left to do.
                }
            });
        if (root.parentNode) root.parentNode.removeChild(root);
    };
    return controls;
}
