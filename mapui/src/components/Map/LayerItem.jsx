import React from 'react';
import LayerStatus from './LayerStatus';
import { LayerInfoTrigger } from './LayerInfo';
import Icon from './Icon';
import OpacitySlider from './OpacitySlider';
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
    onInfo,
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
                <LayerInfoTrigger layer={layer} onOpen={onInfo} />
                {showActions && (
                    <button
                        type="button"
                        className="iconButton appButton appButton-icon zoomButton"
                        onClick={() => onZoom(layer.id)}
                        disabled={boundsUnknown}
                        title={zoomTitle}
                        aria-label={zoomLabel}>
                        <Icon name="layerExtent" size={18} />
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
                <div className="layerCatalogControls">
                    <OpacitySlider layer={layer} value={opacityValue} onChange={onOpacityChange} />
                    {onCompare && (
                        <button
                            type="button"
                            className="linkButton layerCompareButton appButton appButton-secondary"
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
