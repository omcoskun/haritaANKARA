import React from 'react';
import './OpacitySlider.css';

let opacitySliderCounter = 0;

// Shared controlled visibility control (spec 6.8). The visible label is Görünürlük; at zero
// the label changes to Gizli and the range keeps its native semantics. The input stays a
// native range control: its pointer events never start a sheet drag or map gesture.
class OpacitySlider extends React.Component {
    constructor(props) {
        super(props);
        opacitySliderCounter += 1;
        this.zeroDescriptionId = `opacityZeroDescription-${opacitySliderCounter}`;
        this.lastValue = null;
        this.dirty = false;
    }

    componentWillUnmount() {
        this.unmounted = true;
    }

    valueFrom = (value) => {
        const numeric = Math.min(100, Math.max(0, Math.round(Number(value))));
        return Number.isFinite(numeric) ? numeric : 100;
    }

    emitChange = (value) => {
        if (this.unmounted) return;
        const next = this.valueFrom(value);
        this.lastValue = next;
        if (this.props.onChange) this.props.onChange(this.props.layer && this.props.layer.id, next);
    }

    // The native range input fires onChange for every movement (already aligned with the
    // pointer event cadence), so the map updates continuously. Releasing the pointer/key
    // commits the final value explicitly.
    handleChange = (event) => {
        this.dirty = true;
        this.emitChange(event.target.value);
    }

    handleRelease = (event) => {
        const raw = event && event.target && event.target.value;
        if (raw === undefined || raw === null || raw === '') return;
        const value = this.valueFrom(raw);
        if (this.dirty || value !== this.lastValue) {
            this.dirty = false;
            this.emitChange(value);
        }
    }

    handlePointerDown = (event) => {
        // Never initiate a sheet drag or map gesture from the range.
        event.stopPropagation();
    }

    render() {
        const { value, layer, onChange, className = '' } = this.props;
        const safeValue = this.valueFrom(value);
        const layerId = layer && layer.id;
        const layerLabel = (layer && (layer.displayName || layer.shortName)) || 'Katman';
        const hidden = safeValue === 0;
        const rowClass = `opacityRow${className ? ` ${className}` : ''}`;
        return (
            <div className={rowClass}>
                <span className="opacityLabel">{hidden ? 'Gizli' : 'Görünürlük'}</span>
                <input
                    className="slider"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={safeValue}
                    style={{ '--range-value': `${safeValue}%` }}
                    aria-label={`${layerLabel} görünürlüğü`}
                    aria-valuetext={hidden ? 'Yüzde 0, katman açık ancak görünmüyor.' : `Yüzde ${safeValue}`}
                    aria-describedby={hidden ? this.zeroDescriptionId : undefined}
                    onPointerDown={this.handlePointerDown}
                    onChange={this.handleChange}
                    onPointerUp={this.handleRelease}
                    onPointerCancel={this.handleRelease}
                    onMouseUp={this.handleRelease}
                    onTouchEnd={this.handleRelease}
                    onKeyUp={this.handleRelease}
                    onBlur={this.handleRelease} />
                <output className="opacityValue">%{safeValue}</output>
                {hidden && (
                    <span id={this.zeroDescriptionId} className="srOnly">
                        Katman açık, ancak görünmüyor.
                    </span>
                )}
            </div>
        );
    }
}

export default OpacitySlider;
