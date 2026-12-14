import React from 'react';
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

class LayerInfo extends React.Component {
    constructor(props) {
        super(props);
        this.state = { open: false };
        this.unmounted = false;
    }

    componentDidMount() {
        this.dialog.addEventListener('close', this.handleDialogClose);
    }

    componentDidUpdate() {
        if (this.state.open && this.dialog && !this.dialog.open) {
            this.dialog.showModal();
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        if (this.dialog) this.dialog.removeEventListener('close', this.handleDialogClose);
    }

    handleOpen = () => {
        this.setState({ open: true });
    }

    handleClose = () => {
        if (this.dialog && this.dialog.open) this.dialog.close();
    }

    handleDialogClose = () => {
        if (!this.unmounted) this.setState({ open: false });
        if (this.button) this.button.focus();
    }

    handleBackdrop = (event) => {
        if (event.target === this.dialog) this.dialog.close();
    }

    render() {
        const { layer } = this.props;
        const rows = getLayerInfoRows(layer);
        const titleId = `layer-info-title-${layer.id}`;
        return (
            <React.Fragment>
                <button
                    ref={el => this.button = el}
                    type="button"
                    className="iconButton infoButton"
                    onClick={this.handleOpen}
                    aria-haspopup="dialog"
                    aria-label={`${layer.shortName || layer.displayName} katman bilgileri`}
                    title="Katman bilgileri">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 11v5" />
                        <path d="M12 8h.01" />
                    </svg>
                </button>
                <dialog
                    ref={el => this.dialog = el}
                    className="layerInfoDialog"
                    aria-labelledby={titleId}
                    onClick={this.handleBackdrop}>
                    <div className="layerInfoContent">
                        <header className="layerInfoHeader">
                            <h3 id={titleId}>Katman bilgileri</h3>
                            <button type="button" className="iconButton" onClick={this.handleClose} aria-label="Bilgi penceresini kapat">×</button>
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
                </dialog>
            </React.Fragment>
        );
    }
}

export default LayerInfo;
