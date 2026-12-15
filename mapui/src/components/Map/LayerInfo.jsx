import React from 'react';
import Icon from './Icon';
import { formatLayerYear, LAYER_CATEGORIES } from '../../data/layers';
import { getLayerPresentation, getLayerTitle } from '../../utils/layerPresentation';

export const GEOREFERENCE_NOTE = 'Tarihî haritalar elle koordinatlandırıldığı için günümüz haritasıyla birkaç metre ile onlarca metre arasında kayma olabilir.';

export const GEOREFERENCE_SUMMARY = 'Eski haritalar elle hizalandığı için günümüzle aralarında birkaç metre veya daha fazla fark olabilir.';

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

const MAIN_ROW_LABELS = ['Yıl', 'Hazırlayan kurum', 'Ölçek', 'Açıklama'];
const DETAIL_ROW_LABELS = ['Kaynak', 'Koordinatlandırma notları', 'Veri doğruluğu notları'];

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

function InfoRow({ row }) {
    return (
        <div className="layerInfoRow">
            <dt>{row.label}</dt>
            <dd>
                {row.href
                    ? <a href={row.href} target="_blank" rel="noopener noreferrer">{row.value}</a>
                    : row.value}
            </dd>
        </div>
    );
}

// One shared information dialog mounted at map level (spec 6.11). The selected layer is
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
        const title = layer ? getLayerTitle(layer) : '';
        const presentation = layer ? getLayerPresentation(layer) : null;
        const categoryRow = rows.find(row => row.label === 'Kategori');
        const categoryText = presentation ? presentation.categorySingular : (categoryRow ? categoryRow.value : '');
        const mainRows = rows.filter(row => MAIN_ROW_LABELS.includes(row.label));
        const detailRows = rows.filter(row => DETAIL_ROW_LABELS.includes(row.label));
        const originalRow = rows.find(row => row.label === 'Orijinal görüntü');
        return (
            <dialog
                ref={el => { this.dialog = el; }}
                className="layerInfoDialog"
                aria-labelledby="layer-info-title"
                onClick={this.handleBackdrop}>
                {layer && (
                    <div className="layerInfoContent">
                        <header className="layerInfoHeader">
                            <div className="layerInfoIdentity">
                                <h3 id="layer-info-title">{title}</h3>
                                {categoryText && (
                                    <p className="layerInfoCategory">{categoryText}</p>
                                )}
                            </div>
                            <button
                                type="button"
                                className="iconButton appButton appButton-icon layerInfoClose"
                                onClick={this.handleClose}
                                aria-label="Bilgi penceresini kapat">
                                <Icon name="close" />
                            </button>
                        </header>

                        <div className="layerInfoBody">
                            {mainRows.length > 0 && (
                                <dl className="layerInfoList">
                                    {mainRows.map(row => <InfoRow key={row.label} row={row} />)}
                                </dl>
                            )}

                            {originalRow && originalRow.href && (
                                <a
                                    className="layerInfoAction"
                                    href={originalRow.href}
                                    target="_blank"
                                    rel="noopener noreferrer">
                                    <span>Orijinal görüntüyü aç</span>
                                    <span className="layerInfoActionIcon" aria-hidden="true">
                                        <Icon name="externalLink" size={20} />
                                    </span>
                                </a>
                            )}

                            <details className="layerInfoDetails">
                                <summary className="layerInfoDetailsSummary">
                                    <span>Kaynak ayrıntıları</span>
                                    <span className="layerInfoDetailsChevron" aria-hidden="true">
                                        <Icon name="chevronRight" size={20} />
                                    </span>
                                </summary>
                                <div className="layerInfoDetailsBody">
                                    {detailRows.length > 0 && (
                                        <dl className="layerInfoList layerInfoDetailsList">
                                            {detailRows.map(row => <InfoRow key={row.label} row={row} />)}
                                        </dl>
                                    )}
                                    <p className="layerInfoDetailsNote">{GEOREFERENCE_NOTE}</p>
                                </div>
                            </details>

                            <p className="layerInfoNote">
                                <span className="layerInfoNoteIcon" aria-hidden="true">
                                    <Icon name="info" size={16} />
                                </span>
                                <span>{GEOREFERENCE_SUMMARY}</span>
                            </p>
                        </div>

                        <div className="layerInfoFooter">
                            <button
                                type="button"
                                className="layerInfoCloseButton appButton appButton-secondary"
                                onClick={this.handleClose}>
                                Kapat
                            </button>
                        </div>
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
