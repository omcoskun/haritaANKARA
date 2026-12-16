import React from 'react';
import Ikon from './Ikon';
import { isLevel } from './kamera';

/*
 * The compass, under the share tag. It is there only while the map is turned or tilted: the
 * needle points to north, and it leans back as the map tilts. A press brings the map back flat,
 * north up.
 */
export default function Pusula({ yon = 0, egim = 0, onDuzle }) {
    const gorunur = !isLevel(yon, egim);
    return (
        <button
            type="button"
            className="pusula"
            id="pusula"
            hidden={!gorunur}
            aria-label="Kuzeyi göster, haritayı düzle"
            title="Kuzeyi göster, haritayı düzle"
            onClick={onDuzle}
        >
            <span className="pusula__igne" style={{ transform: `rotateX(${Math.round(egim)}deg) rotate(${-yon}deg)` }}>
                <Ikon ad="pusula" />
            </span>
        </button>
    );
}
