import React from 'react';
import { iconPaths } from './Icon.jsx';

const paths = {
  'arrow-sharp': 'M3 12h18m-6-6 6 6-6 6',
  'arrow-round': 'M3 19V9a5 5 0 0 1 5-5h13m-5-3 5 3-5 4',
  'arrow-elbow': 'M3 19h9V6h9m-5-4 5 4-5 4',
  sharp: 'M5 19V5h14',
  round: 'M5 19v-6a8 8 0 0 1 8-8h6',
  elbow: 'M4 18h8V6h8m-4-4 4 4-4 4',
  variable: 'm4 19 5-14 4 10 3-6 4 10',
  constant: 'M4 12h16',
  alignLeft: 'M4 3v18M8 7h12M8 12h8M8 17h12',
  alignHorizontallyCentered: 'M12 3v18M4 7h16M7 12h10M4 17h16',
  alignRight: 'M20 3v18M4 7h12M8 12h8M4 17h12',
  alignTop: 'M3 4h18M7 8v12M12 8v8M17 8v12',
  alignVerticallyCentered: 'M3 12h18M7 4v16M12 7v10M17 4v16',
  alignBottom: 'M3 20h18M7 4v12M12 8v8M17 4v12',
  distributeHorizontally: 'M3 4v16M21 4v16M7 8h3v8H7zM14 8h3v8h-3z',
  distributeVertically: 'M4 3h16M4 21h16M8 7h8v3H8zM8 14h8v3H8z',
  duplicateSelection: 'M8 8h12v12H8zM4 16V4h12',
  deleteSelectedElements: 'M4 7h16M9 3h6M6 7l1 14h10l1-14M10 11v6M14 11v6',
  group: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 7h10v10H7z',
  ungroup: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 7h4v4H7zM13 13h4v4h-4z',
  hyperlink:
    'm10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0',
  cropEditor: 'M7 3v14h14M3 7h14v14',
  toggleLinearEditor: 'M5 18 12 6l7 12M3 16h4v4H3zM10 4h4v4h-4zM17 16h4v4h-4z',
  // Shared glyphs come from the one InkDesk icon set.
  notes: iconPaths.notes,
  export: iconPaths.export,
  close: iconPaths.close,
};
export default function SettingsIcon({ name, cap = false }) {
  let content = <path d={paths[name] || paths.constant} />;
  if (cap) {
    const outline = name.endsWith('_outline'),
      kind = name.replace('_outline', '');
    let end;
    if (!name) end = <path d="m17 9 6 6m0-6-6 6" />;
    else if (kind === 'circle')
      end = <circle cx="18" cy="12" r="4" fill={outline ? 'none' : 'currentColor'} />;
    else if (kind === 'diamond')
      end = <path d="m13 12 5-5 5 5-5 5z" fill={outline ? 'none' : 'currentColor'} />;
    else if (kind === 'triangle')
      end = <path d="m15 7 8 5-8 5z" fill={outline ? 'none' : 'currentColor'} />;
    else if (kind === 'arrow') end = <path d="m16 7 6 5-6 5" />;
    else if (kind === 'bar') end = <path d="M20 6v12" />;
    else {
      const many = kind.includes('many'),
        zero = kind.includes('zero'),
        two = kind.includes('exactly') || kind === 'cardinality_one_or_many';
      end = (
        <>
          {many ? <path d="m21 6-7 6 7 6m-7-6h8" /> : <path d="M20 6v12" />}
          {zero ? (
            <circle cx="10" cy="12" r="3" fill="var(--settings-icon-bg, #fff)" />
          ) : (
            <path d={two ? 'M10 6v12M14 6v12' : 'M12 6v12'} />
          )}
        </>
      );
    }
    content = (
      <>
        <path d="M2 12h13" />
        {end}
      </>
    );
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {content}
    </svg>
  );
}
