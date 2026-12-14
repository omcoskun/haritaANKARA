import React from 'react';
import LayerStatus from './LayerStatus';
import Icon from './Icon';
import OpacitySlider from './OpacitySlider';
import { LayerInfoTrigger } from './LayerInfo';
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
    onCompareLayer,
    onInfoLayer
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
                                        className="activeLayerButton appButton appButton-icon activeLayerButton-front"
                                        onClick={() => onBringToFront(layerId)}
                                        disabled={isTop || !canControl}
                                        title={isTop ? 'Zaten en üstte' : 'Öne getir'}
                                        aria-label={`${layer.displayName} katmanını öne getir`}>
                                        <Icon name="bringForward" size={18} />
                                    </button>
                                    {onCompareLayer && (
                                        <button
                                            type="button"
                                            className="activeLayerButton appButton appButton-icon activeLayerButton-compare"
                                            onClick={() => onCompareLayer(layerId)}
                                            disabled={!canControl}
                                            title={canControl ? 'Günümüzle karşılaştır' : COMPARE_ERROR_REASON}
                                            ref={el => {
                                                if (!el) return;
                                                if (canControl) el.removeAttribute('aria-description');
                                                else el.setAttribute('aria-description', COMPARE_ERROR_REASON);
                                            }}
                                            aria-label={`${layer.displayName} katmanını günümüzle karşılaştır`}>
                                            <Icon name="compare" size={18} />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="activeLayerButton appButton appButton-icon activeLayerButton-zoom"
                                        onClick={() => onZoomLayer(layerId)}
                                        disabled={zoomDisabled}
                                        title={zoomTitle}
                                        aria-label={zoomLabel}>
                                        <Icon name="layerExtent" size={18} />
                                    </button>
                                    {onInfoLayer && (
                                        <LayerInfoTrigger
                                            layer={layer}
                                            onOpen={onInfoLayer}
                                            className="activeLayerButton activeLayerButton-info" />
                                    )}
                                    <button
                                        type="button"
                                        className="activeLayerButton appButton appButton-icon activeLayerButton-close"
                                        onClick={() => onDisableLayer(layerId)}
                                        title="Katmanı kapat"
                                        aria-label={`${layer.displayName} katmanını kapat`}>
                                        <Icon name="close" size={18} />
                                    </button>
                                </div>
                                {canControl && (
                                    <OpacitySlider
                                        className="activeLayerOpacity"
                                        layer={layer}
                                        value={value}
                                        onChange={onOpacityChange} />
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
