import React from 'react';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import MapToast, { resolveToastIcon, resolveToastRole, TOAST_DURATION_MS } from './MapToast';

describe('MapToast roles and presentation', () => {
    test('uses role status for ordinary confirmations and role alert for actionable errors', () => {
        expect(resolveToastRole({ message: 'Bağlantı kopyalandı' })).toBe('status');
        expect(resolveToastRole({ message: 'Bağlantı kopyalanamadı' })).toBe('alert');
        expect(resolveToastRole({ message: 'Konum izni verilmedi. Tarayıcı ayarlarından konum iznini açabilirsiniz.' }))
            .toBe('alert');
        expect(resolveToastRole({ message: 'Bir şey oldu', kind: 'alert' })).toBe('alert');
        expect(resolveToastRole({ message: 'Tamam', kind: 'success' })).toBe('status');
    });

    test('picks a leading status icon for each toast kind', () => {
        expect(resolveToastIcon({ message: 'Bağlantı kopyalandı' })).toBe('success');
        expect(resolveToastIcon({ message: 'Bağlantı kopyalanamadı' })).toBe('error');
        expect(resolveToastIcon({ message: 'Konumunuz güncellendi' })).toBe('info');
    });

    test('renders the status toast with a 44 px close control and short duration', () => {
        expect(TOAST_DURATION_MS).toBe(5000);
        const statusMarkup = renderToStaticMarkup(React.createElement(MapToast, {
            toast: { id: 1, message: 'Bağlantı kopyalandı' },
            onDismiss: () => {}
        }));
        expect(statusMarkup).toContain('class="mapToast"');
        expect(statusMarkup).toContain('role="status"');
        expect(statusMarkup).toContain('aria-live="polite"');
        expect(statusMarkup).toContain('Bağlantı kopyalandı');
        expect(statusMarkup).toContain('class="mapToastClose appButton appButton-icon"');
        expect(statusMarkup).toContain('aria-label="Bildirimi kapat"');

        const alertMarkup = renderToStaticMarkup(React.createElement(MapToast, {
            toast: { id: 2, message: 'Bağlantı kopyalanamadı' },
            onDismiss: () => {}
        }));
        expect(alertMarkup).toContain('mapToast mapToast-alert');
        expect(alertMarkup).toContain('role="alert"');
        expect(alertMarkup).toContain('aria-live="assertive"');
        expect(renderToStaticMarkup(React.createElement(MapToast, { toast: null }))).toBe('');
    });
});
