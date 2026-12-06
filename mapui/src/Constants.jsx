export const MAP_CONSTANTS = {
    MAPBOX_TOKEN : 'pk.eyJ1IjoiaWJyYWhpbXNhcmljaWNlayIsImEiOiJjOTY5MzE2YzVkMmY4ZjkxNDZiOWNkMGQ4MDJiZTE3MCJ9.BnJGGOoXAdwicB9shSV_Qg',
    // Where the map opens.
    START_VIEW: { center: [32.854386, 39.930696], zoom: 12.4, pitch: 40, bearing: -20 },
    // Nobody can move or zoom out past this box: west, south, east, north. It is Ankara with
    // some of its surroundings; every layer lies well inside it. The box is this tall so that
    // a phone held upright can still zoom out far enough to fit the widest map (2000) on its
    // screen. null lifts the limit.
    MAX_BOUNDS: [32.3, 39.45, 33.3, 40.45],
    MAP_TXT : "map",
    PLAN_TXT: "plan",
    AERIAL_TXT: "aerialPhoto"
}