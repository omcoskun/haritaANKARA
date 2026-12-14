import React from 'react';
import './OpacitySlider.css';

let opacitySliderCounter = 0;

// Shared controlled visibility control (spec 6.8). The visible label is Görünürlük; at zero
// the label changes to Gizli and the range keeps its native semantics.
class OpacitySlider extends React.Component {
    constructor(props) {
        super(props);
        opacitySliderCounter += 1;
        this.zeroDescriptionId = `opacityZeroDescription-${opacitySliderCounter}`;
    }

    render() {
        const { value, layer, onChange, className = '' } = this.props;
        const numeric = Math.min(100, Math.max(0, Math.round(Number(value))));
        const safeValue = Number.isFinite(numeric) ? numeric : 100;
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
                    onChange={event => {
                        if (onChange) onChange(layerId, Number(event.target.value));
                    }}
                />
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
