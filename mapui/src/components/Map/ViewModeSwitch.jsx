import React from 'react';
import './ViewModeSwitch.css';
import { normalizeViewMode } from '../../utils/viewState';

// The four viewing methods from the brief, in Turkish and with a plain-language hint each.
export const VIEW_MODE_OPTIONS = [
    {
        id: 'normal',
        label: 'Normal',
        hint: 'Tarihî katmanları ayarlanan opaklıkta göster'
    },
    {
        id: 'opacity',
        label: 'Opaklık',
        hint: 'Tarihî katmanı uydu görüntüsünün üzerinde saydam göster'
    },
    {
        id: 'swipe',
        label: 'Kaydır',
        hint: 'Tarihî katmanı günümüzle kaydırarak karşılaştır'
    },
    {
        id: 'today',
        label: 'Sadece günümüz',
        hint: 'Tarihî katmanları gizle, uydu görüntüsünü göster'
    }
];

// Compact segmented control. While the swipe comparison is on, it steps aside: the comparison's
// own "Karşılaştırmayı kapat" button brings the view back and the divider needs the full width.
function ViewModeSwitch({ viewMode, hasOpenLayer, onChange }) {
    const current = normalizeViewMode(viewMode);
    if (current === 'swipe') return null;

    return (
        <div className="viewModeSwitch" role="group" aria-label="Görüntüleme yöntemi">
            {VIEW_MODE_OPTIONS.map(option => {
                const selected = option.id === current;
                const disabled = option.id === 'swipe' && !hasOpenLayer;
                const hint = disabled
                    ? 'Önce bir tarihî katman açın'
                    : option.hint;
                return (
                    <button
                        key={option.id}
                        type="button"
                        className="viewModeSwitchButton"
                        aria-pressed={selected}
                        disabled={disabled}
                        title={hint}
                        aria-label={`${option.label}: ${hint}`}
                        onClick={() => {
                            if (!selected) onChange(option.id);
                        }}>
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

export default ViewModeSwitch;
