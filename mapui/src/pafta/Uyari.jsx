import React from 'react';

// The notice only prints its words; gorunum.js decides them and what the button does.
export default function Uyari({ tur, metin = '', dugme = '', onDugme }) {
    const icerik = tur ? { metin, dugme } : null;

    return (
        <div className="uyari" id="uyari" hidden={!tur} data-tur={tur || undefined}>
            <span className="uyari__metin" id="uyari-metin" role="status">{icerik ? icerik.metin : ''}</span>
            <button type="button" className="uyari__dugme" id="uyari-dugme" onClick={onDugme}>{icerik ? icerik.dugme : ''}</button>
        </div>
    );
}
