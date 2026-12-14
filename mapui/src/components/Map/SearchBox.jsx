import React from 'react';
import './SearchBox.css';
import { PLACES, placeKindLabel, searchPlaces } from '../../services/searchService';
import { COVERAGE, COVERAGE_UNKNOWN_HINT, coverage } from '../../utils/layerCoverage';
import { formatYearLabel } from '../../data/layers';

const LISTBOX_ID = 'place-search-listbox';
const optionId = index => `place-search-option-${index}`;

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
            selectedPlace: null
        };
        this.container = null;
        this.input = null;
    }

    componentDidMount() {
        document.addEventListener('mousedown', this.handleOutsideClick);
    }

    componentWillUnmount() {
        document.removeEventListener('mousedown', this.handleOutsideClick);
    }

    handleOutsideClick = (event) => {
        if (!this.state.open) return;
        if (this.container && !this.container.contains(event.target)) {
            this.setState({ open: false, activeIndex: -1 });
        }
    }

    handleChange = (event) => {
        const query = event.target.value;
        const results = searchPlaces(PLACES, query);
        this.setState({
            query,
            results,
            open: query.trim().length > 0,
            activeIndex: results.length > 0 ? 0 : -1
        });
    }

    choosePlace = (place) => {
        if (!place) return;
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

    renderResults() {
        const { open, results, activeIndex, query } = this.state;
        if (!open) return null;
        return (
            <div className="searchDropdown">
                {results.length > 0 ? (
                    <ul id={LISTBOX_ID} role="listbox" className="searchList" aria-label="Yer arama sonuçları">
                        {results.map((place, index) => (
                            <li
                                key={place.name}
                                id={optionId(index)}
                                role="option"
                                aria-selected={index === activeIndex}
                                className={`searchOption${index === activeIndex ? ' isActive' : ''}`}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => this.choosePlace(place)}
                                onMouseEnter={() => this.setState({ activeIndex: index })}>
                                <span className="searchOptionName">{place.name}</span>
                                <span className="searchOptionKind">{placeKindLabel(place.kind)}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div id={LISTBOX_ID} role="listbox" className="searchEmpty" aria-label="Yer arama sonuçları">
                        <div role="status">
                            {query.trim() ? `“${query.trim()}” için yer bulunamadı.` : ''}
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
                        <span className="searchResultKind">{placeKindLabel(place.kind)}</span>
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
        const { query, open, results, activeIndex } = this.state;
        const activeDescendant = open && activeIndex >= 0 && results[activeIndex]
            ? optionId(activeIndex)
            : undefined;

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
                {this.renderResults()}
                {this.renderSelectedPlace()}
            </div>
        );
    }
}

export default SearchBox;
