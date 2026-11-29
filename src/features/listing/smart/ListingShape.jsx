import React, { useId } from 'react';
import { connectorPath, leaderPath, nodeGeometry } from './geometry.js';
import { listingFontName } from '../listingFonts.js';
import { inkExtent } from './inkMetrics.js';

const DASH = { dashed: '6 4', dotted: '1.5 3.5' };

/** SVG for one primitive list (same primitives the canvas builder uses). */
function Primitives({ primitives, fontFamily }) {
  return primitives.map((p, i) => {
    const stroke = p.stroke === 'transparent' ? 'none' : p.stroke;
    const fill = !p.fill || p.fill === 'transparent' ? 'none' : p.fill;
    const common = {
      stroke,
      fill,
      strokeWidth: p.strokeWidth,
      strokeDasharray: DASH[p.dash],
      strokeLinejoin: 'round',
      strokeLinecap: 'round',
    };
    switch (p.t) {
      case 'ellipse':
        return (
          <ellipse
            key={i}
            cx={p.x + p.w / 2}
            cy={p.y + p.h / 2}
            rx={p.w / 2}
            ry={p.h / 2}
            {...common}
          />
        );
      case 'rect':
        return (
          <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.radius || 0} {...common} />
        );
      case 'diamond':
        return (
          <polygon
            key={i}
            points={[
              [p.x + p.w / 2, p.y],
              [p.x + p.w, p.y + p.h / 2],
              [p.x + p.w / 2, p.y + p.h],
              [p.x, p.y + p.h / 2],
            ].join(' ')}
            {...common}
          />
        );
      case 'polygon':
        return <polygon key={i} points={p.points.join(' ')} {...common} />;
      case 'polyline':
        return <polyline key={i} points={p.points.join(' ')} {...common} fill="none" />;
      case 'text': {
        // Centre the glyphs (ink) on the text point, like the canvas.
        const ink = inkExtent(p.text, p.fontSize, { bold: p.bold, family: fontFamily });
        return (
          <text
            key={i}
            x={p.align === 'left' ? p.left : p.cx}
            y={ink ? p.cy + (ink.ascent - ink.descent) / 2 : p.cy}
            textAnchor={p.align === 'left' ? 'start' : 'middle'}
            dominantBaseline={ink ? 'alphabetic' : 'central'}
            fontSize={p.fontSize}
            fontWeight={p.bold ? 700 : 400}
            fontFamily={fontFamily}
            fill={p.color}
          >
            {p.text}
          </text>
        );
      }
      default:
        return null;
    }
  });
}

/**
 * Draws a node (and optionally a short connected sequence) as SVG: preset
 * thumbnails, hover previews and the cursor preview.
 * @param {object} props
 * @param {object} props.config resolveConfig() output (style already merged)
 * @param {string[]} props.labels one label per node to draw
 * @param {object} [props.node] node data (title, status, …)
 * @param {number} [props.width] / props.height rendered size (CSS px); the
 *   view box fits the drawing.
 */
export default function ListingShape({
  config,
  labels = ['1'],
  node = {},
  width,
  height,
  scale,
  fontFamily = 2,
  className,
  style,
  at,
}) {
  const headId = 'listing-head-' + useId().replaceAll(':', '');
  const spacing = labels.length > 1 ? 1 : 0;
  const geos = labels.map((label) =>
    nodeGeometry({
      shape: config.shape,
      rich: config.rich,
      label,
      node: { ...node, status: node.status ?? config.status },
      style: config.style,
      contrast: config.contrast,
      connector: config.connector,
    }),
  );
  // Lay a sequence out left to right.
  let x = 0;
  const placed = geos.map((g, i) => {
    const dx = i === 0 ? 0 : x - g.box.x;
    x = dx + g.box.x + g.box.w + (spacing ? g.style.size * 1.1 : 0);
    return { g, dx };
  });
  const minX = Math.min(...placed.map(({ g, dx }) => g.box.x + dx)) - 3;
  const minY = Math.min(...placed.map(({ g }) => g.box.y)) - 3;
  const maxX = Math.max(...placed.map(({ g, dx }) => g.box.x + g.box.w + dx)) + 3;
  const maxY = Math.max(...placed.map(({ g }) => g.box.y + g.box.h)) + 3;
  const leader =
    config.shape === 'callout' && placed[0]?.g.annotation
      ? leaderPath({ x: 0, y: 0 }, placed[0].g.center)
      : null;
  const vbX = Math.min(minX, leader ? -4 : minX),
    vbY = Math.min(minY, leader ? -4 : minY),
    vbW = Math.max(maxX, leader ? 4 : maxX) - vbX,
    vbH = Math.max(maxY, leader ? 4 : maxY) - vbY;
  const font = listingFontName(fontFamily);
  const accent = placed[0]?.g.style.accent || '#e03131';
  const k = scale || 1;
  return (
    <svg
      className={className}
      // `at`: client point where the node's anchor goes (cursor preview).
      style={at ? { ...style, left: at.x + vbX * k, top: at.y + vbY * k } : style}
      width={width ?? vbW * k}
      height={height ?? vbH * k}
      viewBox={[vbX, vbY, vbW, vbH].join(' ')}
      aria-hidden="true"
    >
      {config.connector &&
        config.connector !== 'none' &&
        placed.slice(1).map(({ g, dx }, i) => {
          const a = placed[i];
          const pts = connectorPath(
            { x: a.g.center.x + a.dx, y: a.g.center.y },
            { x: g.center.x + dx, y: g.center.y },
            {
              route: config.connector === 'curve' ? 'curved' : 'straight',
              gapA: a.g.radius + 2,
              gapB: g.radius + 2,
            },
          );
          const d =
            pts.length === 3 && config.connector === 'curve'
              ? `M${pts[0]} Q${pts[1]} ${pts[2]}`
              : 'M' + pts.join(' L');
          return (
            <path
              key={i}
              d={d}
              fill="none"
              stroke={config.connector === 'progress' ? '#2f9e44' : accent}
              strokeWidth={1.5}
              markerEnd={config.connector === 'line' ? undefined : `url(#${headId})`}
            />
          );
        })}
      <defs>
        <marker
          id={headId}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M0 0 L10 5 L0 10 z" fill={accent} />
        </marker>
      </defs>
      {leader && (
        <>
          <polyline points={leader.join(' ')} fill="none" stroke={accent} strokeWidth={1.5} />
          <circle cx={0} cy={0} r={2} fill={accent} />
        </>
      )}
      {placed.map(({ g, dx }, i) => (
        <g key={i} transform={`translate(${dx} 0) rotate(${g.style.rotation || 0})`}>
          <Primitives primitives={g.primitives} fontFamily={font} />
        </g>
      ))}
    </svg>
  );
}
