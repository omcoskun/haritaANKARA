import React from 'react';
import './SearchBox.css';
import { preparePlaces, searchPrepared } from '../../services/searchService';
import {
    loadCorePlaces,
    loadStreetPlaces,
    placeContext
} from '../../services/gazetteerService';
import { COVERAGE, COVERAGE_UNKNOWN_HINT, coverage } from '../../utils/layerCoverage';
import { formatYearLabel } from '../../data/layers';

const LISTBOX_ID = 'place-search-listbox';
const optionId = index => `place-search-option-${index}`;
const SEARCH_DEBOUNCE_MS = 80;
const STREETS_QUERY_LENGTH = 3;
const MAX_RESULTS = 12;
const LOADING_TEXT = 'Yer adları yükleniyor…';
const LOAD_ERROR_TEXT = 'Yer adları yüklenemedi.';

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
            dataStatus: 'idle',
            streetsStatus: 'idle'
        };
        this.container = null;
        this.input = null;
        this.corePlaces = [];
        this.searchIndex = [];
        this.debounceTimer = null;
        this.unmounted = false;
        this.attributionReported = false;
    }

    componentDidMount() {
        document.addEventListener('mousedown', this.handleOutsideClick);
    }

    componentWillUnmount() {
        this.unmounted = true;
        document.removeEventListener('mousedown', this.handleOutsideClick);
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
    }

    handleOutsideClick = (event) => {
        if (!this.state.open) return;
        if (this.container && !this.container.contains(event.target)) {
            this.setState({ open: false, activeIndex: -1 });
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

    handleFocus = () => {
        this.startLoading();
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
            this.setState({ query, results: [], open: false, activeIndex: -1 });
            return;
        }
        this.setState({ query, open: true, activeIndex: -1 });
        this.scheduleSearch(SEARCH_DEBOUNCE_MS);
    }

    choosePlace = (place) => {
        if (!place) return;
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
        this.setState({
            query: place.name,
            results: [],
            open: false,
            activeIndex: -1,
            selectedPlace: place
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
            selectedPlace: null
        });
        if (this.props.onClearPlace) this.props.onClearPlace();
    }

    handleKeyDown = (event) => {
        const { open, results, activeIndex } = this.state;
        if (event.key === 'ArrowDown') {
            if (results.length === 0) return;
            event.preventDefault();
            const next = open && activeIndex >= 0 ? (activeIndex + 1) % results.length : 0;
            this.setState({ open: true, activeIndex: next });
        } else if (event.key === 'ArrowUp') {
            if (results.length === 0) return;
            event.preventDefault();
            const next = open && activeIndex >= 0
                ? (activeIndex - 1 + results.length) % results.length
                : results.length - 1;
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
            this.setState({ open: false, activeIndex: -1 });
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

    isLoading() {
        const { dataStatus, streetsStatus } = this.state;
        return dataStatus === 'loading' || (dataStatus === 'ready' && streetsStatus === 'loading');
    }

    renderResults() {
        const { open, results, activeIndex, query, dataStatus, streetsStatus } = this.state;
        if (!open) return null;
        const loading = dataStatus === 'loading' || (streetsStatus === 'loading' && results.length === 0);
        return (
            <div className="searchDropdown">
                {results.length > 0 ? (
                    <ul id={LISTBOX_ID} role="listbox" className="searchList" aria-label="Yer arama sonuçları">
                        {results.map((place, index) => (
                            <li
                                key={`${place.osm || place.name}-${index}`}
                                id={optionId(index)}
                                role="option"
                                aria-selected={index === activeIndex}
                                className={`searchOption${index === activeIndex ? ' isActive' : ''}`}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => this.choosePlace(place)}
                                onMouseEnter={() => this.setState({ activeIndex: index })}>
                                <span className="searchOptionName">{place.name}</span>
                                <span className="searchOptionContext">{placeContext(place)}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div id={LISTBOX_ID} role="listbox" className="searchEmpty" aria-label="Yer arama sonuçları">
                        <div role="status">
                            {loading
                                ? LOADING_TEXT
                                : dataStatus === 'error' && streetsStatus !== 'ready'
                                    ? LOAD_ERROR_TEXT
                                    : query.trim() ? `“${query.trim()}” için yer bulunamadı.` : ''}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    renderSelectedPlace() {
        const place = this.state.selectedPlace;
        if (!place) return null;
        const { openLayers = [] } = this.props;
        const available = this.availableLayers(place);
        const yearCounts = countYears(available.map(item => item.layer));
        const hasUnknown = available.some(item => item.coverage === COVERAGE.UNKNOWN);

        return (
            <div className="searchResultPanel">
                <div className="searchResultHeader">
                    <div>
                        <strong className="searchResultName">{place.name}</strong>
                        <span className="searchResultKind">{placeContext(place)}</span>
                    </div>
                    <button
                        type="button"
                        className="searchResultClear"
                        onClick={this.clearPlace}
                        aria-label="Seçili konumu temizle">
                        ×
                    </button>
                </div>
                <p className="searchResultTitle">Bu konum için kullanılabilir görüntüler</p>
                <div className="searchChips" role="group" aria-label={`${place.name} için kullanılabilir görüntüler`}>
                    {available.map(({ layer, coverage: cov }) => {
                        const isOpen = openLayers.includes(layer.id);
                        const label = chipLabelFor(layer, yearCounts);
                        const unknown = cov === COVERAGE.UNKNOWN;
                        const aria = `${layer.displayName} görüntüsünü göster`
                            + (unknown ? ` (${COVERAGE_UNKNOWN_HINT.toLowerCase()})` : '')
                            + (isOpen ? ', açık' : '');
                        return (
                            <button
                                key={layer.id}
                                type="button"
                                className={`searchChip${isOpen ? ' isOpen' : ''}${unknown ? ' isUnknown' : ''}`}
                                aria-pressed={isOpen}
                                aria-label={aria}
                                title={unknown ? `${COVERAGE_UNKNOWN_HINT}; bu görüntü konumu kapsıyor olabilir.` : layer.displayName}
                                onClick={() => this.handleChipClick(layer)}>
                                {label}
                                {unknown && <span className="searchChipHint" aria-hidden="true">?</span>}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        className="searchChip searchChipToday"
                        aria-label="Günümüz uydu görüntüsünü göster"
                        onClick={() => this.props.onShowToday && this.props.onShowToday()}>
                        Günümüz
                    </button>
                </div>
                {available.length === 0 && (
                    <p className="searchHint">Bu konum için katalogda tarihî görüntü bulunmuyor.</p>
                )}
                {hasUnknown && (
                    <p className="searchHint">
                        “?” işaretli görüntülerin kapsamı henüz bilinmiyor; bu konumu kapsıyor olabilirler.
                    </p>
                )}
            </div>
        );
    }

    render() {
        const { query, open, results, activeIndex, dataStatus, streetsStatus } = this.state;
        const activeDescendant = open && activeIndex >= 0 && results[activeIndex]
            ? optionId(activeIndex)
            : undefined;
        const loading = this.isLoading();
        const failed = dataStatus === 'error' && streetsStatus !== 'ready';

        const panelClass = this.props.panelOpen ? ' hasSidePanel' : ' noSidePanel';
        return (
            <div className={`searchBox${panelClass}`} ref={el => { this.container = el; }}>
                <div className="searchInputRow">
                    <svg className="searchIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                    </svg>
                    <input
                        ref={el => { this.input = el; }}
                        type="text"
                        role="combobox"
                        className="searchInput"
                        aria-label="Ankara'da yer ara"
                        aria-autocomplete="list"
                        aria-expanded={open}
                        aria-controls={LISTBOX_ID}
                        aria-activedescendant={activeDescendant}
                        placeholder="Mahalle, semt veya yer ara"
                        autoComplete="off"
                        spellCheck="false"
                        value={query}
                        onFocus={this.handleFocus}
                        onChange={this.handleChange}
                        onKeyDown={this.handleKeyDown} />
                    {query && (
                        <button
                            type="button"
                            className="searchClear"
                            onClick={this.clearPlace}
                            aria-label="Aramayı temizle">
                            ×
                        </button>
                    )}
                </div>
                {!open && loading && (
                    <div className="searchLoading" role="status">{LOADING_TEXT}</div>
                )}
                {!open && failed && (
                    <div className="searchLoading searchLoadingError" role="status">{LOAD_ERROR_TEXT}</div>
                )}
                {this.renderResults()}
                {this.renderSelectedPlace()}
            </div>
        );
    }
}

export default SearchBox;
