import React from 'react';
import Icon from './Icon';

// A small message over the map for geolocation errors and similar notices. It is read by screen
// readers through role="status" and hides itself after a few seconds, or when dismissed.
export const TOAST_DURATION_MS = 5000;

function MapToast({ toast, onDismiss, onPause, onResume }) {
    if (!toast || !toast.message) return null;
    return (
        <div
            className="mapToast"
            role="status"
            aria-live="polite"
            onMouseEnter={onPause}
            onMouseLeave={onResume}
            onFocus={onPause}
            onBlur={onResume}>
            <Icon name="info" size={20} className="mapToastIcon" />
            <p className="mapToastText">{toast.message}</p>
            <button
                type="button"
                className="mapToastClose appButton appButton-icon"
                onClick={onDismiss}
                aria-label="Bildirimi kapat">
                <Icon name="close" />
            </button>
        </div>
    );
}

export default MapToast;
