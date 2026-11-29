import React from 'react';

// Stroke icons (2px, Lucide-style geometry) for the Manual CMS chrome.
const Svg = ({ size = 15, strokeWidth = 2, children }) => (
  <svg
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
  >
    {children}
  </svg>
);

export const PlusIcon = () => (
  <Svg strokeWidth={2.4}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const SearchIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);
export const MoreIcon = () => (
  <Svg size={16}>
    <circle cx="5" cy="12" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="19" cy="12" r="1" fill="currentColor" />
  </Svg>
);
export const UndoIcon = () => (
  <Svg size={16}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Svg>
);
export const RedoIcon = () => (
  <Svg size={16}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </Svg>
);
export const CheckIcon = () => (
  <Svg size={14} strokeWidth={2.2}>
    <path d="M20 6 9 17l-5-5" />
  </Svg>
);
export const EyeIcon = () => (
  <Svg>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);
export const DownloadIcon = () => (
  <Svg>
    <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
  </Svg>
);
export const FileIcon = ({ size = 14 }) => (
  <Svg size={size}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
  </Svg>
);
export const ListIcon = ({ size = 14 }) => (
  <Svg size={size}>
    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
  </Svg>
);
export const InfoIcon = ({ size = 14 }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16v-4M12 8h.01" />
  </Svg>
);
export const PageIcon = ({ size = 12 }) => (
  <Svg size={size}>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
    <path d="M14 3v6h6" />
  </Svg>
);
export const ChevronIcon = ({ open = true, size = 12 }) => (
  <Svg size={size} strokeWidth={2.4}>
    <path d={open ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'} />
  </Svg>
);
export const AlertIcon = ({ size = 14 }) => (
  <Svg size={size}>
    <path d="M12 3 2 20h20L12 3z" />
    <path d="M12 10v4M12 17h.01" />
  </Svg>
);
export const PointerIcon = () => (
  <Svg size={16}>
    <path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.13 1.58a2 2 0 0 0-1.43 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z" />
  </Svg>
);
export const BoxIcon = () => (
  <Svg size={16}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
  </Svg>
);
export const ArrowIcon = () => (
  <Svg size={16}>
    <path d="M5 19 19 5M9 5h10v10" />
  </Svg>
);
export const TextIcon = () => (
  <Svg size={16}>
    <path d="M4 7V5h16v2M12 5v14M9 19h6" />
  </Svg>
);
export const CameraIcon = () => (
  <Svg>
    <path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.5" />
  </Svg>
);
export const SparkIcon = () => (
  <Svg>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
  </Svg>
);
export const LayoutIcon = () => (
  <Svg>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 12h18" />
  </Svg>
);
