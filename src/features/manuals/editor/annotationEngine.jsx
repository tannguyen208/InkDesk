import React, { useEffect, useRef, useState } from 'react';
import * as ops from '../model/ops.js';
import { findAnnotation } from '../model/ops.js';
import {
  translate,
  rectFromPoints,
  resizeBox,
  moveArrowEnd,
  isUsableBox,
  isUsableArrow,
} from '../model/geometry.js';

const MOVE_THRESHOLD = 3; // px before a press on an annotation becomes a drag
const NUDGE = 0.005;
const NUDGE_FAST = 0.02;

const isEditable = (element) =>
  !!element?.closest?.(
    'input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"]',
  );

/**
 * Pointer and keyboard handling for annotations on the page's screenshots.
 *
 * Tools: select (click selects, drag moves, handles resize), marker (click
 * places the next number + a linked step), box and arrow (drag draws), text
 * (click places a label). While dragging, the page renders a preview; the
 * document changes once, on release, so a drag is one undo step.
 *
 * Returns the page to render (with the preview applied), the canvas pointer
 * handler and the selection overlay renderer.
 */
export function useAnnotationEngine({
  page,
  apply,
  tool,
  setTool,
  color,
  selection,
  setSelection,
  defaultText,
  onMarkerPlaced,
  onDeleteMarker,
}) {
  const [draft, setDraft] = useState(null); // { imageId, annotation, isNew }
  const drag = useRef(null);
  const selectedId = selection?.annotationId ?? null;

  // The page as rendered: the dragged annotation replaced by its preview.
  let renderPage = page;
  if (draft) {
    renderPage = {
      ...page,
      images: page.images.map((image) =>
        image.id !== draft.imageId
          ? image
          : {
              ...image,
              annotations: draft.isNew
                ? [...image.annotations, draft.annotation]
                : image.annotations.map((a) =>
                    a.id === draft.annotation.id ? draft.annotation : a,
                  ),
            },
      ),
    };
  }

  const select = (annotationId) => {
    if (!annotationId) return setSelection(null);
    const step = page.steps.find((s) => s.markerId === annotationId);
    setSelection({ annotationId, stepId: step?.id ?? null, source: 'canvas' });
  };

  const relative = (rect, event) => ({
    x: (event.clientX - rect.left) / rect.width,
    y: (event.clientY - rect.top) / rect.height,
  });

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    const shot = event.target.closest?.('.pg-shot[data-image]');
    if (!shot || shot.classList.contains('pg-shot--empty')) return;
    if (event.target.closest('.mc-shotbar__btn')) return;
    const image = page.images.find((i) => i.id === shot.dataset.image);
    if (!image) return;
    const rect = shot.getBoundingClientRect();
    const start = relative(rect, event);
    const handle = event.target.closest('[data-handle]')?.dataset.handle;
    const hit = event.target.closest('[data-annotation]')?.dataset.annotation;
    event.preventDefault();
    // Keep keyboard shortcuts (Del, arrows) working after a click on the canvas.
    if (isEditable(document.activeElement)) document.activeElement.blur();

    // Handles of the selected box/arrow work with any tool.
    if (handle && selectedId) {
      const found = findAnnotation(page, selectedId);
      if (!found) return;
      drag.current = {
        kind: 'handle',
        handle,
        rect,
        start,
        imageId: found.image.id,
        original: found.annotation,
      };
      return;
    }
    if (tool === 'marker') {
      const result = apply((m) =>
        ops.addMarker(m, page.id, image.id, {
          ...start,
          color,
          linkStepId: selection?.stepId && !selection.annotationId ? selection.stepId : null,
        }),
      );
      setSelection({ annotationId: result.id, stepId: result.stepId, source: 'canvas' });
      onMarkerPlaced?.(result.stepId);
      return;
    }
    if (tool === 'text') {
      const result = apply((m) =>
        ops.addAnnotation(m, page.id, image.id, {
          type: 'text',
          ...start,
          color,
          size: 11,
          text: defaultText,
        }),
      );
      select(result.id);
      setTool('select');
      return;
    }
    if (tool === 'box' || tool === 'arrow') {
      const annotation =
        tool === 'box'
          ? {
              id: 'draft',
              type: 'box',
              ...rectFromPoints(start.x, start.y, start.x, start.y),
              color,
              strokeWidth: 2,
            }
          : {
              id: 'draft',
              type: 'arrow',
              x: start.x,
              y: start.y,
              x2: start.x,
              y2: start.y,
              color,
              strokeWidth: 2,
            };
      drag.current = { kind: 'create', rect, start, imageId: image.id, annotation };
      setDraft({ imageId: image.id, annotation, isNew: true });
      return;
    }
    // Select tool
    if (!hit) {
      setSelection(null);
      return;
    }
    select(hit);
    const found = findAnnotation(page, hit);
    drag.current = {
      kind: 'move',
      rect,
      start,
      imageId: image.id,
      original: found.annotation,
      startClient: { x: event.clientX, y: event.clientY },
      moved: false,
    };
  };

  useEffect(() => {
    const move = (event) => {
      const d = drag.current;
      if (!d) return;
      const point = relative(d.rect, event);
      let annotation;
      if (d.kind === 'create') {
        annotation =
          d.annotation.type === 'box'
            ? { ...d.annotation, ...rectFromPoints(d.start.x, d.start.y, point.x, point.y) }
            : {
                ...d.annotation,
                x2: Math.min(1, Math.max(0, point.x)),
                y2: Math.min(1, Math.max(0, point.y)),
              };
        d.last = annotation;
        setDraft({ imageId: d.imageId, annotation, isNew: true });
        return;
      }
      if (d.kind === 'move') {
        if (
          !d.moved &&
          Math.hypot(event.clientX - d.startClient.x, event.clientY - d.startClient.y) <
            MOVE_THRESHOLD
        )
          return;
        d.moved = true;
        annotation = {
          ...d.original,
          ...translate(d.original, point.x - d.start.x, point.y - d.start.y),
        };
      } else {
        annotation = {
          ...d.original,
          ...(d.original.type === 'box'
            ? resizeBox(d.original, d.handle, point.x, point.y)
            : moveArrowEnd(d.original, d.handle, point.x, point.y)),
        };
      }
      d.last = annotation;
      setDraft({ imageId: d.imageId, annotation, isNew: false });
    };
    const up = () => {
      const d = drag.current;
      drag.current = null;
      setDraft(null);
      if (!d) return;
      if (d.kind === 'create') {
        const shape = d.last;
        if (!shape) return;
        const usable = shape.type === 'box' ? isUsableBox(shape) : isUsableArrow(shape);
        if (!usable) return;
        const { id: _drop, ...fields } = shape;
        const result = apply((m) => ops.addAnnotation(m, page.id, d.imageId, fields));
        select(result.id);
        return;
      }
      if (!d.last) return;
      const { id, type, ...patch } = d.last;
      apply((m) => ops.updateAnnotation(m, page.id, id, patch));
    };
    const cancel = (event) => {
      if (event.key === 'Escape' && drag.current) {
        drag.current = null;
        setDraft(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', cancel);
    };
  });

  // Keyboard: Del/Backspace deletes, arrows nudge (Shift = faster), Esc deselects.
  useEffect(() => {
    const onKey = (event) => {
      if (isEditable(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      if (!selectedId) {
        if (event.key === 'Escape' && tool !== 'select') setTool('select');
        return;
      }
      const found = findAnnotation(page, selectedId);
      if (!found) return;
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        if (found.annotation.type === 'marker') onDeleteMarker(found.annotation);
        else {
          apply((m) => ops.deleteAnnotation(m, page.id, selectedId));
          setSelection(null);
        }
      } else if (event.key.startsWith('Arrow')) {
        event.preventDefault();
        const step = event.shiftKey ? NUDGE_FAST : NUDGE;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        apply(
          (m) => ops.updateAnnotation(m, page.id, selectedId, translate(found.annotation, dx, dy)),
          {
            coalesce: `nudge:${selectedId}`,
          },
        );
      } else if (event.key === 'Escape') {
        setSelection(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Handles for the selected box/arrow, drawn over the image (edit only). */
  const renderSelection = (image) => {
    if (!selectedId) return null;
    const a = renderPage.images
      .find((i) => i.id === image.id)
      ?.annotations.find((x) => x.id === selectedId);
    if (!a || (a.type !== 'box' && a.type !== 'arrow')) return null;
    const pct = (v) => `${v * 100}%`;
    if (a.type === 'box')
      return (
        <div
          className="mc-selframe"
          style={{ left: pct(a.x), top: pct(a.y), width: pct(a.w), height: pct(a.h) }}
        >
          {['nw', 'ne', 'sw', 'se'].map((h) => (
            <span key={h} className={`mc-handle mc-handle--${h}`} data-handle={h} />
          ))}
        </div>
      );
    return (
      <>
        <span
          className="mc-handle mc-handle--point"
          data-handle="start"
          style={{ left: pct(a.x), top: pct(a.y) }}
        />
        <span
          className="mc-handle mc-handle--point"
          data-handle="end"
          style={{ left: pct(a.x2), top: pct(a.y2) }}
        />
      </>
    );
  };

  return { renderPage, onPointerDown, renderSelection, dragging: !!draft };
}
