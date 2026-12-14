import React from 'react';
import { LAYER_CATEGORIES } from '../../data/layers';

function categoryLabel(layer) {
    if (!layer) return '';
    const category = LAYER_CATEGORIES.find(item => item.id === layer.category);
    return category ? category.label : '';
}

// No stock or AI images: until real crops of the project's own scans are available, the card
// shows a typographic placeholder with the year and the layer name.
function StoryCard({ story, layer, onExplore }) {
    const label = categoryLabel(layer);
    return (
        <article className="storyCard">
            <div className={`storyThumb${story.thumbnail ? ' hasImage' : ''}`} aria-hidden="true">
                {story.thumbnail ? (
                    <img src={story.thumbnail} alt="" />
                ) : (
                    <>
                        <span className="storyThumbYear">{story.year}</span>
                        <span className="storyThumbLayer">{layer ? layer.displayName : 'Tarihî harita'}</span>
                        <span className="storyThumbKind">{label}</span>
                    </>
                )}
            </div>
            <div className="storyCardBody">
                <p className="storyCardMeta">
                    <span>{story.year}</span>
                    {label && <span>{label}</span>}
                </p>
                <h3 className="storyCardTitle">{story.title}</h3>
                <p className="storyCardText">{story.shortDescription}</p>
                <button
                    type="button"
                    className="storyExploreButton"
                    onClick={() => onExplore(story.id)}
                    aria-label={`${story.title} hikâyesini haritada keşfet`}>
                    Haritada keşfet <span aria-hidden="true">→</span>
                </button>
            </div>
        </article>
    );
}

export default StoryCard;
