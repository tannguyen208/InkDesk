import React from 'react';
import { STATUS_COLORS } from './presets.js';

// Icons for the Smart Listing option buttons (formats, shapes, connectors,
// routes, line styles, arrowheads, numbering modes, fills, layouts, statuses).
// 24×24 line icons drawn with currentColor, like the inspector's other glyphs.

const Svg = ({ children, fill = 'none' }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill={fill}
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);
const path = (d, extra = {}) => (
  <Svg>
    <path d={d} {...extra} />
  </Svg>
);
const Text = ({ children, size = 11 }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <text
      x="12"
      y="12.5"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={size}
      fontWeight="700"
      fontFamily="system-ui, sans-serif"
      fill="currentColor"
    >
      {children}
    </text>
  </svg>
);

export const FORMAT_ICONS = {
  numeric: <Text size={13}>1</Text>,
  'zero-padding': <Text>01</Text>,
  'alphabet-upper': <Text size={13}>A</Text>,
  'alphabet-lower': <Text size={13}>a</Text>,
  'roman-upper': <Text>IV</Text>,
  'roman-lower': <Text>iv</Text>,
  'japanese-circle': <Text size={15}>①</Text>,
  kanji: <Text size={13}>一</Text>,
  fraction: <Text size={9}>1/n</Text>,
  hierarchical: <Text size={10}>1.1</Text>,
};

export const SHAPE_ICONS = {
  circle: (
    <Svg>
      <circle cx="12" cy="12" r="7.5" />
    </Svg>
  ),
  square: path('M5 5h14v14H5z'),
  rounded: path('M7 7h10a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3z'),
  diamond: path('M12 3.5 20.5 12 12 20.5 3.5 12z'),
  hexagon: path('M3.5 12 7.8 4.6h8.4l4.3 7.4-4.3 7.4H7.8z'),
  shield: path('M5 4h14v7.5c0 4-3.2 6.8-7 8.5-3.8-1.7-7-4.5-7-8.5z'),
  pin: path('M12 21s-6.5-6.4-6.5-11a6.5 6.5 0 0 1 13 0c0 4.6-6.5 11-6.5 11z'),
  bubble: path('M4 5h16v10h-8l-4 4v-4H4z'),
  flag: path('M6 21V4h12l-3 4 3 4H6'),
  target: (
    <Svg>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
    </Svg>
  ),
  callout: (
    <Svg>
      <circle cx="16" cy="8" r="4.5" />
      <path d="m12.8 11.2-7.3 7.3" />
      <circle cx="5" cy="19" r="1" fill="currentColor" />
    </Svg>
  ),
  text: <Text size={10}>[1]</Text>,
};

const dots = (
  <>
    <circle cx="5" cy="12" r="2.5" />
    <circle cx="19" cy="12" r="2.5" />
  </>
);
export const CONNECTOR_ICONS = {
  none: <Svg>{dots}</Svg>,
  arrow: (
    <Svg>
      {dots}
      <path d="M7.5 12h8m-2.5-2.5 2.5 2.5-2.5 2.5" />
    </Svg>
  ),
  line: (
    <Svg>
      {dots}
      <path d="M7.5 12h9" />
    </Svg>
  ),
  curve: (
    <Svg>
      <circle cx="5" cy="16" r="2.5" />
      <circle cx="19" cy="16" r="2.5" />
      <path d="M6.5 13.8C9 6 15 6 17.5 13.8" />
    </Svg>
  ),
  progress: (
    <Svg>
      <circle cx="5" cy="12" r="2.5" fill="currentColor" />
      <circle cx="19" cy="12" r="2.5" />
      <path d="M7.5 12h3" />
      <path d="M13.5 12h3" strokeDasharray="1.5 2" />
    </Svg>
  ),
};

export const ROUTE_ICONS = {
  straight: path('M5 19 19 5'),
  elbow: path('M5 19V5h14'),
  curved: path('M5 19C5 9 9 5 19 5'),
};

export const LINE_ICONS = {
  solid: path('M4 12h16'),
  dashed: path('M4 12h16', { strokeDasharray: '4 3' }),
  dotted: path('M4 12h16', { strokeDasharray: '0.5 3.5', strokeWidth: 2.4 }),
};

export const ARROWHEAD_ICONS = {
  arrow: path('M4 12h15m-4-4 4 4-4 4'),
  triangle: (
    <Svg>
      <path d="M4 12h11" />
      <path d="M14 8l6 4-6 4z" fill="currentColor" />
    </Svg>
  ),
  dot: (
    <Svg>
      <path d="M4 12h12" />
      <circle cx="18" cy="12" r="2.6" fill="currentColor" />
    </Svg>
  ),
  bar: path('M4 12h15M19 7v10'),
  none: path('M4 12h16'),
};

export const MODE_ICONS = {
  // Dynamic: numbers follow the order (re-numbering arrows).
  dynamic: path('M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4'),
  // Stable: numbers stay (a pin).
  stable: path('M9 4h6l-1 6 3 3H7l3-3zM12 13v7'),
};

export const FILL_ICONS = {
  solid: (
    <Svg fill="currentColor">
      <circle cx="12" cy="12" r="7.5" />
    </Svg>
  ),
  outline: (
    <Svg>
      <circle cx="12" cy="12" r="7.5" />
    </Svg>
  ),
  transparent: (
    <Svg>
      <circle cx="12" cy="12" r="7.5" strokeDasharray="2.5 2.5" />
    </Svg>
  ),
};

export const LAYOUT_ICONS = {
  horizontal: (
    <Svg>
      <circle cx="6" cy="12" r="3" />
      <path d="M12 10h8M12 14h5" />
    </Svg>
  ),
  vertical: (
    <Svg>
      <circle cx="12" cy="6" r="3" />
      <path d="M7 13h10M9 17h6" />
    </Svg>
  ),
};

export const STATUS_ICONS = Object.fromEntries(
  Object.entries(STATUS_COLORS).map(([status, color]) => [
    status,
    <svg key={status} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="6.5" fill={color} />
      {status === 'completed' && (
        <path d="m9 12 2 2 4-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      )}
      {status === 'error' && (
        <path d="M10 10l4 4m0-4-4 4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>,
  ]),
);
