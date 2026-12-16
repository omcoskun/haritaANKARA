import React from 'react';
import Ikon from './Ikon';

export default function Yakinlik({ onYakinlastir, onUzaklastir }) {
    return (
        <div className="yakinlik" id="yakinlik" role="group" aria-label="Yakınlık">
            <button type="button" id="y-arti" aria-label="Yakınlaştır" title="Yakınlaştır" onClick={onYakinlastir}>
                <Ikon ad="arti" />
            </button>
            <button type="button" id="y-eksi" aria-label="Uzaklaştır" title="Uzaklaştır" onClick={onUzaklastir}>
                <Ikon ad="eksi" />
            </button>
        </div>
    );
}
