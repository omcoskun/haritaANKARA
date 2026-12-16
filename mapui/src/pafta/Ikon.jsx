import React from 'react';

export function IkonTanimlari() {
    return (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
            <defs>
                <symbol id="i-menu" viewBox="0 0 20 20"><path d="M3 5.5h14M3 10h14M3 14.5h14"/></symbol>
                <symbol id="i-ara" viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2 17 17"/></symbol>
                <symbol id="i-arti" viewBox="0 0 20 20"><path d="M10 4v12M4 10h12"/></symbol>
                <symbol id="i-eksi" viewBox="0 0 20 20"><path d="M4 10h12"/></symbol>
                <symbol id="i-kapat" viewBox="0 0 20 20"><path d="m5 5 10 10M15 5 5 15"/></symbol>
                <symbol id="i-kiyas" viewBox="0 0 20 20"><rect x="2.5" y="4" width="15" height="12"/><path d="M10 1.5v17"/><path d="M5 7.5 3.2 10 5 12.5M15 7.5l1.8 2.5-1.8 2.5" className="ince"/></symbol>
                <symbol id="i-opak" viewBox="0 0 20 20"><circle cx="10" cy="10" r="6.5"/><path d="M10 3.5a6.5 6.5 0 0 0 0 13z" className="dolu"/></symbol>
                <symbol id="i-bilgi" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><path d="M10 9v5"/><path d="M10 6.2v.1" className="kalin"/></symbol>
                <symbol id="i-asagi" viewBox="0 0 20 20"><path d="m5.5 8 4.5 4.5L14.5 8"/></symbol>
                <symbol id="i-katman" viewBox="0 0 20 20"><path d="m10 3 7 3.6-7 3.6-7-3.6z"/><path d="m3 10 7 3.6 7-3.6M3 13.4 10 17l7-3.6"/></symbol>
                <symbol id="i-etiket" viewBox="0 0 20 20"><path d="M3 15.5 6.6 5h1.8L12 15.5M4.4 12h6.2"/><path d="M17 15.5v-4.2a1.9 1.9 0 0 0-3.8 0M17 13.6a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 0 1 3.8 0z" className="ince"/></symbol>
                <symbol id="i-konum" viewBox="0 0 20 20"><circle cx="10" cy="10" r="5"/><path d="M10 1.5V5M10 15v3.5M1.5 10H5M15 10h3.5"/><circle cx="10" cy="10" r="1.2" className="dolu"/></symbol>
                <symbol id="i-paylas" viewBox="0 0 20 20"><path d="M15 4 5 10 15 16"/><circle cx="5" cy="10" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="4" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="16" r="2" fill="currentColor" stroke="none"/></symbol>
                <symbol id="i-dis" viewBox="0 0 20 20"><path d="M8 4H4v12h12v-4"/><path d="M11 3.5h5.5V9M16.5 3.5 9 11"/></symbol>
                <symbol id="i-tik" viewBox="0 0 20 20"><path d="m4.5 10.5 3.5 3.5 7.5-8"/></symbol>
                <symbol id="i-cerceve" viewBox="0 0 20 20"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/></symbol>
                <symbol id="i-pusula" viewBox="0 0 20 20"><path d="M10 2.5 13.2 10H6.8z" className="dolu"/><path d="M6.8 10 10 17.5l3.2-7.5"/></symbol>
                <symbol id="i-ev" viewBox="0 0 20 20"><path d="M3 9.5 10 3.5l7 6M5 8v8.5h10V8"/><path d="M8.5 16.5v-4.5h3v4.5" className="ince"/></symbol>
                <symbol id="i-tamekran" viewBox="0 0 20 20"><path d="M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5"/></symbol>
                <symbol id="i-tamekran-cik" viewBox="0 0 20 20"><path d="M7.5 3v4.5H3M12.5 3v4.5H17M17 12.5h-4.5V17M3 12.5h4.5V17"/></symbol>
                <symbol id="i-yukari" viewBox="0 0 20 20"><path d="M10 16V4.5M5.5 9 10 4.5 14.5 9"/></symbol>
                <symbol id="i-goz" viewBox="0 0 20 20"><path d="M2 10s3-5.5 8-5.5 8 5.5 8 5.5-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.4"/></symbol>
                <symbol id="i-goz-kapali" viewBox="0 0 20 20"><path d="M2 10s3-5.5 8-5.5 8 5.5 8 5.5-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.4"/><path d="M3.5 16.5 16.5 3.5"/></symbol>
            </defs>
        </svg>
    );
}

export default function Ikon({ ad, className }) {
    return (
        <svg className={className ? `ikon ${className}` : 'ikon'} aria-hidden="true" focusable="false">
            <use href={`#i-${ad}`} />
        </svg>
    );
}
