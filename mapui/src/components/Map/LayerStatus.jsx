import React from 'react';
import Icon from './Icon';
import { getLayerErrorMessage, LAYER_STATUS, LAYER_STATUS_LABELS } from '../../services/layerService';

const iconFor = status => {
    if (status === LAYER_STATUS.LOADING) return { name: 'loading', className: 'statusIcon statusIcon-loading' };
    if (status === LAYER_STATUS.ACTIVE) return { name: 'success', className: 'statusIcon' };
    if (status === LAYER_STATUS.PARTIAL) return { name: 'error', className: 'statusIcon' };
    if (status === LAYER_STATUS.ERROR) return { name: 'error', className: 'statusIcon' };
    return null;
};

// Small status line shown under an open layer in the list. Icon and text together carry the
// state, so colour is never the only signal.
function LayerStatus({ layer, status, errorReason, onRetry }) {
    if (status === LAYER_STATUS.OFF || !LAYER_STATUS_LABELS[status]) return null;
    const icon = iconFor(status);

    return (
        <div className={`layerStatus layerStatus-${status}`} aria-busy={status === LAYER_STATUS.LOADING || undefined}>
            <span className="layerStatusBadge">
                {icon && <Icon name={icon.name} size={16} className={icon.className} />}
                <span>{LAYER_STATUS_LABELS[status]}</span>
            </span>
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
