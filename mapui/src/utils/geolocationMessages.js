// Turkish messages for the browser's geolocation errors. The locate control fires an "error"
// event carrying the Geolocation API error code (1 = permission denied, 2 = position unavailable,
// 3 = timeout) and an "outofmaxbounds" event when the user is outside the map's maximum bounds.

export const GEOLOCATION_MESSAGES = Object.freeze({
    permissionDenied: 'Konum izni verilmedi. Tarayıcı ayarlarından konum iznini açabilirsiniz.',
    unavailable: 'Konumunuz şu an bulunamadı.',
    outOfBounds: 'Konumunuz Ankara harita sınırlarının dışında. Harita yalnızca Ankara ve çevresini gösterir.'
});

export const GEOLOCATION_ERROR_CODES = Object.freeze({
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3
});

export function geolocationErrorMessage(event) {
    const code = Number(event && event.code);
    if (code === GEOLOCATION_ERROR_CODES.PERMISSION_DENIED) {
        return GEOLOCATION_MESSAGES.permissionDenied;
    }
    return GEOLOCATION_MESSAGES.unavailable;
}

// Message for a GeolocateControl event: "error" carries a code, "outofmaxbounds" is its own type.
export function geolocationMessageForEvent(type, event) {
    if (type === 'outofmaxbounds') return GEOLOCATION_MESSAGES.outOfBounds;
    return geolocationErrorMessage(event);
}
