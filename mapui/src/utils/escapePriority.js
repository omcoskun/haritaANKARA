// One central rule for the Escape key, ordered from the topmost layer downwards.
// Dialogs are native <dialog> elements and close themselves before this rule runs.
export function resolveEscapeAction({
    dialogOpen = false,
    controlsMenuOpen = false,
    searchListboxOpen = false,
    welcomeVisible = false,
    viewMode = 'normal',
    compareHandleFocused = false,
    isMobile = false,
    sheetState = 'collapsed',
    panelOpen = false
} = {}) {
    if (dialogOpen) return 'none';
    if (controlsMenuOpen) return 'closeControlsMenu';
    if (searchListboxOpen) return 'closeSearch';
    if (welcomeVisible) return 'closeWelcome';
    if (viewMode === 'swipe' && compareHandleFocused) return 'exitComparison';
    if (isMobile) return sheetState !== 'collapsed' ? 'collapseSheet' : 'none';
    return panelOpen ? 'closePanel' : 'none';
}
