import React from 'react';
import Ikon from './Ikon';

// The parent opens and closes the dialog through `kutu`, a ref (showModal, close); onKapandi
// follows every way of closing it, Escape included. It opens from the menu or from "Hakkında"
// in the "i" box; the footer names the two people behind the site, each with their links.
export default function Hakkinda({ kutu, onKapat, onKapandi }) {
    return (
        <dialog
            className="hakkinda"
            id="hakkinda"
            aria-labelledby="hakkinda-baslik"
            ref={kutu}
            onClick={event => { if (event.target === event.currentTarget) onKapat(); }}
            onClose={onKapandi}
        >
            <div className="hakkinda__ic">
                <header className="hakkinda__ust">
                    <h2 id="hakkinda-baslik">Harita Ankara nedir?</h2>
                    <button type="button" className="dugme-ikon" id="hakkinda-kapat" aria-label="Kapat" onClick={onKapat}><Ikon ad="kapat" /></button>
                </header>
                <div className="hakkinda__govde">
                    <p>“Harita Ankara” keyfekeder yaptığım bir çalışma, hadi mesleki deformasyon ürünü diyelim. Angara bebesi olarak eski haritaları sürekli inceleyip Atatürk’ün ve Cumhuriyet Dönemi’nin eserlerine bakarken, bunları günümüzle karşılaştırmak istedim.</p>
                    <p>Belki tarihsel süreçte kente kazandırılanları ve kente yapılan eziyetleri de izlemek olanaklı olur. Özellikle “Ankara’nın Altında Dereler Var” belgeselini izledikten sonra her dönem yapılan eziyet biraz daha anlaşılır oluyor.</p>
                    <h3>Neler görebilirsiniz?</h3>
                    <ul>
                        <li>Tüm akarsuların bugün yol olduğunu,</li>
                        <li>AŞTİ’nin bulunduğu alanın 1957 planında golf sahası olarak bırakıldığını,</li>
                        <li>1940’ta Anıtkabir’in henüz olmadığını,</li>
                        <li>2000’de Bağlıca’nın henüz bir köy olduğunu.</li>
                    </ul>
                    <h3>Nasıl yapıldı?</h3>
                    <p>Üniversite hocalarımdan ve birkaç sivil toplum kuruluşundan arşiv paylaşmalarını istedim, cevap alamadım. Harita ve planların tümünü internetten buldum, buldukça da eklemeye devam ediyorum.</p>
                    <p>Bulduklarım yalnız bir imajdı, koordinat bilgileri yoktu. En çok zamanımı alan bunları koordinatlandırma işlemi oldu. Bu işlem sonrasında oluşan GeoTIFF’leri Mapbox’ta yayımladım ve MapLibre GL JS ile online harita haline getirdim. Uydu görüntülerini yine Mapbox sağlıyor.</p>
                    <p className="hakkinda__not">Yer adları: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap katkıcıları</a>, ODbL. Yazı tipi: Jost, SIL Open Font License.</p>
                    <h3>Bana ulaşın</h3>
                    <p>Her konuda bana ulaşın. Özellikle “işte o benim! Benim eski bir haritam var” diyenler. “Şunu da yapsanaaaa yaaaa” değil de “benim de yapacaklarım var” diyenlerin daha sık ulaşmasını bekliyorum.</p>
                </div>
                <footer className="hakkinda__alt">
                    <div className="hakkinda__kisi">
                        <span className="hakkinda__ad">İbrahim SARIÇİÇEK</span>
                        <a href="mailto:ibrahimsaricicek@gmail.com">E-posta</a>
                        <a href="https://www.linkedin.com/in/ibrahimsaricicek/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
                        <a href="https://github.com/saricicekibrahim/haritaANKARA" target="_blank" rel="noopener noreferrer">GitHub</a>
                    </div>
                    <div className="hakkinda__kisi">
                        <span className="hakkinda__ad">Ömer Mert COŞKUN</span>
                        <a href="mailto:mertc0604@gmail.com">E-posta</a>
                        <a href="https://www.linkedin.com/in/omcoskun/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
                        <a href="https://github.com/omcoskun" target="_blank" rel="noopener noreferrer">GitHub</a>
                    </div>
                </footer>
            </div>
        </dialog>
    );
}
