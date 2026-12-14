import React from 'react';
import './StoriesPanel.css';
import StoryCard from './StoryCard';
import StoryViewer from './StoryViewer';
import { adjacentStory } from '../../data/stories';
import {
    getLayerErrorReason,
    getLayerStatus,
    LAYER_STATUS
} from '../../services/layerService';

class StoriesPanel extends React.Component {
    constructor(props) {
        super(props);
        this.state = { open: false };
    }

    componentDidMount() {
        document.addEventListener('keydown', this.handleKeyDown);
    }

    componentWillUnmount() {
        document.removeEventListener('keydown', this.handleKeyDown);
    }

    handleKeyDown = (event) => {
        if (event.key !== 'Escape') return;
        if (this.props.activeStoryId) {
            event.preventDefault();
            this.props.onCloseStory();
        } else if (this.state.open) {
            event.preventDefault();
            this.setState({ open: false });
        }
    }

    toggle = () => {
        this.setState(state => ({ open: !state.open }));
    }

    exploreStory = (storyId) => {
        this.setState({ open: true });
        if (this.props.onExploreStory) this.props.onExploreStory(storyId);
    }

    closePanel = () => {
        this.setState({ open: false });
    }

    renderList() {
        const { stories = [], layers = [] } = this.props;
        return (
            <>
                <header className="storiesHeader">
                    <div>
                        <h2 className="storiesTitle">Ankara'nın Hikâyeleri</h2>
                        <p className="storiesSubtitle">Tarihî haritalarla kısa keşifler</p>
                    </div>
                    <button
                        type="button"
                        className="storyIconButton"
                        onClick={this.closePanel}
                        aria-label="Hikâyeler panelini kapat">
                        ×
                    </button>
                </header>
                <ul className="storyList">
                    {stories.map(story => (
                        <li key={story.id}>
                            <StoryCard
                                story={story}
                                layer={layers.find(layer => layer.id === story.layerId) || null}
                                onExplore={this.exploreStory} />
                        </li>
                    ))}
                </ul>
            </>
        );
    }

    renderViewer(story) {
        const { layers = [], layerStatuses, activeStoryId, viewMode } = this.props;
        const layer = layers.find(item => item.id === story.layerId) || null;
        const status = layerStatuses ? getLayerStatus(layerStatuses, story.layerId) : LAYER_STATUS.OFF;
        const errorReason = layerStatuses ? getLayerErrorReason(layerStatuses, story.layerId) : null;
        const previous = adjacentStory(activeStoryId, -1);
        const next = adjacentStory(activeStoryId, 1);
        return (
            <StoryViewer
                story={story}
                layer={layer}
                status={status}
                errorReason={errorReason}
                comparisonActive={Boolean(story.comparison) && viewMode === 'swipe' && status !== LAYER_STATUS.ERROR}
                hasPrevious={Boolean(previous)}
                hasNext={Boolean(next)}
                onPrevious={() => previous && this.exploreStory(previous.id)}
                onNext={() => next && this.exploreStory(next.id)}
                onClose={() => this.props.onCloseStory()}
                onRetry={this.props.onRetryLayer} />
        );
    }

    render() {
        const { open } = this.state;
        const { stories = [], activeStoryId } = this.props;
        const activeStory = activeStoryId
            ? stories.find(story => story.id === activeStoryId) || null
            : null;

        const panelClass = this.props.panelOpen ? ' hasSidePanel' : ' noSidePanel';
        return (
            <div className={`storiesRoot${panelClass}`}>
                <button
                    type="button"
                    className={`storiesToggle${open ? ' isOpen' : ''}`}
                    aria-expanded={open}
                    aria-controls="storiesPanel"
                    onClick={this.toggle}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16.5H6.5A2.5 2.5 0 0 0 4 22z" />
                        <path d="M4 5.5v14" />
                        <path d="M8 8h8M8 12h5" />
                    </svg>
                    Hikâyeler
                </button>

                {open && (
                    <section id="storiesPanel" className="storiesPanel" aria-label="Ankara'nın Hikâyeleri">
                        {activeStory ? this.renderViewer(activeStory) : this.renderList()}
                    </section>
                )}
            </div>
        );
    }
}

export default StoriesPanel;
