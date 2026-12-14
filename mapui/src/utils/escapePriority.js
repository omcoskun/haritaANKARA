// One central rule for the Escape key, ordered from the topmost layer downwards (spec 10.3).
// Dialogs are native <dialog> elements and close themselves before this rule runs.
export function resolveEscapeAction({
    dialogOpen = false,
    controlsMenuOpen = false,
    labelsSettingsOpen = false,
    searchListboxOpen = false,
    welcomeVisible = false,
    timelineChooserOpen = false,
    timelineOpen = false,
    viewMode = 'normal',
    compareHandleFocused = false,
    isMobile = false,
    sheetState = 'collapsed',
    panelOpen = false
} = {}) {
    if (dialogOpen) return 'none';
    if (controlsMenuOpen) return 'closeControlsMenu';
    if (labelsSettingsOpen) return 'closeLabelsSettings';
    if (searchListboxOpen) return 'closeSearch';
    if (welcomeVisible) return 'closeWelcome';
    if (timelineChooserOpen) return 'closeTimelineChooser';
    if (timelineOpen) return 'closeTimeline';
    if (viewMode === 'swipe' && compareHandleFocused) return 'exitComparison';
    if (isMobile) return sheetState !== 'collapsed' ? 'collapseSheet' : 'none';
    return panelOpen ? 'closePanel' : 'none';
}
