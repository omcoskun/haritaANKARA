import React from 'react';
import { getLayerErrorMessage, LAYER_STATUS } from '../../services/layerService';

class StoryViewer extends React.Component {
    componentDidMount() {
        if (this.closeButton) this.closeButton.focus();
    }

    render() {
        const {
            story,
            layer,
            status,
            errorReason,
            hasPrevious,
            hasNext,
            onPrevious,
            onNext,
            onClose,
            onRetry,
            comparisonActive,
            onStartComparison,
            onExitComparison
        } = this.props;
        if (!story) return null;

        const isError = status === LAYER_STATUS.ERROR;
        const isLoading = status === LAYER_STATUS.LOADING;
        const titleId = `story-viewer-title-${story.id}`;

        return (
            <section className="storyViewer" aria-labelledby={titleId}>
                <header className="storyViewerHeader">
                    <div>
                        <p className="storyViewerYear">{story.year}{layer ? ` · ${layer.displayName}` : ''}</p>
                        <h3 id={titleId} className="storyViewerTitle">{story.title}</h3>
                    </div>
                    <button
                        type="button"
                        className="storyIconButton"
                        ref={el => { this.closeButton = el; }}
                        onClick={onClose}
                        aria-label="Hikâyeyi kapat">
                        ×
                    </button>
                </header>

                <p className="storyViewerText">{story.description}</p>

                {isError && (
                    <div className="storyViewerError" role="alert">
                        <p>{getLayerErrorMessage(errorReason)}</p>
                        {onRetry && layer && (
                            <button
                                type="button"
                                className="storyRetryButton"
                                onClick={() => onRetry(layer.id)}>
                                Tekrar dene
                            </button>
                        )}
                    </div>
                )}

                {isLoading && <p className="storyViewerHint" role="status">Görüntü yükleniyor…</p>}
                {story.comparison && !isError && (onStartComparison || onExitComparison) && (
                    <div className="storyViewerCompare">
                        <button
                            type="button"
                            className="storyCompareButton"
                            aria-pressed={comparisonActive}
                            onClick={() => {
                                if (comparisonActive) {
                                    if (onExitComparison) onExitComparison();
                                } else if (onStartComparison) {
                                    onStartComparison(story.layerId);
                                }
                            }}>
                            {comparisonActive ? 'Karşılaştırmayı kapat' : 'Günümüzle karşılaştır'}
                        </button>
                        {comparisonActive && (
                            <p className="storyViewerHint">Kaydırmalı karşılaştırma açık; ortadaki çizgiyi sürükleyebilirsiniz.</p>
                        )}
                    </div>
                )}

                {story.references && story.references.length > 0 && (
                    <div className="storyViewerReferences">
                        <p className="storyViewerSectionTitle">Kaynaklar</p>
                        <ul>
                            {story.references.map(reference => (
                                <li key={reference.label}>
                                    {reference.url ? (
                                        <a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.label}</a>
                                    ) : reference.label}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {story.placeSource && (
                    <p className="storyViewerSource">Konum kaynağı: {story.placeSource}</p>
                )}

                <footer className="storyViewerFooter">
                    <button type="button" className="storyFooterButton" onClick={onPrevious} disabled={!hasPrevious}>
                        ‹ Önceki
                    </button>
                    <button type="button" className="storyFooterButton" onClick={onNext} disabled={!hasNext}>
                        Sonraki ›
                    </button>
                    <button type="button" className="storyFooterButton storyFooterClose" onClick={onClose}>
                        Kapat
                    </button>
                </footer>
            </section>
        );
    }
}

export default StoryViewer;
