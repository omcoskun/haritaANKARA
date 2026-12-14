import React from 'react';
import LayerStatus from './LayerStatus';
import {
    COMPARE_ERROR_REASON,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS,
    UNKNOWN_BOUNDS_TOOLTIP
} from '../../services/layerService';

function IconBringToFront() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5" />
            <path d="m5 12 7-7 7 7" />
        </svg>
    );
}

function IconCompare() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h14" />
            <path d="m14 4 4 4-4 4" />
            <path d="M20 16H6" />
            <path d="m10 12-4 4 4 4" />
        </svg>
    );
}

function IconZoom() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="6" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
            <circle cx="12" cy="12" r="1.5" />
        </svg>
    );
}

function IconClose() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
        </svg>
    );
}

function ActiveLayers({
    openLayers,
    layers,
    layerStatuses,
    opacity,
    boundsUnavailable,
    topVisibleLayerId,
    onBringToFront,
    onDisableLayer,
    onDisableAll,
    onOpacityChange,
    onZoomLayer,
    onRetryLayer,
    onCompareLayer
}) {
    const layersById = {};
    layers.forEach(layer => { layersById[layer.id] = layer; });
    const topFirst = [...openLayers].reverse();

    return (
        <section className="activeLayers" aria-label="Açık katmanlar">
            <div className="activeLayersHeader">
                <h2 className="activeLayersTitle">Açık katmanlar</h2>
                <button
                    type="button"
                    className="activeLayersCloseAll"
                    onClick={onDisableAll}
                    disabled={openLayers.length === 0}>
                    Tümünü kapat
                </button>
            </div>
            {openLayers.length === 0 ? (
                <p className="activeLayersEmpty">Henüz açık katman yok.</p>
            ) : (
                <ul className="activeLayersList">
                    {topFirst.map(layerId => {
                        const layer = layersById[layerId];
                        if (!layer) return null;
                        const status = getLayerStatus(layerStatuses, layerId);
                        const errorReason = getLayerErrorReason(layerStatuses, layerId);
                        const isTop = layerId === topVisibleLayerId;
                        const value = opacity[layerId] === undefined ? 100 : opacity[layerId];
                        const canControl = status !== LAYER_STATUS.ERROR;
                        const boundsUnknown = Boolean(boundsUnavailable[layerId]);
                        const zoomTitle = !canControl
                            ? 'Katman yüklenemedi'
                            : (boundsUnknown ? UNKNOWN_BOUNDS_TOOLTIP : 'Katmana yakınlaştır');
                        const zoomLabel = !canControl
                            ? `${layer.displayName} katmanına yakınlaştırılamıyor`
                            : (boundsUnknown
                                ? `${layer.displayName}: ${UNKNOWN_BOUNDS_TOOLTIP}`
                                : `${layer.displayName} katmanına yakınlaştır`);
                        const zoomDisabled = !canControl || boundsUnknown;
                        return (
                            <li key={layerId} className={`activeLayerItem${isTop ? ' isTop' : ''}`}>
                                <div className="activeLayerHead">
                                    <span className="activeLayerName">{layer.displayName}</span>
                                    {isTop && <span className="activeTopBadge">En üstte</span>}
                                </div>
                                <LayerStatus
                                    layer={layer}
                                    status={status}
                                    errorReason={errorReason}
                                    onRetry={(layerToRetry) => onRetryLayer(layerToRetry.id)} />
                                <div className="activeLayerActions">
                                    <button
                                        type="button"
                                        className="activeLayerButton activeLayerButton-front"
                                        onClick={() => onBringToFront(layerId)}
                                        disabled={isTop || !canControl}
                                        title={isTop ? 'Zaten en üstte' : 'Öne getir'}
                                        aria-label={`${layer.displayName} katmanını öne getir`}>
                                        <IconBringToFront />
                                    </button>
                                    {onCompareLayer && (
                                        <button
                                            type="button"
                                            className="activeLayerButton activeLayerButton-compare"
                                            onClick={() => onCompareLayer(layerId)}
                                            disabled={!canControl}
                                            title={canControl ? 'Günümüzle karşılaştır' : COMPARE_ERROR_REASON}
                                            ref={el => {
                                                if (!el) return;
                                                if (canControl) el.removeAttribute('aria-description');
                                                else el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                                            }}
                                            aria-label={`${layer.displayName} katmanını günümüzle karşılaştır`}>
                                            <IconCompare />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="activeLayerButton activeLayerButton-zoom"
                                        onClick={() => onZoomLayer(layerId)}
                                        disabled={zoomDisabled}
                                        title={zoomTitle}
                                        aria-label={zoomLabel}>
                                        <IconZoom />
                                    </button>
                                    <button
                                        type="button"
                                        className="activeLayerButton activeLayerButton-close"
                                        onClick={() => onDisableLayer(layerId)}
                                        title="Katmanı kapat"
                                        aria-label={`${layer.displayName} katmanını kapat`}>
                                        <IconClose />
                                    </button>
                                </div>
                                {canControl && (
                                    <div className="opacityRow activeLayerOpacity">
                                        <input
                                            className="slider"
                                            type="range"
                                            min="0" max="100" step="1"
                                            value={value}
                                            onChange={(event) => onOpacityChange(layerId, Number(event.target.value))}
                                            aria-label={`${layer.displayName} opaklığı`} />
                                        <span className="opacityValue">%{value}</span>
                                        {value === 0 && (
                                            <span className="opacityInvisible">görünmez (%0)</span>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

export default ActiveLayers;
