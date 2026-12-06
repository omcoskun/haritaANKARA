// How close the map goes to someone who has just pressed the locate button: near enough to
// tell the streets apart. It is the zoom the button stopped at before it followed the user.
export const FOLLOW_ZOOM = 15;

// While it follows the user, MapLibre's locate button either sets the zoom again on every
// position, undoing what the user chose, or never touches it. It is told never to touch it
// (zoomToUserAccuracy: false), and this closes in once, on the first position after the
// button is pressed.
export function closeInOnFirstPosition(map, button) {
    let first = false;
    button.on('trackuserlocationstart', () => { first = true; });
    // Pressed again after moving the map away: back to the user, at the zoom they chose.
    button.on('userlocationfocus', () => { first = false; });
    button.on('geolocate', ({ coords }) => {
        if (first && map.getZoom() < FOLLOW_ZOOM) {
            map.flyTo({ center: [coords.longitude, coords.latitude], zoom: FOLLOW_ZOOM });
        }
        first = false;
    });
}
