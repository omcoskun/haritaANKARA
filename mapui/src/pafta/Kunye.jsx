import React from 'react';

export default function Kunye({ yil, ad, alt }) {
    return (
        <section className="kunye" id="kunye" aria-label="Ekrandaki görüntü">
            <div className="kunye__sec">
                <span className="kunye__yil">{yil}</span>
                <span className="kunye__ad">{ad}</span>
                <span className="kunye__alt">{alt}</span>
            </div>
        </section>
    );
}
