import React from 'react';
import Ikon from './Ikon';

export default function Plaka({ gizli, menuAcik, onMenu, onAra }) {
    return (
        <div className="plaka" id="plaka" hidden={gizli}>
            <button
                type="button"
                className="plaka__ad"
                id="menu-dugme"
                aria-haspopup="true"
                aria-expanded={menuAcik ? 'true' : 'false'}
                aria-controls="menu"
                onClick={onMenu}
            >
                <Ikon ad="menu" />
                <span>HARİTA ANKARA</span>
            </button>
            <button
                type="button"
                className="plaka__ara"
                id="ara-dugme"
                aria-label="Yer ara"
                title="Yer ara"
                onClick={onAra}
            >
                <Ikon ad="ara" />
            </button>
        </div>
    );
}
