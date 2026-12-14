import React from 'react';
import './MapToast.css';
import Icon from './Icon';

// A small message over the map for geolocation errors and similar notices (spec 6.13).
// Normal confirmations use role="status" (polite); actionable errors use role="alert".
export const TOAST_DURATION_MS = 5000;

const ALERT_PATTERNS = [
    /kopyalanamadı/i,
    /yüklenemedi/i,
    /bulunamadı/i,
    /izni verilmedi/i,
    /konumunuz şu an bulunamadı/i,
    /sınırlarının dışında/i
];

const SUCCESS_PATTERNS = [
    /kopyalandı/i,
    /başarıyla/i
];

function toastMessage(toast) {
    if (typeof toast === 'string') return toast;
    if (!toast || typeof toast !== 'object') return '';
    return typeof toast.message === 'string' ? toast.message : '';
}

export function resolveToastRole(toast) {
    if (!toast) return 'status';
    if (typeof toast === 'object') {
        if (toast.kind === 'alert' || toast.kind === 'error') return 'alert';
        if (toast.kind === 'status' || toast.kind === 'success') return 'status';
    }
    const message = toastMessage(toast);
    return ALERT_PATTERNS.some(pattern => pattern.test(message)) ? 'alert' : 'status';
}

export function resolveToastIcon(toast) {
    if (!toast) return 'info';
    if (typeof toast === 'object' && toast.kind === 'success') return 'success';
    if (resolveToastRole(toast) === 'alert') return 'error';
    const message = toastMessage(toast);
    if (SUCCESS_PATTERNS.some(pattern => pattern.test(message))) return 'success';
    return 'info';
}

function MapToast({ toast, onDismiss, onPause, onResume }) {
    const message = toastMessage(toast);
    if (!message) return null;
    const role = resolveToastRole(toast);
    const icon = resolveToastIcon(toast);
    const alert = role === 'alert';
    return (
        <div
            className={`mapToast${alert ? ' mapToast-alert' : ''}`}
            role={role}
            aria-live={alert ? 'assertive' : 'polite'}
            aria-atomic="true"
            onMouseEnter={onPause}
            onMouseLeave={onResume}
            onFocus={onPause}
            onBlur={onResume}>
            <Icon name={icon} size={20} className="mapToastIcon" />
            <p className="mapToastText">{message}</p>
            <button
                type="button"
                className="mapToastClose appButton appButton-icon"
                onClick={onDismiss}
                aria-label="Bildirimi kapat">
                <Icon name="close" size={20} />
            </button>
        </div>
    );
}

export default MapToast;
