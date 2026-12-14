import { describe, expect, test } from 'vitest';
import { MAP_LOCALE_KEYS, TURKISH_MAP_LOCALE } from './maplibreLocale';

// The keys MapLibre 6.21's default_locale.ts defines. Kept here literally so that a MapLibre
// update which adds or renames a string shows up as a failing test instead of an English tooltip.
const LOCALE_KEYS_IN_MAPLIBRE_6_21 = [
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
];

describe('MapLibre Turkish locale', () => {
    test('translates every string MapLibre has, and nothing else', () => {
        expect([...MAP_LOCALE_KEYS].sort()).toEqual([...LOCALE_KEYS_IN_MAPLIBRE_6_21].sort());
        expect(Object.keys(TURKISH_MAP_LOCALE).sort()).toEqual([...MAP_LOCALE_KEYS].sort());
    });

    test('has a non-empty translation for each key', () => {
        MAP_LOCALE_KEYS.forEach(key => {
            expect(typeof TURKISH_MAP_LOCALE[key], key).toBe('string');
            expect(TURKISH_MAP_LOCALE[key].trim().length, key).toBeGreaterThan(0);
        });
    });

    test('translates the controls the map adds itself', () => {
        expect(TURKISH_MAP_LOCALE['NavigationControl.ZoomIn']).toBe('Yakınlaştır');
        expect(TURKISH_MAP_LOCALE['NavigationControl.ZoomOut']).toBe('Uzaklaştır');
        expect(TURKISH_MAP_LOCALE['GeolocateControl.FindMyLocation']).toBe('Konumumu bul');
        expect(TURKISH_MAP_LOCALE['FullscreenControl.Enter']).toBe('Tam ekrana geç');
        expect(TURKISH_MAP_LOCALE['FullscreenControl.Exit']).toBe('Tam ekrandan çık');
        expect(TURKISH_MAP_LOCALE['NavigationControl.ResetBearing']).toContain('kuzeyi');
    });

    test('does not leave English control names in place', () => {
        const english = [
            'Zoom in',
            'Zoom out',
            'Find my location',
            'Enter fullscreen',
            'Exit fullscreen',
            'Toggle attribution',
            'Close popup'
        ];
        Object.values(TURKISH_MAP_LOCALE).forEach(value => {
            english.forEach(word => expect(value).not.toContain(word));
        });
    });
});
