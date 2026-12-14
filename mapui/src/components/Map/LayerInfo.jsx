import React from 'react';
import Icon from './Icon';
import { formatLayerYear, LAYER_CATEGORIES } from '../../data/layers';

export const GEOREFERENCE_NOTE = 'Tarihî haritalar elle koordinatlandırıldığı için günümüz haritasıyla birkaç metre ile onlarca metre arasında kayma olabilir.';

const CATEGORY_LABELS = LAYER_CATEGORIES.reduce((labels, category) => {
    labels[category.id] = category.label;
    return labels;
}, {});

function hasValue(value) {
    return value !== undefined && value !== null && String(value).trim() !== '';
}

// Only catalog metadata that exists is rendered; missing fields are omitted rather than guessed.
export function getLayerInfoRows(layer) {
    if (!layer) return [];
    const rows = [];
    const add = (label, value) => {
        if (hasValue(value)) rows.push({ label, value: String(value) });
    };
    add('Harita adı', layer.displayName);
    add('Yıl', formatLayerYear(layer));
    add('Kategori', CATEGORY_LABELS[layer.category] || layer.category);
    add('Kaynak', layer.source);
    add('Hazırlayan kurum', layer.institution);
    add('Ölçek', layer.scale);
    add('Açıklama', layer.description);
    if (hasValue(layer.originalImage)) {
        rows.push({ label: 'Orijinal görüntü', value: layer.originalImage, href: layer.originalImage });
    }
    add('Koordinatlandırma notları', layer.georefNotes);
    add('Veri doğruluğu notları', layer.accuracyNotes);
    return rows;
}

export function LayerInfoTrigger({ layer, onOpen, className = '' }) {
    if (!layer) return null;
    const label = `${layer.shortName || layer.displayName} katman bilgileri`;
    return (
        <button
            type="button"
            className={`iconButton infoButton appButton appButton-icon${className ? ` ${className}` : ''}`}
            onClick={event => {
                if (onOpen) onOpen(layer.id, event);
            }}
            aria-haspopup="dialog"
            aria-label={label}
            title="Katman bilgileri">
            <Icon name="info" size={18} />
        </button>
    );
}

// One shared information dialog mounted at map level (spec 5/6.11). The selected layer is
// passed explicitly; both catalog and active-layer information actions open this dialog.
export class LayerInfoDialog extends React.Component {
    constructor(props) {
        super(props);
        this.dialog = null;
    }

    componentDidMount() {
        if (this.dialog) this.dialog.addEventListener('close', this.handleDialogClose);
        this.sync();
    }

    componentDidUpdate() {
        this.sync();
    }

    componentWillUnmount() {
        if (this.dialog) this.dialog.removeEventListener('close', this.handleDialogClose);
    }

    sync() {
        if (!this.dialog) return;
        if (this.props.layer && !this.dialog.open) {
            if (typeof this.dialog.showModal === 'function') this.dialog.showModal();
            else this.dialog.setAttribute('open', '');
        }
        if (!this.props.layer && this.dialog.open) {
            if (typeof this.dialog.close === 'function') this.dialog.close();
        }
    }

    handleDialogClose = () => {
        if (this.props.onClose) this.props.onClose();
    }

    handleClose = () => {
        if (this.dialog && this.dialog.open && typeof this.dialog.close === 'function') {
            this.dialog.close();
        }
    }

    handleBackdrop = (event) => {
        if (event.target === this.dialog) this.handleClose();
    }

    render() {
        const layer = this.props.layer;
        const rows = layer ? getLayerInfoRows(layer) : [];
        return (
            <dialog
                ref={el => { this.dialog = el; }}
                className="layerInfoDialog"
                aria-labelledby="layer-info-title"
                onClick={this.handleBackdrop}>
                {layer && (
                    <div className="layerInfoContent">
                        <header className="layerInfoHeader">
                            <h3 id="layer-info-title">{layer.displayName}</h3>
                            <button
                                type="button"
                                className="iconButton appButton appButton-icon"
                                onClick={this.handleClose}
                                aria-label="Bilgi penceresini kapat">
                                <Icon name="close" />
                            </button>
                        </header>
                        <dl className="layerInfoList">
                            {rows.map(row => (
                                <div key={row.label} className="layerInfoRow">
                                    <dt>{row.label}</dt>
                                    <dd>
                                        {row.href
                                            ? <a href={row.href} target="_blank" rel="noopener noreferrer">Orijinal görüntüyü aç</a>
                                            : row.value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <p className="layerInfoNote">{GEOREFERENCE_NOTE}</p>
                    </div>
                )}
            </dialog>
        );
    }
}

// Compatibility wrapper used outside the map-level shared dialog.
class LayerInfo extends React.Component {
    constructor(props) {
        super(props);
        this.state = { open: false };
    }

    render() {
        const { layer } = this.props;
        return (
            <React.Fragment>
                <LayerInfoTrigger layer={layer} onOpen={() => this.setState({ open: true })} />
                <LayerInfoDialog
                    layer={this.state.open ? layer : null}
                    onClose={() => this.setState({ open: false })} />
            </React.Fragment>
        );
    }
}

export default LayerInfo;
