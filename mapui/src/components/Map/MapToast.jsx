import React from 'react';

// A small message over the map for geolocation errors and similar notices. It is read by screen
// readers through role="status" and hides itself after a few seconds, or when dismissed.
export const TOAST_DURATION_MS = 5000;

function MapToast({ toast, onDismiss }) {
    if (!toast || !toast.message) return null;
    return (
        <div className="mapToast" role="status" aria-live="polite">
            <p className="mapToastText">{toast.message}</p>
            <button type="button" className="mapToastClose" onClick={onDismiss} aria-label="Bildirimi kapat">
                ×
            </button>
        </div>
    );
}

export default MapToast;
