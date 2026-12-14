import React from 'react';
import './Timeline.css';
import Icon from './Icon';
import {
    adjacentYearKey,
    buildTimeline,
    candidatesFor,
    compareLayersForSelection,
    GO_TO_COVERAGE_LABEL,
    OUT_OF_COVERAGE_MESSAGE,
    pickLayerForYear,
    planNoteForLayer,
    TODAY_LABEL,
    UNKNOWN_COVERAGE_NOTE
} from '../../utils/timeline';
import { COVERAGE, coverage } from '../../utils/layerCoverage';
import { formatYearLabel } from '../../data/layers';
import { createRequestGuard } from '../../services/comparisonService';
import {
    getLayerErrorMessage,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS
} from '../../services/layerService';

class Timeline extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            open: false,
            selectedYear: typeof props.activeYear === 'number' ? props.activeYear : null,
            selectedLayerId: null
        };
        this.timelineLayerId = null;
        this.timelineOwnedLayerId = null;
        this.compareFrame = null;
        this.attachedMap = null;
        this.panel = null;
        this.lastReportedPanelHeight = null;
        this.unmounted = false;
        // A token guards the deferred compare update: quick year switches keep only the newest.
        this.selectionGuard = createRequestGuard();
    }

    componentDidMount() {
        this.attachMap(this.props.map);
        this.reportPanelHeight();
    }

    componentDidUpdate(prevProps) {
        if (prevProps.map !== this.props.map) {
            this.detachMap(prevProps.map);
            this.attachMap(this.props.map);
        }
        if (prevProps.activeYear !== this.props.activeYear) {
            const nextYear = typeof this.props.activeYear === 'number' ? this.props.activeYear : null;
            if (nextYear !== this.state.selectedYear) {
                this.setState({ selectedYear: nextYear });
            }
        }
        this.reportPanelHeight();
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.selectionGuard.begin();
        this.detachMap(this.props.map);
        this.cancelScheduledCompare();
    }

    isOpen = () => (
        this.props.open === undefined ? Boolean(this.state.open) : Boolean(this.props.open)
    )

    // The open panel reports its measured height so Map.jsx can keep the compare handle clear.
    reportPanelHeight = () => {
        if (!this.props.onPanelHeightChange) return;
        const height = this.isOpen() && this.panel ? this.panel.offsetHeight : 0;
        if (height === this.lastReportedPanelHeight) return;
        this.lastReportedPanelHeight = height;
        this.props.onPanelHeightChange(height);
    }

    // Coverage depends on the current map centre; refresh it when the camera settles.
    attachMap(map) {
        if (!map || typeof map.on !== 'function') return;
        map.on('moveend', this.handleMapMove);
        this.attachedMap = map;
    }

    detachMap(map) {
        if (map && typeof map.off === 'function') map.off('moveend', this.handleMapMove);
        if (this.attachedMap === map) this.attachedMap = null;
    }

    handleMapMove = () => {
        if (!this.unmounted && this.isOpen()) this.forceUpdate();
    }

    toggleOpen = () => {
        const next = !this.isOpen();
        if (this.props.onOpenChange) this.props.onOpenChange(next);
        else this.setState({ open: next });
    }

    cancelScheduledCompare = () => {
        if (this.compareFrame !== null && typeof window !== 'undefined' && window.cancelAnimationFrame) {
            window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = null;
        }
    }

    scheduleCompare = (layerId, token) => {
        const setCompareLayers = this.props.onSetCompareLayers;
        if (!setCompareLayers) return;
        const run = () => {
            this.compareFrame = null;
            // While the user switches years quickly, only the newest selection may win.
            if (this.unmounted || !this.selectionGuard.isCurrent(token)) return;
            setCompareLayers(layerId, null);
        };
        // Wait for enableLayer's state update to include the new layer before setting compare ids.
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            if (this.compareFrame !== null) window.cancelAnimationFrame(this.compareFrame);
            this.compareFrame = window.requestAnimationFrame(run);
        } else {
            run();
        }
    }

    applyLayer = (layer) => {
        if (!layer) return;
        const token = this.selectionGuard.begin();
        // Only the layer opened exclusively by timeline navigation is replaced on the next
        // selection; independently opened layers stay on the map (spec 8.13).
        const openBefore = (this.props.openLayers || []).includes(layer.id);
        const previousOwned = this.timelineOwnedLayerId;
        if (previousOwned && previousOwned !== layer.id && this.props.onDisableLayer) {
            this.props.onDisableLayer(previousOwned);
        }
        if (previousOwned && previousOwned !== layer.id) {
            this.timelineOwnedLayerId = null;
        }
        if (this.timelineOwnedLayerId !== layer.id && !openBefore) {
            this.timelineOwnedLayerId = layer.id;
        } else if (openBefore && this.timelineOwnedLayerId !== layer.id) {
            this.timelineOwnedLayerId = null;
        }
        this.timelineLayerId = layer.id;
        if (this.props.onEnableLayer) this.props.onEnableLayer(layer.id, { zoom: false });

        // Leaving "today" mode lets the selected historical layer show again.
        let viewMode = this.props.viewMode;
        if (viewMode === 'today' && this.props.onSetViewMode) {
            this.props.onSetViewMode('normal');
            viewMode = 'normal';
        }
        if (this.props.onSetActiveYear) this.props.onSetActiveYear(layer.year);
        this.setState({ selectedYear: layer.year, selectedLayerId: layer.id });

        if (compareLayersForSelection(viewMode, layer.id)) {
            this.scheduleCompare(layer.id, token);
        } else {
            this.cancelScheduledCompare();
        }
    }

    selectYear = (group, explicitLayer = null) => {
        if (!group) return;
        const keepLayerId = this.state.selectedYear === group.year ? this.state.selectedLayerId : null;
        const layer = explicitLayer || pickLayerForYear(group, this.props.activeCategory, { keepLayerId });
        this.applyLayer(layer);
    }

    selectToday = () => {
        this.selectionGuard.begin();
        this.cancelScheduledCompare();
        this.setState({ selectedYear: null, selectedLayerId: null });
        if (this.props.onSetActiveYear) this.props.onSetActiveYear(null);
        if (this.props.onSetViewMode) this.props.onSetViewMode('today');
    }

    handleCategory = (categoryId) => {
        if (this.props.onSetActiveCategory) this.props.onSetActiveCategory(categoryId);
        const { selectedYear, selectedLayerId } = this.state;
        if (selectedYear === null) return;
        const timeline = buildTimeline(this.props.layers);
        const group = timeline.find(item => item.year === selectedYear);
        if (!group) return;
        const candidates = candidatesFor(group, categoryId);
        if (candidates.length === 0) return;
        const layer = pickLayerForYear(group, categoryId, { keepLayerId: selectedLayerId });
        if (layer && layer.id !== selectedLayerId) {
            this.applyLayer(layer);
        }
    }

    renderDetail(timeline, selectedYear) {
        if (selectedYear === null) {
            return (
                <p className="timelineHint">Günümüz uydu görüntüsü gösteriliyor.</p>
            );
        }
        const group = timeline.find(item => item.year === selectedYear);
        if (!group) return null;
        const candidates = candidatesFor(group, this.props.activeCategory);
        const yearLabel = formatYearLabel(group.year, group.yearApproximate);
        if (candidates.length === 0) {
            return (
                <p className="timelineHint">{yearLabel} yılı için bu kategoride görüntü yok.</p>
            );
        }
        const openLayers = this.props.openLayers || [];
        const openCandidates = candidates.filter(layer => openLayers.includes(layer.id));
        const chosen = candidates.find(layer => layer.id === this.state.selectedLayerId)
            || openCandidates[openCandidates.length - 1]
            || candidates[0];
        const view = this.props.getView ? this.props.getView() : null;
        const point = view ? view.center : null;
        const knownBounds = this.props.getKnownBounds ? this.props.getKnownBounds(chosen.id) : null;
        const coverageValue = coverage(chosen, { point, knownBounds });
        const planNote = planNoteForLayer(chosen);
        const status = this.props.layerStatuses ? getLayerStatus(this.props.layerStatuses, chosen.id) : LAYER_STATUS.OFF;
        const errorReason = this.props.layerStatuses ? getLayerErrorReason(this.props.layerStatuses, chosen.id) : null;

        return (
            <div className="timelineDetail">
                {candidates.length > 1 && (
                    <div className="timelineChooser" role="group" aria-label={`${yearLabel} yılı görüntüleri`}>
                        <span className="timelineChooserLabel">Bu yılın görüntüleri:</span>
                        {candidates.map(layer => (
                            <button
                                key={layer.id}
                                type="button"
                                className={`timelineChooserButton${layer.id === chosen.id ? ' isActive' : ''}`}
                                aria-pressed={layer.id === chosen.id}
                                onClick={() => this.selectYear(group, layer)}>
                                {layer.shortName}
                            </button>
                        ))}
                    </div>
                )}

                {coverageValue === COVERAGE.OUTSIDE && (
                    <div className="timelineNotice timelineOutside" role="status">
                        <p>{OUT_OF_COVERAGE_MESSAGE}</p>
                        <button
                            type="button"
                            className="timelineActionButton"
                            onClick={() => this.props.onEnableLayer && this.props.onEnableLayer(chosen.id, { zoom: true })}>
                            {GO_TO_COVERAGE_LABEL}
                        </button>
                    </div>
                )}

                {coverageValue === COVERAGE.UNKNOWN && (
                    <p className="timelineHint">{UNKNOWN_COVERAGE_NOTE}</p>
                )}

                {planNote && (
                    <p className="timelinePlanNote">{planNote}</p>
                )}

                {status === LAYER_STATUS.ERROR && (
                    <p className="timelineError" role="status">{getLayerErrorMessage(errorReason)}</p>
                )}
                {status === LAYER_STATUS.LOADING && (
                    <p className="timelineHint" role="status">Görüntü yükleniyor…</p>
                )}
            </div>
        );
    }

    render() {
        const open = this.isOpen();
        const { selectedYear } = this.state;
        const hidden = Boolean(this.props.hidden);
        const timeline = buildTimeline(this.props.layers || []);
        const filtered = this.props.activeCategory
            ? timeline.filter(group => candidatesFor(group, this.props.activeCategory).length > 0)
            : timeline;
        const categories = this.props.categories || [];
        const currentKey = selectedYear;
        const previousKey = adjacentYearKey(timeline, this.props.activeCategory, currentKey, -1);
        const nextKey = adjacentYearKey(timeline, this.props.activeCategory, currentKey, 1);

        const goToKey = (key) => {
            if (key === null || key === undefined) return;
            const group = timeline.find(item => item.year === key);
            if (group) this.selectYear(group);
        };

        return (
            <div className={`timelineRoot${hidden ? ' isHidden' : ''}`}>
                {open && (
                    <section
                        id="timelinePanel"
                        className="timelinePanel"
                        aria-label="Zaman çizelgesi"
                        ref={el => { this.panel = el; }}>
                        <div className="timelineHeader">
                            <div className="timelineCategories" role="group" aria-label="Kategori filtresi">
                                <button
                                    type="button"
                                    className={`timelineCategory${!this.props.activeCategory ? ' isActive' : ''}`}
                                    aria-pressed={!this.props.activeCategory}
                                    onClick={() => this.handleCategory(null)}>
                                    Tümü
                                </button>
                                {categories.map(category => (
                                    <button
                                        key={category.id}
                                        type="button"
                                        className={`timelineCategory${this.props.activeCategory === category.id ? ' isActive' : ''}`}
                                        aria-pressed={this.props.activeCategory === category.id}
                                        onClick={() => this.handleCategory(category.id)}>
                                        {category.label}
                                    </button>
                                ))}
                            </div>
                            <div className="timelineNav">
                                <button
                                    type="button"
                                    className="timelineNavButton"
                                    disabled={previousKey === null}
                                    onClick={() => goToKey(previousKey)}
                                    aria-label="Önceki yıl">
                                    <Icon name="chevronLeft" size={16} />
                                    <span>Önceki</span>
                                </button>
                                <button
                                    type="button"
                                    className="timelineNavButton"
                                    disabled={nextKey === null}
                                    onClick={() => goToKey(nextKey)}
                                    aria-label="Sonraki yıl">
                                    <span>Sonraki</span>
                                    <Icon name="chevronRight" size={16} />
                                </button>
                            </div>
                            <button
                                type="button"
                                className="timelineCloseButton iconButton appButton appButton-icon"
                                onClick={this.toggleOpen}
                                aria-label="Zaman çizelgesini kapat">
                                <Icon name="close" />
                            </button>
                        </div>

                        <div className="timelineYears" role="group" aria-label="Yıllar">
                            {filtered.map(group => {
                                const isActive = selectedYear === group.year;
                                const count = group.layers.length;
                                const yearLabel = formatYearLabel(group.year, group.yearApproximate);
                                return (
                                    <button
                                        key={group.year}
                                        type="button"
                                        className={`timelineYear${isActive ? ' isActive' : ''}`}
                                        aria-pressed={isActive}
                                        aria-label={`${yearLabel}${count > 1 ? ` (${count} görüntü)` : ''}`}
                                        onClick={() => this.selectYear(group)}>
                                        <span>{yearLabel}</span>
                                        {count > 1 && <span className="timelineYearCount" aria-hidden="true">{count}</span>}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                className={`timelineYear timelineToday${selectedYear === null ? ' isActive' : ''}`}
                                aria-pressed={selectedYear === null}
                                onClick={this.selectToday}>
                                {TODAY_LABEL}
                            </button>
                        </div>

                        {this.renderDetail(timeline, selectedYear)}
                    </section>
                )}

                {!open && (
                    <button
                        type="button"
                        className="timelineToggle"
                        aria-expanded={open}
                        aria-controls="timelinePanel"
                        onClick={this.toggleOpen}>
                        <Icon name="timeline" />
                        <span>Yıllar</span>
                    </button>
                )}
            </div>
        );
    }
}

export default Timeline;
