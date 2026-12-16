import React from 'react';
import Ikon from './Ikon';

// Shares the view as it is now: the system's share sheet on a phone, a copied link elsewhere.
export default function Paylas({ onPaylas }) {
    return (
        <button
            type="button"
            className="paylas"
            id="paylas-dugme"
            aria-label="Bu görünümü paylaş"
            title="Bu görünümü paylaş"
            onClick={onPaylas}
        >
            <Ikon ad="paylas" />
        </button>
    );
}
