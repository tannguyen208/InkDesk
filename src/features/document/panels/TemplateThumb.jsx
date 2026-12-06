import React from 'react';
import { templateItems } from '../model/templates.js';

const THIN = { vectorEffect: 'non-scaling-stroke', strokeWidth: 1 };

/**
 * A small SVG picture of a page template (in a manual style, when given):
 * boxes in their own colours, text as bars in its colour, placeholders as
 * dashed boxes. Inline styles only, so it also works outside the editor.
 */
export default function TemplateThumb({
  id,
  style = null,
  className = 'doc-presetsvg doc-tplsvg',
}) {
  const items = templateItems(id, 210, 297, style);
  return (
    <svg viewBox="0 0 210 297" className={className} aria-hidden="true">
      <rect
        x="0"
        y="0"
        width="210"
        height="297"
        style={{ fill: '#fff', stroke: '#c5ccd6', ...THIN }}
      />
      {items.map((it, i) => {
        if (it.kind === 'text') {
          const size = it.fontSize || 14;
          return (
            <rect
              key={i}
              x={it.x}
              y={it.y}
              width={Math.max(2, Math.min(170, (it.text.length * size) / 4))}
              height={size / 2.5}
              style={{ fill: it.color || '#94a3b8', opacity: 0.55, stroke: 'none' }}
            />
          );
        }
        if (it.kind === 'rect') {
          const paint = {
            fill: it.fill || 'none',
            stroke: it.stroke || 'none',
            ...THIN,
          };
          return it.shape === 'ellipse' ? (
            <ellipse
              key={i}
              cx={it.x + it.w / 2}
              cy={it.y + it.h / 2}
              rx={it.w / 2}
              ry={it.h / 2}
              style={paint}
            />
          ) : (
            <rect
              key={i}
              x={it.x}
              y={it.y}
              width={it.w}
              height={it.h}
              rx={it.round ? Math.min(4, it.w / 4, it.h / 4) : 0}
              style={paint}
            />
          );
        }
        return (
          <rect
            key={i}
            x={it.x}
            y={it.y}
            width={it.w ?? 180}
            height={it.h ?? 100}
            style={{ fill: '#dde5f0', stroke: '#7b8ba3', strokeDasharray: '3 2', ...THIN }}
          />
        );
      })}
    </svg>
  );
}
