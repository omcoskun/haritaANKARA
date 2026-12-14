import React from 'react';
import { ICON_GEOMETRY } from './icons';

function Icon({ name, size = 20, className = '', strokeWidth = 1.8 }) {
    const geometry = ICON_GEOMETRY[name];
    if (!geometry) return null;
    return (
        <svg
            className={className || undefined}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
            dangerouslySetInnerHTML={{ __html: geometry }}
        />
    );
}

export default Icon;
