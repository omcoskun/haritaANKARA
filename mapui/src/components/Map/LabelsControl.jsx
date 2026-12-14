import React from 'react';
import './LabelsControl.css';
import Icon from './Icon';
import { loadCorePlaces } from '../../services/gazetteerService';
import {
    DEFAULT_LABEL_TOGGLES,
    ensureLabels,
    LABEL_GROUPS,
    LABELS_NOTICE,
    removeLabels,
    STREET_ATTRIBUTION
} from '../../services/labelsService';

const LABELS_SETTINGS_NOTE = 'Bu isimler günümüze aittir. Eski haritalardaki yazıların üzerini kapatabilir.';

// Adds/removes present-day labels on the shared MapLibre map and shows the small "Güncel yer
// isimleri" notice with the sub-toggles. The map itself only owns labelsVisible. Place labels
// come from the lazily loaded OpenStreetMap core gazetteer (no longer bundled in the main JS).
class LabelsControl extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            toggles: { ...DEFAULT_LABEL_TOGGLES },
            expanded: false,
            places: null,
            placesStatus: 'idle'
        };
        this.pendingLoadMap = null;
        this.unmounted = false;
    }

    componentDidMount() {
        this.sync();
    }

    componentDidUpdate(prevProps, prevState) {
        if (prevProps.visible !== this.props.visible
            || prevProps.map !== this.props.map
            || prevState.toggles !== this.state.toggles) {
            this.sync();
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.pendingLoadMap = null;
        if (this.state.expanded) this.reportExpanded(false);
        if (this.props.map) removeLabels(this.props.map);
    }

    handleMapLoad = () => {
        this.pendingLoadMap = null;
        if (!this.unmounted) this.sync();
    }

    ensurePlaces = () => {
        if (this.state.placesStatus === 'loading' || this.state.placesStatus === 'ready') return;
        this.setState({ placesStatus: 'loading' });
        loadCorePlaces()
            .then(core => {
                if (this.unmounted) return;
                this.setState({ places: core.places, placesStatus: 'ready' }, () => this.sync());
                if (this.props.onGazetteerLoaded) this.props.onGazetteerLoaded();
            })
            .catch(() => {
                if (!this.unmounted) this.setState({ placesStatus: 'error' }, () => this.sync());
            });
    }

    sync() {
        const map = this.props.map;
        if (!map) return;
        if (this.props.visible) {
            if (!this.state.places) {
                this.ensurePlaces();
                if (this.state.placesStatus !== 'error') {
                    removeLabels(map);
                    return;
                }
            }
            // If labels are switched on before the style is ready, retry once it has loaded.
            if (typeof map.isStyleLoaded === 'function' && !map.isStyleLoaded()
                && typeof map.once === 'function' && this.pendingLoadMap !== map) {
                this.pendingLoadMap = map;
                map.once('load', this.handleMapLoad);
            }
            ensureLabels(map, { places: this.state.places || [], toggles: this.state.toggles });
        } else {
            removeLabels(map);
        }
    }

    toggleGroup = (groupId) => {
        this.setState(state => ({
            toggles: { ...state.toggles, [groupId]: state.toggles[groupId] === false }
        }));
    }

    reportExpanded = (expanded) => {
        if (this.props.onSettingsOpenChange) this.props.onSettingsOpenChange(Boolean(expanded));
    }

    toggleExpanded = () => {
        this.setState(state => {
            const expanded = !state.expanded;
            this.reportExpanded(expanded);
            return { expanded };
        });
    }

    closeSettings = () => {
        if (!this.state.expanded) return;
        this.setState({ expanded: false });
        this.reportExpanded(false);
    }

    render() {
        if (!this.props.visible) return null;
        const { toggles, expanded } = this.state;

        const panelClass = this.props.panelOpen ? ' hasSidePanel' : ' noSidePanel';
        return (
            <div className={`labelsRoot${panelClass}${this.props.compareActive ? ' isComparing' : ''}`}>
                <div className="labelsNotice">
                    <Icon name="success" size={18} className="labelsNoticeIcon" />
                    <span className="labelsNoticeText">{LABELS_NOTICE}</span>
                    <button
                        type="button"
                        className="labelsSettingsButton"
                        aria-expanded={expanded}
                        aria-controls="labelsSettingsPanel"
                        onClick={this.toggleExpanded}>
                        Ayarlar
                    </button>
                </div>
                {expanded && (
                    <div id="labelsSettingsPanel" className="labelsPopover" role="group" aria-label="Güncel yer isimleri ayarları">
                        <p className="labelsPopoverNote">{LABELS_SETTINGS_NOTE}</p>
                        {LABEL_GROUPS.map(group => (
                            <label key={group.id} className="labelsOption">
                                <input
                                    type="checkbox"
                                    checked={toggles[group.id] !== false}
                                    onChange={() => this.toggleGroup(group.id)} />
                                <span>{group.label}</span>
                            </label>
                        ))}
                        <p className="labelsAttribution">
                            Yer adları: © OpenStreetMap katkıcıları, ODbL
                            <br />
                            Cadde isimleri: {STREET_ATTRIBUTION}
                        </p>
                    </div>
                )}
            </div>
        );
    }
}

export default LabelsControl;
