import React from 'react';

export default function Bildirim({ metin, acik }) {
    return (
        <div className={acik ? 'bildirim acik' : 'bildirim'} id="bildirim" role="status" aria-live="polite">{metin}</div>
    );
}
