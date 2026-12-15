// The map's own controls. Everything here is built on MapLibre's IControls, added to the
// top-right corner from Map.jsx, grouped into adaptive dark-glass blocks (spec 6.3):
//   complete · compact · zoom · menu · hidden
// Native MapLibre controls are retained for zoom, north, location and fullscreen. When a tool
// is omitted by the rail variant it becomes a labelled menu item that calls the same native
// control (no duplicate independent map controls).
import * as maplibregl from 'maplibre-gl';
import './MapControls.css';
import { MAP_CONSTANTS } from '../../Constants';
import { flyToView } from '../../services/mapController';
import { closeInOnFirstPosition } from './geolocate';
import { iconSvg } from './icons';
import {
    GEOLOCATION_MESSAGES,
    geolocationErrorMessage
} from '../../utils/geolocationMessages';

export const MAP_CONTROL_VARIANTS = Object.freeze(['complete', 'compact', 'zoom', 'menu', 'hidden']);

export const MAP_CONTROL_LABELS = Object.freeze({
    flatView: 'Düz görünüm',
    flatViewHint: 'Haritayı kuzey yönelimli ve eğimsiz göster',
    homeView: 'Başlangıç görünümüne dön',
    homeViewHint: 'Haritayı ilk açıldığı konuma döndür',
    labels: 'Güncel yer isimleri',
    labelsHint: 'Günümüz yer isimlerini harita üzerinde göster',
    fullscreen: 'Tam ekran',
    locate: 'Konumumu bul',
    north: 'Kuzeyi göster',
    zoomIn: 'Yakınlaştır',
    zoomOut: 'Uzaklaştır',
    about: 'Harita Ankara nedir?',
    more: 'Diğer harita araçları',
    moreShort: 'Diğer'
});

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

function createButton({ className, label, title, icon, onClick, pressed = false }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `appControlButton appButton appButton-icon ${className}`;
    button.title = title || label;
    button.setAttribute('aria-label', label);
    // The icons are constant markup from the shared inline-SVG set, never user content.
    button.innerHTML = icon;
    if (pressed) button.setAttribute('aria-pressed', 'true');
    return button;
}

// A single custom button; MapLibre renders it as its own control group, which is then moved
// into one of the variant groups in the control column.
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
    group.setAttribute('data-group', key);
    return group;
}

function safeQuery(root, selector) {
    if (!root || typeof root.querySelector !== 'function') return null;
    try {
        return root.querySelector(selector);
    } catch (error) {
        return null;
    }
}

function enhanceNativeButton(button, markup) {
    if (!button) return;
    const icon = safeQuery(button, '.maplibregl-ctrl-icon');
    if (icon) icon.innerHTML = markup;
}

function createPopoverButton({ key, label, icon, onClick, pressed }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mapControlPopoverButton';
    button.setAttribute('data-control', key);
    button.setAttribute('aria-label', label);
    if (pressed !== undefined) button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    // Constant markup from the shared icon set, never user content.
    button.innerHTML = `${icon}<span class="mapControlPopoverLabel">${label}</span><span class="mapControlPopoverCheck" aria-hidden="true">${iconSvg('success', 18)}</span>`;
    button.addEventListener('click', onClick);
    return button;
}

// Adds all map controls to the top-right corner. Returns a handle used to sync and remove them.
export function addMapControls(map, {
    container,
    labelsVisible = false,
    onLabelsToggle,
    onGeolocationMessage,
    onMenuOpenChange,
    onAbout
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
    if (navElement) {
        enhanceNativeButton(safeQuery(navElement, '.maplibregl-ctrl-zoom-in'), iconSvg('plus', 20));
        enhanceNativeButton(safeQuery(navElement, '.maplibregl-ctrl-zoom-out'), iconSvg('minus', 20));
        enhanceNativeButton(safeQuery(navElement, '.maplibregl-ctrl-compass'), iconSvg('north', 22));
    }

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
    if (locateElement) {
        enhanceNativeButton(safeQuery(locateElement, '.maplibregl-ctrl-geolocate'), iconSvg('location', 20));
    }

    // Full screen takes the side panel along with the map.
    controls.fullscreen = new maplibregl.FullscreenControl({ container });
    const fullscreenElement = appendAndCapture(controls.fullscreen);
    if (fullscreenElement) {
        enhanceNativeButton(
            safeQuery(fullscreenElement, '.maplibregl-ctrl-fullscreen, .maplibregl-ctrl-shrink'),
            `${iconSvg('maximize', 20, 'mapControlFullscreenIcon isMaximize')}${iconSvg('minimize', 20, 'mapControlFullscreenIcon isMinimize')}`
        );
    }

    let labelsMenuButton = null;
    const applyLabelsState = (visible) => {
        const next = Boolean(visible);
        if (controls.labels) controls.labels.setPressed(next);
        if (labelsMenuButton) {
            labelsMenuButton.setAttribute('aria-pressed', next ? 'true' : 'false');
            labelsMenuButton.classList.toggle('isActive', next);
        }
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
        icon: iconSvg('flatView', 20),
        onClick: showFlatView
    });
    const flatElement = appendAndCapture(controls.flatView);

    controls.homeView = new MapButtonControl({
        className: 'appControlButton-homeView',
        label: MAP_CONTROL_LABELS.homeView,
        title: MAP_CONTROL_LABELS.homeViewHint,
        icon: iconSvg('home', 20),
        onClick: showHomeView
    });
    const homeElement = appendAndCapture(controls.homeView);

    controls.labels = new MapButtonControl({
        className: 'appControlButton-labels',
        label: MAP_CONTROL_LABELS.labels,
        title: MAP_CONTROL_LABELS.labelsHint,
        icon: iconSvg('labels', 20),
        pressed: labelsVisible,
        onClick: toggleLabels
    });
    const labelsElement = appendAndCapture(controls.labels);

    // Build the grouped column inside MapLibre's top-right corner.
    const root = document.createElement('div');
    root.className = 'mapControlColumn';
    root.setAttribute('data-variant', 'complete');

    const nativeStore = document.createElement('div');
    nativeStore.className = 'mapControlNativeStore';
    nativeStore.hidden = true;
    root.appendChild(nativeStore);

    controlColumnCounter += 1;
    const popoverId = `mapControlMore-${controlColumnCounter}`;

    const more = document.createElement('div');
    more.className = 'mapControlMore';
    const moreButton = document.createElement('button');
    moreButton.type = 'button';
    moreButton.className = 'mapControlMoreButton appButton appButton-icon';
    moreButton.title = MAP_CONTROL_LABELS.moreShort;
    moreButton.setAttribute('aria-label', MAP_CONTROL_LABELS.more);
    moreButton.setAttribute('aria-expanded', 'false');
    moreButton.setAttribute('aria-controls', popoverId);
    moreButton.innerHTML = iconSvg('more', 20);
    more.appendChild(moreButton);

    const popover = document.createElement('div');
    popover.id = popoverId;
    popover.className = 'mapControlPopover';
    popover.setAttribute('role', 'group');
    popover.setAttribute('aria-label', MAP_CONTROL_LABELS.more);
    popover.hidden = true;

    const buttonNodes = {
        navigation: navElement,
        locate: locateElement,
        fullscreen: fullscreenElement,
        flatView: flatElement,
        homeView: homeElement,
        labels: labelsElement,
        more
    };

    const nativeButtons = {
        fullscreen: fullscreenElement ? safeQuery(fullscreenElement, '.maplibregl-ctrl-fullscreen, .maplibregl-ctrl-shrink') : null,
        compass: navElement ? safeQuery(navElement, '.maplibregl-ctrl-compass') : null,
        zoomIn: navElement ? safeQuery(navElement, '.maplibregl-ctrl-zoom-in') : null,
        zoomOut: navElement ? safeQuery(navElement, '.maplibregl-ctrl-zoom-out') : null
    };

    let currentVariant = 'complete';
    let pinnedVariant = null;
    let previousVariant = 'complete';
    let variantApplied = false;
    let groupNodes = [];
    const popoverButtons = [];

    const closeMenu = (restoreFocus = true) => {
        if (!menuOpen) return;
        menuOpen = false;
        popover.hidden = true;
        moreButton.setAttribute('aria-expanded', 'false');
        if (!removed && onMenuOpenChange) onMenuOpenChange(false);
        if (restoreFocus && !removed && moreButton && typeof moreButton.focus === 'function') {
            try { moreButton.focus(); } catch (error) { /* focus is best effort */ }
        }
    };

    const positionPopover = () => {
        if (typeof window === 'undefined') return;
        popover.style.top = '';
        popover.style.bottom = '';
        popover.style.right = '';
        if (typeof root.getBoundingClientRect !== 'function' || typeof popover.getBoundingClientRect !== 'function') return;
        const rootRect = root.getBoundingClientRect();
        const popRect = popover.getBoundingClientRect();
        const height = popRect.height || popover.offsetHeight || 0;
        if (!height) return;
        let topLimit = rootRect.top;
        let bottomLimit = (window.innerHeight || 0) - 8;
        try {
            const app = typeof root.closest === 'function' ? root.closest('.mapApp') : null;
            if (app && typeof window.getComputedStyle === 'function') {
                const style = window.getComputedStyle(app);
                const topVar = parseFloat(style.getPropertyValue('--layout-top-row-top'));
                const rowHeight = parseFloat(style.getPropertyValue('--layout-top-row-height')) || 44;
                const occupied = parseFloat(style.getPropertyValue('--layout-bottom-occupied'));
                if (Number.isFinite(topVar) && topVar > 0) topLimit = topVar;
                if (Number.isFinite(occupied) && occupied >= 0) {
                    bottomLimit = (window.innerHeight || 0) - occupied - 8;
                }
                // The popover opens to the left of the control rail, where a top-row position
                // would cover the search field and/or share button (spec 4.8). Start it below
                // the top row with an 8 px gap and clamp it to the remaining usable map.
                topLimit = Math.max(topLimit, topLimit + rowHeight + 8);
            }
        } catch (error) {
            // Fall back to the viewport bounds above.
        }
        const desired = Math.min(
            Math.max(rootRect.top, topLimit),
            Math.max(topLimit, bottomLimit - height)
        );
        const clampedTop = Math.min(
            Math.max(desired, topLimit),
            Math.max(topLimit, bottomLimit - height)
        );
        const maxTop = Math.max(0, bottomLimit - topLimit - height);
        const adjustedTop = Math.min(clampedTop, topLimit + maxTop);
        popover.style.top = `${Math.round(adjustedTop - rootRect.top)}px`;
        popover.style.right = 'calc(100% + 8px)';
        popover.style.maxHeight = `${Math.max(44, Math.round(bottomLimit - topLimit))}px`;
    };

    let menuOpen = false;
    let removed = false;
    const openMenu = () => {
        if (menuOpen || removed) return;
        menuOpen = true;
        popover.hidden = false;
        moreButton.setAttribute('aria-expanded', 'true');
        positionPopover();
        if (onMenuOpenChange) onMenuOpenChange(true);
        const first = popoverButtons.find(button => !button.hidden && !button.disabled);
        if (first && typeof first.focus === 'function') {
            try { first.focus(); } catch (error) { /* focus is best effort */ }
        }
    };

    const triggerNative = (button) => {
        if (button && typeof button.click === 'function') {
            button.click();
            return true;
        }
        return false;
    };

    const addItem = (key, label, icon, handler, pressed) => {
        const itemKey = key;
        const button = createPopoverButton({
            key: itemKey,
            label,
            icon,
            pressed,
            onClick: () => {
                closeMenu(false);
                handler();
            }
        });
        popoverButtons.push(button);
        if (pressed !== undefined && key !== 'fullscreen') {
            button.setAttribute('data-menu-toggle', 'true');
        }
        return button;
    };

    const rebuildPopover = (variant) => {
        while (popover.firstChild) popover.removeChild(popover.firstChild);
        popoverButtons.length = 0;
        labelsMenuButton = null;
        const items = [];
        const inRail = {
            zoom: variant === 'complete' || variant === 'compact' || variant === 'zoom',
            north: variant === 'complete' || variant === 'compact',
            locate: variant === 'complete' || variant === 'compact',
            fullscreen: variant === 'complete',
            home: variant === 'complete',
            flat: false,
            labels: variant === 'complete'
        };
        if (!inRail.zoom) {
            items.push(addItem('zoomIn', MAP_CONTROL_LABELS.zoomIn, iconSvg('plus', 20), () => {
                if (!triggerNative(nativeButtons.zoomIn)) {
                    triggerNative(safeQuery(navElement, '.maplibregl-ctrl-zoom-in'));
                }
            }));
            items.push(addItem('zoomOut', MAP_CONTROL_LABELS.zoomOut, iconSvg('minus', 20), () => {
                if (!triggerNative(nativeButtons.zoomOut)) {
                    triggerNative(safeQuery(navElement, '.maplibregl-ctrl-zoom-out'));
                }
            }));
        }
        if (!inRail.fullscreen) {
            items.push(addItem('fullscreen', MAP_CONTROL_LABELS.fullscreen, iconSvg('maximize', 20), () => {
                if (!triggerNative(nativeButtons.fullscreen)) {
                    const controlButton = safeQuery(fullscreenElement, '.maplibregl-ctrl-fullscreen, .maplibregl-ctrl-shrink');
                    triggerNative(controlButton);
                }
            }));
        }
        if (!inRail.home) {
            items.push(addItem('homeView', MAP_CONTROL_LABELS.homeView, iconSvg('home', 20), () => {
                showHomeView(map);
            }));
        }
        if (!inRail.flat) {
            items.push(addItem('flatView', MAP_CONTROL_LABELS.flatView, iconSvg('flatView', 20), () => {
                showFlatView(map);
            }));
        }
        if (!inRail.labels) {
            labelsMenuButton = addItem(
                'labels',
                MAP_CONTROL_LABELS.labels,
                iconSvg('labels', 20),
                toggleLabels,
                controls.labels ? controls.labels.pressed : false
            );
            items.push(labelsMenuButton);
        }
        if (!inRail.locate) {
            items.push(addItem('locate', MAP_CONTROL_LABELS.locate, iconSvg('location', 20), () => {
                if (controls.locate && typeof controls.locate.trigger === 'function') {
                    controls.locate.trigger();
                } else if (locateElement) {
                    triggerNative(safeQuery(locateElement, '.maplibregl-ctrl-geolocate'));
                }
            }));
        }
        if (!inRail.north) {
            items.push(addItem('north', MAP_CONTROL_LABELS.north, iconSvg('north', 20), () => {
                triggerNative(nativeButtons.compass);
            }));
        }
        items.push(addItem('about', MAP_CONTROL_LABELS.about, iconSvg('info', 20), () => {
            if (onAbout) onAbout();
        }));
        items.forEach(item => popover.appendChild(item));
        applyLabelsState(controls.labels ? controls.labels.pressed : false);
    };

    const detachNodes = () => {
        Object.keys(buttonNodes).forEach(key => {
            const node = buttonNodes[key];
            if (!node) return;
            // Keep the single native/custom control node in the DOM (hidden store) while it is
            // omitted from the rail so its MapLibre handlers stay alive.
            if (node.parentNode !== nativeStore) nativeStore.appendChild(node);
        });
        groupNodes.forEach(group => {
            if (group && group.parentNode) group.parentNode.removeChild(group);
        });
        groupNodes = [];
    };

    const addGroup = (key, nodes) => {
        const group = createGroup(key);
        nodes.forEach(node => {
            if (node) group.appendChild(node);
        });
        root.appendChild(group);
        groupNodes.push(group);
    };

    const applyVariant = (variant) => {
        const next = MAP_CONTROL_VARIANTS.includes(variant) ? variant : 'complete';
        if (variantApplied && next === currentVariant) return;
        if (next !== currentVariant) closeMenu(false);
        currentVariant = next;
        variantApplied = true;
        if (next !== 'hidden') previousVariant = next;
        root.setAttribute('data-variant', next);
        root.classList.toggle('isHidden', next === 'hidden');
        root.classList.toggle('isCollapsed', next !== 'complete');
        root.classList.toggle('isComplete', next === 'complete');
        root.classList.toggle('isCompact', next === 'compact');
        root.classList.toggle('isZoomOnly', next === 'zoom');
        root.classList.toggle('isMenuOnly', next === 'menu');
        detachNodes();
        if (next === 'complete') {
            addGroup('navigation', [navElement]);
            addGroup('view', [locateElement, fullscreenElement]);
            addGroup('extra', [homeElement, labelsElement, more]);
        } else if (next === 'compact') {
            addGroup('navigation', [navElement]);
            addGroup('secondary', [locateElement, more]);
        } else if (next === 'zoom') {
            addGroup('zoom', [navElement]);
            addGroup('more', [more]);
        } else if (next === 'menu') {
            addGroup('more', [more]);
        }
        if (next !== 'hidden') rebuildPopover(next);
        if (next === 'hidden') closeMenu(false);
    };

    moreButton.addEventListener('click', (event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (menuOpen) closeMenu(true);
        else openMenu();
    });

    // Popover lives on the root so the groups can clip their rounded corners without clipping
    // the menu.
    root.appendChild(popover);
    // Native controls start in the hidden store until the first variant is applied.
    [navElement, locateElement, fullscreenElement, flatElement, homeElement, labelsElement]
        .forEach(node => {
            if (node) nativeStore.appendChild(node);
        });
    // Remove any wrapper nodes appended by appendAndCapture; they are now owned by the store.
    if (corner) corner.appendChild(root);
    else if (controls.navigation && controls.navigation.container) {
        controls.navigation.container.appendChild(root);
    }

    const handleOutsidePointer = (event) => {
        if (!menuOpen) return;
        if (more.contains(event.target) || popover.contains(event.target)) return;
        closeMenu(false);
    };
    document.addEventListener('pointerdown', handleOutsidePointer);

    controls.setLabelsVisible = applyLabelsState;
    controls.setVariant = (variant) => {
        pinnedVariant = MAP_CONTROL_VARIANTS.includes(variant) ? variant : 'complete';
        applyVariant(pinnedVariant);
    };
    controls.setCollapsed = (collapsed) => {
        const next = Boolean(collapsed);
        if (pinnedVariant) {
            root.classList.toggle('isCollapsed', next);
            return;
        }
        applyVariant(next ? 'compact' : 'complete');
    };
    controls.setHidden = (hidden) => {
        const next = Boolean(hidden);
        if (pinnedVariant) {
            root.classList.toggle('isHidden', next);
            if (next) closeMenu(false);
            return;
        }
        if (next) applyVariant('hidden');
        else applyVariant(previousVariant || 'complete');
    };
    controls.closeMenu = closeMenu;
    controls.getVariant = () => currentVariant;
    controls.remove = () => {
        removed = true;
        closeMenu(false);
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

    applyVariant('complete');
    return controls;
}
