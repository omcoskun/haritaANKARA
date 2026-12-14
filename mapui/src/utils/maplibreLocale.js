// Turkish UI strings for MapLibre's own controls. Passed as the map's `locale` option, so the
// zoom, compass, locate, fullscreen and scale controls get Turkish tooltips and aria labels.
//
// The keys are the ones MapLibre 6.21 reads (dist/maplibre-gl-dev.mjs: src/ui/default_locale.ts).
// MAP_LOCALE_KEYS is kept here so a missing translation fails a test, not the interface.

export const MAP_LOCALE_KEYS = Object.freeze([
    'AttributionControl.ToggleAttribution',
    'AttributionControl.MapFeedback',
    'FullscreenControl.Enter',
    'FullscreenControl.Exit',
    'GeolocateControl.FindMyLocation',
    'GeolocateControl.LocationNotAvailable',
    'LogoControl.Title',
    'Map.Title',
    'Marker.Title',
    'NavigationControl.ResetBearing',
    'NavigationControl.ZoomIn',
    'NavigationControl.ZoomOut',
    'Popup.Close',
    'ScaleControl.Feet',
    'ScaleControl.Meters',
    'ScaleControl.Kilometers',
    'ScaleControl.Miles',
    'ScaleControl.NauticalMiles',
    'GlobeControl.Enable',
    'GlobeControl.Disable',
    'TerrainControl.Enable',
    'TerrainControl.Disable',
    'CooperativeGesturesHandler.WindowsHelpText',
    'CooperativeGesturesHandler.MacHelpText',
    'CooperativeGesturesHandler.MobileHelpText'
]);

export const TURKISH_MAP_LOCALE = Object.freeze({
    'AttributionControl.ToggleAttribution': 'Kaynak bilgisini aç veya kapat',
    'AttributionControl.MapFeedback': 'Harita geri bildirimi',
    'FullscreenControl.Enter': 'Tam ekrana geç',
    'FullscreenControl.Exit': 'Tam ekrandan çık',
    'GeolocateControl.FindMyLocation': 'Konumumu bul',
    'GeolocateControl.LocationNotAvailable': 'Konum kullanılamıyor',
    'LogoControl.Title': 'MapLibre logosu',
    'Map.Title': 'Harita',
    'Marker.Title': 'Harita işaretçisi',
    'NavigationControl.ResetBearing': 'Haritayı döndürmek için sürükleyin, kuzeyi göstermek için tıklayın',
    'NavigationControl.ZoomIn': 'Yakınlaştır',
    'NavigationControl.ZoomOut': 'Uzaklaştır',
    'Popup.Close': 'Açılır pencereyi kapat',
    // The scale control writes the unit after the number; these stay short.
    'ScaleControl.Feet': 'ft',
    'ScaleControl.Meters': 'm',
    'ScaleControl.Kilometers': 'km',
    'ScaleControl.Miles': 'mi',
    'ScaleControl.NauticalMiles': 'nm',
    'GlobeControl.Enable': 'Küre görünümünü aç',
    'GlobeControl.Disable': 'Küre görünümünü kapat',
    'TerrainControl.Enable': 'Arazi görünümünü aç',
    'TerrainControl.Disable': 'Arazi görünümünü kapat',
    'CooperativeGesturesHandler.WindowsHelpText': 'Haritayı yakınlaştırmak için Ctrl + kaydırın',
    'CooperativeGesturesHandler.MacHelpText': 'Haritayı yakınlaştırmak için ⌘ + kaydırın',
    'CooperativeGesturesHandler.MobileHelpText': 'Haritayı kaydırmak için iki parmağınızı kullanın'
});
