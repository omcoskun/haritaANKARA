import React from 'react';
import LayerStatus from './LayerStatus';
import { LayerInfoTrigger } from './LayerInfo';
import {
    LAYER_STATUS
} from '../../services/layerService';
import { getLayerPresentation } from '../../utils/layerPresentation';

// A catalog row (spec 6.6): year badge, readable presentation title, information and the
// native checkbox. Opacity and comparison controls live only in the active-layer interface.
function LayerItem({
    layer,
    isOpen,
    isOnTop,
    status,
    errorReason,
    mapLoaded,
    onEnable,
    onDisable,
    onRetry,
    onInfo,
    registerToggleRef
}) {
    const presentation = getLayerPresentation(layer);
    const inputId = `layer-toggle-${layer.id}`;
    const showStatus = isOpen
        && (status === LAYER_STATUS.LOADING
            || status === LAYER_STATUS.PARTIAL
            || status === LAYER_STATUS.ERROR);
    const subtitle = presentation && presentation.unknownYear
        ? presentation.metadata
        : null;

    return (
        <li
            className={[
                'layerItem',
                isOpen ? 'active' : '',
                isOnTop ? 'onTop' : '',
                !mapLoaded ? 'isDisabled' : ''
            ].filter(Boolean).join(' ')}
            aria-current={isOnTop || undefined}>
            <div className="layerRow">
                <span className="layerYearColumn" aria-hidden="true">
                    <span className="layerYearBadge">{presentation.yearBadge}</span>
                </span>
                <label className="layerToggle" htmlFor={inputId}>
                    <span className="layerText">
                        <span className="layerTitle">{presentation.rowTitle}</span>
                        {subtitle && <span className="layerSubtitle">{subtitle}</span>}
                    </span>
                </label>
                <LayerInfoTrigger layer={layer} onOpen={onInfo} className="layerInfoButton" />
                <label className="layerCheckTarget" htmlFor={inputId}>
                    <input
                        id={inputId}
                        type="checkbox"
                        className="layerCheckbox"
                        ref={el => registerToggleRef && registerToggleRef(layer.id, el)}
                        checked={isOpen}
                        onChange={(event) => {
                            if (event.target.checked) onEnable(layer.id);
                            else onDisable(layer.id);
                        }}
                        disabled={!mapLoaded}
                        aria-label={layer.displayName} />
                </label>
            </div>
            {showStatus && (
                <LayerStatus
                    layer={layer}
                    status={status}
                    errorReason={errorReason}
                    onRetry={(layerToRetry) => onRetry(layerToRetry.id)} />
            )}
        </li>
    );
}

export default LayerItem;
