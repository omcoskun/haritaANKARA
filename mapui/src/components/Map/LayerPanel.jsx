import React from 'react';
import LayerItem from './LayerItem';
import Icon from './Icon';
import { getLayerErrorReason, getLayerStatus } from '../../services/layerService';
import {
    Accordion,
    AccordionItem,
    AccordionItemButton,
    AccordionItemHeading,
    AccordionItemPanel,
} from 'react-accessible-accordion';
import {
    getCategoryIcon,
    sortedLayersForCategory
} from '../../utils/layerPresentation';

function CategoryRowContent({ category, total, openCount }) {
    return (
        <span className="categoryRowContent">
            <Icon name={getCategoryIcon(category.id)} size={20} className={`categoryIcon categoryIcon-${category.id}`} />
            <span className="categoryLabel">{category.label}</span>
            <span className="categoryCount">{total}</span>
            {openCount > 0 && (
                <span
                    className="countBadge categoryActiveCount"
                    aria-label={`${openCount} katman açık`}>
                    {openCount}
                </span>
            )}
            <span className="categoryChevron" aria-hidden="true">
                <Icon name="chevronRight" size={16} />
            </span>
        </span>
    );
}

function computeGroups(categories, layers, openLayers) {
    return (categories || []).map(category => {
        const groupLayers = sortedLayersForCategory(layers || [], category.id);
        const openCount = groupLayers.filter(layer => openLayers.includes(layer.id)).length;
        return { category, layers: groupLayers, openCount, total: groupLayers.length };
    });
}

function LayerPanel({
    categories = [],
    layers = [],
    openLayers = [],
    layerStatuses,
    mapLoaded,
    topVisibleLayerId,
    onEnableLayer,
    onDisableLayer,
    onRetryLayer,
    onInfoLayer,
    registerLayerToggle,
    variant = 'accordion',
    preExpandedCategory = null,
    onExpandedChange = null,
    onActivateCategory = null,
    categoryRowHeight = null
}) {
    const groups = computeGroups(categories, layers, openLayers);

    if (variant === 'half') {
        const short = categoryRowHeight !== null && categoryRowHeight !== undefined
            && categoryRowHeight <= 44;
        return (
            <ul className={`categoryList${short ? ' is-short' : ''}`}>
                {groups.map(group => (
                    <li key={group.category.id} className="categoryListItem">
                        <button
                            type="button"
                            className="accordion__button categoryRow"
                            onClick={() => {
                                if (onActivateCategory) onActivateCategory(group.category.id);
                            }}>
                            <CategoryRowContent
                                category={group.category}
                                total={group.total}
                                openCount={group.openCount} />
                        </button>
                    </li>
                ))}
            </ul>
        );
    }

    const validPreExpanded = preExpandedCategory
        && categories.some(category => category.id === preExpandedCategory)
        ? [preExpandedCategory]
        : [];

    return (
        <Accordion
            allowZeroExpanded
            preExpanded={validPreExpanded}
            onChange={expanded => { if (onExpandedChange) onExpandedChange(expanded); }}>
            {groups.map(group => {
                const { category } = group;
                return (
                    <AccordionItem key={category.id} uuid={category.id}>
                        <AccordionItemHeading>
                            <AccordionItemButton>
                                <CategoryRowContent
                                    category={category}
                                    total={group.total}
                                    openCount={group.openCount} />
                            </AccordionItemButton>
                        </AccordionItemHeading>
                        <AccordionItemPanel>
                            <ul className="layerList">
                                {group.layers.map(layer => {
                                    const isOpen = openLayers.includes(layer.id);
                                    const status = getLayerStatus(layerStatuses, layer.id);
                                    const errorReason = getLayerErrorReason(layerStatuses, layer.id);
                                    // With a single layer on there is nothing to tell apart in the catalog.
                                    const isOnTop = openLayers.length > 1 && layer.id === topVisibleLayerId;
                                    return (
                                        <LayerItem
                                            key={layer.id}
                                            layer={layer}
                                            isOpen={isOpen}
                                            isOnTop={isOnTop}
                                            status={status}
                                            errorReason={errorReason}
                                            mapLoaded={mapLoaded}
                                            onEnable={onEnableLayer}
                                            onDisable={onDisableLayer}
                                            onRetry={onRetryLayer}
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
