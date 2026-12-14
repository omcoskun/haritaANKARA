import React from 'react';
import { getLayerErrorMessage, LAYER_STATUS, LAYER_STATUS_LABELS } from '../../services/layerService';

const icons = {
    [LAYER_STATUS.LOADING]: (
        <svg className="statusIcon statusIcon-loading" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
    ),
    [LAYER_STATUS.ACTIVE]: (
        <svg className="statusIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12 4 4L19 6" />
        </svg>
    ),
    [LAYER_STATUS.PARTIAL]: (
        <svg className="statusIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
        </svg>
    ),
    [LAYER_STATUS.ERROR]: (
        <svg className="statusIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3 2.5 20h19z" />
            <path d="M12 9v5" />
            <path d="M12 17h.01" />
        </svg>
    )
};

// Small status line shown under an open layer in the list. Icon and text together carry the
// state, so colour is never the only signal.
function LayerStatus({ layer, status, errorReason, onRetry }) {
    if (status === LAYER_STATUS.OFF || !LAYER_STATUS_LABELS[status]) return null;

    return (
        <div className={`layerStatus layerStatus-${status}`} aria-busy={status === LAYER_STATUS.LOADING || undefined}>
            <span className="layerStatusBadge">
                {icons[status]}
                <span>{LAYER_STATUS_LABELS[status]}</span>
            </span>
            {status === LAYER_STATUS.ERROR && (
                <div className="layerStatusError">
                    <p className="layerStatusMessage">{getLayerErrorMessage(errorReason)}</p>
                    <button
                        type="button"
                        className="retryButton"
                        onClick={() => onRetry(layer)}
                        aria-label={`${layer.displayName} katmanını tekrar dene`}>
                        Tekrar dene
                    </button>
                </div>
            )}
        </div>
    );
}

export default LayerStatus;
