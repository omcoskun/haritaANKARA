import React from 'react';
import './WelcomePanel.css';
import Icon from './Icon';

export const WELCOME_TITLE = "Ankara'nın geçmişini keşfet";
export const WELCOME_TEXT = 'Eski haritaları, planları ve hava fotoğraflarını bugünle karşılaştır.';
export const WELCOME_PRIMARY_LABEL = "1934 Kızılay'ı keşfet";
export const WELCOME_SECONDARY_LABEL = 'Haritaya başla';
export const WELCOME_CLOSE_LABEL = 'Tanıtımı kapat';

// The first-visit card. It is not a modal: the map stays usable behind it, and on a phone it
// sits above the collapsed layer sheet. Closing it in any way counts as seen (see
// utils/welcome.js); Escape closes it as well.
class WelcomePanel extends React.Component {
    constructor(props) {
        super(props);
        this.card = null;
        this.previousFocus = null;
        // The card is focused once, when it first appears; reopening it later must not steal
        // the focus back from the map.
        this.focusedOnce = false;
        this.resizeObserver = null;
        this.lastReportedHeight = null;
    }

    componentDidMount() {
        if (this.props.open) {
            this.focusCard();
            this.attachMeasurement();
        }
    }

    componentDidUpdate(prevProps) {
        if (!prevProps.open && this.props.open) {
            this.focusCard();
            this.attachMeasurement();
        } else if (prevProps.open && !this.props.open) {
            this.detachMeasurement();
        } else if (this.props.open) {
            this.measure();
        }
    }

    componentWillUnmount() {
        this.detachMeasurement();
        this.restoreFocus();
    }

    attachMeasurement() {
        this.measure();
        if (typeof ResizeObserver !== 'undefined' && this.card && !this.resizeObserver) {
            this.resizeObserver = new ResizeObserver(() => this.measure());
            this.resizeObserver.observe(this.card);
        }
    }

    detachMeasurement() {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
    }

    // Reports the natural content height (without the bottom safe area, which layoutRects adds
    // back for the sheet surface) so stacked actions or enlarged text still fit (spec 6.10).
    measure() {
        const card = this.card;
        if (!card || typeof card.getBoundingClientRect !== 'function') return;
        const rect = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
        const boundsHeight = rect && Number.isFinite(rect.height) ? rect.height : 0;
        const scrollHeight = Number.isFinite(card.scrollHeight) ? card.scrollHeight : 0;
        const rawHeight = Math.max(boundsHeight, scrollHeight);
        if (!(rawHeight > 0)) return;
        let bottomInset = 0;
        const app = typeof card.closest === 'function' ? card.closest('.mapApp') : null;
        const sheetLayout = Boolean(app && app.classList && typeof app.classList.contains === 'function'
            && app.classList.contains('is-sheetLayout'));
        if (sheetLayout && app && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
            try {
                const value = parseFloat(window.getComputedStyle(app).getPropertyValue('--layout-safe-bottom'));
                if (Number.isFinite(value)) bottomInset = value;
            } catch (error) {
                bottomInset = 0;
            }
        }
        const contentHeight = Math.max(0, Math.round(rawHeight - bottomInset));
        if (contentHeight === this.lastReportedHeight) return;
        this.lastReportedHeight = contentHeight;
        if (this.props.onHeightChange) this.props.onHeightChange(contentHeight);
    }

    focusCard = () => {
        if (this.focusedOnce) return;
        this.focusedOnce = true;
        const active = typeof document !== 'undefined' ? document.activeElement : null;
        if (active && active !== document.body) this.previousFocus = active;
        const focus = () => {
            if (!this.card) return;
            try {
                this.card.focus({ preventScroll: true });
            } catch (error) {
                this.card.focus();
            }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(focus);
        } else {
            focus();
        }
    }

    restoreFocus = () => {
        const target = this.previousFocus;
        this.previousFocus = null;
        if (!target || typeof target.focus !== 'function' || target.isConnected === false) return;
        try {
            target.focus();
        } catch (error) {
            // The element can be gone with its panel; focus simply stays where it is.
        }
    }

    handleClose = () => {
        this.restoreFocus();
        if (this.props.onClose) this.props.onClose();
    }

    handleExplore = (event) => {
        this.restoreFocus();
        // Keyboard activation (Enter/Space) has no pointer click count; move focus to the
        // comparison handle once it appears (spec 6.10).
        const keyboard = Boolean(event && event.detail === 0);
        if (this.props.onExploreExample) this.props.onExploreExample({ keyboard });
    }

    render() {
        if (!this.props.open) return null;
        return (
            <section
                className="welcomePanel"
                ref={el => { this.card = el; }}
                tabIndex={-1}
                role="dialog"
                aria-labelledby="welcomePanelTitle"
                aria-describedby="welcomePanelText">
                <div className="welcomePanelHead">
                    <h2 className="welcomePanelTitle" id="welcomePanelTitle">{WELCOME_TITLE}</h2>
                    <button
                        type="button"
                        className="welcomePanelClose appButton appButton-icon"
                        onClick={this.handleClose}
                        aria-label={WELCOME_CLOSE_LABEL}>
                        <Icon name="close" />
                    </button>
                </div>
                <p className="welcomePanelText" id="welcomePanelText">
                    {WELCOME_TEXT}
                </p>
                <div className="welcomePanelActions">
                    <button type="button" className="welcomePanelPrimary" onClick={this.handleExplore}>
                        {WELCOME_PRIMARY_LABEL}
                    </button>
                    <button type="button" className="welcomePanelSecondary" onClick={this.handleClose}>
                        {WELCOME_SECONDARY_LABEL}
                    </button>
                </div>
            </section>
        );
    }
}

export default WelcomePanel;
