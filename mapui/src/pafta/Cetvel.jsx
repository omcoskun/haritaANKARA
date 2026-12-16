import React from 'react';
import { createCetvel } from './cetvelCizimi';

/*
 * The time ruler. React renders the empty frame once; cetvelCizimi.js draws into it and owns the
 * native range. Prop changes are passed on through the module's API, never by re-rendering.
 *
 * Props:
 *   stops, thisYear               fixed for the life of the component
 *   index                         the stop the app shows (moves the needle without announcing)
 *   picks                         positions, in the current stop's list, of the sheets on the map
 *   alttakiler                    the years laid under it: [{ index, picks }]
 *   valueText                     the spoken value of the native range
 *   label                         the range's name ("Zaman cetveli", or the side it changes)
 *   onPreview(index)              the needle passed onto another stop
 *   onCommit(index, { final })    the visitor settled on a stop
 *   onEngage()                    first touch or focus
 *   onOpen()                      a tap on the handle of a year with several images, or Enter
 */
export default class Cetvel extends React.Component {
    constructor(props) {
        super(props);
        this.root = React.createRef();
        this.api = null;
    }

    componentDidMount() {
        const { stops, thisYear, index } = this.props;
        this.api = createCetvel(this.root.current, {
            stops,
            thisYear,
            index,
            onPreview: next => this.props.onPreview && this.props.onPreview(next),
            onCommit: (next, info) => this.props.onCommit && this.props.onCommit(next, info),
            onEngage: () => this.props.onEngage && this.props.onEngage(),
            onOpen: () => this.props.onOpen && this.props.onOpen()
        });
        this.sync({});
    }

    shouldComponentUpdate(next) {
        const { index, picks, alttakiler, valueText, label } = this.props;
        if (next.index !== index || next.valueText !== valueText || next.label !== label || !samePicks(next.picks, picks)
            || !sameAltta(next.alttakiler, alttakiler)) {
            this.sync(this.props, next);
        }
        return false;
    }

    componentWillUnmount() {
        if (this.api) this.api.destroy();
        this.api = null;
    }

    sync(prev, next = this.props) {
        if (!this.api) return;
        if (next.index !== this.api.index) this.api.set(next.index);
        if (prev.index !== next.index || !samePicks(prev.picks, next.picks)) {
            this.api.setPicks(next.index, next.picks || [0]);
        }
        if (!sameAltta(prev.alttakiler, next.alttakiler)) this.api.setAltta(next.alttakiler || []);
        this.api.setValueText(next.valueText || '');
        const ad = next.label || 'Zaman cetveli';
        if ((prev.label || 'Zaman cetveli') !== ad) this.api.setLabel(ad);
    }

    focus() {
        if (this.api) this.api.focus();
    }

    render() {
        return (
            <div className="cetvel" ref={this.root}>
                <div className="cetvel__iz">
                    <svg className="cetvel__cizim" aria-hidden="true" focusable="false" />
                </div>
                <input className="cetvel__girdi" type="range" aria-label="Zaman cetveli" aria-orientation="horizontal" />
            </div>
        );
    }
}

export function samePicks(a, b) {
    if (a === b) return true;
    if (!a || !b || a.length !== b.length) return false;
    return a.every((value, i) => value === b[i]);
}

function sameAltta(a = [], b = []) {
    if (a === b) return true;
    return a.length === b.length && a.every((item, i) => item.index === b[i].index && samePicks(item.picks, b[i].picks));
}
