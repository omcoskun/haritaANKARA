import React from 'react';
import LayerItem from './LayerItem';
import { getLayerErrorReason, getLayerStatus, LAYER_STATUS } from '../../services/layerService';
import {
    Accordion,
    AccordionItem,
    AccordionItemButton,
    AccordionItemHeading,
    AccordionItemPanel,
} from 'react-accessible-accordion';

function LayerPanel({
    categories,
    layers,
    openLayers,
    opacity,
    layerStatuses,
    boundsUnavailable,
    mapLoaded,
    topVisibleLayerId,
    hasMapLayer,
    onEnableLayer,
    onDisableLayer,
    onZoomLayer,
    onOpacityChange,
    onRetryLayer,
    onCompareLayer,
    onInfoLayer,
    registerLayerToggle
}) {
    return (
        <Accordion allowZeroExpanded>
            {categories.map((category) => {
                const groupLayers = layers.filter(layer => layer.category === category.id);
                const openCount = groupLayers.filter(layer => openLayers.includes(layer.id)).length;
                return (
                    <AccordionItem key={category.id}>
                        <AccordionItemHeading>
                            <AccordionItemButton>
                                {category.label}
                                {openCount > 0 && <span className="countBadge" aria-label={`${openCount} katman açık`}>{openCount}</span>}
                            </AccordionItemButton>
                        </AccordionItemHeading>
                        <AccordionItemPanel>
                            <ul className="layerList">
                                {groupLayers.map(layer => {
                                    const isOpen = openLayers.includes(layer.id);
                                    const status = getLayerStatus(layerStatuses, layer.id);
                                    const errorReason = getLayerErrorReason(layerStatuses, layer.id);
                                    // With a single layer on there is nothing to tell apart in the category list.
                                    const isOnTop = openLayers.length > 1 && layer.id === topVisibleLayerId;
                                    const value = opacity[layer.id] === undefined ? 100 : opacity[layer.id];
                                    const showActions = isOpen
                                        && status !== LAYER_STATUS.ERROR
                                        && Boolean(hasMapLayer && hasMapLayer(layer.id));
                                    return (
                                        <LayerItem
                                            key={layer.id}
                                            layer={layer}
                                            isOpen={isOpen}
                                            isOnTop={isOnTop}
                                            status={status}
                                            errorReason={errorReason}
                                            opacityValue={value}
                                            mapLoaded={mapLoaded}
                                            boundsUnknown={Boolean(boundsUnavailable[layer.id])}
                                            showActions={showActions}
                                            onEnable={onEnableLayer}
                                            onDisable={onDisableLayer}
                                            onZoom={onZoomLayer}
                                            onOpacityChange={onOpacityChange}
                                            onRetry={onRetryLayer}
                                            onCompare={onCompareLayer}
                                            onInfo={onInfoLayer}
                                            registerToggleRef={registerLayerToggle} />
                                    );
                                })}
                            </ul>
                        </AccordionItemPanel>
                    </AccordionItem>
                );
            })}
        </Accordion>
    );
}

export default LayerPanel;
