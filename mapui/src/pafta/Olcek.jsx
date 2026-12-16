import React from 'react';

// The scale bar beside the Mapbox logo: a bracket as long as a round distance, and that distance.
export default function Olcek({ olcek }) {
    if (!olcek) return null;
    return (
        <div className="olcek" id="olcek" role="img" aria-label={`Ölçek: ${olcek.label}`}>
            <span className="olcek__cizgi" style={{ width: `${olcek.width}px` }} />
            <span className="olcek__metin" aria-hidden="true">{olcek.label}</span>
        </div>
    );
}
