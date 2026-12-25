// Document Builder (Document Mode): fixed-size pages on the drawing canvas,
// free positioning with every existing drawing tool, mm coordinates, grids,
// rulers, guides, snapping, page management and a transform inspector.
// Route: #/documents/:id (Manual CMS window). See docs/document-builder/.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  getCommonBounds,
} from '@excalidraw/excalidraw';
// The overlay stylesheet holds the shared editor dock and Listing UI (already
// loaded inside InkDesk; needed here for the standalone manuals.html).
import '../../app/styles/index.css';
import './document.css';
import { useDt } from './i18n.js';
import { api } from '../manuals/api.js';
import { hrefFor } from '../manuals/router.js';
import BackToDrawing from '../manuals/shared/BackToDrawing.jsx';
import { useManualsHost } from '../manuals/host.js';
import logoUrl from '../../../assets/icon.svg?url';
import Icon from '../../shared/ui/Icon.jsx';
import { PX_PER_MM, PAPER_NAMES } from './model/units.js';
import { isPageFrame, normalizeDocumentRecord, normalizeView, pagesOf } from './model/schema.js';
import {
  addPage,
  arrangePages,
  deletePage,
  duplicatePage,
  reorderPage,
  updatePage,
} from './model/pageOps.js';
import { elementBox, moveBy, reorder, resizeTo, rotateTo, setLocked } from './model/transform.js';
import {
  applyLayouts,
  descendants,
  isContainer,
  itemOf,
  normalizeLayout,
  parentOf,
  withInkdesk,
} from './model/layout.js';
import { buildPreset } from './model/presets.js';
import { cloneElements, elementId, withChanges } from './model/pageOps.js';
import { contentBox } from './model/grid.js';
import { specsToElements } from './canvas/elements.js';
import LibraryPanel from './panels/LibraryPanel.jsx';
import LayoutPanel from './panels/LayoutPanel.jsx';
import ExportDialog from './print/ExportDialog.jsx';
import StructurePanel from './panels/StructurePanel.jsx';
import { MastersPanel, TemplatesPanel } from './panels/MastersPanel.jsx';
import { LayersPanel, VariablesSection } from './panels/LayersPanel.jsx';
import { RevisionsSection } from './panels/RevisionsPanel.jsx';
import { releaseVersion, usedVariables } from './model/variables.js';
import { replaceImage } from './model/replaceImage.js';
import { SelectField, Toggle, Section } from './panels/fields.jsx';
import { mastersOf } from './model/schema.js';
import {
  DATA_ID,
  dataElementOf,
  documentData,
  nodeId,
  pageContexts,
  setDocumentData,
} from './model/structure.js';
import {
  assignMaster,
  detachPage,
  isInherited,
  masterPosition,
  masterTargets,
  overrideElements,
  resetOverrides,
} from './model/masters.js';
import {
  MANUAL_STARTERS,
  PAGE_TEMPLATES,
  STRUCTURE_COMPONENTS,
  templateItems,
} from './model/templates.js';
import { pageChildren } from './model/pageOps.js';
import { makeFrame, rectElement, templateItemElement, textElement } from './canvas/elements.js';
import { createStore } from './canvas/store.js';
import DocumentCanvas from './canvas/DocumentCanvas.jsx';
import PagesPanel from './panels/PagesPanel.jsx';
import PageSettings from './panels/PageSettings.jsx';
import AiPageSection from './panels/AiPageSection.jsx';
import {
  addSectionAfter,
  imagesBottomMm,
  newPageItems,
  pageContentItems,
  pageTextOf,
  renameSectionOf,
} from './model/aiPage.js';
import TransformPanel from './panels/TransformPanel.jsx';
import GridGuidesPanel from './panels/GridGuidesPanel.jsx';
import DocumentSettings from './panels/DocumentSettings.jsx';
import StatusBar from './panels/StatusBar.jsx';

const { IMMEDIATELY } = CaptureUpdateAction;

/** Natural pixel size of an image data URL. */
const naturalSize = (dataURL) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('The image could not be read'));
    img.src = dataURL;
  });

const FIT = { top: 32, right: 32, bottom: 32, left: 32 };

export default function DocumentEditor({ id }) {
  const dt = useDt();
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    api
      .getRaw(id)
      .then(async (raw) => {
        if (raw?.kind !== 'document') {
          // An older manual: convert it into a document once, then keep that.
          if (!cancelled) setState({ status: 'converting' });
          const [{ manualToDocument }, { migrateManual }] = await Promise.all([
            import('./migrate/fromManual.js'),
            import('../manuals/drawing/scene.js'),
          ]);
          const converted = await manualToDocument(
            raw,
            (asset) => blobToDataUrl(api.assetBlob(raw.id, asset)),
            {
              migrateScenes: async (m) => migrateManual(m).manual,
            },
          );
          await api.save(converted);
          raw = converted;
        }
        if (!cancelled) setState({ status: 'ready', record: normalizeDocumentRecord(raw) });
      })
      .catch((error) => !cancelled && setState({ status: 'error', error }));
    return () => {
      cancelled = true;
    };
  }, [id]);
  if (state.status === 'loading' || state.status === 'converting')
    return (
      <p className="doc-muted doc-pad">
        {dt(state.status === 'converting' ? 'doc.converting' : 'doc.loading')}
      </p>
    );
  if (state.status === 'error')
    return (
      <div className="doc-pad" role="alert">
        <p>{dt('doc.loadFailed', { message: state.error?.message })}</p>
        <a className="doc-btn" href={hrefFor({ name: 'list' })}>
          {dt('doc.back')}
        </a>
      </div>
    );
  return <Editor record={state.record} />;
}

function Editor({ record }) {
  const dt = useDt();
  const apiRef = useRef(null);
  const [view, setView] = useState(record.document.view);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [title, setTitle] = useState(record.title);
  const [snapshot, setSnapshot] = useState({ elements: record.scene.elements, appState: null });
  const [activePageId, setActivePageId] = useState(
    () => pagesOf(record.scene.elements)[0]?.id || null,
  );
  const [tab, setTab] = useState('page');
  const [side, setSide] = useState('pages');
  const [exporting, setExporting] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [components, setComponents] = useState(record.document.components || []);
  const componentsRef = useRef(components);
  componentsRef.current = components;
  const [saveState, setSaveState] = useState('saved');
  const live = useMemo(() => createStore({ pointer: null, selection: null }), []);
  const signature = useRef('');
  const lastSelection = useRef('');
  const savedVersion = useRef(null);
  const [dirty, setDirty] = useState(0);

  const pages = useMemo(() => pagesOf(snapshot.elements), [snapshot.elements]);
  const activeIndex = pages.findIndex((p) => p.id === activePageId);
  const masters = useMemo(() => mastersOf(snapshot.elements), [snapshot.elements]);
  const docData = useMemo(() => documentData(snapshot.elements), [snapshot.elements]);
  const usedVars = useMemo(() => usedVariables(snapshot.elements), [snapshot.elements]);
  // The active surface may be a document page or a master page.
  const activePage = pages[activeIndex] || masters.find((m) => m.id === activePageId) || null;
  useEffect(() => {
    // (A page just added is in the editor before it reaches this snapshot.)
    const inScene = apiRef.current
      ?.getSceneElements()
      .some((e) => e.id === activePageId && isPageFrame(e));
    if (!activePage && pages.length && !inScene) setActivePageId(pages[0].id);
  }, [activePage, activePageId, pages]);

  const docInfo = useMemo(
    () => ({ title, createdAt: record.createdAt, updatedAt: record.updatedAt }),
    [title, record.createdAt, record.updatedAt],
  );
  const changeView = useCallback((patch) => setView((v) => normalizeView({ ...v, ...patch })), []);

  // ── Scene snapshot for the panels: only when something they show changed ──
  const versionOf = (elements) => elements.reduce((sum, e) => sum + e.version, elements.length);
  const handleScene = useCallback((elements, appState) => {
    const selectedIds = Object.keys(appState.selectedElementIds || {}).filter(
      (k) => appState.selectedElementIds[k],
    );
    let sig = `${appState.zoom.value}|${selectedIds.join(',')}|`;
    for (const e of elements)
      if (e.type === 'frame' || appState.selectedElementIds?.[e.id])
        sig += `${e.id}:${e.version}:${e.isDeleted ? 1 : 0};`;
    // Panels that list content (layers, structure) follow every finished change.
    if (!appState.selectedElementsAreBeingDragged && !appState.isResizing)
      sig += `|${versionOf(elements)}`;
    if (sig !== signature.current) {
      signature.current = sig;
      setSnapshot({ elements, appState });
      // A new selection makes its page the active page.
      const selectionKey = selectedIds.join(',');
      if (selectionKey !== lastSelection.current) {
        lastSelection.current = selectionKey;
        const first = elements.find((e) => appState.selectedElementIds?.[e.id] && !e.isDeleted);
        const pageId = first ? (isPageFrame(first) ? first.id : first.frameId) : null;
        if (pageId) setActivePageId(pageId);
      }
    }
    const version = versionOf(elements);
    if (savedVersion.current === null) savedVersion.current = version;
    else if (version !== savedVersion.current) {
      savedVersion.current = version;
      setDirty((d) => d + 1);
    }
  }, []);

  // ── Autosave (debounced) ──
  /** The document as stored: settings plus the current scene and the images it uses. */
  const currentRecord = useCallback(() => {
    const editor = apiRef.current;
    const elements = editor.getSceneElements();
    const used = new Set(elements.filter((e) => e.fileId).map((e) => e.fileId));
    const files = Object.fromEntries(
      Object.entries(editor.getFiles()).filter(([key]) => used.has(key)),
    );
    return {
      ...record,
      title,
      document: {
        version: record.document.version,
        view: viewRef.current,
        components: componentsRef.current,
        ...(record.document.style ? { style: record.document.style } : {}),
        ...(record.document.legacyManual ? { legacyManual: record.document.legacyManual } : {}),
      },
      scene: { elements, files },
    };
  }, [record, title]);
  // Every change bumps `changes`; a save records the count it wrote. Only the
  // save that wrote the newest change may report 'saved' (or 'error'), so an
  // edit made while a save is in flight keeps the state at 'pending'. Saves
  // run one after another so an older write never lands after a newer one.
  const changes = useRef(0);
  const saveChain = useRef(Promise.resolve());
  const save = useCallback(() => {
    if (!apiRef.current) return Promise.resolve(null);
    const job = saveChain.current.then(async () => {
      if (!apiRef.current) return null;
      const at = changes.current;
      const doc = currentRecord();
      setSaveState('saving');
      try {
        await api.save(doc);
        setSaveState(changes.current === at ? 'saved' : 'pending');
      } catch {
        setSaveState(changes.current === at ? 'error' : 'pending');
      }
      return doc;
    });
    saveChain.current = job.catch(() => {});
    return job;
  }, [currentRecord]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    changes.current += 1;
    setSaveState('pending');
    const timer = setTimeout(save, 700);
    return () => clearTimeout(timer);
  }, [dirty, view, title, components, save]);
  useEffect(() => {
    document.title = `InkDesk · ${title || dt('doc.untitled')}`;
  }, [title, dt]);

  // ── Scene operations (one undo step each) ──
  const run = useCallback((fn, { arrange = true } = {}) => {
    const editor = apiRef.current;
    if (!editor) return null;
    const result = fn(editor.getSceneElementsIncludingDeleted());
    const out = Array.isArray(result) ? { elements: result } : result;
    let next = out.elements;
    next = applyLayouts(next, PX_PER_MM);
    if (arrange && viewRef.current.arrangement !== 'free')
      next = arrangePages(next, viewRef.current);
    editor.updateScene({ elements: next, captureUpdate: IMMEDIATELY });
    return out;
  }, []);

  // Re-arrange when the arrangement settings change.
  useEffect(() => {
    if (view.arrangement !== 'free') run((els) => els);
  }, [view.arrangement, view.pageGap, view.gridColumns, run]);

  const frameOf = (pageId) =>
    apiRef.current?.getSceneElements().find((e) => e.id === pageId && isPageFrame(e));
  const fitPage = (pageId = activePageId) => {
    const frame = frameOf(pageId);
    if (frame)
      apiRef.current.setViewport({ target: frame, fit: 'contain', offsets: FIT, animation: true });
  };
  const fitAll = () => {
    const ids = new Set(pagesOf(apiRef.current?.getSceneElements() || []).map((p) => p.id));
    const frames = apiRef.current?.getSceneElements().filter((e) => ids.has(e.id));
    if (frames?.length)
      apiRef.current.setViewport({ target: frames, fit: 'contain', offsets: FIT, animation: true });
  };
  const fitWidth = () => {
    const page = activePage;
    const host = document.querySelector('.doc-area');
    if (!page || !host) return;
    const zoom = Math.min(30, Math.max(0.1, (host.clientWidth * 0.94) / page.width));
    apiRef.current.updateScene({
      appState: {
        zoom: { value: zoom },
        scrollX: (host.clientWidth / zoom - page.width) / 2 - page.x,
        scrollY: 24 / zoom - page.y,
      },
    });
  };

  const selectPage = (pageId) => {
    setActivePageId(pageId);
    fitPage(pageId);
  };
  const pageActions = {
    add: (index) => {
      const template = activePage;
      const result = run((els) =>
        addPage(els, {
          index,
          name: dt('doc.pageName', { n: pagesOf(els).length + 1 }),
          makeFrame,
          settings: template
            ? {
                paperSize: template.paperSize,
                orientation: template.orientation,
                widthMm: template.widthMm,
                heightMm: template.heightMm,
                margin: template.margin,
                grid: template.grid,
                background: template.background,
                bleed: template.bleed,
                gutter: template.gutter,
                safeArea: template.safeArea,
              }
            : {},
          position: lastPagePosition(pagesOf(els)),
        }),
      );
      if (result?.id && template?.masterId)
        run((els) => assignMaster(els, [result.id], template.masterId), { arrange: false });
      if (result?.id) {
        apiRef.current.selection.clear();
        setActivePageId(result.id);
        requestAnimationFrame(() => fitPage(result.id));
      }
    },
    duplicate: (pageId) => {
      const result = run((els) => duplicatePage(els, pageId));
      if (result?.id) {
        apiRef.current.selection.clear();
        setActivePageId(result.id);
      }
    },
    remove: (pageId) => run((els) => deletePage(els, pageId)),
    move: (pageId, delta) => run((els) => reorderPage(els, pageId, delta)),
    rename: (pageId, name) => run((els) => updatePage(els, pageId, { name }), { arrange: false }),
    lock: (pageId, locked) => run((els) => updatePage(els, pageId, { locked }), { arrange: false }),
    // Batch operations on several selected pages (one undo step each).
    batch: (op, ids, value) =>
      run((els) => {
        if (op === 'delete') return ids.reduce((acc, id) => deletePage(acc, id), els);
        if (op === 'lock')
          return ids.reduce((acc, id) => updatePage(acc, id, { locked: true }), els);
        if (op === 'paper')
          return ids.reduce((acc, id) => updatePage(acc, id, { paperSize: value }), els);
        if (op === 'duplicate') {
          let acc = els;
          for (const id of [...ids].reverse()) acc = duplicatePage(acc, id).elements;
          return acc;
        }
        return els;
      }),
  };
  const updateActive = (patch) => {
    if (!activePageId) return;
    const resizes = ['paperSize', 'orientation', 'widthMm', 'heightMm'].some((k) => k in patch);
    run((els) => updatePage(els, activePageId, patch), { arrange: resizes });
  };
  const applyGridAll = (grid) =>
    run((els) => pagesOf(els).reduce((acc, p) => updatePage(acc, p.id, { grid }), els), {
      arrange: false,
    });

  // ── Selection for the transform inspector ──
  const appState = snapshot.appState;
  const selected = appState
    ? snapshot.elements.filter(
        (e) =>
          appState.selectedElementIds?.[e.id] && !e.isDeleted && !isPageFrame(e) && !e.containerId,
      )
    : [];
  let selection = null;
  if (selected.length) {
    let box;
    if (selected.length === 1) box = elementBox(selected[0]);
    else {
      const [minX, minY, maxX, maxY] = getCommonBounds(selected);
      box = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }
    const page = pages.find((p) => p.id === selected[0].frameId) || null;
    selection = { elements: selected, box, page };
  }
  const hasSelection = !!selection;
  const allSelected = appState
    ? snapshot.elements.filter(
        (e) => appState.selectedElementIds?.[e.id] && !e.isDeleted && !isPageFrame(e),
      )
    : [];
  const selectedIdSet = new Set(allSelected.map((e) => e.id));
  const visibilityOf = (e) => e.customData?.inkdesk?.visibility || 'visible';
  const setVisibility = (visibility) =>
    run(
      (els) =>
        els.map((e) =>
          selectedIdSet.has(e.id)
            ? withChanges(e, { customData: withInkdesk(e, 'visibility', visibility) })
            : e,
        ),
      { arrange: false },
    );
  // Hidden / editor-only / print-only show in the editor through render overrides.
  const visibilityKey =
    snapshot.elements
      .filter(
        (e) =>
          !e.isDeleted &&
          e.customData?.inkdesk?.visibility &&
          e.customData.inkdesk.visibility !== 'visible',
      )
      .map((e) => `${e.id}:${e.customData.inkdesk.visibility}`)
      .join(',') + (view.preview ? '|preview' : '');
  useEffect(() => {
    const editor = apiRef.current;
    if (!editor?.setElementRenderOverrides) return;
    const overrides = {};
    for (const e of editor.getSceneElements()) {
      const v = e.customData?.inkdesk?.visibility;
      if (v === 'hidden' || (v === 'editor' && view.preview)) overrides[e.id] = { opacity: 0 };
      else if (v === 'print' && !view.preview) overrides[e.id] = { opacity: 35 };
    }
    editor.setElementRenderOverrides(Object.keys(overrides).length ? overrides : null);
  }, [visibilityKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Document data (structure, variables, custom templates) ──
  const makeDataElement = () => {
    const first = pagesOf(apiRef.current.getSceneElements())[0];
    return {
      ...rectElement({
        id: DATA_ID,
        x: first?.x ?? 0,
        y: first?.y ?? 0,
        width: 1,
        height: 1,
        strokeColor: 'transparent',
        frameId: null,
      }),
      locked: true,
      opacity: 0,
    };
  };
  const setData = (patch) =>
    run((els) => setDocumentData(els, { ...documentData(els), ...patch }, makeDataElement), {
      arrange: false,
    });

  // ── Structure components (dynamic fields, page elements) ──
  const placeFor = (page, place, size = { width: 40 * PX_PER_MM, height: 8 * PX_PER_MM }) => {
    const m = page.margin;
    const k = PX_PER_MM;
    switch (place) {
      case 'top':
        return { x: page.x + m.left * k, y: page.y + Math.max(3, m.top / 2 - 3) * k };
      case 'bottom':
        return {
          x: page.x + m.left * k,
          y: page.y + page.height - Math.max(6, m.bottom / 2 + 3) * k,
        };
      case 'bottom-right':
        return {
          x: page.x + page.width - (m.right + 20) * k,
          y: page.y + page.height - Math.max(6, m.bottom / 2 + 3) * k,
        };
      case 'centre':
        return {
          x: page.x + (page.width - size.width) / 2,
          y: page.y + (page.height - size.height) / 2,
        };
      case 'page':
        return { x: page.x, y: page.y };
      default:
        return { x: page.x + m.left * k, y: page.y + m.top * k };
    }
  };
  const insertComponent = (componentId, point) => {
    const comp = STRUCTURE_COMPONENTS.find((c) => c.id === componentId);
    const page = pageForPoint(point);
    if (!comp || !page) return;
    if (comp.kind === 'preset') {
      const at =
        point ||
        (comp.place === 'page' || comp.place === 'content' ? null : placeFor(page, comp.place));
      insertPreset(comp.preset, at || undefined);
      return;
    }
    if (comp.kind === 'screenshotSteps') {
      // Screenshot area + the page's numbered steps (from Listing markers).
      const at = point || placeFor(page, 'content');
      const k = PX_PER_MM;
      const width = Math.min(170 * k, page.x + page.width - page.margin.right * k - at.x);
      const [spec] = buildPreset('placeholder', { x: at.x, y: at.y, k });
      const shot = specsToElements(
        [{ ...spec, width, height: width * 0.6, label: 'screenshot' }],
        page.id,
        (l) => dt('label.' + l),
      );
      const steps = textElement({
        id: elementId('el'),
        x: at.x,
        y: at.y + width * 0.6 + 4 * k,
        text: '{{steps}}',
        fontSize: 15,
        frameId: page.id,
      });
      run((els) => [...els, ...shot, steps], { arrange: false });
      apiRef.current.selection.select(shot[0].id);
      setActivePageId(page.id);
      return;
    }
    if (comp.kind === 'slot') {
      const at = point || placeFor(page, 'content');
      const specs = buildPreset('container', { x: at.x, y: at.y, k: PX_PER_MM });
      const [box] = specsToElements(specs, page.id);
      const slot = {
        ...box,
        customData: { ...box.customData, inkdesk: { ...box.customData.inkdesk, slot: 'content' } },
      };
      run((els) => [...els, slot], { arrange: false });
      apiRef.current.selection.select(slot.id);
      return;
    }
    const id = elementId('el');
    let el;
    if (comp.kind === 'watermark') {
      const at = placeFor(page, 'centre', { width: 120 * PX_PER_MM, height: 30 * PX_PER_MM });
      el = {
        ...textElement({
          id,
          x: at.x,
          y: at.y,
          text: comp.text,
          fontSize: 110,
          frameId: page.id,
          strokeColor: '#94a3b8',
        }),
        opacity: 25,
        angle: -Math.PI / 6,
      };
    } else {
      const at = point || placeFor(page, comp.place);
      el = textElement({
        id,
        x: at.x,
        y: at.y,
        text: comp.text,
        fontSize: comp.fontSize || 12,
        frameId: page.id,
      });
    }
    run((els) => [...els, el], { arrange: false });
    apiRef.current.selection.select(id);
    setActivePageId(page.id);
  };

  // ── Capture from InkDesk: the snip becomes a screenshot on the current page,
  // its drawings (Listing markers = steps) stay editable on top. ──
  const manualsHost = useManualsHost();
  const placeCapture = async ({ blob, elements = [], files = {}, frame }) => {
    const page = pages[activeIndex] || pages[0];
    const editor = apiRef.current;
    if (!page || !editor) return;
    const dataURL = await blobToDataUrl(blob);
    const size = frame || (await naturalSize(dataURL));
    const fileId = elementId('cap');
    editor.addFiles([
      { id: fileId, dataURL, mimeType: blob.type || 'image/png', created: Date.now() },
      ...Object.values(files),
    ]);
    const k = PX_PER_MM;
    const at = { x: page.x + page.margin.left * k, y: page.y + (page.margin.top + 30) * k };
    let width = page.width - (page.margin.left + page.margin.right) * k;
    let height = (width * size.height) / size.width;
    const maxH = page.height * 0.55;
    if (height > maxH) {
      width = (width * maxH) / height;
      height = maxH;
    }
    const { placeScene } = await import('./migrate/fromManual.js');
    const image = {
      ...convertToExcalidrawElements(
        [{ type: 'image', id: elementId('img'), x: at.x, y: at.y, width, height, fileId }],
        { regenerateIds: false },
      )[0],
      x: at.x,
      y: at.y,
      width,
      height,
      frameId: page.id,
    };
    const drawn = placeScene(elements, width / size.width, at.x, at.y, page.id);
    const hasSteps = snapshot.elements.some(
      (e) =>
        e.frameId === page.id &&
        e.type === 'text' &&
        e.customData?.inkdesk?.template?.includes('{{steps}}'),
    );
    const steps =
      hasSteps || !drawn.some((e) => e.customData?.inkdesk?.kind === 'listing')
        ? []
        : [
            textElement({
              id: elementId('el'),
              x: at.x,
              y: at.y + height + 4 * k,
              text: '{{steps}}',
              fontSize: 15,
              frameId: page.id,
            }),
          ];
    run((els) => [...els, image, ...drawn, ...steps], { arrange: false });
    editor.selection.select(image.id);
  };
  const captureFromInkDesk = manualsHost.capture
    ? async () => {
        const result = await manualsHost.capture();
        if (result?.blob) placeCapture(result);
      }
    : null;

  // ── Replace a screenshot: the new picture takes the old one's place and the
  // markers / callouts on it keep their spot on the picture (model/replaceImage). ──
  const [replaced, setReplaced] = useState(null); // { imageId, moved } | { imageId, error }
  const replaceInput = useRef(null);
  const replaceScreenshot = async (imageId, blob) => {
    const editor = apiRef.current;
    if (!editor || !blob) return;
    try {
      const dataURL = await blobToDataUrl(blob);
      const natural = await naturalSize(dataURL);
      const fileId = elementId('cap');
      editor.addFiles([
        { id: fileId, dataURL, mimeType: blob.type || 'image/png', created: Date.now() },
      ]);
      let moved = 0;
      run(
        (els) => {
          const r = replaceImage(els, imageId, { fileId, natural });
          moved = r.moved;
          return r.elements;
        },
        { arrange: false },
      );
      editor.selection.select(imageId);
      setReplaced({ imageId, moved });
    } catch (error) {
      setReplaced({ imageId, error: error.message });
    }
  };
  const replaceFromInkDesk = manualsHost.capture
    ? async (imageId) => {
        // Only the picture is used: the markers already on the page stay.
        const result = await manualsHost.capture();
        if (result?.blob) replaceScreenshot(imageId, result.blob);
      }
    : null;

  // ── Master pages ──
  const masterActions = {
    create: (type) => {
      const template = pages[activeIndex] || pages[0];
      const result = run(
        (els) =>
          addPage(els, {
            name: dt('master.name', { n: mastersOf(els).length + 1 }),
            makeFrame,
            position: masterPosition(els),
            settings: {
              ...(template
                ? {
                    paperSize: template.paperSize,
                    orientation: type === 'landscape' ? 'landscape' : template.orientation,
                    margin: template.margin,
                    grid: template.grid,
                  }
                : type === 'landscape'
                  ? { orientation: 'landscape' }
                  : {}),
              master: { type },
            },
          }),
        { arrange: false },
      );
      if (result?.id) {
        setActivePageId(result.id);
        requestAnimationFrame(() => fitPage(result.id));
      }
    },
    goTo: (id) => selectPage(id),
    rename: (id, name) => run((els) => updatePage(els, id, { name }), { arrange: false }),
    remove: (id) => run((els) => deletePage(els, id), { arrange: false }),
    apply: (masterId, rule, opts) =>
      run((els) => assignMaster(els, masterTargets(pagesOf(els), rule, opts), masterId), {
        arrange: false,
      }),
    detach: (pageId) => run((els) => detachPage(els, pageId), { arrange: false }),
    resetOverrides: (pageId) => run((els) => resetOverrides(els, pageId), { arrange: false }),
    overrideSelected: () =>
      run(
        (els) =>
          overrideElements(
            els,
            allSelected.filter(isInherited).map((e) => e.id),
          ),
        { arrange: false },
      ),
  };

  // ── Page templates ──
  const itemsToElements = (items, page) => {
    const out = [];
    const k = PX_PER_MM;
    for (const it of items) {
      const x = page.x + it.x * k,
        y = page.y + it.y * k;
      if (it.kind === 'text' || it.kind === 'rect')
        out.push(templateItemElement(it, { id: elementId('el'), x, y, k, frameId: page.id }));
      else if (it.kind === 'placeholder') {
        const [spec] = buildPreset('placeholder', { x, y, k });
        out.push(
          ...specsToElements(
            [{ ...spec, width: it.w * k, height: it.h * k, label: it.label }],
            page.id,
            (l) => dt('label.' + l),
          ),
        );
      } else if (it.kind === 'preset')
        out.push(
          ...specsToElements(buildPreset(it.id, { x, y, k }), page.id, (l) => dt('label.' + l)),
        );
    }
    return out;
  };
  /**
   * Adds a page made from a template at `index` (structure nodes too: a
   * section goes under the last chapter). Returns { elements, id }.
   */
  const templatePage = (
    els,
    templateId,
    { index, base, name, structure, title, style = record.document.style } = {},
  ) => {
    const t = PAGE_TEMPLATES[templateId];
    const r = addPage(els, {
      index,
      name: name || dt('tpl.' + templateId),
      makeFrame,
      settings: base
        ? {
            paperSize: base.paperSize,
            orientation: base.orientation,
            widthMm: base.widthMm,
            heightMm: base.heightMm,
            margin: base.margin,
            grid: base.grid,
          }
        : {},
      position: lastPagePosition(pagesOf(els)),
    });
    const page = pagesOf(r.elements).find((p) => p.id === r.id);
    let next = [
      ...r.elements,
      ...itemsToElements(templateItems(templateId, page.widthMm, page.heightMm, style), page),
    ];
    const type = structure === undefined ? t.structure : structure;
    if (type) {
      const data = documentData(next);
      const node = {
        id: nodeId(),
        type,
        title: title || t.title || dt('tpl.' + templateId),
        pageId: r.id,
        collapsed: false,
        children: [],
      };
      const chapters = data.structure.filter((n) => n.type === 'chapter' || n.type === 'appendix');
      const structure =
        type === 'section' && chapters.length
          ? data.structure.map((n) =>
              n === chapters[chapters.length - 1] ? { ...n, children: [...n.children, node] } : n,
            )
          : [...data.structure, node];
      next = setDocumentData(next, { ...data, structure }, makeDataElement);
    }
    return { elements: next, id: r.id };
  };
  const createManualStarter = (pages) => {
    run((els) => {
      let next = els;
      for (const { id, structure, chapterTitle } of pages) {
        next = templatePage(next, id, {
          structure,
          title: chapterTitle ? dt('starter.chapter') : undefined,
        }).elements;
      }
      const data = documentData(next);
      return setDocumentData(
        next,
        { ...data, variables: { 'document.version': '1.0', ...data.variables } },
        makeDataElement,
      );
    });
    requestAnimationFrame(() => fitAll());
  };
  const addTemplatePage = (templateId, style) => {
    const base = pages[activeIndex] || pages[pages.length - 1];
    const result = run((els) =>
      templatePage(els, templateId, {
        index: activeIndex >= 0 ? activeIndex + 1 : undefined,
        base,
        ...(style ? { style } : {}),
      }),
    );
    if (result?.id) {
      apiRef.current.selection.clear();
      setActivePageId(result.id);
      requestAnimationFrame(() => fitPage(result.id));
    }
  };
  // ── Generate page with AI (Page tab) ──
  // What Claude sees about the active page: manual, chapter, page list, text.
  const aiPageContext = (mode) => {
    const els = apiRef.current?.getSceneElements() || snapshot.elements;
    const list = pagesOf(els);
    const ctx = activePage
      ? pageContexts(
          documentData(els).structure,
          list.map((p) => p.id),
        ).get(activePage.id)
      : null;
    return {
      documentTitle: title,
      product: record.product || '',
      chapter: ctx?.chapter?.title || '',
      pageName: ctx?.section?.title || activePage?.name || '',
      pageText: mode === 'replace' && activePage ? pageTextOf(els, activePage.id) : '',
      pages: list.map((p) => p.name),
    };
  };
  // One undo step: a new content page after the active one, or the active
  // page's own text replaced (images, drawings, shapes and {{…}} fields stay).
  const applyAiPage = (page, mode) => {
    const style = record.document.style;
    const language = record.language;
    const current = activePage;
    if (!current) return;
    if (mode === 'replace') {
      run(
        (els) => {
          const p = pagesOf(els).find((x) => x.id === current.id);
          if (!p) return els;
          const bottom = imagesBottomMm(els, p, PX_PER_MM);
          const field = (text) => /^\{\{[^}]*\}\}$/.test(text) && text !== '{{steps}}';
          let next = els.map((e) =>
            e.frameId === p.id &&
            e.type === 'text' &&
            !e.isDeleted &&
            !e.containerId &&
            !e.locked &&
            !field(String(e.text).trim())
              ? withChanges(e, { isDeleted: true })
              : e,
          );
          const items = pageContentItems(page, {
            style,
            language,
            top: bottom == null ? 46 : bottom + 5,
            introAbove: bottom == null,
          });
          next = updatePage([...next, ...itemsToElements(items, p)], p.id, { name: page.title });
          const data = documentData(next);
          return setDocumentData(
            next,
            { ...data, structure: renameSectionOf(data.structure, p.id, page.title) },
            makeDataElement,
          );
        },
        { arrange: false },
      );
      return;
    }
    const result = run((els) => {
      const list = pagesOf(els);
      const index = list.findIndex((x) => x.id === current.id);
      const r = addPage(els, {
        index: index >= 0 ? index + 1 : undefined,
        name: page.title,
        makeFrame,
        settings: {
          paperSize: current.paperSize,
          orientation: current.orientation,
          widthMm: current.widthMm,
          heightMm: current.heightMm,
          margin: current.margin,
          grid: current.grid,
        },
        position: lastPagePosition(list),
      });
      const p = pagesOf(r.elements).find((x) => x.id === r.id);
      let next = [
        ...r.elements,
        ...itemsToElements(
          newPageItems(page, { style, language, widthMm: p.widthMm, heightMm: p.heightMm }),
          p,
        ),
      ];
      const data = documentData(next);
      const ctx = pageContexts(
        data.structure,
        list.map((x) => x.id),
      ).get(current.id);
      const node = {
        id: nodeId(),
        type: 'section',
        title: page.title,
        pageId: r.id,
        collapsed: false,
        children: [],
      };
      next = setDocumentData(
        next,
        { ...data, structure: addSectionAfter(data.structure, ctx, node) },
        makeDataElement,
      );
      return { elements: next, id: r.id };
    });
    if (result?.id) {
      apiRef.current.selection.clear();
      setActivePageId(result.id);
      requestAnimationFrame(() => fitPage(result.id));
    }
  };
  const saveTemplate = (name) => {
    const page = pages[activeIndex];
    if (!page) return;
    const els = apiRef.current.getSceneElements();
    const list = pageChildren(els, page.id).filter((e) => !isInherited(e));
    const { copies } = cloneElements(list, -page.x, -page.y, { frameId: null });
    const settings = {
      paperSize: page.paperSize,
      orientation: page.orientation,
      widthMm: page.widthMm,
      heightMm: page.heightMm,
      margin: page.margin,
      grid: page.grid,
      background: page.background,
    };
    setData({
      templates: [
        ...docData.templates,
        { id: elementId('tpl'), name, page: settings, elements: copies },
      ],
    });
  };
  const addCustomTemplate = (templateId) => {
    const t = docData.templates.find((x) => x.id === templateId);
    if (!t) return;
    const result = run((els) => {
      const r = addPage(els, {
        index: activeIndex >= 0 ? activeIndex + 1 : undefined,
        name: t.name,
        makeFrame,
        settings: t.page,
        position: lastPagePosition(pagesOf(els)),
      });
      const page = pagesOf(r.elements).find((p) => p.id === r.id);
      const { copies } = cloneElements(t.elements, page.x, page.y, { frameId: page.id });
      return { elements: [...r.elements, ...copies], id: r.id };
    });
    if (result?.id) setActivePageId(result.id);
  };

  // ── Layout components ──
  const pageForPoint = (point) =>
    (point &&
      pages.find(
        (p) =>
          point.x >= p.x && point.x <= p.x + p.width && point.y >= p.y && point.y <= p.y + p.height,
      )) ||
    activePage;
  const pageAreas = (page) => {
    const box = contentBox(page);
    return {
      content: {
        x: page.x + box.x * PX_PER_MM,
        y: page.y + box.y * PX_PER_MM,
        width: box.width * PX_PER_MM,
        height: box.height * PX_PER_MM,
      },
      full: { x: page.x, y: page.y, width: page.width, height: page.height },
    };
  };
  const insertPreset = (presetId, point) => {
    const page = pageForPoint(point);
    if (!page) return;
    const areas = pageAreas(page);
    const at = point || { x: areas.content.x, y: areas.content.y };
    const specs = buildPreset(presetId, { x: at.x, y: at.y, k: PX_PER_MM, area: areas });
    const created = specsToElements(specs, page.id, (label) => dt('label.' + label));
    run((els) => [...els, ...created], { arrange: false });
    apiRef.current.selection.select(specs[0].id);
    setActivePageId(page.id);
  };
  const saveComponent = (name) => {
    const els = apiRef.current.getSceneElements();
    const chosen = new Set(selected.map((e) => e.id));
    for (const e of selected)
      if (isContainer(e)) for (const d of descendants(els, e.id)) chosen.add(d);
    for (const e of els) if (e.containerId && chosen.has(e.containerId)) chosen.add(e.id);
    const list = els.filter((e) => chosen.has(e.id));
    const [minX, minY] = getCommonBounds(list);
    const { copies } = cloneElements(list, -minX, -minY, { frameId: null });
    // The saved root items are free (no container outside the component).
    const inside = new Set(copies.map((c) => c.id));
    const elements = copies.map((c) =>
      parentOf(c) && !inside.has(parentOf(c))
        ? { ...c, customData: withInkdesk(c, 'item', { ...itemOf(c), parentId: null }) }
        : c,
    );
    setComponents((current) => [...current, { id: elementId('cmp'), name, elements }]);
  };
  const insertCustom = (componentId, point) => {
    const component = componentsRef.current.find((c) => c.id === componentId);
    const page = pageForPoint(point);
    if (!component || !page) return;
    const areas = pageAreas(page);
    const at = point || { x: areas.content.x, y: areas.content.y };
    const { copies } = cloneElements(component.elements, at.x, at.y, { frameId: page.id });
    run((els) => [...els, ...copies], { arrange: false });
    const roots = copies.filter(
      (c) => !c.containerId && !(parentOf(c) && copies.some((x) => x.id === parentOf(c))),
    );
    apiRef.current.selection.select(roots.map((c) => c.id));
    setActivePageId(page.id);
  };

  // Layout inspector: the selection (bound text excluded) and its container.
  const layoutSelection = selected;
  const layoutParent =
    selected.length === 1 && parentOf(selected[0])
      ? snapshot.elements.find((e) => e.id === parentOf(selected[0]) && !e.isDeleted) || null
      : null;
  const replace = (id, fn) =>
    run((els) => els.map((e) => (e.id === id ? fn(e) : e)), { arrange: false });
  const layoutActions = {
    setLayout: (layout) =>
      replace(selected[0].id, (e) =>
        withChanges(e, { customData: withInkdesk(e, 'layout', normalizeLayout(layout)) }),
      ),
    setItem: (item) =>
      replace(selected[0].id, (e) => withChanges(e, { customData: withInkdesk(e, 'item', item) })),
    detach: () =>
      replace(selected[0].id, (e) =>
        withChanges(e, { customData: withInkdesk(e, 'item', { ...itemOf(e), parentId: null }) }),
      ),
    makeContainer: () => {
      const box = selected[0];
      run(
        (els) =>
          els.map((e) => {
            if (e.id === box.id)
              return withChanges(e, {
                customData: withInkdesk(e, 'layout', normalizeLayout({ mode: 'absolute' })),
              });
            const inside =
              !e.isDeleted &&
              !isPageFrame(e) &&
              !e.containerId &&
              e.frameId === box.frameId &&
              !parentOf(e) &&
              e.x >= box.x &&
              e.y >= box.y &&
              e.x + e.width <= box.x + box.width &&
              e.y + e.height <= box.y + box.height;
            return inside
              ? withChanges(e, {
                  customData: withInkdesk(e, 'item', { ...itemOf(e), parentId: box.id }),
                })
              : e;
          }),
        { arrange: false },
      );
    },
    unmake: () => {
      const id = selected[0].id;
      run(
        (els) =>
          els.map((e) => {
            if (e.id === id) {
              const { layout: _layout, ...rest } = e.customData?.inkdesk || {};
              return withChanges(e, { customData: { ...e.customData, inkdesk: rest } });
            }
            return parentOf(e) === id
              ? withChanges(e, {
                  customData: withInkdesk(e, 'item', {
                    ...itemOf(e),
                    parentId: parentOf(selected[0]),
                  }),
                })
              : e;
          }),
        { arrange: false },
      );
    },
    wrapSelection: () => {
      const [minX, minY, maxX, maxY] = getCommonBounds(selected);
      const pad = 2 * PX_PER_MM;
      const page = pages.find((p) => p.id === selected[0].frameId) || activePage;
      const common = selected.every((e) => parentOf(e) === parentOf(selected[0]))
        ? parentOf(selected[0])
        : null;
      const [spec] = buildPreset('container', { x: minX - pad, y: minY - pad, k: PX_PER_MM });
      const [box] = specsToElements(
        [
          {
            ...spec,
            width: maxX - minX + 2 * pad,
            height: maxY - minY + 2 * pad,
            item: { ...spec.item, parentId: common },
          },
        ],
        page?.id ?? null,
      );
      const chosen = new Set(selected.map((e) => e.id));
      run(
        (els) => {
          const first = els.findIndex((e) => chosen.has(e.id));
          const moved = els.map((e) =>
            chosen.has(e.id)
              ? withChanges(e, {
                  customData: withInkdesk(e, 'item', { ...itemOf(e), parentId: box.id }),
                })
              : e,
          );
          // The container goes behind what it wraps.
          return [...moved.slice(0, first), { ...box, index: null }, ...moved.slice(first)];
        },
        { arrange: false },
      );
      apiRef.current.selection.select(box.id);
    },
  };
  useEffect(() => {
    if (hasSelection) setTab('transform');
  }, [hasSelection]);
  const ids = selected.map((e) => e.id);
  // Moving a container moves what is inside it.
  const withContents = (els) => {
    const out = new Set(ids);
    for (const e of selected)
      if (isContainer(e)) for (const d of descendants(els, e.id)) out.add(d);
    return [...out];
  };
  const transformActions = {
    move: (dx, dy) => run((els) => moveBy(els, withContents(els), dx, dy), { arrange: false }),
    resize: (id, box) => run((els) => resizeTo(els, id, box), { arrange: false }),
    rotate: (angle) => run((els) => rotateTo(els, ids, angle), { arrange: false }),
    reorder: (where) => run((els) => reorder(els, ids, where), { arrange: false }),
    lock: (locked) => run((els) => setLocked(els, ids, locked), { arrange: false }),
  };
  const statusSelection = selection
    ? (() => {
        const origin = selection.page
          ? {
              x: selection.page.x + selection.page.rulerOrigin.x * PX_PER_MM,
              y: selection.page.y + selection.page.rulerOrigin.y * PX_PER_MM,
            }
          : { x: 0, y: 0 };
        return {
          x: (selection.box.x - origin.x) / PX_PER_MM,
          y: (selection.box.y - origin.y) / PX_PER_MM,
          width: selection.box.width / PX_PER_MM,
          height: selection.box.height / PX_PER_MM,
        };
      })()
    : null;

  const toggle = (key, icon, label) => (
    <button
      type="button"
      className={`doc-toolbtn${view[key] ? ' is-on' : ''}`}
      aria-pressed={view[key]}
      title={label}
      aria-label={label}
      onClick={() => changeView({ [key]: !view[key] })}
    >
      <Icon type={icon} size={16} strokeWidth={2} />
    </button>
  );
  const saveLabel = {
    saved: dt('doc.saved'),
    saving: dt('doc.saving'),
    pending: dt('doc.saving'),
    error: dt('doc.saveFailed'),
  }[saveState];
  const saveIcon =
    saveState === 'error' ? 'alert' : saveState === 'saved' ? 'cloud-check' : 'cloud-upload';
  const tabs = [
    ['page', dt('tab.page')],
    ['transform', dt('tab.transform')],
    ['grid', dt('tab.grid')],
    ['layout', dt('tab.layout')],
    ['document', dt('tab.document')],
  ];

  return (
    <div className="doc-root">
      <header className="doc-topbar">
        <a className="doc-brand" href={hrefFor({ name: 'list' })} title={dt('doc.back')}>
          <img src={logoUrl} alt="" width="24" height="24" />
          <span>{dt('doc.back')}</span>
        </a>
        <span className="doc-crumbsep" aria-hidden="true">
          /
        </span>
        <input
          className="doc-title"
          value={title}
          placeholder={dt('doc.untitled')}
          aria-label={dt('doc.title')}
          onChange={(e) => setTitle(e.target.value)}
        />
        {/* Save state as an icon; the text lives in the tooltip / aria-label. */}
        <button
          type="button"
          className={`doc-savestate is-${saveState}`}
          data-testid="doc-savestate"
          disabled={saveState !== 'error'}
          title={saveLabel}
          aria-label={saveLabel}
          aria-live="polite"
          onClick={save}
        >
          <Icon type={saveIcon} size={16} strokeWidth={2} />
        </button>
        <div className="doc-toolbar" role="toolbar" aria-label={dt('toolbar.label')}>
          <button
            type="button"
            className="doc-btn doc-btn--primary"
            onClick={() => pageActions.add(activeIndex + 1 || pages.length)}
          >
            <Icon type="plus" size={15} strokeWidth={2.2} />
            {dt('toolbar.addPage')}
          </button>
          <label className="doc-toolselect">
            <span className="doc-sr">{dt('toolbar.paper')}</span>
            <select
              value={activePage?.paperSize || 'A4'}
              disabled={!activePage}
              title={dt('toolbar.paper')}
              onChange={(e) =>
                e.target.value !== 'custom' && updateActive({ paperSize: e.target.value })
              }
            >
              {PAPER_NAMES.map((n) => (
                <option key={n} value={n} disabled={n === 'custom'}>
                  {n === 'custom' ? dt('paper.custom') : n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="doc-toolbtn"
            disabled={!activePage}
            title={`${dt('toolbar.orientation')}: ${activePage ? dt('orientation.' + activePage.orientation) : ''}`}
            aria-label={dt('toolbar.orientation')}
            onClick={() =>
              updateActive({
                orientation: activePage.orientation === 'portrait' ? 'landscape' : 'portrait',
              })
            }
          >
            <Icon type="rotate-page" size={16} strokeWidth={2} />
          </button>
          <span className="doc-toolsep" />
          {toggle('grid', 'grid', dt('toolbar.grid'))}
          {toggle('snap', 'magnet', dt('toolbar.snap'))}
          {toggle('rulers', 'ruler', dt('toolbar.rulers'))}
          {toggle('guides', 'guides', dt('toolbar.guides'))}
          {toggle('margins', 'margins', dt('toolbar.margins'))}
          {toggle('preview', 'eye', dt('toolbar.preview'))}
          {toggle('focus', 'maximize', dt('toolbar.focus'))}
          <span className="doc-toolsep" />
          {captureFromInkDesk && (
            <button
              type="button"
              className="doc-toolbtn"
              title={dt('toolbar.capture')}
              aria-label={dt('toolbar.capture')}
              disabled={!pages.length}
              onClick={captureFromInkDesk}
            >
              <Icon type="camera" size={16} strokeWidth={2} />
            </button>
          )}
          <button
            type="button"
            className="doc-btn"
            disabled={!pages.length}
            onClick={() => setExporting(true)}
          >
            <Icon type="download" size={15} strokeWidth={2} />
            {dt('toolbar.export')}
          </button>
          <span className="doc-toolsep" />
          <button
            type="button"
            className="doc-toolbtn"
            title={dt('toolbar.fitPage')}
            aria-label={dt('toolbar.fitPage')}
            disabled={!activePage}
            onClick={() => fitPage()}
          >
            <Icon type="fit" size={16} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="doc-toolbtn"
            title={dt('toolbar.fitWidth')}
            aria-label={dt('toolbar.fitWidth')}
            disabled={!activePage}
            onClick={fitWidth}
          >
            <Icon type="maximize" size={16} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="doc-toolbtn"
            title={dt('toolbar.fitAll')}
            aria-label={dt('toolbar.fitAll')}
            disabled={!pages.length}
            onClick={fitAll}
          >
            <Icon type="layout" size={16} strokeWidth={2} />
          </button>
        </div>
        <div className="doc-spacer" />
        <BackToDrawing />
      </header>
      <div className="doc-body">
        <aside className="doc-left">
          <div className="doc-tabs doc-tabs--side" role="tablist">
            {[
              ['pages', dt('side.pages')],
              ['structure', dt('side.structure')],
              ['layout', dt('side.layout')],
              ['masters', dt('side.masters')],
              ['templates', dt('side.templates')],
              ['layers', dt('side.layers')],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={side === key}
                className="doc-tab"
                onClick={() => setSide(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {side === 'pages' && (
            <PagesPanel
              pages={pages}
              activeId={activePageId}
              unit={view.unit}
              onSelect={selectPage}
              actions={pageActions}
              elements={snapshot.elements}
              getFiles={() => apiRef.current?.getFiles()}
              picked={picked}
              onPick={setPicked}
            />
          )}
          {side === 'structure' && (
            <StructurePanel
              structure={docData.structure}
              pages={pages}
              activePageId={pages[activeIndex]?.id || pages[0]?.id || null}
              onChange={(structure) => setData({ structure })}
              onGoToPage={selectPage}
              onInsert={(id) => insertComponent(id)}
            />
          )}
          {side === 'masters' && (
            <MastersPanel
              masters={masters}
              pages={pages}
              activePage={pages[activeIndex] || null}
              inheritedSelected={allSelected.filter(isInherited).length}
              actions={masterActions}
            />
          )}
          {side === 'templates' && (
            <TemplatesPanel
              custom={docData.templates}
              canSave={activeIndex >= 0}
              style={record.document.style}
              onAdd={addTemplatePage}
              onAddCustom={addCustomTemplate}
              onSaveCurrent={saveTemplate}
              onDeleteCustom={(id) =>
                setData({ templates: docData.templates.filter((t) => t.id !== id) })
              }
            />
          )}
          {side === 'layers' && (
            <LayersPanel
              elements={snapshot.elements}
              page={activePage}
              selectedIds={selectedIdSet}
              actions={{
                select: (id, add) =>
                  add
                    ? apiRef.current.selection.add(id, { includeLocked: true })
                    : apiRef.current.selection.select(id, { includeLocked: true }),
                lock: (id, locked) =>
                  run((els) => setLocked(els, [id], locked), { arrange: false }),
              }}
            />
          )}
          {side === 'layout' && (
            <LibraryPanel
              onInsert={(id) => insertPreset(id)}
              custom={components}
              canSave={selected.length > 0}
              onSaveSelection={saveComponent}
              onInsertCustom={(id) => insertCustom(id)}
              onDeleteCustom={(id) => setComponents((list) => list.filter((c) => c.id !== id))}
            />
          )}
        </aside>
        <main className="doc-main">
          <DocumentCanvas
            initial={record.scene}
            view={view}
            onViewChange={changeView}
            activePageId={activePageId}
            onActivePage={setActivePageId}
            onReady={(editor) => {
              apiRef.current = editor;
              if (!dataElementOf(editor.getSceneElements()))
                editor.updateScene({
                  elements: setDocumentData(
                    editor.getSceneElementsIncludingDeleted(),
                    record.document.structure ? { structure: record.document.structure } : {},
                    makeDataElement,
                  ),
                  captureUpdate: CaptureUpdateAction.NEVER,
                });
              const first = pagesOf(editor.getSceneElements())[0];
              if (!first) {
                // A new document starts with the page set chosen when it was
                // created (MANUAL_STARTERS), or one blank page.
                const starter = MANUAL_STARTERS[record.document.starter];
                if (starter) createManualStarter(starter);
                else pageActions.add(0);
              } else
                editor.setViewport({ target: frameOf(first.id), fit: 'contain', offsets: FIT });
            }}
            onScene={handleScene}
            live={live}
            pageName={(n) => dt('doc.pageName', { n })}
            onDropPreset={(data, point) =>
              data.component
                ? insertComponent(data.component, point)
                : data.custom
                  ? insertCustom(data.custom, point)
                  : insertPreset(data.preset, point)
            }
            docInfo={docInfo}
            dockTitle={title || dt('doc.untitled')}
          />
          <StatusBar
            live={live}
            pageIndex={activeIndex}
            total={pages.length}
            selection={statusSelection}
            unit={view.unit}
            zoom={appState?.zoom?.value || 1}
            onUnit={(unit) => changeView({ unit })}
            onPage={(i) => pages[i] && selectPage(pages[i].id)}
          />
        </main>
        <aside className="doc-right">
          <div className="doc-tabs" role="tablist">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className="doc-tab"
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="doc-inspector" role="tabpanel">
            {tab === 'page' && activePage && !activePage.master && (
              <Section title={dt('page.master')}>
                <SelectField
                  label={dt('page.master')}
                  value={activePage.masterId || ''}
                  onChange={(masterId) =>
                    run((els) => assignMaster(els, [activePage.id], masterId || null), {
                      arrange: false,
                    })
                  }
                  options={[['', dt('page.masterNone')], ...masters.map((m) => [m.id, m.name])]}
                />
                {activePage.masterId && (
                  <Toggle
                    label={dt('page.inherit')}
                    checked={activePage.inheritSettings}
                    onChange={(inheritSettings) => updateActive({ inheritSettings })}
                  />
                )}
              </Section>
            )}
            {tab === 'page' && (
              <PageSettings page={activePage} unit={view.unit} onChange={updateActive} />
            )}
            {tab === 'page' && activePage && !activePage.master && (
              <AiPageSection
                language={record.language}
                context={aiPageContext}
                onApply={applyAiPage}
              />
            )}
            {tab === 'transform' && (
              <TransformPanel selection={selection} unit={view.unit} actions={transformActions} />
            )}
            {tab === 'grid' && (
              <GridGuidesPanel
                page={activePage}
                unit={view.unit}
                onChange={(patch) =>
                  run((els) => updatePage(els, activePageId, patch), { arrange: false })
                }
                onApplyGridAll={applyGridAll}
              />
            )}
            {tab === 'layout' && (
              <LayoutPanel
                selected={layoutSelection}
                parent={layoutParent}
                unit={view.unit}
                actions={layoutActions}
              />
            )}
            {tab === 'page' && activePage && (
              <VariablesSection
                title={dt('page.variables')}
                hint={dt('page.variablesHint')}
                variables={activePage.variables || {}}
                onChange={(variables) => updateActive({ variables })}
              />
            )}
            {tab === 'transform' &&
              allSelected.length === 1 &&
              allSelected[0].type === 'image' &&
              (() => {
                const image = allSelected[0];
                const result = replaced?.imageId === image.id ? replaced : null;
                return (
                  <Section title={dt('replace.title')}>
                    <p className="doc-muted doc-small">{dt('replace.hint')}</p>
                    <div className="doc-btnrow">
                      {replaceFromInkDesk && (
                        <button
                          type="button"
                          className="doc-btn doc-btn--primary"
                          onClick={() => replaceFromInkDesk(image.id)}
                        >
                          {dt('replace.capture')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="doc-btn"
                        onClick={() => replaceInput.current?.click()}
                      >
                        {dt('replace.file')}
                      </button>
                      <input
                        ref={replaceInput}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) replaceScreenshot(image.id, file);
                        }}
                      />
                    </div>
                    {result && (
                      <p
                        role={result.error ? 'alert' : 'status'}
                        className={result.error ? 'doc-error doc-small' : 'doc-muted doc-small'}
                      >
                        {result.error
                          ? dt('replace.failed', { message: result.error })
                          : dt('replace.done', { n: result.moved })}
                      </p>
                    )}
                  </Section>
                );
              })()}
            {tab === 'transform' && allSelected.length > 0 && (
              <Section title={dt('vis.label')}>
                <SelectField
                  label={dt('vis.label')}
                  value={visibilityOf(allSelected[0])}
                  onChange={setVisibility}
                  options={['visible', 'hidden', 'editor', 'print'].map((v) => [v, dt('vis.' + v)])}
                />
                {allSelected.some(isInherited) && (
                  <button
                    type="button"
                    className="doc-btn"
                    onClick={masterActions.overrideSelected}
                  >
                    {dt('master.override', { n: allSelected.filter(isInherited).length })}
                  </button>
                )}
              </Section>
            )}
            {tab === 'document' && (
              <VariablesSection
                title={dt('vars.title')}
                variables={docData.variables}
                used={usedVars}
                onChange={(variables) => setData({ variables })}
              />
            )}
            {tab === 'document' && (
              <RevisionsSection
                revisions={docData.revisions}
                version={docData.variables['document.version']}
                onRelease={(revision) =>
                  run(
                    (els) =>
                      setDocumentData(
                        els,
                        releaseVersion(documentData(els), revision),
                        makeDataElement,
                      ),
                    { arrange: false },
                  )
                }
                onRemove={(version) =>
                  setData({ revisions: docData.revisions.filter((r) => r.version !== version) })
                }
              />
            )}
            {tab === 'document' && <DocumentSettings view={view} onChange={changeView} />}
          </div>
        </aside>
      </div>
      {exporting && (
        <ExportDialog
          record={record}
          pages={pages}
          structure={docData.structure}
          activeId={pages[activeIndex]?.id || pages[0]?.id}
          pickedIds={pages.filter((p) => picked.has(p.id)).map((p) => p.id)}
          title={title}
          beforeExport={save}
          onClose={() => setExporting(false)}
        />
      )}
    </div>
  );
}

/** Where a new page goes in free arrangement: right of the last page. */
function lastPagePosition(pages) {
  if (!pages.length) return { x: 0, y: 0 };
  const right = pages.reduce((a, p) => (p.x + p.width > a.x + a.width ? p : a));
  return { x: right.x + right.width + 20 * PX_PER_MM, y: right.y };
}

async function blobToDataUrl(blobPromise) {
  const blob = await blobPromise;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
