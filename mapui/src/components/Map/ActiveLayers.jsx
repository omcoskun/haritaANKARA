import React from 'react';
import LayerStatus from './LayerStatus';
import {
    COMPARE_ERROR_REASON,
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS,
    UNKNOWN_BOUNDS_TOOLTIP
} from '../../services/layerService';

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
                        const zoomTitle = boundsUnknown ? UNKNOWN_BOUNDS_TOOLTIP : 'Katmana yakınlaştır';
                        const zoomLabel = boundsUnknown
                            ? `${layer.displayName}: ${UNKNOWN_BOUNDS_TOOLTIP}`
                            : `${layer.displayName} katmanına yakınlaştır`;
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
                                        className="activeLayerButton"
                                        onClick={() => onBringToFront(layerId)}
                                        disabled={isTop || !canControl}>
                                        Öne getir
                                    </button>
                                    <button
                                        type="button"
                                        className="activeLayerButton"
                                        onClick={() => onDisableLayer(layerId)}>
                                        Kapat
                                    </button>
                                    {onCompareLayer && (
                                        <button
                                            type="button"
                                            className="activeLayerButton"
                                            onClick={() => onCompareLayer(layerId)}
                                            disabled={!canControl}
                                            title={canControl ? 'Günümüzle karşılaştır' : COMPARE_ERROR_REASON}
                                            ref={el => {
                                                if (!el) return;
                                                if (canControl) el.removeAttribute('aria-description');
                                                else el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                                            }}
                                            aria-label={`${layer.displayName} katmanını karşılaştır`}>
                                            Karşılaştır
                                        </button>
                                    )}
                                    {canControl && (
                                        <button
                                            type="button"
                                            className="activeLayerButton"
                                            onClick={() => onZoomLayer(layerId)}
                                            disabled={boundsUnknown}
                                            title={zoomTitle}
                                            aria-label={zoomLabel}>
                                            Yakınlaştır
                                        </button>
                                    )}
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
