import React, { useId } from 'react';
import { resolveListingStyle } from './listing.js';
import { listingFontName } from './listingFonts.js';
import { strokeRenderFactor } from '../drawing/strokeZoom.js';
import ListingShape from './smart/ListingShape.jsx';
import { resolveConfig } from './smart/presets.js';
import { isClassic, styleFrom } from './smart/scene.js';

// A cursor overlay only: never enters the saved scene or annotation history.
export default function ListingPreview({ listing }) {
  const patternId = 'listing-preview-' + useId().replaceAll(':', '');
  if (!listing.preview) return null;
  const config = listing.smart ? resolveConfig(listing.smart.group, {}) : null;
  if (config && (!isClassic(config) || listing.preview.insert)) {
    config.style = styleFrom(listing.settings, config.style);
    const creation = window.__INKDESK_STROKE_ZOOM_ACTIVE
      ? Math.max(1, Number(window.__INKDESK_STROKE_CREATION_ZOOM) || 1)
      : 1;
    return (
      <>
        <ListingShape
          className="listing-hover-preview listing-hover-preview--smart"
          config={config}
          labels={[listing.next]}
          node={{ status: listing.smart.status }}
          fontFamily={listing.settings.fontFamily}
          scale={listing.preview.scale / creation}
          at={listing.preview}
          style={{ opacity: 0.45, transform: 'none' }}
        />
        {listing.preview.insert && (
          <span
            className="listing-insert-hint"
            style={{ left: listing.preview.x + 14, top: listing.preview.y + 14 }}
          >
            {listing.insertHint}
          </span>
        )}
      </>
    );
  }
  const style = resolveListingStyle(listing.settings, listing.sourceColor, listing.next),
    // Markers placed while zoomed keep their 100% screen size, so the preview
    // only scales by the zoom relative to the creation zoom (1 during Live Zoom).
    creation = window.__INKDESK_STROKE_ZOOM_ACTIVE
      ? Math.max(1, Number(window.__INKDESK_STROKE_CREATION_ZOOM) || 1)
      : 1,
    { x, y } = listing.preview,
    scale = listing.preview.scale / creation;
  const strokeFactor = window.__INKDESK_STROKE_ZOOM_ACTIVE ? strokeRenderFactor(scale) : 1;
  const pad = style.strokeWidth + 3,
    w = style.width,
    h = style.height;
  const fill =
    style.fillStyle === 'none'
      ? 'none'
      : style.fillStyle === 'solid'
        ? style.backgroundColor
        : 'url(#' + patternId + ')';
  const textX =
    style.labelLeft +
    (style.textAlign === 'center'
      ? style.labelWidth / 2
      : style.textAlign === 'right'
        ? style.labelWidth
        : 0);
  const textY = style.labelTop + style.labelBaseline;
  const dash =
    style.strokeStyle === 'dashed' ? '7 5' : style.strokeStyle === 'dotted' ? '1 4' : undefined;
  return (
    <div
      className="listing-hover-preview"
      aria-hidden="true"
      style={{
        left: x,
        top: y,
        width: (w + pad * 2) * scale,
        height: (h + pad * 2) * scale,
        opacity: (0.35 * style.opacity) / 100,
      }}
    >
      <svg width="100%" height="100%" viewBox={[-pad, -pad, w + pad * 2, h + pad * 2].join(' ')}>
        <defs>
          <pattern
            id={patternId}
            width="7"
            height="7"
            patternUnits="userSpaceOnUse"
            patternTransform={'scale(' + strokeFactor + ')'}
          >
            <path d="M-2 2 2-2M0 7 7 0M5 9 9 5" stroke={style.backgroundColor} strokeWidth="1" />
            {style.fillStyle === 'cross-hatch' && (
              <path d="M-2 5 2 9M0 0 7 7M5-2 9 2" stroke={style.backgroundColor} strokeWidth="1" />
            )}
          </pattern>
        </defs>
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={w / 2}
          ry={h / 2}
          fill={fill}
          stroke={style.strokeColor}
          strokeWidth={style.strokeWidth * strokeFactor}
          strokeDasharray={dash}
          strokeLinecap="round"
        />
        <text
          x={textX}
          y={textY}
          textAnchor={
            style.textAlign === 'left' ? 'start' : style.textAlign === 'right' ? 'end' : 'middle'
          }
          fontFamily={listingFontName(style.fontFamily)}
          fontSize={style.labelFontSize}
          fontWeight="700"
          fill={style.textColor}
        >
          {listing.next}
        </text>
      </svg>
    </div>
  );
}
