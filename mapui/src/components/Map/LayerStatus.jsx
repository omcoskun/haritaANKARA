import React from 'react';
import Icon from './Icon';
import { getLayerErrorMessage, LAYER_STATUS } from '../../services/layerService';

function statusLabel(status) {
    if (status === LAYER_STATUS.LOADING) return 'Yükleniyor…';
    if (status === LAYER_STATUS.PARTIAL) return 'Kısmen yüklendi';
    if (status === LAYER_STATUS.ERROR) return 'Yüklenemedi';
    return '';
}

// Small status line shown under an open layer. Icon and text together carry the state, so
// colour is never the only signal. Active layers do not show a persistent green label (6.7).
function LayerStatus({ layer, status, errorReason, onRetry }) {
    if (status === LAYER_STATUS.OFF || status === LAYER_STATUS.ACTIVE) return null;
    if (!status || !statusLabel(status)) return null;
    const loading = status === LAYER_STATUS.LOADING;
    const partial = status === LAYER_STATUS.PARTIAL;
    const iconClass = loading ? 'statusIcon statusIcon-loading' : 'statusIcon';
    const iconName = loading ? 'loading' : 'error';

    return (
        <div
            className={`layerStatus layerStatus-${status}`}
            aria-busy={loading || undefined}>
            <span className="layerStatusBadge">
                <Icon name={iconName} size={16} className={iconClass} />
                <span>{statusLabel(status)}</span>
            </span>
            {partial && (
                <p className="layerStatusMessage layerStatusMessage-partial">
                    Görüntünün bir kısmı yüklenemedi.
                </p>
            )}
            {status === LAYER_STATUS.ERROR && (
                <div className="layerStatusError">
                    <p className="layerStatusMessage">{getLayerErrorMessage(errorReason)}</p>
                    <button
                        type="button"
                        className="retryButton appButton appButton-secondary"
                        onClick={() => onRetry(layer)}
                        aria-label={`${layer.displayName} katmanını tekrar dene`}>
                        <Icon name="retry" size={16} />
                        <span>Tekrar dene</span>
                    </button>
                </div>
            )}
        </div>
    );
}

export default LayerStatus;
