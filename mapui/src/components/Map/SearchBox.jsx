import React from 'react';
import './SearchBox.css';
import Icon from './Icon';
import { preparePlaces, searchPrepared } from '../../services/searchService';
import {
    loadCorePlaces,
    loadStreetPlaces,
    placeContext
} from '../../services/gazetteerService';
import { COVERAGE, coverage } from '../../utils/layerCoverage';
import { formatYearLabel } from '../../data/layers';

const LISTBOX_ID = 'place-search-listbox';
const optionId = index => `place-search-option-${index}`;
const SEARCH_DEBOUNCE_MS = 80;
const STREETS_QUERY_LENGTH = 3;
const MAX_RESULTS = 12;

export const SEARCH_PLACEHOLDER = 'Mahalle, semt veya yer ara';
export const SEARCH_PLACEHOLDER_SHORT = 'Yer ara';
export const SEARCH_ARIA_LABEL = "Ankara'da yer ara";
export const SEARCH_FIELD_COMPACT_WIDTH = 260;
export const SEARCH_LOADING_TEXT = 'Yer adları yükleniyor…';
export const SEARCH_STREETS_LOADING_TEXT = 'Sokaklar aranıyor…';
export const SEARCH_LOAD_ERROR_TEXT = 'Yer adları yüklenemedi.';
export const SEARCH_STREETS_UNAVAILABLE_TEXT = 'Sokak sonuçları şu anda gösterilemiyor.';
export const SEARCH_RETRY_LABEL = 'Tekrar dene';
export const SEARCH_TODAY_LABEL = 'Bugün';
export const SEARCH_TODAY_ARIA_LABEL = 'Bugün uydu görüntüsünü göster';
export const SEARCH_UNKNOWN_COVERAGE_DESCRIPTION = 'Bu konumu kapsayıp kapsamadığı bilinmiyor.';
export const SEARCH_RESULTS_MAX_HEIGHT = 320;
export const SEARCH_RESULTS_USABLE_FRACTION = 0.4;
export const SEARCH_RESULT_ROW_HEIGHT = 56;

// Fits only complete measured rows inside the available list height so results never end
// mid-row (for example 224 px for four rows or 280 px for five at default sizing).
export function completeRowsHeight({ rowHeights = [], available = 0, fallbackRowHeight = SEARCH_RESULT_ROW_HEIGHT } = {}) {
    const limit = Math.max(0, Number(available) || 0);
    if (limit <= 0) return 0;
    const heights = Array.isArray(rowHeights)
        ? rowHeights.map(value => Number(value)).filter(value => Number.isFinite(value) && value > 0)
        : [];
    if (heights.length === 0) {
        const row = Math.max(1, Number(fallbackRowHeight) || SEARCH_RESULT_ROW_HEIGHT);
        return Math.max(0, Math.floor(limit / row)) * row;
    }
    let total = 0;
    for (const height of heights) {
        if (total + height > limit + 0.5) break;
        total += height;
    }
    return Math.floor(total);
}

export function noResultsMessage(query) {
    return `“${String(query || '').trim()}” için yer bulunamadı.`;
}

export function searchPlaceholder(width) {
    const numeric = Number(width);
    return Number.isFinite(numeric) && numeric > 0 && numeric < SEARCH_FIELD_COMPACT_WIDTH
        ? SEARCH_PLACEHOLDER_SHORT
        : SEARCH_PLACEHOLDER;
}

// Maximum visible height of the results list: min(320 px, 40% of usable viewport height,
// available collision-free space) (spec 6.2).
export function searchResultsMaxHeight({ usableHeight = 0, availableSpace = Infinity } = {}) {
    const usable = Math.max(0, Number(usableHeight) || 0);
    const fraction = usable * SEARCH_RESULTS_USABLE_FRACTION;
    const available = Number.isFinite(availableSpace) ? Math.max(0, Number(availableSpace)) : Infinity;
    const limit = Math.min(SEARCH_RESULTS_MAX_HEIGHT, fraction, available);
    return Math.max(0, Math.floor(Number.isFinite(limit) ? limit : SEARCH_RESULTS_MAX_HEIGHT));
}

export function stepActiveResult({ activeIndex = -1, count = 0, direction = 1, open = false } = {}) {
    const total = Math.max(0, Math.floor(Number(count) || 0));
    if (total === 0) return -1;
    const index = Number.isFinite(Number(activeIndex)) ? Math.floor(Number(activeIndex)) : -1;
    if (!open || index < 0) return direction >= 0 ? 0 : total - 1;
    return (index + (direction >= 0 ? 1 : -1) + total) % total;
}

export function placeHeading(place) {
    if (!place) return '';
    const context = placeContext(place);
    const separator = ' · ';
    const index = context.indexOf(separator);
    const location = index >= 0 ? context.slice(index + separator.length) : '';
    return location ? `${place.name} · ${location}` : place.name;
}

export function searchStatusAnnouncement({
    open = false,
    query = '',
    resultCount = 0,
    coreStatus = 'idle',
    streetsStatus = 'idle'
} = {}) {
    const trimmed = String(query || '').trim();
    if (coreStatus === 'loading') return SEARCH_LOADING_TEXT;
    if (coreStatus === 'error' && streetsStatus !== 'ready') return SEARCH_LOAD_ERROR_TEXT;
    if (!open || !trimmed) return '';
    if (resultCount > 0) return `${resultCount} sonuç bulundu.`;
    if (streetsStatus === 'loading') return SEARCH_STREETS_LOADING_TEXT;
    if (streetsStatus === 'error') {
        return `${noResultsMessage(trimmed)} ${SEARCH_STREETS_UNAVAILABLE_TEXT}`;
    }
    return noResultsMessage(trimmed);
}

export function chipLabelFor(layer, yearCounts = {}) {
    if (!layer) return '';
    const shortName = layer.shortName || layer.displayName || '';
    const hasYear = typeof layer.year === 'number' && Number.isFinite(layer.year);
    if (!hasYear) return shortName;
    const count = yearCounts[layer.year] || 1;
    const yearLabel = formatYearLabel(layer.year, Boolean(layer.yearApproximate));
    if (count <= 1) return yearLabel;
    const yearDigits = String(layer.year);
    if (shortName.includes(yearLabel)) return shortName;
    if (shortName.includes(yearDigits)) {
        return layer.yearApproximate && !shortName.includes('~')
            ? shortName.replace(yearDigits, `~${yearDigits}`)
            : shortName;
    }
    return `${yearLabel} ${shortName}`;
}

export function countYears(layers = []) {
    const counts = {};
    layers.forEach(layer => {
        if (!layer || typeof layer.year !== 'number' || !Number.isFinite(layer.year)) return;
        counts[layer.year] = (counts[layer.year] || 0) + 1;
    });
    return counts;
}

class SearchBox extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            query: '',
            results: [],
            open: false,
            activeIndex: -1,
            selectedPlace: null,
            selectedHidden: false,
            dataStatus: 'idle',
            streetsStatus: 'idle',
            compactPlaceholder: false,
            listMaxHeight: null
        };
        this.container = null;
        this.inputRow = null;
        this.input = null;
        this.listRef = null;
        this.corePlaces = [];
        this.searchIndex = [];
        this.debounceTimer = null;
        this.unmounted = false;
        this.attributionReported = false;
        this.resizeObserver = null;
        this.visualViewport = null;
        this.lastListboxOpen = false;
        this.lastOverlayOpen = false;
    }

    componentDidMount() {
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('pointerdown', this.handleOutsideClick);
            if (typeof window === 'undefined' || typeof window.PointerEvent === 'undefined') {
                document.addEventListener('mousedown', this.handleOutsideClick);
            }
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('resize', this.handleResize);
            this.visualViewport = window.visualViewport || null;
            if (this.visualViewport && typeof this.visualViewport.addEventListener === 'function') {
                this.visualViewport.addEventListener('resize', this.handleResize);
                this.visualViewport.addEventListener('scroll', this.handleResize);
            }
        }
        if (typeof ResizeObserver !== 'undefined' && this.container) {
            this.resizeObserver = new ResizeObserver(() => this.handleResize());
            this.resizeObserver.observe(this.container);
        }
        this.measurePlaceholder();
        this.notifyOpenChanges();
    }

    componentDidUpdate(prevProps, prevState) {
        this.notifyOpenChanges();
        this.measurePlaceholder();
        if (this.state.open || this.statusSurfaceVisible()) {
            this.measureListHeight();
        }
        if (this.state.open && (prevState.open !== this.state.open
            || prevState.results !== this.state.results
            || prevState.query !== this.state.query)) {
            this.scrollActiveIntoView();
        }
        if (this.state.activeIndex !== prevState.activeIndex && this.state.open) {
            this.scrollActiveIntoView();
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('pointerdown', this.handleOutsideClick);
            document.removeEventListener('mousedown', this.handleOutsideClick);
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('resize', this.handleResize);
        }
        if (this.visualViewport && typeof this.visualViewport.removeEventListener === 'function') {
            this.visualViewport.removeEventListener('resize', this.handleResize);
            this.visualViewport.removeEventListener('scroll', this.handleResize);
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
    }

    handleResize = () => {
        if (this.unmounted) return;
        this.measurePlaceholder();
        if (this.state.open) this.measureListHeight();
    }

    measurePlaceholder() {
        const container = this.container;
        if (!container || typeof container.getBoundingClientRect !== 'function') return;
        const rect = container.getBoundingClientRect();
        if (!rect || !(rect.width > 0)) return;
        const compact = rect.width < SEARCH_FIELD_COMPACT_WIDTH;
        if (compact !== this.state.compactPlaceholder) {
            this.setState({ compactPlaceholder: compact });
        }
    }

    measureListHeight() {
        const row = this.inputRow;
        if (!row || typeof row.getBoundingClientRect !== 'function') return;
        if (typeof document === 'undefined') return;
        const rowRect = row.getBoundingClientRect();
        if (!rowRect || !(rowRect.height > 0)) return;
        const app = this.container && typeof this.container.closest === 'function'
            ? this.container.closest('.mapApp')
            : null;
        let style = null;
        if (app && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
            try {
                style = window.getComputedStyle(app);
            } catch (error) {
                style = null;
            }
        }
        const readPx = name => {
            if (!style) return 0;
            const value = parseFloat(style.getPropertyValue(name));
            return Number.isFinite(value) ? value : 0;
        };
        const visual = typeof window !== 'undefined' ? window.visualViewport : null;
        const viewportHeight = (visual && visual.height)
            || (typeof window !== 'undefined' ? window.innerHeight : 0)
            || readPx('--layout-viewport-height');
        if (!(viewportHeight > 0)) return;
        const streetsStatus = this.state.streetsStatus;
        const footerReserve = streetsStatus === 'loading' || streetsStatus === 'error' ? 32 : 0;
        const layoutRaw = style ? style.getPropertyValue('--layout-search-results-max-height') : '';
        const layoutMax = parseFloat(layoutRaw);
        let baseMaxHeight;
        if (Number.isFinite(layoutMax)) {
            // The layout model already limits results to available space above the bottom
            // surface, credits, timeline trigger, contextual surfaces and compare handle.
            baseMaxHeight = layoutMax;
        } else {
            const safeBottom = readPx('--layout-safe-bottom');
            const usableHeight = Math.max(0, viewportHeight - safeBottom);
            const bottomOccupied = readPx('--layout-bottom-occupied');
            const bottomEdge = viewportHeight - bottomOccupied - 52;
            const availableSpace = Math.max(
                0,
                bottomEdge - (rowRect.bottom + 8) - 8 - footerReserve
            );
            baseMaxHeight = searchResultsMaxHeight({ usableHeight, availableSpace });
        }
        // Account for the optional streets status note inside the dropdown, then trim to whole
        // measured rows so the list never cuts a result mid-line.
        const available = Math.max(0, Math.floor(baseMaxHeight - footerReserve));
        let rowHeights = [];
        const list = this.listRef;
        if (list && list.children && list.children.length > 0) {
            rowHeights = Array.prototype.map.call(list.children, child => {
                if (!child || typeof child.getBoundingClientRect !== 'function') return 0;
                return child.getBoundingClientRect().height;
            });
        }
        const maxHeight = completeRowsHeight({ rowHeights, available });
        if (maxHeight !== this.state.listMaxHeight) {
            this.setState({ listMaxHeight: maxHeight });
        }
    }

    statusSurfaceVisible() {
        const { open, results, query, dataStatus, streetsStatus } = this.state;
        const coreLoading = dataStatus === 'loading';
        const coreError = dataStatus === 'error' && streetsStatus !== 'ready';
        if (coreLoading || coreError) return true;
        return open && results.length === 0 && Boolean(query.trim());
    }

    notifyOpenChanges() {
        const listboxOpen = Boolean(this.state.open);
        if (listboxOpen !== this.lastListboxOpen) {
            this.lastListboxOpen = listboxOpen;
            if (this.props.onListboxOpenChange) this.props.onListboxOpenChange(listboxOpen);
        }
        const overlayOpen = listboxOpen
            || this.statusSurfaceVisible()
            || Boolean(this.state.selectedPlace && !this.state.selectedHidden);
        if (overlayOpen !== this.lastOverlayOpen) {
            this.lastOverlayOpen = overlayOpen;
            if (this.props.onOverlayChange) this.props.onOverlayChange(overlayOpen);
        }
    }

    handleOutsideClick = (event) => {
        if (!this.state.open) return;
        if (this.container && !this.container.contains(event.target)) {
            this.setState(state => ({
                open: false,
                activeIndex: -1,
                query: state.selectedPlace ? state.selectedPlace.name : state.query,
                selectedHidden: state.selectedPlace ? false : state.selectedHidden
            }));
        }
    }

    startLoading = () => {
        const { dataStatus } = this.state;
        if (dataStatus === 'loading' || dataStatus === 'ready') return;
        this.setState({ dataStatus: 'loading' });
        loadCorePlaces()
            .then(core => {
                if (this.unmounted) return;
                this.corePlaces = core.places;
                this.searchIndex = preparePlaces(core.places);
                this.setState({ dataStatus: 'ready' }, () => {
                    if (!this.attributionReported) {
                        this.attributionReported = true;
                        if (this.props.onGazetteerLoaded) this.props.onGazetteerLoaded();
                    }
                    if (this.state.query.trim()) this.runSearch();
                });
                this.loadStreets();
            })
            .catch(() => {
                if (!this.unmounted) this.setState({ dataStatus: 'error' });
            });
    }

    loadStreets = () => {
        const { streetsStatus } = this.state;
        if (streetsStatus === 'loading' || streetsStatus === 'ready') return;
        this.setState({ streetsStatus: 'loading' });
        loadStreetPlaces()
            .then(streets => {
                if (this.unmounted) return;
                this.searchIndex = preparePlaces([...this.corePlaces, ...streets.places]);
                this.setState({ streetsStatus: 'ready' }, () => {
                    if (this.state.query.trim()) this.runSearch();
                });
            })
            .catch(() => {
                if (!this.unmounted) this.setState({ streetsStatus: 'error' });
            });
    }

    handleRetryCore = () => {
        if (this.state.dataStatus !== 'error') return;
        this.setState({ dataStatus: 'idle', streetsStatus: 'idle' }, () => this.startLoading());
    }

    handleRetryStreets = () => {
        if (this.state.streetsStatus !== 'error') return;
        this.setState({ streetsStatus: 'idle' }, () => this.loadStreets());
    }

    handleFocus = () => {
        this.startLoading();
        const place = this.state.selectedPlace;
        if (place && this.state.selectedHidden && this.state.query.trim() === place.name) {
            this.setState({ selectedHidden: false });
        }
    }

    scheduleSearch = (delay = SEARCH_DEBOUNCE_MS) => {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.debounceTimer = null;
            this.runSearch();
        }, delay);
    }

    runSearch = () => {
        if (this.unmounted) return;
        const { query } = this.state;
        const trimmed = query.trim();
        if (!trimmed) {
            this.setState({ results: [], activeIndex: -1 });
            return;
        }
        const results = searchPrepared(this.searchIndex, trimmed, { maxResults: MAX_RESULTS });
        this.setState(state => {
            if (state.query !== query) return null;
            return {
                results,
                activeIndex: results.length > 0 ? 0 : -1
            };
        });
    }

    handleChange = (event) => {
        const query = event.target.value;
        const trimmed = query.trim();
        if (this.state.dataStatus === 'idle') this.startLoading();
        if (trimmed.length >= STREETS_QUERY_LENGTH && this.state.dataStatus === 'ready') {
            this.loadStreets();
        }
        if (!trimmed) {
            if (this.debounceTimer) {
                clearTimeout(this.debounceTimer);
                this.debounceTimer = null;
            }
            this.setState(state => ({
                query,
                results: [],
                open: false,
                activeIndex: -1,
                selectedHidden: state.selectedPlace ? false : state.selectedHidden
            }));
            return;
        }
        this.setState(state => ({
            query,
            open: true,
            activeIndex: -1,
            // A new search hides the selected-place panel until it is canceled or resolved.
            selectedHidden: state.selectedPlace ? true : state.selectedHidden
        }));
        this.scheduleSearch(SEARCH_DEBOUNCE_MS);
    }

    choosePlace = (place) => {
        if (!place) return;
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
        if (this.input && typeof this.input.blur === 'function') {
            this.input.blur();
        }
        this.setState({
            query: place.name,
            results: [],
            open: false,
            activeIndex: -1,
            selectedPlace: place,
            selectedHidden: false
        });
        if (this.props.onSelectPlace) this.props.onSelectPlace(place);
    }

    clearPlace = () => {
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
        this.setState({
            query: '',
            results: [],
            open: false,
            activeIndex: -1,
            selectedPlace: null,
            selectedHidden: false
        });
        if (this.props.onClearPlace) this.props.onClearPlace();
    }

    scrollActiveIntoView() {
        const list = this.listRef;
        const index = this.state.activeIndex;
        if (!list || index < 0 || !list.children || !list.children[index]) return;
        const option = list.children[index];
        if (typeof list.getBoundingClientRect !== 'function'
            || typeof option.getBoundingClientRect !== 'function') return;
        const listRect = list.getBoundingClientRect();
        const optionRect = option.getBoundingClientRect();
        if (!listRect || !optionRect) return;
        if (optionRect.top < listRect.top) {
            list.scrollTop -= (listRect.top - optionRect.top);
        } else if (optionRect.bottom > listRect.bottom) {
            list.scrollTop += (optionRect.bottom - listRect.bottom);
        }
    }

    handleKeyDown = (event) => {
        const { open, results, activeIndex } = this.state;
        if (event.key === 'ArrowDown') {
            if (results.length === 0) return;
            event.preventDefault();
            const next = stepActiveResult({
                activeIndex,
                count: results.length,
                direction: 1,
                open
            });
            this.setState({ open: true, activeIndex: next });
        } else if (event.key === 'ArrowUp') {
            if (results.length === 0) return;
            event.preventDefault();
            const next = stepActiveResult({
                activeIndex,
                count: results.length,
                direction: -1,
                open
            });
            this.setState({ open: true, activeIndex: next });
        } else if (event.key === 'Enter') {
            if (open && activeIndex >= 0 && results[activeIndex]) {
                event.preventDefault();
                this.choosePlace(results[activeIndex]);
            }
        }
    }

    // Called by the map's single Escape handler when the results list is open.
    hasOpenListbox = () => Boolean(this.state.open)

    handleEscape = () => {
        const { open, selectedPlace, query } = this.state;
        if (open) {
            this.setState(state => ({
                open: false,
                activeIndex: -1,
                query: state.selectedPlace ? state.selectedPlace.name : state.query,
                selectedHidden: state.selectedPlace ? false : state.selectedHidden
            }));
            return true;
        }
        if (selectedPlace || query) {
            this.clearPlace();
            return true;
        }
        return false;
    }

    handleChipClick = (layer) => {
        if (this.props.onEnableLayer) this.props.onEnableLayer(layer.id, { zoom: false });
        if (this.props.onSetActiveYear) this.props.onSetActiveYear(layer.year);
        // The chosen historical imagery dismisses the panel; the map pin stays.
        this.setState({ selectedHidden: true });
    }

    availableLayers(place) {
        const { layers = [], getKnownBounds } = this.props;
        return layers
            .map(layer => {
                const knownBounds = getKnownBounds ? getKnownBounds(layer.id) : null;
                const result = coverage(layer, { point: place.center, knownBounds });
                return { layer, coverage: result };
            })
            .filter(item => item.coverage !== COVERAGE.OUTSIDE)
            .sort((a, b) => {
                const aYear = typeof a.layer.year === 'number' && Number.isFinite(a.layer.year) ? a.layer.year : Infinity;
                const bYear = typeof b.layer.year === 'number' && Number.isFinite(b.layer.year) ? b.layer.year : Infinity;
                if (aYear !== bYear) return aYear - bYear;
                return String(a.layer.displayName).localeCompare(String(b.layer.displayName), 'tr');
            });
    }

    statusAnnouncementText() {
        const { open, query, results, dataStatus, streetsStatus } = this.state;
        return searchStatusAnnouncement({
            open,
            query,
            resultCount: results.length,
            coreStatus: dataStatus,
            streetsStatus
        });
    }

    renderDropdown() {
        const { open, results, activeIndex, query, dataStatus, streetsStatus, listMaxHeight } = this.state;
        const trimmed = query.trim();
        const coreLoading = dataStatus === 'loading';
        const coreError = dataStatus === 'error' && streetsStatus !== 'ready';
        const showResults = open && results.length > 0;
        if (!showResults && !coreLoading && !coreError && !(open && trimmed)) return null;
        if (showResults) {
            const listStyle = listMaxHeight !== null
                ? { maxHeight: `${Math.max(0, listMaxHeight)}px` }
                : undefined;
            return (
                <div className="searchDropdown">
                    <ul
                        id={LISTBOX_ID}
                        ref={el => { this.listRef = el; }}
                        role="listbox"
                        className="searchList"
                        aria-label="Yer arama sonuçları"
                        style={listStyle}>
                        {results.map((place, index) => {
                            const context = placeContext(place);
                            return (
                                <li
                                    key={`${place.osm || place.name}-${index}`}
                                    id={optionId(index)}
                                    role="option"
                                    aria-selected={index === activeIndex}
                                    className={`searchOption${index === activeIndex ? ' isActive' : ''}`}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => this.choosePlace(place)}
                                    onMouseEnter={() => this.setState({ activeIndex: index })}>
                                    <span className="searchOptionIcon" aria-hidden="true">
                                        <Icon name="location" size={18} />
                                    </span>
                                    <span className="searchOptionBody">
                                        <span className="searchOptionName">{place.name}</span>
                                        {context && context !== 'Yer' && (
                                            <span className="searchOptionContext">{context}</span>
                                        )}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                    {streetsStatus === 'loading' && (
                        <div className="searchSurfaceNote">{SEARCH_STREETS_LOADING_TEXT}</div>
                    )}
                    {streetsStatus === 'error' && (
                        <div className="searchSurfaceNote searchSurfaceNoteError">
                            <span>{SEARCH_STREETS_UNAVAILABLE_TEXT}</span>
                            <button
                                type="button"
                                className="searchRetryLink"
                                onClick={this.handleRetryStreets}>
                                {SEARCH_RETRY_LABEL}
                            </button>
                        </div>
                    )}
                </div>
            );
        }

        if (coreLoading) {
            return (
                <div className="searchDropdown">
                    <div id={LISTBOX_ID} role="listbox" className="searchEmpty" aria-label="Yer arama sonuçları">
                        {SEARCH_LOADING_TEXT}
                    </div>
                </div>
            );
        }
        if (coreError) {
            return (
                <div className="searchDropdown">
                    <div id={LISTBOX_ID} role="listbox" className="searchEmpty searchEmptyError" aria-label="Yer arama sonuçları">
                        <span>{SEARCH_LOAD_ERROR_TEXT}</span>
                        <button
                            type="button"
                            className="searchRetryButton"
                            onClick={this.handleRetryCore}>
                            {SEARCH_RETRY_LABEL}
                        </button>
                    </div>
                </div>
            );
        }
        if (!trimmed) return null;
        if (streetsStatus === 'loading') {
            return (
                <div className="searchDropdown">
                    <div id={LISTBOX_ID} role="listbox" className="searchEmpty" aria-label="Yer arama sonuçları">
                        {SEARCH_STREETS_LOADING_TEXT}
                    </div>
                </div>
            );
        }
        return (
            <div className="searchDropdown">
                <div id={LISTBOX_ID} role="listbox" className="searchEmpty" aria-label="Yer arama sonuçları">
                    <span>{noResultsMessage(trimmed)}</span>
                    {streetsStatus === 'error' && (
                        <span className="searchEmptyNote">
                            {SEARCH_STREETS_UNAVAILABLE_TEXT}{' '}
                            <button
                                type="button"
                                className="searchRetryLink"
                                onClick={this.handleRetryStreets}>
                                {SEARCH_RETRY_LABEL}
                            </button>
                        </span>
                    )}
                </div>
            </div>
        );
    }

    renderSelectedPlace() {
        const { selectedPlace: place, selectedHidden } = this.state;
        if (!place || selectedHidden) return null;
        const { openLayers = [] } = this.props;
        const available = this.availableLayers(place);
        const yearCounts = countYears(available.map(item => item.layer));
        const heading = placeHeading(place);

        return (
            <section className="searchResultPanel" aria-label={`${place.name} seçili konum`}>
                <div className="searchResultHeader">
                    <h2 className="searchResultName">{heading}</h2>
                    <button
                        type="button"
                        className="searchResultClear appButton appButton-icon"
                        onClick={this.clearPlace}
                        aria-label="Seçili konumu temizle">
                        <Icon name="close" size={20} />
                    </button>
                </div>
                <p className="searchResultTitle">Bu konumdaki görüntüler</p>
                <div className="searchChips" role="group" aria-label={`${place.name} için kullanılabilir görüntüler`}>
                    {available.map(({ layer, coverage: cov }) => {
                        const isOpen = openLayers.includes(layer.id);
                        const label = chipLabelFor(layer, yearCounts);
                        const unknown = cov === COVERAGE.UNKNOWN;
                        const aria = `${layer.displayName} görüntüsünü göster`
                            + (isOpen ? ', açık' : '')
                            + (unknown ? `. ${SEARCH_UNKNOWN_COVERAGE_DESCRIPTION}` : '');
                        return (
                            <button
                                key={layer.id}
                                type="button"
                                className={`searchChip${isOpen ? ' isOpen' : ''}${unknown ? ' isUnknown' : ''}`}
                                aria-pressed={isOpen}
                                aria-label={aria}
                                title={unknown ? SEARCH_UNKNOWN_COVERAGE_DESCRIPTION : layer.displayName}
                                onClick={() => this.handleChipClick(layer)}>
                                {label}
                                {unknown && <span className="searchChipHint" aria-hidden="true">?</span>}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        className="searchChip searchChipToday"
                        aria-label={SEARCH_TODAY_ARIA_LABEL}
                        onClick={() => this.props.onShowToday && this.props.onShowToday()}>
                        {SEARCH_TODAY_LABEL}
                    </button>
                </div>
                {available.length === 0 && (
                    <p className="searchHint">Bu konum için katalogda tarihî görüntü bulunmuyor.</p>
                )}
            </section>
        );
    }

    render() {
        const { query, open, results, activeIndex, compactPlaceholder } = this.state;
        const activeDescendant = open && activeIndex >= 0 && results[activeIndex]
            ? optionId(activeIndex)
            : undefined;
        const panelClass = this.props.panelOpen ? ' hasSidePanel' : ' noSidePanel';
        const statusText = this.statusAnnouncementText();
        return (
            <div className={`searchBox${panelClass}`} ref={el => { this.container = el; }}>
                <div className="searchInputRow" ref={el => { this.inputRow = el; }}>
                    <Icon name="search" className="searchIcon" />
                    <input
                        ref={el => { this.input = el; }}
                        type="text"
                        role="combobox"
                        className="searchInput"
                        aria-label={SEARCH_ARIA_LABEL}
                        aria-autocomplete="list"
                        aria-expanded={open}
                        aria-controls={LISTBOX_ID}
                        aria-activedescendant={activeDescendant}
                        placeholder={compactPlaceholder ? SEARCH_PLACEHOLDER_SHORT : SEARCH_PLACEHOLDER}
                        autoComplete="off"
                        spellCheck="false"
                        value={query}
                        onFocus={this.handleFocus}
                        onChange={this.handleChange}
                        onKeyDown={this.handleKeyDown} />
                    {query && (
                        <button
                            type="button"
                            className="searchClear appButton appButton-icon"
                            onClick={this.clearPlace}
                            aria-label="Aramayı temizle">
                            <Icon name="close" size={20} />
                        </button>
                    )}
                </div>
                {this.renderDropdown()}
                {this.renderSelectedPlace()}
                <div className="srOnly" role="status" aria-live="polite" aria-atomic="true">
                    {statusText}
                </div>
            </div>
        );
    }
}

export default SearchBox;
