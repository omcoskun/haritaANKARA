import React from 'react';
import './ShareButton.css';
import MapToast, { TOAST_DURATION_MS } from './MapToast';
import {
    shareOrCopyUrl,
    SHARE_ARIA_LABEL,
    SHARE_COPIED_MESSAGE,
    SHARE_COPY_ERROR_MESSAGE,
    SHARE_LABEL,
    toastMessageForShareResult
} from '../../services/shareService';

// "Paylaş": shares the current view URL with the system share sheet on touch devices, or copies
// it to the clipboard elsewhere. Notices go through the map's central toast (props.showToast)
// so they reuse MapToast; without that prop the button shows its own MapToast as a fallback.
class ShareButton extends React.Component {
    constructor(props) {
        super(props);
        this.state = { busy: false, toast: null };
        this.unmounted = false;
        this.toastTimer = null;
        this.toastCounter = 0;
    }

    componentWillUnmount() {
        this.unmounted = true;
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
    }

    resolveShareUrl() {
        const { getShareUrl, url } = this.props;
        if (typeof getShareUrl === 'function') {
            try {
                const value = getShareUrl();
                if (typeof value === 'string' && value) return value;
            } catch (error) {
                // Fall back to the address bar below.
            }
        }
        if (typeof url === 'string' && url) return url;
        if (typeof window !== 'undefined' && window.location) {
            return `${window.location.href || ''}`;
        }
        return '';
    }

    notify(message) {
        if (!message) return;
        if (typeof this.props.showToast === 'function') {
            this.props.showToast(message);
            return;
        }
        if (this.unmounted) return;
        this.toastCounter += 1;
        const id = this.toastCounter;
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.setState({ toast: { id, message } });
        this.toastTimer = setTimeout(() => {
            this.toastTimer = null;
            if (this.unmounted) return;
            this.setState(state => (state.toast && state.toast.id === id ? { toast: null } : null));
        }, TOAST_DURATION_MS);
    }

    hideToast = () => {
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        if (!this.unmounted) this.setState(state => (state.toast ? { toast: null } : null));
    }

    handleClick = async () => {
        if (this.state.busy) return;
        const target = this.resolveShareUrl();
        if (!target) {
            this.notify(SHARE_COPY_ERROR_MESSAGE);
            return;
        }
        this.setState({ busy: true });
        let result;
        try {
            result = await shareOrCopyUrl(target);
        } catch (error) {
            result = 'failed';
        }
        if (this.unmounted) return;
        this.setState({ busy: false });
        this.notify(toastMessageForShareResult(result));
    }

    render() {
        const { compact = false, className = '' } = this.props;
        const classes = `shareButton${compact ? ' shareButton-compact' : ''}${className ? ` ${className}` : ''}`;
        const localToast = typeof this.props.showToast === 'function' ? null : this.state.toast;
        return (
            <React.Fragment>
                <button
                    type="button"
                    className={classes}
                    onClick={this.handleClick}
                    disabled={this.state.busy}
                    aria-label={SHARE_ARIA_LABEL}
                    title={SHARE_ARIA_LABEL}
                    aria-busy={this.state.busy ? 'true' : undefined}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="m8.6 13.5 6.8 4" />
                        <path d="m15.4 6.5-6.8 4" />
                    </svg>
                    {!compact && <span className="shareButtonLabel">{SHARE_LABEL}</span>}
                </button>
                {localToast && <MapToast toast={localToast} onDismiss={this.hideToast} />}
            </React.Fragment>
        );
    }
}

export { SHARE_COPIED_MESSAGE };
export default ShareButton;
