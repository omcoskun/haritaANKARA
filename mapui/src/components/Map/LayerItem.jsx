import React from 'react';
import LayerStatus from './LayerStatus';
import LayerInfo from './LayerInfo';
import {
    COMPARE_ERROR_REASON,
    LAYER_STATUS,
    UNKNOWN_BOUNDS_TOOLTIP
} from '../../services/layerService';

function LayerItem({
    layer,
    isOpen,
    isOnTop,
    status,
    errorReason,
    opacityValue,
    mapLoaded,
    boundsUnknown,
    showActions,
    onEnable,
    onDisable,
    onZoom,
    onOpacityChange,
    onRetry,
    onCompare,
    registerToggleRef
}) {
    const zoomTitle = boundsUnknown ? UNKNOWN_BOUNDS_TOOLTIP : 'Katmana yakınlaştır';
    const zoomLabel = boundsUnknown
        ? `${layer.displayName}: ${UNKNOWN_BOUNDS_TOOLTIP}`
        : `${layer.displayName} katmanına yakınlaştır`;

    return (
        <li className={`layerItem${isOpen ? ' active' : ''}${isOnTop ? ' onTop' : ''}`} aria-current={isOnTop || undefined}>
            <div className="layerRow">
                <label className="layerToggle">
                    <input
                        type="checkbox"
                        ref={el => registerToggleRef && registerToggleRef(layer.id, el)}
                        checked={isOpen}
                        onChange={(event) => {
                            if (event.target.checked) onEnable(layer.id);
                            else onDisable(layer.id);
                        }}
                        disabled={!mapLoaded} />
                    <span>{layer.displayName}</span>
                </label>
                <LayerInfo layer={layer} />
                {showActions && (
                    <button
                        type="button"
                        className="iconButton zoomButton"
                        onClick={() => onZoom(layer.id)}
                        disabled={boundsUnknown}
                        title={zoomTitle}
                        aria-label={zoomLabel}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                            <circle cx="11.5" cy="11.5" r="3.5" />
                            <path d="m17 17-3-3" />
                        </svg>
                    </button>
                )}
            </div>
            {isOpen && (
                <LayerStatus
                    layer={layer}
                    status={status}
                    errorReason={errorReason}
                    onRetry={(layerToRetry) => onRetry(layerToRetry.id)} />
            )}
            {showActions && (
                <div className="opacityRow">
                    <input
                        className="slider"
                        type="range"
                        min="0" max="100" step="1"
                        value={opacityValue}
                        onChange={(event) => onOpacityChange(layer.id, Number(event.target.value))}
                        aria-label={`${layer.displayName} opaklığı`} />
                    <span className="opacityValue">%{opacityValue}</span>
                    {opacityValue === 0 && (
                        <span className="opacityInvisible">görünmez (%0)</span>
                    )}
                    {onCompare && (
                        <button
                            type="button"
                            className="linkButton layerCompareButton"
                            onClick={() => onCompare(layer.id)}
                            title="Günümüzle karşılaştır"
                            aria-label={`${layer.displayName} katmanını karşılaştır`}>
                            Karşılaştır
                        </button>
                    )}
                </div>
            )}
            {isOpen && status === LAYER_STATUS.ERROR && onCompare && (
                <div className="opacityRow layerDisabledActions">
                    <button
                        type="button"
                        className="linkButton layerCompareButton"
                        disabled
                        title={COMPARE_ERROR_REASON}
                        ref={el => {
                            if (!el) return;
                            el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                        }}
                        aria-label={`${layer.displayName} katmanını karşılaştır`}>
                        Karşılaştır
                    </button>
                </div>
            )}
        </li>
    );
}

export default LayerItem;
