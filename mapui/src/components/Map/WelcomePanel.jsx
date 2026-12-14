import React from 'react';
import './WelcomePanel.css';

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
    }

    componentDidMount() {
        document.addEventListener('keydown', this.handleKeyDown);
        if (this.props.open) this.focusCard();
    }

    componentDidUpdate(prevProps) {
        if (!prevProps.open && this.props.open) this.focusCard();
    }
    componentWillUnmount() {
        document.removeEventListener('keydown', this.handleKeyDown);
        this.restoreFocus();
    }

    focusCard = () => {
        if (this.focusedOnce) return;
        this.focusedOnce = true;
        const active = typeof document !== 'undefined' ? document.activeElement : null;
        if (active && active !== document.body) this.previousFocus = active;
        const focus = () => {
            if (this.card) this.card.focus();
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

    handleKeyDown = (event) => {
        if (event.key !== 'Escape' || !this.props.open) return;
        // A layer info dialog or "Bu nedir?" on top closes first.
        if (document.querySelector('dialog[open]')) return;
        // The map has its own Escape handling for the sheet and the panel; the intro closes first.
        event.stopPropagation();
        this.handleClose();
    }

    handleClose = () => {
        if (this.props.onClose) this.props.onClose();
    }

    handleExplore = () => {
        this.restoreFocus();
        if (this.props.onExploreExample) this.props.onExploreExample();
    }

    render() {
        if (!this.props.open) return null;
        return (
            <section
                className="welcomePanel"
                ref={el => this.card = el}
                tabIndex={-1}
                role="dialog"
                aria-labelledby="welcomePanelTitle"
                aria-describedby="welcomePanelText">
                <div className="welcomePanelHead">
                    <h2 className="welcomePanelTitle" id="welcomePanelTitle">Ankara'nın geçmişini keşfet</h2>
                    <button
                        type="button"
                        className="welcomePanelClose"
                        onClick={this.handleClose}
                        aria-label="Tanıtımı kapat">
                        ×
                    </button>
                </div>
                <p className="welcomePanelText" id="welcomePanelText">
                    Eski haritaları, şehir planlarını ve hava fotoğraflarını günümüzle karşılaştır.
                </p>
                <div className="welcomePanelActions">
                    <button type="button" className="welcomePanelPrimary" onClick={this.handleExplore}>
                        1934 Kızılay'ı keşfet
                    </button>
                    <button type="button" className="welcomePanelSecondary" onClick={this.handleClose}>
                        Haritaya başla
                    </button>
                </div>
            </section>
        );
    }
}

export default WelcomePanel;
