// The Document Builder canvas: InkDesk's drawing editor (its own Excalidraw
// instance, like the screenshot editor) with page frames, plus editor-only
// layers — sheets, grid and margins below the drawing; guides, snap lines and
// read-outs above it; rulers along the top and left.
//
// Snapping: while the drawing editor drags or resizes, it recomputes element
// positions from where the drag started on every pointer move, so the snapped
// positions written here (mutated in place, like the editor's own drag, so the
// drag's single undo step records them) never accumulate. Hold Ctrl to move
// without snapping.
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import '@excalidraw/excalidraw/index.css';
import {
  CaptureUpdateAction,
  Excalidraw,
  FONT_FAMILY,
  getCommonBounds,
} from '@excalidraw/excalidraw';
import { PX_PER_MM, round, formatLength } from '../model/units.js';
import {
  isPageFrame,
  mastersOf,
  normalizePageSettings,
  pagesOf,
  surfacesOf,
} from '../model/schema.js';
import { syncMasters } from '../model/masters.js';
import { buildContext, resolveTexts } from '../model/variables.js';
import { applyStepEdits, assignListingPages } from '../model/steps.js';
import { documentData } from '../model/structure.js';
import { pageAt, pageChildren, updatePage } from '../model/pageOps.js';
import { moveBy, resizeTo } from '../model/transform.js';
import { boundsToPage, restrictToPage, snapMove, snapResize, thresholdMm } from '../model/snap.js';
import { nearestGridLine } from '../model/grid.js';
import { addGuide, moveGuide, removeGuide } from '../model/guides.js';
import {
  applyLayouts,
  childrenIndex,
  computeLayout,
  containerAt,
  descendants,
  isContainer,
  itemOf,
  layoutOf,
  parentOf,
  reorderByPosition,
  setParent,
  withInkdesk,
  wouldCycle,
} from '../model/layout.js';
import { withChanges } from '../model/pageOps.js';
import { RULER, camera, drawBack, drawFront, drawRuler, prepare } from './layers.js';
import EditorDock from '../../capture/EditorDock.jsx';
import { activateListing, useListing } from '../../listing/listing.js';
import ListingPreview from '../../listing/ListingPreview.jsx';
import SmartListingPanel from '../../listing/smart/SmartListingPanel.jsx';
import ListingInspector from '../../tool-settings/ToolSettingsInspector.jsx';
import { toolForKeyEvent } from '../../toolbar/toolbarConfig.js';

const RESIZABLE = new Set(['rectangle', 'ellipse', 'diamond', 'image', 'embeddable', 'iframe']);
const { IMMEDIATELY, NEVER } = CaptureUpdateAction;
const GEOMETRY = [
  'x',
  'y',
  'width',
  'height',
  'points',
  'fontSize',
  'angle',
  'customData',
  'frameId',
];

/** The drawing editor itself; never re-renders after mount (all props are stable). */
const Editor = memo(function Editor({
  initialData,
  onChange,
  onApi,
  onInitialize,
  onPointerUpdate,
}) {
  return (
    <Excalidraw
      initialData={initialData}
      onChange={onChange}
      onExcalidrawAPI={onApi}
      onInitialize={onInitialize}
      onPointerUpdate={onPointerUpdate}
      handleKeyboardGlobally={false}
      autoFocus
      aiEnabled={false}
      validateEmbeddable={false}
      langCode="en"
      UIOptions={{
        canvasActions: {
          changeViewBackgroundColor: false,
          clearCanvas: false,
          export: false,
          loadScene: false,
          saveAsImage: false,
          saveToActiveFile: false,
          toggleTheme: false,
        },
      }}
    />
  );
});

export default function DocumentCanvas({
  initial,
  view,
  onViewChange,
  activePageId,
  onActivePage,
  onReady,
  onScene,
  live,
  pageName,
  onDropPreset,
  docInfo,
  dockTitle = 'Document',
}) {
  const area = useRef(null);
  const editorHost = useRef(null);
  // The shared editor dock (same as Static Capture) drives the tools.
  const [dockApi, setDockApi] = useState(null);
  const [dockState, setDockState] = useState({ tool: 'selection', zoom: 1 });
  const listing = useListing(dockApi, editorHost, { enabled: true, onPlace: () => {} });
  const backCanvas = useRef(null),
    frontCanvas = useRef(null),
    rulerX = useRef(null),
    rulerY = useRef(null);
  const apiRef = useRef(null);
  const scene = useRef({ elements: initial.elements, appState: null, pages: [], pagesFrom: null });
  const props = useRef({});
  props.current = {
    view,
    onViewChange,
    activePageId,
    onActivePage,
    onScene,
    live,
    pageName,
    docInfo,
  };
  const overlay = useRef({ snap: null, readout: null, draft: null, pointer: null });
  const pressed = useRef(new Map());
  const ctrl = useRef(false);
  const frame = useRef(0);
  const [, setCamTick] = useState(0);
  const lastCam = useRef('');

  const pagesNow = () => {
    const s = scene.current;
    if (s.pagesFrom !== s.elements) {
      s.pages = surfacesOf(s.elements);
      s.pagesFrom = s.elements;
    }
    return s.pages;
  };

  // ── Painting (one frame at a time) ──
  const paint = useCallback(() => {
    frame.current = 0;
    const host = area.current,
      state = scene.current.appState;
    if (!host || !state) return;
    const { view, activePageId } = props.current;
    const width = host.clientWidth,
      height = host.clientHeight;
    const cam = camera(state);
    const pages = pagesNow();
    const active = pages.find((p) => p.id === activePageId) || null;
    drawBack(prepare(backCanvas.current, width, height), {
      pages,
      view,
      cam,
      width,
      height,
      activeId: activePageId,
    });
    const o = overlay.current;
    drawFront(prepare(frontCanvas.current, width, height), {
      pages,
      view,
      cam,
      width,
      height,
      snapLines: o.snap,
      readout: o.readout,
      draft: o.draft,
      unit: view.unit,
      activeId: activePageId,
    });
    if (view.rulers && rulerX.current && rulerY.current) {
      const selection = selectionBounds();
      drawRuler(prepare(rulerX.current, width, RULER), {
        axis: 'x',
        length: width,
        page: active,
        cam,
        unit: view.unit,
        pointer: o.pointer,
        selection,
      });
      drawRuler(prepare(rulerY.current, RULER, height), {
        axis: 'y',
        length: height,
        page: active,
        cam,
        unit: view.unit,
        pointer: o.pointer,
        selection,
      });
    }
    const camKey = `${state.scrollX}|${state.scrollY}|${cam.zoom}|${width}|${height}`;
    if (camKey !== lastCam.current) {
      lastCam.current = camKey;
      setCamTick((t) => t + 1);
    }
  }, []);
  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(paint);
  }, [paint]);
  useEffect(() => schedule(), [view, activePageId, schedule]);
  useEffect(() => {
    const observer = new ResizeObserver(schedule);
    observer.observe(area.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [schedule]);

  function selectionBounds() {
    const { elements, appState } = scene.current;
    if (!appState) return null;
    const selected = elements.filter((e) => appState.selectedElementIds?.[e.id] && !e.isDeleted);
    if (!selected.length) return null;
    const [minX, minY, maxX, maxY] = getCommonBounds(selected);
    return { minX, minY, maxX, maxY };
  }

  // Title / dates feed dynamic text: recompute when they change.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const elements = api.getSceneElementsIncludingDeleted();
    const next = maintain(elements);
    if (next !== elements) api.updateScene({ elements: next, captureUpdate: NEVER });
  }, [docInfo?.title, docInfo?.createdAt, docInfo?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the drawing editor's own settings in step with the document view.
  useEffect(() => {
    apiRef.current?.updateScene({
      appState: {
        objectsSnapModeEnabled: view.snap && view.snapTo.objects,
        frameRendering: {
          enabled: true,
          name: !view.preview,
          outline: !view.preview,
          clip: view.clip,
        },
      },
      captureUpdate: NEVER,
    });
  }, [view.snap, view.snapTo.objects, view.clip, view.preview]);

  const commit = (elements, captureUpdate = IMMEDIATELY) =>
    apiRef.current?.updateScene({ elements, captureUpdate });

  /**
   * Snapping for a drag ('move') or a resize ('resize') in progress: returns
   * the snapped elements (or null) and the indicators to draw.
   */
  function snapStep(elements, appState, mode) {
    const { view } = props.current;
    const selected = elements.filter((e) => appState.selectedElementIds?.[e.id] && !e.isDeleted);
    const snapping = view.snap && !ctrl.current;
    const pages = pagesNow();
    const opts = {
      snapTo: view.snapTo,
      threshold: thresholdMm(view.snapThreshold, appState.zoom.value),
    };
    const out = { next: null, snap: null, readout: null };
    if (!selected.length) return out;
    if (mode === 'move') {
      if (selected.some(isPageFrame)) return out;
      const [minX, minY, maxX, maxY] = getCommonBounds(selected);
      const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      const page = pageAt(pages, centre) || pages.find((p) => p.id === selected[0].frameId);
      if (!page) return out;
      const box = boundsToPage({ minX, minY, maxX, maxY }, page);
      let dx = 0,
        dy = 0;
      if (snapping) {
        const s = snapMove(box, page, opts);
        dx = s.dx;
        dy = s.dy;
        if (s.lines.length) out.snap = { page, lines: s.lines };
      }
      if (view.overflow === 'restrict') {
        const r = restrictToPage(shift(box, dx, dy), page);
        dx += r.dx;
        dy += r.dy;
      }
      out.readout = { page, box: shift(box, dx, dy) };
      if (Math.abs(dx) > 1e-7 || Math.abs(dy) > 1e-7)
        out.next = moveBy(
          elements,
          selected.map((e) => e.id),
          dx * PX_PER_MM,
          dy * PX_PER_MM,
        );
      return out;
    }
    if (mode !== 'resize' || selected.length !== 1) return out;
    const el = selected[0];
    const start = pressed.current.get(el.id);
    const page = pages.find((p) => p.id === el.frameId) || pageAt(pages, { x: el.x, y: el.y });
    if (!page || !start || !RESIZABLE.has(el.type) || el.angle || isPageFrame(el)) return out;
    const box = boundsToPage(
      { minX: el.x, minY: el.y, maxX: el.x + el.width, maxY: el.y + el.height },
      page,
    );
    let result = { box, lines: [] };
    if (snapping) {
      const eps = 1e-6;
      result = snapResize(
        box,
        {
          left: Math.abs(el.x - start.x) > eps,
          right: Math.abs(el.x + el.width - (start.x + start.width)) > eps,
          top: Math.abs(el.y - start.y) > eps,
          bottom: Math.abs(el.y + el.height - (start.y + start.height)) > eps,
        },
        page,
        opts,
      );
    }
    out.readout = { page, box: result.box };
    if (result.lines.length) out.snap = { page, lines: result.lines };
    const b = result.box;
    const moved =
      Math.abs(b.minX - box.minX) +
      Math.abs(b.maxX - box.maxX) +
      Math.abs(b.minY - box.minY) +
      Math.abs(b.maxY - box.maxY);
    if (moved > 1e-7)
      out.next = resizeTo(elements, el.id, {
        x: page.x + b.minX * PX_PER_MM,
        y: page.y + b.minY * PX_PER_MM,
        width: (b.maxX - b.minX) * PX_PER_MM,
        height: (b.maxY - b.minY) * PX_PER_MM,
      });
    return out;
  }

  /**
   * Writes snapped geometry by mutating the scene's elements in place, as the
   * drawing editor does while dragging, so its drag / resize records the
   * snapped result as one undo step.
   */
  function mutate(elements, next) {
    const api = apiRef.current;
    const byId = new Map(elements.map((e) => [e.id, e]));
    for (const e of next) {
      const original = byId.get(e.id);
      if (!original || original === e) continue;
      const patch = {};
      for (const key of GEOMETRY) if (e[key] !== original[key]) patch[key] = e[key];
      if (Object.keys(patch).length) api.mutateElement(original, patch);
    }
  }

  // The drag / resize being snapped ('move' | 'resize' | null).
  const gesture = useRef(null);
  const knownIds = useRef(null);
  const laidOut = useRef(null);

  /**
   * Derived content, recomputed after every change: master page instances,
   * auto layout, dynamic text (page numbers, fields, TOC …). Pure in the
   * elements, so undo / redo simply recompute it.
   */
  function maintain(elements) {
    let next = applyStepEdits(syncMasters(assignListingPages(elements, surfacesOf(elements))));
    next = applyLayouts(next, PX_PER_MM);
    const pages = pagesOf(next);
    const ctx = buildContext({
      elements: next,
      pages,
      masters: new Map(mastersOf(next).map((m) => [m.id, m])),
      data: documentData(next),
      record: props.current.docInfo || {},
    });
    return resolveTexts(next, ctx, measureText);
  }

  /** Contents of dragged containers keep their offset to the container. */
  function follow(elements) {
    const byId = new Map(elements.map((e) => [e.id, e]));
    let out = null;
    for (const [id, start] of pressed.current) {
      if (!start.follows) continue;
      const owner = byId.get(start.follows),
        ownerStart = pressed.current.get(start.follows);
      const e = byId.get(id);
      if (!owner || !ownerStart || !e) continue;
      const x = start.x + owner.x - ownerStart.x,
        y = start.y + owner.y - ownerStart.y;
      if (Math.abs(e.x - x) < 1e-7 && Math.abs(e.y - y) < 1e-7 && e.frameId === owner.frameId)
        continue;
      out ??= [...elements];
      out[out.indexOf(e)] = withChanges(e, { x, y, frameId: owner.frameId });
    }
    return out || elements;
  }

  /**
   * After a drag: dropped elements join the container under them (or leave
   * theirs for the page), auto-layout containers re-order by drop position,
   * and every container is laid out again.
   */
  function drop(elements, appState) {
    const selected = elements.filter(
      (e) =>
        appState.selectedElementIds?.[e.id] && !e.isDeleted && !isPageFrame(e) && !e.containerId,
    );
    const selectedIds = new Set(selected.map((e) => e.id));
    const exclude = new Set(selectedIds);
    for (const e of selected)
      if (isContainer(e)) for (const d of descendants(elements, e.id)) exclude.add(d);
    let out = elements;
    const parents = new Set();
    for (const e of selected) {
      if (selectedIds.has(parentOf(e))) continue; // moves with its selected container
      const centre = { x: e.x + e.width / 2, y: e.y + e.height / 2 };
      // (Frame membership is updated by the editor after this point, so the
      // target is found by position on any page.)
      const target = containerAt(out, centre, { exclude });
      const targetId = target?.id || null;
      if (targetId && wouldCycle(out, e.id, targetId)) continue;
      if (targetId !== parentOf(e)) {
        out = out.map((x) => (x.id === e.id ? setParent(x, targetId, itemOf(x).order) : x));
        if (parentOf(e)) parents.add(parentOf(e));
      }
      if (targetId) parents.add(targetId);
    }
    for (const pid of parents)
      if (layoutOf(out.find((x) => x.id === pid))?.mode !== 'absolute')
        out = reorderByPosition(out, pid);
    return applyLayouts(out, PX_PER_MM);
  }
  const echoes = useRef(0);

  // ── Scene changes: snapping, new frames, manual page moves ──
  const handleChange = useCallback((elements, appState) => {
    scene.current = { ...scene.current, elements, appState };
    {
      const tool = appState.activeTool?.type || 'selection';
      const zoom = appState.zoom?.value || 1;
      setDockState((d) => (d.tool === tool && d.zoom === zoom ? d : { tool, zoom }));
    }
    const { view, onViewChange, onScene, live, pageName } = props.current;
    const api = apiRef.current;
    const o = overlay.current;
    const selected = elements.filter((e) => appState.selectedElementIds?.[e.id] && !e.isDeleted);
    const mode = appState.selectedElementsAreBeingDragged
      ? 'move'
      : appState.isResizing
        ? 'resize'
        : null;
    if (mode) gesture.current = mode;
    // A page moved by hand: automatic arrangement would move it back.
    if (mode === 'move' && selected.some(isPageFrame) && view.arrangement !== 'free')
      onViewChange({ arrangement: 'free' });
    // The change our own snap just made comes back here: keep its indicators
    // and do not snap again (two targets could otherwise alternate forever).
    const echo = echoes.current > 0;
    if (echo) echoes.current -= 1;
    const step =
      mode && !echo
        ? snapStep(elements, appState, mode)
        : { snap: echo ? o.snap : null, readout: echo ? o.readout : null };
    o.snap = step.snap;
    o.readout = step.readout;
    if (step.next) {
      echoes.current = 1;
      mutate(elements, step.next);
    }
    if (mode === 'move') {
      const followed = follow(elements);
      if (followed !== elements) {
        echoes.current = 1;
        mutate(elements, followed);
      }
    }
    if (!mode && !appState.newElement && !appState.isRotating && !appState.editingTextElement) {
      // New elements drawn or pasted inside a container join it; then every
      // auto-layout container is laid out (a child's size may have changed).
      const known = knownIds.current;
      knownIds.current = new Set(elements.map((e) => e.id));
      let out = elements;
      const joined = new Set();
      if (known) {
        const added = elements.filter(
          (e) =>
            !known.has(e.id) && !e.isDeleted && !isPageFrame(e) && !e.containerId && !parentOf(e),
        );
        for (const e of added) {
          const centre = { x: e.x + e.width / 2, y: e.y + e.height / 2 };
          // Never into itself or anything inside it (a new preset's own cells).
          const exclude = new Set([e.id, ...descendants(out, e.id)]);
          const target = containerAt(out, centre, { frameId: e.frameId, exclude });
          if (target && !wouldCycle(out, e.id, target.id)) {
            out = out.map((x) => (x.id === e.id ? setParent(x, target.id, 1e6) : x));
            joined.add(target.id);
          }
        }
      }
      // Contents live on their container's page.
      const byId = new Map(out.map((e) => [e.id, e]));
      if (
        out.some(
          (e) =>
            parentOf(e) && byId.get(parentOf(e)) && byId.get(parentOf(e)).frameId !== e.frameId,
        )
      )
        out = out.map((e) => {
          const parent = parentOf(e) && byId.get(parentOf(e));
          return parent && parent.frameId !== e.frameId
            ? withChanges(e, { frameId: parent.frameId })
            : e;
        });
      const version = out.reduce((sum, e) => sum + e.version, out.length);
      if (version !== laidOut.current) {
        let next = out;
        for (const id of joined) next = reorderByPosition(next, id);
        next = maintain(next);
        laidOut.current = next.reduce((sum, e) => sum + e.version, next.length);
        if (next !== elements) {
          api?.updateScene({ elements: next, captureUpdate: NEVER });
          return;
        }
      }
    }
    if (!mode && !appState.newElement && !appState.isRotating) {
      // Frames drawn with the frame tool become pages (custom size).
      const fresh = elements.filter((e) => isPageFrame(e) && !e.customData?.inkdesk?.page);
      if (fresh.length) {
        const pages = pagesNow();
        let out = elements;
        let order = Math.max(
          -1,
          ...pages.filter((p) => !fresh.some((f) => f.id === p.id)).map((p) => p.order),
        );
        for (const f of fresh) {
          out = updatePage(out, f.id, {
            ...normalizePageSettings({ order: ++order }),
            widthMm: f.width / PX_PER_MM,
            heightMm: f.height / PX_PER_MM,
            ...(f.name ? {} : { name: pageName(order + 1) }),
          });
        }
        api?.updateScene({ elements: out, captureUpdate: NEVER });
        return;
      }
    }
    live.set({ ...live.get(), selection: o.readout ? o.readout : null });
    onScene(elements, appState);
    schedule();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // On pointer up the editor applies the last (throttled) pointer move and
  // only then records the drag for undo: snap that final position here, in
  // between, so what is recorded is the snapped geometry.
  const handleInitializeSnap = (api) =>
    api.onPointerUp(() => {
      const mode = gesture.current;
      gesture.current = null;
      if (!mode) return;
      const elements = api.getSceneElements();
      const appState = api.getAppState();
      const step = snapStep(elements, appState, mode);
      if (step.next) mutate(elements, step.next);
      if (mode === 'move') {
        const followed = follow(api.getSceneElements());
        if (followed !== elements) mutate(api.getSceneElements(), followed);
      }
      const now = api.getSceneElements();
      const dropped = mode === 'move' ? drop(now, appState) : applyLayouts(now, PX_PER_MM);
      if (dropped !== now) mutate(now, dropped);
      laidOut.current = null;
      overlay.current.snap = null;
      overlay.current.readout = null;
      schedule();
    });

  const handleApi = useCallback((api) => {
    apiRef.current = api;
  }, []);
  // The scene is loaded once the editor initialises: page operations from now on.
  const handleInitialize = useCallback((api) => {
    apiRef.current = api;
    setDockApi(api);
    // Renderer tests drive the editor through this handle (like the screenshot editor's).
    window.__inkdeskDocumentAPI = api;
    handleInitializeSnap(api);
    try {
      onReady?.(api);
    } catch (error) {
      console.error('Document Builder: setup failed', error);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pointer position for the rulers and the status bar.
  const handlePointer = useCallback(({ pointer }) => {
    const state = scene.current.appState;
    if (!state) return;
    const cam = camera(state);
    overlay.current.pointer = { x: cam.x(pointer.x), y: cam.y(pointer.y) };
    const pages = pagesNow();
    const { activePageId, live } = props.current;
    const page = pages.find((p) => p.id === activePageId) || pageAt(pages, pointer);
    live.set({
      ...live.get(),
      pointer: page
        ? {
            x: (pointer.x - page.x) / PX_PER_MM - page.rulerOrigin.x,
            y: (pointer.y - page.y) / PX_PER_MM - page.rulerOrigin.y,
          }
        : null,
    });
    schedule();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [initialData] = useState(() => ({
    elements: initial.elements,
    files: initial.files,
    appState: {
      viewBackgroundColor: 'transparent',
      gridModeEnabled: false,
      objectsSnapModeEnabled: view.snap && view.snapTo.objects,
      frameRendering: { enabled: true, name: true, outline: true, clip: view.clip },
    },
  }));

  // Ctrl held = no snapping.
  useEffect(() => {
    const update = (event) => {
      ctrl.current = event.ctrlKey || event.metaKey;
    };
    window.addEventListener('keydown', update, true);
    window.addEventListener('keyup', update, true);
    window.addEventListener('blur', () => (ctrl.current = false));
    return () => {
      window.removeEventListener('keydown', update, true);
      window.removeEventListener('keyup', update, true);
    };
  }, []);

  const toArea = (event) => {
    const r = area.current.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  };
  const toCanvas = (p) => {
    const cam = camera(scene.current.appState);
    return { x: p.x / cam.zoom - cam.scrollX, y: p.y / cam.zoom - cam.scrollY };
  };

  const onPointerDownCapture = (event) => {
    ctrl.current = event.ctrlKey || event.metaKey;
    const { elements, appState } = scene.current;
    if (!appState) return;
    // Boxes at the start of a resize (to know which edges move).
    pressed.current = new Map(
      elements
        .filter((e) => appState.selectedElementIds?.[e.id])
        .map((e) => [e.id, { x: e.x, y: e.y, width: e.width, height: e.height }]),
    );
    // Contents of selected containers follow them while they are dragged.
    const index = childrenIndex(elements);
    const byId = new Map(elements.map((e) => [e.id, e]));
    for (const e of elements)
      if (appState.selectedElementIds?.[e.id] && isContainer(e))
        for (const id of descendants(elements, e.id, index)) {
          const d = byId.get(id);
          if (d && !pressed.current.has(id))
            pressed.current.set(id, {
              x: d.x,
              y: d.y,
              width: d.width,
              height: d.height,
              follows: e.id,
            });
        }
    for (const e of elements)
      if (
        e.containerId &&
        pressed.current.get(e.containerId)?.follows &&
        !pressed.current.has(e.id)
      )
        pressed.current.set(e.id, {
          x: e.x,
          y: e.y,
          width: e.width,
          height: e.height,
          follows: pressed.current.get(e.containerId).follows,
        });
    const page = pageAt(pagesNow(), toCanvas(toArea(event)));
    if (page && page.id !== props.current.activePageId) props.current.onActivePage(page.id);
  };
  const onPointerMoveCapture = (event) => {
    ctrl.current = event.ctrlKey || event.metaKey;
  };

  // Arrow keys move the selection by the configured distance (mm).
  // ── Dock: tools, Listing, zoom, pan, history ──
  const focusEditor = () => {
    const canvas = editorHost.current?.querySelector('.excalidraw');
    if (canvas && !canvas.contains(document.activeElement)) canvas.focus?.();
  };
  const selectTool = (type) => {
    const api = apiRef.current;
    if (!api) return;
    api.setActiveTool({ type, locked: !['selection', 'text', 'image'].includes(type) });
    focusEditor();
  };
  const startListing = () => {
    activateListing(apiRef.current, editorHost.current);
  };
  const history = (redo) => {
    const target = editorHost.current?.querySelector('.excalidraw');
    target?.focus();
    target?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        code: 'KeyZ',
        ctrlKey: true,
        shiftKey: redo,
        bubbles: true,
      }),
    );
  };
  const zoomTo = (scale) => {
    const api = apiRef.current;
    if (!api) return;
    scale = Math.max(0.1, Math.min(30, scale));
    const state = api.getAppState(),
      cx = state.width / 2,
      cy = state.height / 2;
    api.updateScene({
      appState: {
        zoom: { value: scale },
        scrollX: state.scrollX + cx / scale - cx / state.zoom.value,
        scrollY: state.scrollY + cy / scale - cy / state.zoom.value,
      },
    });
  };
  const fitPages = () => {
    const api = apiRef.current;
    const page = pagesNow().find((p) => p.id === props.current.activePageId);
    const frame = page && api?.getSceneElements().find((e) => e.id === page.id);
    if (frame)
      api.setViewport({
        target: frame,
        fit: 'contain',
        offsets: { top: 96, right: 32, bottom: 32, left: 32 },
        animation: true,
      });
  };

  const onKeyDownCapture = (event) => {
    if (!event.target.closest?.('input, textarea, select, [contenteditable="true"]')) {
      if (listing.handleKey(event, { activate: startListing })) return;
      const shortcutTool = toolForKeyEvent(event);
      if (shortcutTool) {
        event.preventDefault();
        event.stopPropagation();
        selectTool(shortcutTool);
        return;
      }
      if (
        event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.code === 'KeyL'
      ) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) startListing();
        return;
      }
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    const target = event.target;
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const api = apiRef.current;
    const appState = api?.getAppState();
    if (!appState || appState.editingTextElement) return;
    const elements = api.getSceneElementsIncludingDeleted();
    const selected = elements.filter(
      (e) => appState.selectedElementIds?.[e.id] && !e.isDeleted && !e.locked,
    );
    if (!selected.length) return;
    event.preventDefault();
    event.stopPropagation();
    const { view, onViewChange } = props.current;
    const mm = event.shiftKey ? view.nudgeFast : view.nudge;
    const ids = new Set(selected.map((e) => e.id));
    for (const f of selected.filter(isPageFrame))
      for (const c of pageChildren(elements, f.id)) ids.add(c.id);
    if (selected.some(isPageFrame) && view.arrangement !== 'free')
      onViewChange({ arrangement: 'free' });
    commit(moveBy(elements, [...ids], step[0] * mm * PX_PER_MM, step[1] * mm * PX_PER_MM));
  };

  // ── Guides: drag from a ruler, drag existing guides, drop on a ruler to delete ──
  const guideDrag = useRef(null);
  const snapGuide = (page, axis, mm) => {
    const { view } = props.current;
    if (!view.snap || ctrl.current || !view.snapTo.grid || !page.grid.snapEnabled)
      return round(mm, 2);
    const line = nearestGridLine(page, axis, mm);
    const zoom = scene.current.appState.zoom.value;
    return line !== null && Math.abs(line - mm) <= thresholdMm(view.snapThreshold, zoom)
      ? line
      : round(mm, 2);
  };
  const guideAt = (event, drag) => {
    const p = toArea(event);
    const page = pagesNow().find((pg) => pg.id === drag.pageId);
    if (!page) return null;
    const c = toCanvas(p);
    const raw = drag.axis === 'x' ? (c.x - page.x) / PX_PER_MM : (c.y - page.y) / PX_PER_MM;
    const mm = snapGuide(page, drag.axis, raw);
    const cam = camera(scene.current.appState);
    const screen =
      drag.axis === 'x' ? cam.x(page.x + mm * PX_PER_MM) : cam.y(page.y + mm * PX_PER_MM);
    const outside = drag.axis === 'x' ? p.x < 0 : p.y < 0;
    return { page, mm, screen, outside };
  };
  const startGuideDrag = (event, drag) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointers (tests) cannot be captured; moves still arrive.
    }
    ctrl.current = event.ctrlKey || event.metaKey;
    guideDrag.current = drag;
  };
  const moveGuideDrag = (event) => {
    const drag = guideDrag.current;
    if (!drag) return;
    ctrl.current = event.ctrlKey || event.metaKey;
    const at = guideAt(event, drag);
    if (!at) return;
    const unit = props.current.view.unit;
    overlay.current.draft = at.outside
      ? null
      : {
          axis: drag.axis,
          screen: at.screen,
          label: `${drag.axis === 'x' ? 'X' : 'Y'} ${formatLength(at.mm, unit)} ${unit}`,
        };
    schedule();
  };
  const endGuideDrag = (event) => {
    const drag = guideDrag.current;
    guideDrag.current = null;
    overlay.current.draft = null;
    schedule();
    if (!drag || event.type === 'pointercancel') return;
    const at = guideAt(event, drag);
    if (!at) return;
    const page = at.page;
    let guides = page.guides;
    if (drag.guideId)
      guides = at.outside
        ? removeGuide(guides, drag.guideId)
        : moveGuide(guides, drag.guideId, at.mm);
    else if (!at.outside) guides = addGuide(guides, drag.axis, at.mm);
    else return;
    const elements = apiRef.current.getSceneElementsIncludingDeleted();
    commit(updatePage(elements, page.id, { guides }));
  };
  const rulerDown = (axis) => (event) => {
    const pageId = props.current.activePageId;
    if (!pageId) return;
    startGuideDrag(event, { axis, pageId });
  };
  const guideHandlers = {
    onPointerMove: moveGuideDrag,
    onPointerUp: endGuideDrag,
    onPointerCancel: endGuideDrag,
  };

  // Guide hit strips (only unlocked guides of pages in view).
  const state = scene.current.appState;
  const strips = [];
  if (state && view.guides) {
    const cam = camera(state);
    const w = area.current?.clientWidth || 0,
      h = area.current?.clientHeight || 0;
    for (const page of pagesNow()) {
      const ox = cam.x(page.x),
        oy = cam.y(page.y),
        pw = page.width * cam.zoom,
        ph = page.height * cam.zoom;
      if (ox > w || oy > h || ox + pw < 0 || oy + ph < 0) continue;
      for (const g of page.guides) {
        if (g.locked) continue;
        const at = (g.axis === 'x' ? ox : oy) + g.position * cam.pxPerMm;
        strips.push(
          <div
            key={g.id}
            className={`doc-guidehit doc-guidehit--${g.axis}`}
            style={
              g.axis === 'x'
                ? {
                    left: at - 3,
                    top: Math.max(0, oy),
                    height: Math.min(h, oy + ph) - Math.max(0, oy),
                  }
                : {
                    top: at - 3,
                    left: Math.max(0, ox),
                    width: Math.min(w, ox + pw) - Math.max(0, ox),
                  }
            }
            onPointerDown={(event) =>
              startGuideDrag(event, { axis: g.axis, pageId: page.id, guideId: g.id })
            }
            {...guideHandlers}
          />,
        );
      }
    }
  }

  // Column boundaries of a selected grid container, draggable on the canvas.
  const columnHandles = [];
  const colDrag = useRef(null);
  if (state) {
    const elements = scene.current.elements;
    const selected = elements.filter((e) => state.selectedElementIds?.[e.id] && !e.isDeleted);
    const box = selected.length === 1 && isContainer(selected[0]) ? selected[0] : null;
    const l = box && layoutOf(box);
    if (l && l.mode === 'grid' && !box.angle) {
      const kids = (childrenIndex(elements).get(box.id) || []).map((e) => ({
        id: e.id,
        width: e.width,
        height: e.height,
        item: itemOf(e),
      }));
      const g = computeLayout(box, l, kids, PX_PER_MM);
      const cam = camera(state);
      const gap = (l.columnGap ?? l.gap) * PX_PER_MM;
      for (let i = 0; i + 1 < (g.columns?.length || 0); i++) {
        const at = g.colX[i] + g.columns[i] + gap / 2;
        columnHandles.push(
          <div
            key={i}
            className="doc-colhandle"
            title={`${i + 1} | ${i + 2}`}
            style={{ left: cam.x(at) - 4, top: cam.y(box.y), height: box.height * cam.zoom }}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {
                // synthetic pointer
              }
              colDrag.current = {
                id: box.id,
                index: i,
                startX: event.clientX,
                widths: g.columns,
                zoom: cam.zoom,
              };
            }}
            onPointerMove={(event) => {
              const d = colDrag.current;
              if (!d) return;
              d.delta = (event.clientX - d.startX) / d.zoom;
              event.currentTarget.style.transform = `translateX(${d.delta * d.zoom}px)`;
            }}
            onPointerUp={(event) => {
              const d = colDrag.current;
              colDrag.current = null;
              event.currentTarget.style.transform = '';
              if (!d || !d.delta) return;
              const min = 2 * PX_PER_MM;
              const widths = [...d.widths];
              const delta = Math.max(
                min - widths[d.index],
                Math.min(widths[d.index + 1] - min, d.delta),
              );
              widths[d.index] += delta;
              widths[d.index + 1] -= delta;
              const api = apiRef.current;
              const els = api.getSceneElementsIncludingDeleted().map((e) =>
                e.id === d.id
                  ? withChanges(e, {
                      customData: withInkdesk(e, 'layout', {
                        ...layoutOf(e),
                        columnSizes: widths.map((w) => Math.round((w / PX_PER_MM) * 100) / 100),
                      }),
                    })
                  : e,
              );
              commit(applyLayouts(els, PX_PER_MM));
            }}
          />,
        );
      }
    }
  }

  const PRESET_TYPE = 'application/x-inkdesk-preset';
  const onDragOver = (event) => {
    if (event.dataTransfer.types.includes(PRESET_TYPE)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  };
  const onDrop = (event) => {
    const data = event.dataTransfer.getData(PRESET_TYPE);
    if (!data || !scene.current.appState) return;
    event.preventDefault();
    onDropPreset?.(JSON.parse(data), toCanvas(toArea(event)));
  };

  return (
    <div className={`doc-stage${view.rulers ? ' has-rulers' : ''}`}>
      {view.rulers && (
        <>
          <div className="doc-ruler-corner" aria-hidden="true" />
          <canvas
            ref={rulerX}
            className="doc-ruler doc-ruler--x"
            onPointerDown={rulerDown('y')}
            {...guideHandlers}
          />
          <canvas
            ref={rulerY}
            className="doc-ruler doc-ruler--y"
            onPointerDown={rulerDown('x')}
            {...guideHandlers}
          />
        </>
      )}
      <div
        className="doc-area"
        ref={area}
        onPointerDownCapture={onPointerDownCapture}
        onPointerMoveCapture={onPointerMoveCapture}
        onKeyDownCapture={onKeyDownCapture}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onPointerLeave={() => {
          overlay.current.pointer = null;
          live.set({ ...live.get(), pointer: null });
          schedule();
        }}
      >
        <canvas ref={backCanvas} className="doc-layer doc-layer--back" aria-hidden="true" />
        <div className={`doc-editor${listing.active ? ' listing-mode' : ''}`} ref={editorHost}>
          <Editor
            initialData={initialData}
            onChange={handleChange}
            onApi={handleApi}
            onInitialize={handleInitialize}
            onPointerUpdate={handlePointer}
          />
          <ListingPreview listing={listing} />
          {listing.active && dockApi && (
            <aside className="capture-listing-inspector doc-listing-inspector">
              <ListingInspector
                api={dockApi}
                items={listing.items}
                next={listing.next}
                settings={listing.settings}
                sourceColor={listing.sourceColor}
                onSettingsChange={listing.updateSettings}
                smart={<SmartListingPanel listing={listing} />}
              />
            </aside>
          )}
        </div>
        <EditorDock
          className="doc-dock"
          title={dockTitle}
          modeLabel={dockTitle}
          ready={!!dockApi}
          zoomLevel={dockState.zoom}
          onZoomOut={() => zoomTo(dockState.zoom / 1.25)}
          onZoomReset={() => zoomTo(1)}
          onZoomIn={() => zoomTo(dockState.zoom * 1.25)}
          onFit={fitPages}
          activeTool={dockState.tool}
          pan={dockState.tool === 'hand'}
          listingActive={listing.active}
          onSelectTool={selectTool}
          onListing={startListing}
          onPan={() => selectTool(dockState.tool === 'hand' ? 'selection' : 'hand')}
          onUndo={() => history(false)}
          onRedo={() => history(true)}
        />
        <canvas ref={frontCanvas} className="doc-layer doc-layer--front" aria-hidden="true" />
        {strips}
        {columnHandles}
      </div>
    </div>
  );
}

const shift = (b, dx, dy) => ({
  minX: b.minX + dx,
  maxX: b.maxX + dx,
  minY: b.minY + dy,
  maxY: b.maxY + dy,
});

// Text measuring for dynamic text (same font metrics the editor uses).
const FONT_NAMES = Object.fromEntries(Object.entries(FONT_FAMILY).map(([name, id]) => [id, name]));
let measureCtx = null;
function measureText(text, e) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  const size = e.fontSize || 20;
  measureCtx.font = `${size}px "${FONT_NAMES[e.fontFamily] || 'Excalifont'}", sans-serif`;
  const lines = String(text).split(/\r?\n/);
  const width = Math.max(1, ...lines.map((line) => measureCtx.measureText(line).width));
  return { width: Math.ceil(width), height: lines.length * size * (e.lineHeight || 1.25) };
}
