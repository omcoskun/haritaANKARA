import React from 'react';
import './ViewModeSwitch.css';
import Icon from './Icon';
import { normalizeViewMode } from '../../utils/viewState';

// The four viewing methods from the brief, presented inside a "Görünüm" disclosure in the
// active-layer settings rather than as a permanent grid (spec 6.9).
export const VIEW_MODE_OPTIONS = [
    {
        id: 'normal',
        label: 'Katmanları göster',
        hint: 'Tarihî katmanları ayarlanan görünürlükte göster'
    },
    {
        id: 'opacity',
        label: 'Saydamlığı ayarla',
        hint: 'Tarihî katmanın görünürlüğünü ayarla'
    },
    {
        id: 'swipe',
        label: 'Karşılaştır',
        hint: 'Tarihî görüntüyü günümüzle kaydırarak karşılaştır'
    },
    {
        id: 'today',
        label: 'Yalnızca bugün',
        hint: 'Tarihî katmanları gizle, uydu görüntüsünü göster'
    }
];

export const VIEW_MODE_DISCLOSURE_LABEL = 'Görünüm';
export const VIEW_MODE_OPTIONS_LABEL = 'Görünüm seçenekleri';
export const VIEW_MODE_RESTORE_LABEL = 'Katmanları göster';

export function viewModeLabel(id) {
    const option = VIEW_MODE_OPTIONS.find(item => item.id === id);
    return option ? option.label : VIEW_MODE_OPTIONS[0].label;
}

export function findVisibleOpacitySlider(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    const sliders = doc.querySelectorAll('.mapApp .slider');
    if (!sliders) return null;
    for (let i = 0; i < sliders.length; i += 1) {
        const element = sliders[i];
        if (!element || element.disabled) continue;
        if (typeof element.getBoundingClientRect === 'function') {
            const rect = element.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) continue;
        }
        return element;
    }
    return null;
}

let viewModePanelCounter = 0;

class ViewModeSwitch extends React.Component {
    constructor(props) {
        super(props);
        viewModePanelCounter += 1;
        this.panelId = `viewModeOptions-${viewModePanelCounter}`;
        this.state = { open: false };
        this.rootRef = null;
        this.triggerRef = null;
        this.optionsRef = null;
    }

    componentDidMount() {
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('pointerdown', this.handleDocumentPointerDown);
        }
    }

    componentDidUpdate(prevProps, prevState) {
        if (!prevState.open && this.state.open) this.focusFirstOption();
    }

    componentWillUnmount() {
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
        }
    }

    handleDocumentPointerDown = (event) => {
        if (!this.state.open) return;
        const root = this.rootRef;
        if (root && typeof root.contains === 'function' && root.contains(event.target)) return;
        if (this.state.open) this.setState({ open: false });
    }

    scheduleFrame(callback) {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(callback);
        } else {
            callback();
        }
    }

    focusFirstOption = () => {
        this.scheduleFrame(() => {
            const options = this.optionsRef;
            if (!options || typeof options.querySelector !== 'function') return;
            const first = options.querySelector('button');
            if (!first || typeof first.focus !== 'function') return;
            try {
                first.focus({ preventScroll: true });
            } catch (error) {
                first.focus();
            }
        });
    }

    focusTrigger = () => {
        const trigger = this.triggerRef;
        if (!trigger || typeof trigger.focus !== 'function') return;
        try {
            trigger.focus({ preventScroll: true });
        } catch (error) {
            trigger.focus();
        }
    }

    focusOpacityControl = () => {
        if (typeof this.props.onRevealOpacity === 'function') {
            this.props.onRevealOpacity();
            return;
        }
        const target = findVisibleOpacitySlider(typeof document !== 'undefined' ? document : null);
        if (!target || typeof target.focus !== 'function') return;
        try {
            target.focus({ preventScroll: true });
        } catch (error) {
            target.focus();
        }
    }

    openOptions = () => {
        this.setState({ open: true });
    }

    closeOptions = (restoreFocus) => {
        if (!this.state.open) return;
        this.setState({ open: false }, () => {
            if (restoreFocus) this.focusTrigger();
        });
    }

    toggleOptions = () => {
        if (this.state.open) this.closeOptions(true);
        else this.openOptions();
    }

    handleKeyDown = (event) => {
        if (event.key !== 'Escape' || !this.state.open) return;
        event.preventDefault();
        event.stopPropagation();
        this.closeOptions(true);
    }

    handleOptionClick = (option) => {
        if (!option) return;
        const current = normalizeViewMode(this.props.viewMode);
        const changed = option.id !== current;
        if (changed && this.props.onChange) this.props.onChange(option.id);
        const wasOpen = this.state.open;
        if (wasOpen) {
            this.setState({ open: false }, () => {
                if (option.id === 'opacity') return;
                this.focusTrigger();
            });
        }
        if (option.id === 'opacity') {
            // Let the parent reveal the range control first (for example expand the sheet),
            // then focus it on the next frame.
            this.scheduleFrame(() => this.focusOpacityControl());
        }
    }

    render() {
        const current = normalizeViewMode(this.props.viewMode);
        if (current === 'swipe' || !this.props.hasOpenLayer) return null;
        const open = this.state.open;
        return (
            <div
                className="viewModeSwitch"
                ref={el => { this.rootRef = el; }}
                onKeyDown={this.handleKeyDown}>
                <button
                    type="button"
                    className="viewModeSwitchToggle"
                    ref={el => { this.triggerRef = el; }}
                    aria-expanded={open}
                    aria-controls={this.panelId}
                    onClick={this.toggleOptions}>
                    <span>{VIEW_MODE_DISCLOSURE_LABEL}</span>
                    <Icon name="chevronRight" size={18} className="viewModeSwitchChevron" />
                </button>
                {current === 'today' && !open && (
                    <button
                        type="button"
                        className="viewModeRestoreButton"
                        onClick={() => this.handleOptionClick(VIEW_MODE_OPTIONS[0])}>
                        {VIEW_MODE_RESTORE_LABEL}
                    </button>
                )}
                {open && (
                    <div
                        id={this.panelId}
                        className="viewModeOptions"
                        role="group"
                        aria-label={VIEW_MODE_OPTIONS_LABEL}
                        ref={el => { this.optionsRef = el; }}>
                        {VIEW_MODE_OPTIONS.map(option => {
                            const selected = option.id === current;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    className={`viewModeSwitchButton${selected ? ' isSelected' : ''}`}
                                    aria-pressed={selected}
                                    title={option.hint}
                                    onClick={() => this.handleOptionClick(option)}>
                                    <span className="viewModeSwitchCheck" aria-hidden="true">
                                        {selected && <Icon name="success" size={18} />}
                                    </span>
                                    <span className="viewModeSwitchLabel">{option.label}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }
}

export default ViewModeSwitch;
