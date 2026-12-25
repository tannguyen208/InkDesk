import { ListingNotes } from '../features/listing/ListingNotes.jsx';
import Icon from '../features/toolbar/ToolbarIcon.jsx';
import RadialToolMenu from '../features/toolbar/RadialToolMenu.jsx';
import {
  tools,
  extraTools,
  initialPosition,
  DOCK_TOP,
  toolForKeyEvent,
  accentStyle,
} from '../features/toolbar/toolbarConfig.js';
import CoordinateOverlay from '../features/coordinates/CoordinateOverlay.jsx';
import {
  GRID_SIZES,
  readGrid,
  storeGrid,
  installGridAnchor,
} from '../features/drawing/gridSnap.js';
import { installDockContextMenu } from '../features/toolbar/dockContextMenu.jsx';
import {
  DOCK_VIEWS,
  DOCK_ITEMS,
  readDockView,
  storeDockView,
  isDockItemVisible,
  toggleDockItem,
} from '../features/toolbar/dockView.js';
import { createSceneRecovery } from '../features/recovery/sceneRecovery.js';
import './bootstrap.js';
import { exportToBlob, exportToSvg } from '../features/drawing/export.js';
import React, {
  Suspense,
  lazy,
  useCallback,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';

// Manual CMS: loaded on first use and shown as a full-window layer above the
// drawing canvas (Manuals mode of the overlay window).
const ManualsLayer = lazy(() => import('../features/manuals/embed.jsx'));
// Excalidraw reads initialData only on mount, so each new capture object
// (including a Shift+F11 restore) must remount <StaticCapture>.
const captureKeys = new WeakMap();
let nextCaptureKey = 0;
const captureKey = (image) => {
  if (!captureKeys.has(image)) captureKeys.set(image, ++nextCaptureKey);
  return captureKeys.get(image);
};
import {
  Excalidraw,
  serializeAsJSON,
  loadFromBlob,
  CaptureUpdateAction,
  getCommonBounds,
  sceneCoordsToViewportCoords,
} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import './styles/index.css';
import SharpZoomImage from '../features/capture/SharpZoomImage.jsx';
import StaticCapture from '../features/capture/StaticCapture.jsx';
import LiveZoomShortcuts from '../features/live-zoom/LiveZoomShortcuts.jsx';
import { activateListing, fitListingToZoom, useListing } from '../features/listing/listing.js';
import ListingPreview from '../features/listing/ListingPreview.jsx';
import SmartListingPanel from '../features/listing/smart/SmartListingPanel.jsx';
import ShortcutSettings from '../features/shortcuts/ShortcutSettings.jsx';
import UpdateSettings from '../features/updates/UpdateSettings.jsx';
import SettingsSheet from '../features/settings/SettingsSheet.jsx';
import ScreenshotPanel, {
  MIN_SHOT as MIN_SNIP,
  readShotSettings,
  writeShotSettings,
} from '../features/capture/ScreenshotPanel.jsx';
import { LANGUAGES, setLanguage, t, useLanguage } from '../shared/i18n/index.js';
import { eventMatches, formatAccelerator } from '../features/shortcuts/keys.js';
import ListingInspector from '../features/tool-settings/ToolSettingsInspector.jsx';
import { snapshotDesktopInk, mergeDesktopInk } from '../features/capture/captureWithInk.js';
import {
  boundsOf,
  canvasToBase64,
  cropFrozen,
  dimPath,
  imageToCanvas,
} from '../features/capture/snip.js';
import { placeControlPanel } from '../shared/layout/panelLayout.js';
import {
  ZOOM_MODES,
  getZoomAdapter,
  readStoredZoomMode,
  storeZoomMode,
} from '../features/zoom-modes/zoomModes.js';
import {
  DesktopSnapshotLayer,
  IDENTITY_VIEW,
  clampView,
  panView,
  renderSnapshotRegion,
  zoomViewAround,
} from '../features/zoom-modes/desktopSnapshot.jsx';
import { defaults, readDrawingStyles } from '../features/drawing/drawingStyle.js';
import '../features/tool-settings/UnifiedToolSettings.jsx';
import { useStrokeZoom } from '../features/drawing/strokeZoom.js';
import Spotlight from '../features/spotlight/Spotlight.jsx';
import { useFadingInk } from '../features/fading-ink/useFadingInk.js';
import { useScreenRecording } from '../features/recording/useScreenRecording.js';
import { formatElapsed } from '../features/recording/recording.js';
import {
  FADE_HOLD_OPTIONS,
  fadingInkKey,
  readFadingInk,
  storeFadingInk,
} from '../features/fading-ink/fadingInk.js';
import {
  SPOTLIGHT_DIMS,
  SPOTLIGHT_SIZES,
  nextSpotlightSize,
  readSpotlight,
  spotlightKey,
  storeSpotlight,
} from '../features/spotlight/spotlight.js';
const desktop = window.inkdesk;
// The laser pointer is a drawing tool, but the dock shows it with the
// presentation tools (spotlight, fading ink).
const PRESENT_TOOL = 'laser';
const laserKey = tools.find(([type]) => type === PRESENT_TOOL)[1];
export default function App() {
  const language = useLanguage();
  const [api, setApi] = useState(null),
    [initialData, setInitialData] = useState(null),
    [ready, setReady] = useState(false);
  const [passThrough, setPassThrough] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [panel, setPanel] = useState(null);
  const [position, setPosition] = useState(initialPosition),
    [active, setActive] = useState('arrow');
  // Dock view (Settings → Thanh công cụ): full, mini corner icon, or custom set.
  const [dockView, setDockView] = useState(readDockView),
    [miniOpen, setMiniOpen] = useState(false);
  const mini = dockView.view === 'mini',
    miniFolded = mini && !miniOpen,
    showItem = (id) => isDockItemVisible(dockView, id);
  const changeDockView = (next) => {
    setDockView(next);
    storeDockView(next);
    // Switching to mini from Settings keeps the dock open until drawing starts.
    setMiniOpen(next.view === 'mini');
  };
  const foldMini = () => {
    setMiniOpen(false);
    setPanel(null);
  };
  // Settings, toolbar views and Quit live in the canvas right-click menu
  // (features/toolbar/dockContextMenu.jsx). A one-time tip points there.
  const [menuHint, setMenuHint] = useState(() => {
    try {
      return localStorage.getItem('inkdesk.dock-menu-hint') !== 'seen';
    } catch {
      return false;
    }
  });
  const dismissMenuHint = () => {
    setMenuHint(false);
    try {
      localStorage.setItem('inkdesk.dock-menu-hint', 'seen');
    } catch {}
  };
  useEffect(() => {
    if (!menuHint) return;
    const timer = setTimeout(dismissMenuHint, 10000);
    return () => clearTimeout(timer);
  }, [menuHint]);
  // ── Manuals mode ──
  const [manualsOpen, setManualsOpen] = useState(false);
  // While a "Capture from InkDesk" snip runs, Manuals stays mounted (the
  // manual page waits for the result) but is hidden and the window is back
  // in drawing mode.
  const [manualsAway, setManualsAway] = useState(false);
  const manualsVisible = manualsOpen && !manualsAway;
  const manualsOpenRef = useRef(false);
  manualsOpenRef.current = manualsVisible;
  // A pending "Capture from InkDesk" request from the manual editor.
  const manualCapture = useRef(null);
  const openManuals = () => {
    if (!location.hash.startsWith('#/manuals')) location.hash = '#/manuals';
    setPanel(null);
    setManualsAway(false);
    setManualsOpen(true);
    desktop?.manuals?.setMode?.(true)?.catch?.(console.error);
  };
  const closeManuals = () => {
    setManualsOpen(false);
    desktop?.manuals?.setMode?.(false)?.catch?.(console.error);
  };
  // Leaves Manuals for a snip; the result (or null when canceled) goes back to
  // the manual page and Manuals comes back. The desktop drawings inside the
  // snip come along as editable drawing elements (see manualInkIn).
  const captureForManual = () =>
    new Promise((resolve) => {
      manualCapture.current?.resolve(null);
      manualCapture.current = { resolve };
      // Hide (not unmount) Manuals: the page that asked keeps waiting.
      setManualsAway(true);
      desktop?.manuals?.setMode?.(false)?.catch?.(console.error);
      // Let the desktop repaint without the Manuals layer before freezing it.
      setTimeout(() => beginScreenshotRef.current?.(true), 250);
    });
  // result: { blob, elements?, files?, frame? } or null (canceled/failed).
  const finishManualCapture = (result) => {
    const pending = manualCapture.current;
    if (!pending) return false;
    manualCapture.current = null;
    pending.resolve(result);
    setManualsAway(false);
    setManualsOpen(true);
    desktop?.manuals?.setMode?.(true)?.catch?.(console.error);
    return true;
  };
  const beginScreenshotRef = useRef(null);
  // Desktop drawings inside `rect` (overlay DIP = scene units: the canvas is
  // fixed at (0,0), zoom 1), moved to the rect's origin. Whole groups, bound
  // text and Listing labels come along with what the rect touches.
  const manualInkIn = (rect) => {
    const drawing = editorRef.current;
    if (!drawing) return { elements: [], files: {} };
    const all = drawing.getSceneElements();
    const hit = new Set();
    for (const element of all) {
      const [x1, y1, x2, y2] = getCommonBounds([element]);
      if (x2 >= rect.x && x1 <= rect.x + rect.width && y2 >= rect.y && y1 <= rect.y + rect.height)
        hit.add(element.id);
    }
    const groups = new Set(
      all.filter((element) => hit.has(element.id)).flatMap((element) => element.groupIds || []),
    );
    const kept = all.filter(
      (element) =>
        hit.has(element.id) ||
        (element.groupIds || []).some((group) => groups.has(group)) ||
        (element.containerId && hit.has(element.containerId)) ||
        hit.has(element.customData?.inkdesk?.markerId),
    );
    const allFiles = drawing.getFiles();
    const files = {};
    for (const element of kept)
      if (element.fileId && allFiles[element.fileId])
        files[element.fileId] = allFiles[element.fileId];
    return {
      elements: kept.map((element) => ({
        ...element,
        x: element.x - rect.x,
        y: element.y - rect.y,
      })),
      files,
    };
  };
  // While Manuals is open the drawing editor must not see keys or clipboard
  // events (Delete, V/R/A/T, Ctrl+V would act on the hidden drawing). React and
  // the Manual CMS (listening on <html>) have handled them by then.
  useEffect(() => {
    if (!manualsVisible) return;
    const root = document.documentElement;
    const block = (e) => e.stopPropagation();
    const types = ['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut'];
    for (const type of types) root.addEventListener(type, block);
    return () => {
      for (const type of types) root.removeEventListener(type, block);
    };
  }, [manualsVisible]);
  const contextMenuState = useRef(null);
  contextMenuState.current = {
    t,
    view: dockView.view,
    chooseView: (view) => {
      changeDockView({ ...dockView, view });
      // Picked on the canvas: Mini folds straight into its corner icon.
      if (view === 'mini') foldMini();
    },
    openManuals: () => openManuals(),
    openSettings: () => {
      if (mini) setMiniOpen(true);
      setPanel('help');
    },
    checkForUpdates: desktop?.checkForUpdates ? () => desktop.checkForUpdates() : null,
    quit: () => desktop?.close(),
    onOpen: dismissMenuHint,
  };
  useEffect(() => installDockContextMenu(() => contextMenuState.current), []);
  useEffect(() => {
    if (!mini || !miniOpen) return;
    // Mini view gives the screen back as soon as the user draws on the canvas.
    const fold = (event) => {
      if (event.target?.tagName === 'CANVAS' && event.target.closest?.('.canvas-host')) foldMini();
    };
    window.addEventListener('pointerdown', fold, true);
    return () => window.removeEventListener('pointerdown', fold, true);
  }, [mini, miniOpen]);
  const [propertiesVisible, setPropertiesVisible] = useState(() => {
    try {
      return localStorage.getItem('inkdesk.properties-visible') !== 'false';
    } catch {
      return true;
    }
  });
  const toggleProperties = () => {
    setPanel((value) => (value === 'listing-notes' ? null : value));
    editorRef.current?.updateScene({
      appState: { openPopup: null },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setPropertiesVisible((value) => !value);
  };
  useEffect(() => {
    try {
      localStorage.setItem('inkdesk.properties-visible', String(propertiesVisible));
    } catch {}
  }, [propertiesVisible]);
  const styleDefaults = useRef(readDrawingStyles());
  const [status, setStatus] = useState(() => t('status.ready')),
    [name, setName] = useState('Desktop');
  const [shot, setShot] = useState(readShotSettings),
    [shotPointer, setShotPointer] = useState(null);
  const [selecting, setSelecting] = useState(false),
    [selection, setSelection] = useState(null),
    [capturing, setCapturing] = useState(false);
  // Snipping Tool style: the screen frozen when the snip started (with ink),
  // the window rectangles under it, and the freeform outline being drawn.
  const [frozen, setFrozen] = useState(null),
    [lasso, setLasso] = useState(null);
  const frozenHost = useRef(null);
  const [zoomImage, setZoomImage] = useState(null),
    [zoomScale, setZoomScale] = useState(2),
    [zoomError, setZoomError] = useState(null);
  const [savingZoom, setSavingZoom] = useState(false);
  const [staticImage, setStaticImage] = useState(null),
    [liveState, setLiveState] = useState(null);
  const staticEditorRef = useRef(null),
    staticImageRef = useRef(null);
  staticImageRef.current = staticImage;
  // Zoom mode adapter chosen in Settings (live | snapshot).
  // Fading ink (Shift+F): what is drawn fades out after a few seconds.
  const [fadingOn, setFadingOn] = useState(false);
  const [fading, setFadingState] = useState(readFadingInk);
  const setFading = (patch) =>
    setFadingState((current) => {
      const next = { ...current, ...patch };
      storeFadingInk(next);
      return next;
    });
  // Spotlight (S): dims the screen except a circle around the pointer.
  const [spotlightOn, setSpotlightOn] = useState(false);
  const [spotlight, setSpotlightState] = useState(readSpotlight);
  const setSpotlight = (patch) =>
    setSpotlightState((current) => {
      const next = { ...current, ...patch };
      storeSpotlight(next);
      return next;
    });
  useFadingInk(api, fadingOn, fading);
  // Screen recording (dock → Record): the monitor with the drawings, to MP4/WebM.
  const recording = useScreenRecording(desktop);
  const recordingLive = recording.status === 'recording';
  const [zoomMode, setZoomMode] = useState(readStoredZoomMode),
    [zoomModeBusy, setZoomModeBusy] = useState(false);
  const zoomModeRef = useRef(zoomMode),
    zoomContext = useRef(null),
    lastPointer = useRef(null);
  zoomModeRef.current = zoomMode;
  // Snapshot zoom mode: frozen desktop behind the main canvas + its camera.
  const [desktopSnapshot, setDesktopSnapshot] = useState(null),
    [snapshotView, setSnapshotView_] = useState(IDENTITY_VIEW);
  const desktopSnapshotRef = useRef(null),
    snapshotViewRef = useRef(IDENTITY_VIEW),
    snapshotPan = useRef(null);
  desktopSnapshotRef.current = desktopSnapshot;
  // Radial tool menu: hold the middle button (wheel) still to open it at the pointer.
  const [radial, setRadial] = useState(null);
  const radialPick = useRef(null);
  const pickRadial = useCallback((type) => radialPick.current?.(type), []);
  const closeRadial = useCallback(() => setRadial(null), []);
  useEffect(() => {
    desktop
      ?.getZoomMode?.()
      .then((state) => state?.mode && setZoomMode(state.mode))
      .catch(() => {});
    const track = (event) => {
      lastPointer.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('pointermove', track, true);
    return () => window.removeEventListener('pointermove', track, true);
  }, []);
  const chooseZoomMode = async (value) => {
    if (value === zoomMode || zoomModeBusy || getZoomAdapter(value).comingSoon) return;
    setZoomModeBusy(true);
    try {
      const state = desktop?.setZoomMode ? await desktop.setZoomMode(value) : { mode: value };
      zoomModeRef.current = state.mode;
      setZoomMode(state.mode);
      storeZoomMode(state.mode);
      // Switching modes takes effect right away in the main UI.
      if (state.mode === 'snapshot') {
        setPanel(null);
        zoomContext.current?.captureDesktopSnapshot();
      } else zoomContext.current?.clearDesktopSnapshot();
    } catch (error) {
      setZoomError(error.message);
    } finally {
      setZoomModeBusy(false);
    }
  };
  // Zoom of the main canvas camera: Live Zoom scale, or the snapshot zoom.
  const canvasZoom = liveState?.mode?.startsWith('LIVE_ZOOM_')
    ? liveState.view.scale
    : desktopSnapshot
      ? snapshotView.zoom
      : 1;
  useStrokeZoom(!staticImage, canvasZoom);
  // Forced hiding never overwrites the user's saved sidebar preference.
  const desktopInteracting =
    liveState?.mode === 'LIVE_ZOOM_DRAW'
      ? false
      : passThrough || liveState?.mode === 'LIVE_ZOOM_INTERACT';
  const controlsVisible = propertiesVisible && !desktopInteracting;
  useEffect(() => {
    if (desktopInteracting)
      api?.updateScene({ appState: { openPopup: null }, captureUpdate: CaptureUpdateAction.NEVER });
  }, [desktopInteracting, api]);
  const liveRef = useRef(null),
    temporaryPan = useRef(null),
    resetEpoch = useRef(0),
    editorRef = useRef(null);
  useEffect(() => {
    editorRef.current = api;
  }, [api]);
  // User-configured global keys (Settings → Phím tắt); used for the in-window
  // fallbacks and for the hints shown in the UI.
  const [appKeys, setAppKeys] = useState({
    hide: 'Escape',
    clearAll: 'Control+F11',
    drawOn: 'CommandOrControl+Alt+D',
  });
  const appKeysRef = useRef(appKeys);
  appKeysRef.current = appKeys;
  useEffect(() => {
    if (!desktop?.getShortcuts) return;
    const apply = (state) => state?.config && setAppKeys(state.config);
    desktop.getShortcuts().then(apply, () => {});
    return desktop.onShortcuts?.(apply);
  }, []);
  // Listing markers keep their 100% on-screen size at every Live Zoom level,
  // including markers added, restored or loaded later (hence onChange too).
  const listingZoom = canvasZoom;
  useEffect(() => {
    if (!api) return;
    fitListingToZoom(api, listingZoom);
    return api.onChange(() => fitListingToZoom(api, listingZoom));
  }, [api, listingZoom]);
  useEffect(() => {
    const receive = (state) => {
      const previous = liveRef.current?.mode;
      liveRef.current = state;
      setLiveState(state);
      if (previous && previous !== 'NORMAL' && state.mode === 'NORMAL') resetOverlay();
    };
    desktop
      ?.getLiveZoom?.()
      .then(receive)
      .catch((error) => setZoomError(error.message));
    const off = desktop?.onLiveZoom?.(receive),
      offError = desktop?.onLiveError?.((message) => setZoomError(message)),
      offCommand = desktop?.onCommand?.((command) => {
        if (command?.type === 'clear-all') clearAll();
        if (command?.type === 'stash-clear')
          stashAndClear()
            .then(() => desktop.completeStash(command.id))
            .catch((error) => desktop.completeStash(command.id, error.message));
        if (command?.type === 'restore-last-removed')
          restoreRemoved().catch((error) => notify(error.message));
        if (command?.type === 'reset-overlay') resetOverlay();
        if (command?.type === 'suspend-overlay') suspendOverlay();
        if (command?.type === 'close-popup') {
          setRadial(null);
          setPanel((current) => (current === 'help' ? null : current));
        }
        if (command?.type === 'exit-listing')
          window.dispatchEvent(new Event('inkdesk:exit-listing'));
        if (command?.type === 'cancel-snip') {
          closeZoom();
          finishManualCapture(null);
        }
        if (command?.type === 'open-manuals') {
          if (!location.hash.startsWith('#/manuals')) location.hash = '#/manuals';
          setManualsOpen(true);
        }
        // Zoom-mode adapter events. The main process owns the active mode, so
        // its value wins (it can arrive before getZoomMode resolves).
        if (command?.type === 'zoom-mode-show' || command?.type === 'zoom-mode-command') {
          if (
            command.action !== 'close' &&
            ZOOM_MODES.includes(command.mode) &&
            command.mode !== zoomModeRef.current
          ) {
            zoomModeRef.current = command.mode;
            setZoomMode(command.mode);
          }
          const adapter = getZoomAdapter(command.mode);
          if (command.type === 'zoom-mode-show') adapter.show(zoomContext.current);
          else adapter.command(zoomContext.current, command);
        }
      });
    return () => {
      off?.();
      offError?.();
      offCommand?.();
    };
  }, []);
  const [zoomOffset, setZoomOffset] = useState({ x: 0, y: 0 });
  const zoomStart = useRef(null),
    zoomDialog = useRef(null),
    zoomViewport = useRef(null),
    pan = useRef(null),
    zoomTrigger = useRef(null),
    captureBusy = useRef(false);
  const dock = useRef(null),
    drag = useRef(null),
    latest = useRef(null),
    lastScene = useRef(''),
    saveTimer = useRef(null),
    noticeTimer = useRef(null);
  const floatingPanel = useRef(null);
  // Settings sheet: nearly full screen, below the dock and right of the tool
  // inspector; it reaches the left edge while the inspector is hidden.
  const placeSettingsSheet = () => {
    const sheet = floatingPanel.current;
    if (!sheet || !dock.current) return;
    const zoom = parseFloat(getComputedStyle(sheet).zoom) || 1;
    const gap = 12;
    const bar = dock.current.getBoundingClientRect();
    // Start after the coordinate ruler when it is shown.
    const ruler = document.querySelector('.coordinate-rulers') ? 18 : 0;
    let left = ruler + gap;
    for (const el of document.querySelectorAll(
      '.canvas-host .tool-settings-panel, .listing-inspector-host .listing-inspector',
    )) {
      const box = el.getBoundingClientRect();
      if (box.width && box.height && box.left < innerWidth / 3)
        left = Math.max(left, box.right + gap);
    }
    // Below the dock when it spans the top center; a corner mini dock only
    // pushes the sheet down if the two would overlap.
    const top = bar.bottom > 0 && bar.right > left ? bar.bottom + gap : gap;
    Object.assign(sheet.style, {
      left: left / zoom + 'px',
      top: top / zoom + 'px',
      width: Math.max(320, innerWidth - left - gap) / zoom + 'px',
      height: Math.max(320, innerHeight - top - gap) / zoom + 'px',
      maxWidth: 'none',
      maxHeight: 'none',
    });
  };
  // Esc closes the open popup (radial menu or Settings) instead of hiding.
  useEffect(() => {
    desktop?.setPopupActive?.(Boolean(radial) || panel === 'help');
  }, [radial, panel]);
  useLayoutEffect(() => {
    if (!panel || !floatingPanel.current || !dock.current) return;
    const place = () => {
      if (panel === 'help') return placeSettingsSheet();
      const inspector =
        panel === 'listing-notes' ? document.querySelector('.listing-inspector-host') : null;
      placeControlPanel(floatingPanel.current, inspector || dock.current, {
        side: Boolean(inspector),
        avoid: dock.current,
      });
    };
    const observer = new ResizeObserver(place);
    observer.observe(dock.current);
    observer.observe(floatingPanel.current);
    const inspector =
      panel === 'listing-notes' ? document.querySelector('.listing-inspector-host') : null;
    if (inspector) observer.observe(inspector);
    // The Settings sheet follows the tool inspector as it appears, hides or
    // changes height (selection and tool changes mount/unmount it).
    let frame = 0;
    const mutations =
      panel === 'help' && typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(place);
          })
        : null;
    const host = document.querySelector('.canvas-host');
    if (mutations && host) mutations.observe(host, { childList: true, subtree: true });
    place();
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      mutations?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
    };
  }, [
    panel,
    position.x,
    position.y,
    collapsed,
    ready,
    propertiesVisible,
    desktopInteracting,
    active,
  ]);
  const canvasHost = useRef(null),
    correctingViewport = useRef(false),
    spacePanHeld = useRef(false);
  const listing = useListing(api, canvasHost, {
    enabled: !selecting && !capturing && !zoomImage && !staticImage && !desktopInteracting,
    onPlace: () => setPanel(null),
  });
  const listingRef = useRef(listing);
  listingRef.current = listing;
  const fixedViewport = { scrollX: 0, scrollY: 0, zoom: { value: 1 } };
  const suspendOverlay = () => {
    resetEpoch.current++;
    temporaryPan.current = null;
    spacePanHeld.current = false;
    zoomStart.current = null;
    pan.current = null;
    drag.current = null;
    setSelecting(false);
    setSelection(null);
    setFrozen(null);
    setLasso(null);
  };
  const resetOverlay = () => {
    resetEpoch.current++;
    temporaryPan.current = null;
    spacePanHeld.current = false;
    zoomStart.current = null;
    pan.current = null;
    setPanel(null);
    setSelecting(false);
    setSelection(null);
    setFrozen(null);
    setLasso(null);
    setZoomImage(null);
    setStaticImage(null);
    setZoomError(null);
    setZoomOffset({ x: 0, y: 0 });
    snapshotPan.current = null;
    snapshotViewRef.current = IDENTITY_VIEW;
    setSnapshotView_(IDENTITY_VIEW);
    editorRef.current?.updateScene({
      appState: { scrollX: 0, scrollY: 0, zoom: { value: 1 } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };
  // Desktop coordinates and element geometry stay unchanged. Only the camera
  // (zoom and source offset) follows the native desktop magnifier, or the
  // snapshot camera when a frozen desktop is the background.
  const desiredViewport = () => {
    if (desktopSnapshotRef.current) {
      const view = snapshotViewRef.current;
      return { scrollX: view.scrollX, scrollY: view.scrollY, zoom: { value: view.zoom } };
    }
    const live = liveRef.current;
    if (!live?.capabilities?.unscaledOverlay || !live.mode?.startsWith('LIVE_ZOOM_'))
      return fixedViewport;
    const dpi =
      live.displays?.find((display) => display.id === live.selectedDisplay)?.scaleFactor || 1;
    return {
      scrollX: -(live.view.x - (live.desktopBounds?.left || 0)) / dpi,
      scrollY: -(live.view.y - (live.desktopBounds?.top || 0)) / dpi,
      zoom: { value: live.view.scale },
    };
  };
  const lockCanvasViewport = (scrollX, scrollY, zoom) => {
    const target = desiredViewport();
    if (
      !api ||
      correctingViewport.current ||
      (Math.abs(scrollX - target.scrollX) < 0.001 &&
        Math.abs(scrollY - target.scrollY) < 0.001 &&
        zoom?.value === target.zoom.value)
    )
      return;
    correctingViewport.current = true;
    queueMicrotask(() => {
      api.updateScene({ appState: desiredViewport(), captureUpdate: CaptureUpdateAction.NEVER });
      correctingViewport.current = false;
    });
  };
  useEffect(() => {
    const host = canvasHost.current;
    const wheel = (event) => {
      if (event.target.closest?.('.layer-ui__wrapper,.popover,.Modal')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // Snapshot mode: Ctrl+wheel zooms around the pointer, wheel pans.
      if (desktopSnapshotRef.current) {
        const view = snapshotViewRef.current;
        zoomContext.current?.setSnapshotView(
          event.ctrlKey
            ? zoomViewAround(
                view,
                view.zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1),
                { x: event.clientX, y: event.clientY },
                innerWidth,
                innerHeight,
              )
            : panView(
                view,
                -(event.shiftKey ? event.deltaY : event.deltaX),
                event.shiftKey ? 0 : -event.deltaY,
                innerWidth,
                innerHeight,
              ),
        );
        return;
      }
      if (
        event.ctrlKey &&
        liveRef.current?.backend !== 'windows-magnifier' &&
        liveRef.current?.mode?.startsWith('LIVE_ZOOM_') &&
        liveRef.current.mode !== 'LIVE_ZOOM_INTERACT'
      )
        desktop
          ?.liveZoom?.(
            'zoom',
            Math.max(
              1,
              Math.min(8, liveRef.current.view.scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1)),
            ),
          )
          .catch((error) => setZoomError(error.message));
    };
    // Hold the middle button (wheel) and drag to move the Live Zoom viewport.
    // The helper only pans in LIVE_ZOOM_PAN, so switch to it for the drag and
    // restore the previous mode on release.
    // A plain middle click does nothing: panning (and the mode switch it needs)
    // starts only after the pointer actually moves while the button is held.
    let middlePan = null,
      middleArmed = null;
    // Holding the middle button without moving opens the radial tool menu;
    // moving first keeps the existing middle-drag pan.
    const RADIAL_HOLD_MS = 380;
    let radialHold = null;
    const cancelRadialHold = () => {
      if (!radialHold) return;
      clearTimeout(radialHold.timer);
      radialHold = null;
    };
    const middle = (event) => {
      if (event.target.closest?.('.layer-ui__wrapper,.popover,.Modal')) return;
      if (event.button === 1 || spacePanHeld.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      if (event.type === 'pointerdown' && event.button === 1 && !staticImageRef.current) {
        cancelRadialHold();
        const at = { x: event.clientX, y: event.clientY };
        radialHold = {
          ...at,
          timer: setTimeout(() => {
            radialHold = null;
            if (middlePan) return;
            middleArmed = null;
            snapshotPan.current = null;
            setRadial(at);
          }, RADIAL_HOLD_MS),
        };
      }
      // Snapshot mode: middle-drag or Space+drag pans the zoomed snapshot.
      if (
        desktopSnapshotRef.current &&
        event.type === 'pointerdown' &&
        (event.button === 1 || (event.button === 0 && spacePanHeld.current))
      ) {
        snapshotPan.current = {
          x: event.clientX,
          y: event.clientY,
          view: snapshotViewRef.current,
        };
        return;
      }
      if (event.type !== 'pointerdown' || event.button !== 1 || middlePan) return;
      const live = liveRef.current;
      if (
        !live?.mode?.startsWith('LIVE_ZOOM_') ||
        live.mode === 'LIVE_ZOOM_INTERACT' ||
        live.backend === 'windows-magnifier' ||
        !(live.view?.scale > 1)
      )
        return;
      middleArmed = { x: event.clientX, y: event.clientY };
    };
    const middleMove = (event) => {
      if (
        radialHold &&
        (!(event.buttons & 4) ||
          Math.hypot(event.clientX - radialHold.x, event.clientY - radialHold.y) >= 4)
      )
        cancelRadialHold();
      const start = snapshotPan.current;
      if (start) {
        if (!event.buttons) snapshotPan.current = null;
        else
          zoomContext.current?.setSnapshotView(
            panView(
              start.view,
              event.clientX - start.x,
              event.clientY - start.y,
              innerWidth,
              innerHeight,
            ),
          );
        return;
      }
      if (!middleArmed || middlePan) return;
      if (!(event.buttons & 4)) {
        middleArmed = null;
        return;
      }
      if (Math.hypot(event.clientX - middleArmed.x, event.clientY - middleArmed.y) < 4) return;
      middleArmed = null;
      const live = liveRef.current;
      if (!live?.mode?.startsWith('LIVE_ZOOM_') || !(live.view?.scale > 1)) return;
      const previous = live.mode === 'LIVE_ZOOM_PAN' ? 'LIVE_ZOOM_DRAW' : live.mode;
      const started = desktop
        .liveZoom('mode', 'LIVE_ZOOM_PAN')
        .then(() => desktop.liveZoom('pan-start'));
      middlePan = { previous, started };
      started.catch((error) => setZoomError(error.message));
    };
    const endMiddlePan = (event) => {
      if (!event || event.type !== 'pointerup' || event.button === 1) cancelRadialHold();
      if (snapshotPan.current && (event?.type !== 'pointerup' || event.button <= 1)) {
        snapshotPan.current = null;
        return;
      }
      if (event?.type === 'pointerup' && event.button !== 1) return;
      middleArmed = null;
      if (!middlePan) return;
      const { previous, started } = middlePan;
      middlePan = null;
      started
        .catch(() => {})
        .then(() => desktop.liveZoom('pan-end'))
        .then(() => {
          if (liveRef.current?.mode?.startsWith('LIVE_ZOOM_'))
            return desktop.liveZoom('mode', previous);
        })
        .catch((error) => setZoomError(error.message));
    };
    const release = (event) => {
      if (!event || event.code === 'Space' || event.type === 'blur') spacePanHeld.current = false;
      if (event?.type === 'blur') endMiddlePan();
    };
    host.addEventListener('wheel', wheel, { capture: true, passive: false });
    host.addEventListener('pointerdown', middle, true);
    host.addEventListener('mousedown', middle, true);
    window.addEventListener('pointerup', endMiddlePan, true);
    window.addEventListener('pointermove', middleMove, true);
    window.addEventListener('keyup', release, true);
    window.addEventListener('blur', release);
    return () => {
      cancelRadialHold();
      host.removeEventListener('wheel', wheel, true);
      host.removeEventListener('pointerdown', middle, true);
      host.removeEventListener('mousedown', middle, true);
      window.removeEventListener('pointerup', endMiddlePan, true);
      window.removeEventListener('pointermove', middleMove, true);
      window.removeEventListener('keyup', release, true);
      window.removeEventListener('blur', release);
    };
  }, []);
  useEffect(() => {
    if (api) {
      const state = api.getAppState();
      lockCanvasViewport(state.scrollX, state.scrollY, state.zoom);
    }
  }, [api, liveState]);
  const notify = (text) => {
    setStatus(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setStatus(t('status.saved')), 4000);
  };
  const fitZoom = (image) =>
    Math.min(
      8,
      Math.max(
        0.5,
        Math.min(
          ((zoomViewport.current?.clientWidth || innerWidth) - 48) / image.width,
          ((zoomViewport.current?.clientHeight || innerHeight - 130) - 48) / image.height,
        ),
      ),
    );
  const clampZoomOffset = (offset) => {
    if (!zoomImage || !zoomViewport.current) return { x: 0, y: 0 };
    const maxX = Math.max(
      0,
      (zoomImage.width * zoomScale - zoomViewport.current.clientWidth + 48) / 2,
    );
    const maxY = Math.max(
      0,
      (zoomImage.height * zoomScale - zoomViewport.current.clientHeight + 48) / 2,
    );
    return {
      x: Math.max(-maxX, Math.min(maxX, offset.x)),
      y: Math.max(-maxY, Math.min(maxY, offset.y)),
    };
  };
  useEffect(() => {
    setZoomOffset({ x: 0, y: 0 });
    const observer = new ResizeObserver(() => setZoomOffset((value) => clampZoomOffset(value)));
    if (zoomViewport.current) observer.observe(zoomViewport.current);
    return () => observer.disconnect();
  }, [zoomImage, zoomScale]);
  const saveZoom = async () => {
    setSavingZoom(true);
    try {
      const canvas = zoomDialog.current?.querySelector('[data-native-zoom]');
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error(t('error.png'));
      const content = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      await desktop.save(content, 'Zoom-vung', 'png');
    } catch (error) {
      setZoomError(error.message);
    } finally {
      setSavingZoom(false);
    }
  };
  const closeZoom = () => {
    finishManualCapture(null);
    setZoomImage(null);
    setSelecting(false);
    setSelection(null);
    setFrozen(null);
    setLasso(null);
    setZoomError(null);
    zoomStart.current = null;
    desktop?.startDrawing?.();
    setPassThrough(false);
    requestAnimationFrame(() => zoomTrigger.current?.focus());
  };
  const captureScreenshot = async (rect) => {
    if (captureBusy.current) return;
    captureBusy.current = true;
    setSelecting(false);
    setSelection(null);
    setCapturing(true);
    setZoomError(null);
    try {
      if (!desktop?.captureRegion) throw new Error(t('error.captureNeedsApp'));
      const left = Math.max(0, Math.min(innerWidth, rect.x)),
        top = Math.max(0, Math.min(innerHeight, rect.y));
      const right = Math.max(left, Math.min(innerWidth, rect.x + rect.width)),
        bottom = Math.max(top, Math.min(innerHeight, rect.y + rect.height));
      const region = { x: left, y: top, width: right - left, height: bottom - top };
      if (region.width < 12 || region.height < 12) throw new Error(t('error.regionTooSmall'));
      const ink = await snapshotDesktopInk(
        canvasHost.current,
        region,
        Boolean(editorRef.current?.getSceneElements().length),
      );
      const epoch = resetEpoch.current;
      const image = await grabScreen(region);
      const merged = await mergeDesktopInk(image, ink);
      // Esc/reset while capturing cleared the overlay; drop the stale capture.
      if (epoch === resetEpoch.current) {
        // A capture for a manual page goes straight back to the manual.
        if (!manualCapture.current) setStaticImage(merged);
        imageToCanvas(merged)
          .then(deliverSnip)
          .catch((error) => setZoomError(error.message));
      }
    } catch (error) {
      // A failed capture for a manual returns to Manuals with nothing pasted.
      if (!finishManualCapture(null)) setZoomError(error.message || t('error.captureFailed'));
    } finally {
      captureBusy.current = false;
      setCapturing(false);
    }
  };
  // Like Snipping Tool: every snip is copied to the clipboard and saved to
  // Pictures\Screenshots, then opened in the annotation editor.
  const deliverSnip = async (canvas) => {
    if (manualCapture.current) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      finishManualCapture(blob ? { blob } : null);
      return;
    }
    if (!desktop?.snipOutput) return;
    try {
      const file = await desktop.snipOutput(await canvasToBase64(canvas), true);
      notify(file ? t('snip.saved', { file: file.split(/[\\/]/).pop() }) : t('snip.copied'));
    } catch (error) {
      setZoomError(error.message);
    }
  };
  const finishFrozenSnip = (rect, points) => {
    if (!frozen) return captureScreenshot(rect);
    if (rect.width < MIN_SNIP || rect.height < MIN_SNIP) return;
    if (manualCapture.current && frozen.plainCanvas) {
      try {
        const { canvas } = cropFrozen({ ...frozen, canvas: frozen.plainCanvas }, rect, points);
        const ink = manualInkIn(rect);
        setSelecting(false);
        setSelection(null);
        setLasso(null);
        setFrozen(null);
        zoomStart.current = null;
        canvas.toBlob((blob) =>
          finishManualCapture(
            blob ? { blob, ...ink, frame: { width: rect.width, height: rect.height } } : null,
          ),
        );
      } catch (error) {
        finishManualCapture(null);
        setZoomError(error.message || t('error.captureFailed'));
      }
      return;
    }
    try {
      const { canvas, image } = cropFrozen(frozen, rect, points);
      setSelecting(false);
      setSelection(null);
      setLasso(null);
      setFrozen(null);
      zoomStart.current = null;
      if (!manualCapture.current) setStaticImage(image);
      deliverSnip(canvas);
    } catch (error) {
      setZoomError(error.message || t('error.captureFailed'));
    }
  };
  // Freeze the screen (desktop + ink) once, then select on the frozen image.
  const freezeScreen = async () => {
    if (captureBusy.current) return;
    if (!desktop?.captureRegion) {
      // Browser preview: select live, capture at the end.
      setSelecting(true);
      return;
    }
    captureBusy.current = true;
    const epoch = resetEpoch.current;
    try {
      const full = { x: 0, y: 0, width: innerWidth, height: innerHeight };
      const ink = await snapshotDesktopInk(
        canvasHost.current,
        full,
        Boolean(editorRef.current?.getSceneElements().length),
      );
      // A zoomed snapshot no longer matches the real window positions.
      const windows =
        desktopSnapshotRef.current && snapshotViewRef.current.zoom !== 1
          ? []
          : await desktop.listSnipWindows?.().catch(() => []);
      const image = await grabScreen(full);
      const merged = await mergeDesktopInk(image, ink);
      const canvas = await imageToCanvas(merged);
      // For a manual: the desktop without ink (the ink stays editable),
      // unless a zoomed snapshot no longer lines up with the drawings.
      const zoomedSnapshot = desktopSnapshotRef.current && snapshotViewRef.current.zoom !== 1;
      const plainCanvas =
        manualCapture.current && !zoomedSnapshot ? await imageToCanvas(image) : null;
      if (epoch !== resetEpoch.current) return;
      setFrozen({
        canvas,
        plainCanvas,
        width: merged.width,
        height: merged.height,
        pixelWidth: merged.pixelWidth,
        pixelHeight: merged.pixelHeight,
        backend: merged.backend,
        windows: Array.isArray(windows) ? windows : [],
      });
      setSelecting(true);
    } catch (error) {
      // A failed freeze for a manual goes back to Manuals with nothing pasted.
      if (!finishManualCapture(null)) setZoomError(error.message || t('error.captureFailed'));
    } finally {
      captureBusy.current = false;
    }
  };
  // Snapshot zoom mode: the desktop frozen at full native resolution becomes
  // the background of the main canvas; drawing, notes and zoom happen in the
  // normal UI on top of it. Esc resets everything; Shift+F11 restores it.
  const setSnapshotView = (next) => {
    const view = clampView(next, innerWidth, innerHeight);
    snapshotViewRef.current = view;
    setSnapshotView_(view);
    editorRef.current?.updateScene({
      appState: { scrollX: view.scrollX, scrollY: view.scrollY, zoom: { value: view.zoom } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };
  const applyDesktopSnapshot = (value) => {
    desktopSnapshotRef.current = value;
    setDesktopSnapshot(value);
    setSnapshotView(IDENTITY_VIEW);
  };
  const captureDesktopSnapshot = async () => {
    if (desktopSnapshotRef.current || captureBusy.current) return;
    if (!desktop?.captureRegion) return setZoomError(t('error.captureNeedsApp'));
    captureBusy.current = true;
    const epoch = resetEpoch.current;
    try {
      if (liveRef.current?.mode && liveRef.current.mode !== 'NORMAL')
        await desktop.liveZoom('exit');
      // The overlay is hidden during the capture, so only the desktop is frozen;
      // existing ink stays editable on top of it.
      const image = await desktop.captureRegion({
        x: 0,
        y: 0,
        width: innerWidth,
        height: innerHeight,
      });
      const canvas = await imageToCanvas(image);
      if (epoch !== resetEpoch.current || zoomModeRef.current !== 'snapshot') return;
      applyDesktopSnapshot({
        canvas,
        width: image.width,
        height: image.height,
        pixelWidth: image.pixelWidth,
        pixelHeight: image.pixelHeight,
      });
    } catch (error) {
      setZoomError(error.message || t('error.captureFailed'));
    } finally {
      captureBusy.current = false;
    }
  };
  const clearDesktopSnapshot = () => {
    snapshotPan.current = null;
    desktopSnapshotRef.current = null;
    setDesktopSnapshot(null);
    snapshotViewRef.current = IDENTITY_VIEW;
    setSnapshotView_(IDENTITY_VIEW);
    editorRef.current?.updateScene({
      appState: fixedViewport,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };
  const toggleSnapshotZoom = () => {
    if (!desktopSnapshotRef.current) return;
    const view = snapshotViewRef.current;
    setSnapshotView(
      zoomViewAround(view, view.zoom > 1.01 ? 1 : 2, lastPointer.current, innerWidth, innerHeight),
    );
  };
  const stepSnapshotZoom = (steps) => {
    if (!desktopSnapshotRef.current || !steps) return;
    const view = snapshotViewRef.current;
    setSnapshotView(
      zoomViewAround(view, view.zoom + steps * 0.25, lastPointer.current, innerWidth, innerHeight),
    );
  };
  // Shown pixels of the main screen region (snapshot mode: the frozen image at
  // the current camera instead of the live desktop). Used by Screenshot.
  const grabScreen = (region) =>
    desktopSnapshotRef.current
      ? Promise.resolve(
          renderSnapshotRegion(desktopSnapshotRef.current, snapshotViewRef.current, region),
        )
      : desktop.captureRegion(region);
  // Shift+F11: bring back the stashed frozen desktop (any zoom mode).
  const restoreDesktopSnapshot = async (value) => {
    const canvas = await imageToCanvas(value);
    applyDesktopSnapshot({
      canvas,
      width: value.width,
      height: value.height,
      pixelWidth: value.pixelWidth,
      pixelHeight: value.pixelHeight,
    });
  };
  zoomContext.current = {
    captureDesktopSnapshot,
    clearDesktopSnapshot,
    restoreDesktopSnapshot,
    toggleSnapshotZoom,
    stepSnapshotZoom,
    setSnapshotView,
  };
  useEffect(() => {
    desktop?.setSnipActive?.(selecting);
    return () => desktop?.setSnipActive?.(false);
  }, [selecting]);
  useLayoutEffect(() => {
    const host = frozenHost.current;
    if (!host || !frozen) return;
    frozen.canvas.className = 'snip-frozen-canvas';
    host.replaceChildren(frozen.canvas);
    return () => host.replaceChildren();
  }, [frozen, selecting]);
  beginScreenshotRef.current = (forceNew) => beginScreenshot(forceNew);
  const beginScreenshot = (forceNew = false) => {
    desktop?.startDrawing?.();
    setPassThrough(false);
    setPanel(null);
    setZoomError(null);
    setZoomImage(null);
    setFrozen(null);
    setLasso(null);
    const state = api?.getAppState();
    const selected =
      !forceNew &&
      api
        ?.getSceneElements()
        .filter((e) => state.selectedElementIds[e.id] && e.type === 'rectangle');
    if (selected?.length === 1) {
      const [x1, y1, x2, y2] = getCommonBounds(selected);
      const a = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, state),
        b = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y2 }, state);
      captureScreenshot({ x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y });
    } else {
      setSelection(null);
      setShotPointer(null);
      freezeScreen();
    }
  };
  useEffect(() => {
    desktop?.setInteractionLock?.(Boolean(selecting || capturing || zoomImage || staticImage));
    return () => desktop?.setInteractionLock?.(false);
  }, [selecting, capturing, zoomImage, staticImage]);
  useEffect(() => {
    if (zoomImage) {
      setZoomScale(fitZoom(zoomImage));
      zoomDialog.current?.querySelector('.zoom-close')?.focus();
    }
  }, [zoomImage]);
  const clearAll = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const elements = editor.getSceneElementsIncludingDeleted().map((e) =>
      e.isDeleted
        ? e
        : {
            ...e,
            isDeleted: true,
            version: e.version + 1,
            versionNonce: Math.floor(Math.random() * 2147483647),
            updated: Date.now(),
          },
    );
    editor.updateScene({
      elements,
      appState: { selectedElementIds: {} },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setPanel(null);
    notify(t('notice.cleared'));
  };
  const { stashAndClear, restoreRemoved } = createSceneRecovery({
    editorRef,
    staticEditorRef,
    staticImageRef,
    desktop,
    fixedViewport,
    clearAll,
    setStaticImage,
    setZoomImage,
    setPanel,
    latest,
    notify,
    // Snapshot zoom mode background: stashed by Esc, restored by Shift+F11.
    desktopSnapshot: {
      get: () => desktopSnapshotRef.current,
      clear: () => zoomContext.current?.clearDesktopSnapshot(),
      restore: (value) => zoomContext.current?.restoreDesktopSnapshot(value),
    },
  });
  const persist = async () => {
    if (!latest.current) return;
    try {
      await desktop?.writeRecovery(latest.current);
      setStatus(t('status.saved'));
    } catch {
      setStatus(t('status.saveFailed'));
    }
  };
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const content = await desktop?.readRecovery();
        if (content) {
          const data = await loadFromBlob(new Blob([content], { type: 'application/json' }));
          if (mounted)
            setInitialData({
              ...data,
              appState: {
                ...data.appState,
                ...fixedViewport,
                viewBackgroundColor: 'transparent',
                activeTool: { type: 'arrow', customType: null, locked: true },
                ...styleDefaults.current,
              },
            });
        }
      } catch {
        if (mounted) setStatus(t('status.readFailed'));
      }
      if (mounted) setReady(true);
    })();
    const off = desktop?.onMode((mode) => {
      setPassThrough(mode.passThrough);
      if (mode.live) {
        liveRef.current = mode.live;
        setLiveState(mode.live);
      }
    });
    desktop
      ?.getMode()
      .then((mode) => {
        if (mounted) setPassThrough(mode.passThrough);
      })
      .catch(console.error);
    const offClose = desktop?.onBeforeClose(persist);
    const flush = () => {
      if (latest.current) desktop?.writeRecovery(latest.current)?.catch?.(console.error);
    };
    window.addEventListener('beforeunload', flush);
    return () => {
      mounted = false;
      off?.();
      offClose?.();
      clearTimeout(saveTimer.current);
      clearTimeout(noticeTimer.current);
      window.removeEventListener('beforeunload', flush);
    };
  }, []);
  const [showCoordinates, setShowCoordinates] = useState(() => {
    try {
      return localStorage.getItem('inkdesk.coordinates') !== 'off';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('inkdesk.coordinates', showCoordinates ? 'on' : 'off');
    } catch {}
  }, [showCoordinates]);
  // Grid lines (Excalidraw grid mode) + snapping the grabbed side to the grid.
  const [grid, setGridState] = useState(readGrid);
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const changeGrid = (next) => {
    setGridState(next);
    storeGrid(next);
  };
  const applyGrid = (target = api) =>
    target?.updateScene({
      appState: {
        gridModeEnabled: gridRef.current.on,
        gridSize: gridRef.current.size,
        gridStep: 5,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  useEffect(() => {
    applyGrid();
  }, [api, grid]);
  useEffect(() => installGridAnchor(() => editorRef.current), []);
  const clamp = (p) => {
    const rect = dock.current?.getBoundingClientRect(),
      width = rect?.width || 650,
      height = rect?.height || 70;
    // Until the user moves it, keep the dock centered on the top edge.
    const want = p.auto ? { x: Math.round((innerWidth - width) / 2), y: DOCK_TOP } : p;
    const next = {
      x: Math.max(8, Math.min(want.x, innerWidth - width - 8)),
      y: Math.max(8, Math.min(want.y, innerHeight - height - 8)),
      ...(p.auto ? { auto: true } : {}),
    };
    if (controlsVisible && !staticImage) {
      const node =
        document.querySelector('.listing-inspector-host .listing-inspector') ||
        document.querySelector('.canvas-host .selected-shape-actions');
      const r = node?.getBoundingClientRect();
      if (
        r?.width &&
        r.height &&
        next.x < r.right + 8 &&
        next.x + width > r.left - 8 &&
        next.y < r.bottom + 8 &&
        next.y + height > r.top - 8 &&
        r.right + 8 + width <= innerWidth - 8
      )
        next.x = r.right + 8;
    }
    return next;
  };
  useEffect(() => {
    const resized = () =>
      setPosition((p) => {
        const next = clamp(p);
        return next.x === p.x && next.y === p.y && next.auto === p.auto ? p : next;
      });
    const observer = new ResizeObserver(resized);
    if (dock.current) observer.observe(dock.current);
    const propertyPanel =
      document.querySelector('.listing-inspector-host .listing-inspector') ||
      document.querySelector('.canvas-host .selected-shape-actions');
    if (propertyPanel) observer.observe(propertyPanel);
    resized();
    window.addEventListener('resize', resized);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resized);
    };
  }, [collapsed, ready, controlsVisible, staticImage, listing.active, active, api]);
  useEffect(() => {
    try {
      if (position.auto) localStorage.removeItem('inkdesk.dock');
      else
        localStorage.setItem(
          'inkdesk.dock',
          JSON.stringify({ x: position.x, y: position.y, userPlaced: true }),
        );
    } catch {}
    const observer = new ResizeObserver(() => send());
    const send = () => {
      const rect = dock.current?.getBoundingClientRect();
      const controls = [
        ...document.querySelectorAll('.settings-overflow-popup,.shortcut-recorder'),
        ...document.querySelectorAll(
          '.property-panel-toggle,.listing-inspector-host .listing-inspector,.floating-panel,.canvas-host .selected-shape-actions,.canvas-host .popover,.canvas-host .color-picker,.canvas-host .dropdown-menu-container',
        ),
      ];
      controls.forEach((element) => observer.observe(element));
      const bounds = [rect, ...controls.map((element) => element.getBoundingClientRect())].filter(
        (value) => value && value.width > 0 && value.height > 0,
      );
      desktop?.setInteractiveRegions?.(
        bounds
          .slice(0, 10)
          .map((r) => ({ x: r.x - 3, y: r.y - 3, width: r.width + 6, height: r.height + 6 })),
      );
    };
    if (dock.current) observer.observe(dock.current);
    const mutations = new MutationObserver(send);
    if (canvasHost.current)
      mutations.observe(canvasHost.current, { childList: true, subtree: true });
    window.addEventListener('inkdesk:settings-popup', send);
    send();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener('inkdesk:settings-popup', send);
    };
  }, [
    position,
    panel,
    collapsed,
    ready,
    controlsVisible,
    desktopInteracting,
    staticImage,
    listing.active,
  ]);
  const changed = (elements, state, files) => {
    lockCanvasViewport(state.scrollX, state.scrollY, state.zoom);
    if (state.viewBackgroundColor !== 'transparent')
      api?.updateScene({
        appState: { viewBackgroundColor: 'transparent' },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    // The grid follows InkDesk's setting, also after opening a file.
    if (
      Boolean(state.gridModeEnabled) !== gridRef.current.on ||
      (gridRef.current.on && state.gridSize !== gridRef.current.size)
    )
      queueMicrotask(() => applyGrid());
    setActive(state.activeTool.type);
    const nextDefaults = {
      ...defaults,
      ...Object.fromEntries(Object.entries(state).filter(([key]) => key.startsWith('currentItem'))),
    };
    if (JSON.stringify(styleDefaults.current) !== JSON.stringify(nextDefaults)) {
      styleDefaults.current = nextDefaults;
      try {
        localStorage.setItem('inkdesk.styles', JSON.stringify(nextDefaults));
      } catch {}
    }
    latest.current = serializeAsJSON(
      elements,
      { ...state, ...fixedViewport, viewBackgroundColor: 'transparent' },
      files,
      'local',
    );
    const signature = JSON.stringify([
      elements.map((e) => [e.id, e.version, e.isDeleted]),
      Object.keys(files),
      styleDefaults.current,
    ]);
    if (signature === lastScene.current) return;
    lastScene.current = signature;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, 650);
  };
  const selectTool = (type) => {
    desktop?.startDrawing?.();
    setPassThrough(false);
    setPanel(null);
    api?.updateScene({
      appState: { ...styleDefaults.current },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    api?.setActiveTool({ type, locked: !['selection', 'text', 'image'].includes(type) });
  };
  const startListingRef = useRef(null);
  const startListing = () => {
    desktop?.startDrawing?.();
    setPassThrough(false);
    api?.updateScene({
      appState: { ...styleDefaults.current },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setPropertiesVisible(true);
    activateListing(api, canvasHost.current);
    setPanel(null);
  };
  startListingRef.current = startListing;
  radialPick.current = (type) => {
    setRadial(null);
    if (type === 'listing') startListing();
    else selectTool(type);
  };
  const history = (redo) => {
    desktop?.startDrawing?.();
    document.querySelector('.excalidraw')?.focus();
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        code: 'KeyZ',
        ctrlKey: true,
        shiftKey: redo,
        bubbles: true,
      }),
    );
  };
  const save = async () => {
    if (!api) return;
    try {
      const result = await desktop.save(
        serializeAsJSON(
          api.getSceneElements(),
          { ...api.getAppState(), ...fixedViewport, viewBackgroundColor: 'transparent' },
          api.getFiles(),
          'local',
        ),
        name,
        'excalidraw',
      );
      if (result) {
        setName(result);
        notify(t('notice.saved', { name: result }));
      }
    } catch (error) {
      notify(t('error.save', { error: error.message }));
    }
  };
  const open = async () => {
    if (!api) return;
    try {
      const file = await desktop.open();
      if (!file) return;
      const data = await loadFromBlob(new Blob([file.content], { type: 'application/json' }));
      if (api.getSceneElements().length && !window.confirm(t('confirm.replace'))) return;
      api.resetScene();
      api.addFiles(Object.values(data.files || {}));
      api.updateScene({
        elements: data.elements,
        appState: { ...data.appState, ...fixedViewport, viewBackgroundColor: 'transparent' },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      setName(file.name);
      notify(t('notice.opened', { name: file.name }));
      setPanel(null);
    } catch (error) {
      notify(t('error.open', { error: error.message }));
    }
  };
  const exportFile = async (extension) => {
    if (!api) return;
    try {
      const opts = {
        elements: api.getSceneElements(),
        appState: {
          ...api.getAppState(),
          exportBackground: false,
          viewBackgroundColor: 'transparent',
          exportWithDarkMode: false,
        },
        files: api.getFiles(),
        exportPadding: 24,
      };
      let content;
      if (extension === 'svg') content = (await exportToSvg(opts)).outerHTML;
      else {
        const blob = await exportToBlob({ ...opts, mimeType: 'image/png' });
        content = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
      const result = await desktop.save(content, name, extension);
      if (result) notify(t('notice.exported', { name: result }));
      setPanel(null);
    } catch (error) {
      notify(t('error.export', { error: error.message }));
    }
  };
  useEffect(() => {
    const key = (e) => {
      if (manualsOpenRef.current) return;
      // The shortcut recorder owns every key while it is open.
      if (window.__inkdeskRecordingShortcut) return;
      // Listing keys (N, Shift+N; Esc/R/[/]/Delete while Listing is active or
      // nodes are selected) come before the tool shortcuts. Static Capture
      // handles its own Listing keys.
      if (staticImage) {
        if (e.key === 'Escape' && window.__inkdeskListingActive) return;
      } else if (
        !selecting &&
        !capturing &&
        !zoomImage &&
        listingRef.current.handleKey(e, { activate: () => startListingRef.current?.() })
      )
        return;
      if (eventMatches(e, appKeysRef.current.clearAll)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) clearAll();
        return;
      }
      if (eventMatches(e, appKeysRef.current.hide) && desktop?.hide) {
        e.preventDefault();
        e.stopImmediatePropagation();
        desktop.hide().catch((error) => setZoomError(error.message));
        return;
      }
      if (staticImage || liveRef.current?.mode === 'LIVE_ZOOM_INTERACT') return;
      // Tool shortcuts (V P R D O A K L T E, B F 9 Shift+X) behave exactly like
      // the dock buttons, by physical key, wherever the focus is in the overlay.
      const shortcutTool = !selecting && !capturing && !zoomImage && toolForKeyEvent(e);
      if (shortcutTool) {
        e.preventDefault();
        e.stopImmediatePropagation();
        selectTool(shortcutTool);
        return;
      }
      // Shift+F toggles fading ink.
      if (!selecting && !capturing && !zoomImage && fadingInkKey(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) setFadingOn((on) => !on);
        return;
      }
      // S toggles the spotlight; Shift+S changes its size.
      const spot = !selecting && !capturing && !zoomImage && spotlightKey(e);
      if (spot) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (spot === 'toggle') setSpotlightOn((on) => !on);
        else {
          setSpotlightOn(true);
          setSpotlightState((current) => {
            const next = { ...current, size: nextSpotlightSize(current.size) };
            storeSpotlight(next);
            return next;
          });
        }
        return;
      }
      if (
        e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.code === 'KeyL' &&
        !selecting &&
        !capturing &&
        !zoomImage &&
        !e.target?.closest?.('input,textarea,select,[contenteditable="true"]')
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) startListing();
        return;
      }
      if (
        liveRef.current?.mode?.startsWith('LIVE_ZOOM_') &&
        !e.target?.closest?.('input,textarea,[contenteditable="true"]')
      ) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          resetOverlay();
          desktop.liveZoom('exit').catch((error) => setZoomError(error.message));
          return;
        }
        // Space is the only temporary-pan key (the Space/Alt option was removed;
        // middle-button drag also pans).
        const modifier = 'Space';
        if (
          liveRef.current.backend !== 'windows-magnifier' &&
          ((modifier === 'Space' && e.code === 'Space') || (modifier === 'Alt' && e.key === 'Alt'))
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!temporaryPan.current) {
            const previous = liveRef.current.mode,
              epoch = resetEpoch.current;
            temporaryPan.current = previous;
            desktop
              .liveZoom('mode', 'LIVE_ZOOM_PAN')
              .then(() => {
                if (
                  epoch === resetEpoch.current &&
                  !temporaryPan.current &&
                  liveRef.current?.mode !== 'NORMAL'
                )
                  return desktop.liveZoom('mode', previous);
              })
              .catch((error) => {
                temporaryPan.current = null;
                setZoomError(error.message);
              });
          }
          return;
        }
      }
      // Snapshot mode: the Live Zoom zoom keys and Ctrl+= / Ctrl+- / Ctrl+0
      // drive the snapshot camera (Excalidraw's own zoom would be reverted).
      if (
        desktopSnapshotRef.current &&
        !selecting &&
        !capturing &&
        !zoomImage &&
        !e.target?.closest?.('input,textarea,select,[contenteditable="true"]')
      ) {
        const keys = liveRef.current?.shortcuts || {};
        const plainCtrl = (e.ctrlKey || e.metaKey) && !e.altKey;
        const step =
          (keys.zoomIn && eventMatches(e, keys.zoomIn)) ||
          (plainCtrl && (e.key === '=' || e.key === '+'))
            ? 1
            : (keys.zoomOut && eventMatches(e, keys.zoomOut)) || (plainCtrl && e.key === '-')
              ? -1
              : 0;
        if (step || (plainCtrl && e.key === '0')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (step) stepSnapshotZoom(step);
          else setSnapshotView(IDENTITY_VIEW);
          return;
        }
      }
      if (zoomImage || selecting || capturing) {
        e.stopPropagation();
        if (e.key === 'Escape' && !capturing) {
          e.preventDefault();
          closeZoom();
        }
        if (e.key === 'Tab' && zoomImage) {
          const buttons = [...zoomDialog.current.querySelectorAll('button:not(:disabled)')];
          const first = buttons[0],
            last = buttons[buttons.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus();
          }
        }
        return;
      }
      const target = e.target;
      const editing = target?.closest?.('input,textarea,select,[contenteditable="true"]');
      if (
        !editing &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.code === 'Space' || (!e.shiftKey && e.key.toLowerCase() === 'h'))
      ) {
        e.stopImmediatePropagation();
        if (!target?.closest?.('button,[role="button"]')) {
          e.preventDefault();
          if (e.code === 'Space') spacePanHeld.current = true;
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && ['s', 'o'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.key.toLowerCase() === 's' ? save() : open();
      }
      if (e.key === 'Escape') setPanel(null);
    };
    const release = (e) => {
      if (temporaryPan.current && (e.type === 'blur' || e.code === 'Space' || e.key === 'Alt')) {
        const previous = temporaryPan.current,
          epoch = resetEpoch.current;
        temporaryPan.current = null;
        desktop
          .liveZoom('pan-end')
          .then(() => {
            if (epoch === resetEpoch.current && liveRef.current?.mode !== 'NORMAL')
              return desktop.liveZoom('mode', previous);
          })
          .catch((error) => setZoomError(error.message));
      }
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', release, true);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', release, true);
      window.removeEventListener('blur', release);
    };
  }, [api, name, zoomImage, selecting, capturing, staticImage]);
  useEffect(() => {
    if (!staticImage) return;
    // The hidden desktop editor keeps its document keydown listener even after
    // handleKeyboardGlobally turns false. Stop keys at <html> (bubble phase):
    // React and the capture editor have already handled them by then.
    const root = document.documentElement;
    const block = (e) => e.stopPropagation();
    root.addEventListener('keydown', block);
    return () => root.removeEventListener('keydown', block);
  }, [staticImage]);
  const beginDrag = (e) => {
    if (e.button !== 0) return;
    desktop?.startDrawing?.();
    setPassThrough(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, position };
    setPanel(null);
  };
  const moveDrag = (e) => {
    if (drag.current)
      setPosition(
        clamp({
          x: drag.current.position.x + e.clientX - drag.current.x,
          y: drag.current.position.y + e.clientY - drag.current.y,
        }),
      );
  };
  const endDrag = () => {
    drag.current = null;
  };
  const regionAt = (e) => {
    const x = Math.max(0, Math.min(innerWidth, e.clientX)),
      y = Math.max(0, Math.min(innerHeight, e.clientY));
    return {
      x: Math.min(zoomStart.current.x, x),
      y: Math.min(zoomStart.current.y, y),
      width: Math.abs(x - zoomStart.current.x),
      height: Math.abs(y - zoomStart.current.y),
    };
  };
  const beginRegion = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    zoomStart.current = { x: e.clientX, y: e.clientY };
    setSelection({ x: e.clientX, y: e.clientY, width: 0, height: 0 });
  };
  const moveRegion = (e) => {
    if (zoomStart.current) setSelection(regionAt(e));
  };
  const endRegion = (e) => {
    if (!zoomStart.current) return;
    const rect = regionAt(e);
    zoomStart.current = null;
    if (rect.width < MIN_SNIP || rect.height < MIN_SNIP) {
      setSelection(null);
      return;
    }
    finishFrozenSnip(rect);
  };
  // Window snip: topmost window under the pointer, else the whole screen.
  const windowAt = (point) =>
    (point &&
      frozen?.windows?.find(
        (r) =>
          point.x >= r.x && point.y >= r.y && point.x < r.x + r.width && point.y < r.y + r.height,
      )) ||
    fullShotRect();
  // Screenshot modes (Screenshot panel): free drag, full screen, fixed W × H.
  const fixedShotRect = (pointer) => {
    const width = Math.min(shot.width, innerWidth),
      height = Math.min(shot.height, innerHeight);
    const cx = pointer ? pointer.x : innerWidth / 2,
      cy = pointer ? pointer.y : innerHeight / 2;
    return {
      x: Math.max(0, Math.min(innerWidth - width, cx - width / 2)),
      y: Math.max(0, Math.min(innerHeight - height, cy - height / 2)),
      width,
      height,
    };
  };
  const fullShotRect = () => ({ x: 0, y: 0, width: innerWidth, height: innerHeight });
  const changeShot = (next) => {
    setShot(next);
    writeShotSettings(next);
    zoomStart.current = null;
    setSelection(null);
    setLasso(null);
  };
  const clampPoint = (e) => ({
    x: Math.max(0, Math.min(innerWidth, e.clientX)),
    y: Math.max(0, Math.min(innerHeight, e.clientY)),
  });
  const shotPointerDown = (e) => {
    if (shot.mode === 'rect') return beginRegion(e);
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    zoomStart.current = { x: e.clientX, y: e.clientY };
    if (shot.mode === 'lasso') setLasso([clampPoint(e)]);
  };
  const shotPointerMove = (e) => {
    if (shot.mode === 'rect') return moveRegion(e);
    if (shot.mode === 'lasso') {
      if (!zoomStart.current) return;
      const point = clampPoint(e);
      setLasso((points) => {
        if (!points) return [point];
        const last = points[points.length - 1];
        return Math.hypot(point.x - last.x, point.y - last.y) < 2 ? points : [...points, point];
      });
      return;
    }
    if (shot.mode === 'fixed' || shot.mode === 'window')
      setShotPointer({ x: e.clientX, y: e.clientY });
  };
  const shotPointerUp = (e) => {
    if (shot.mode === 'rect') return endRegion(e);
    if (!zoomStart.current) return;
    zoomStart.current = null;
    if (shot.mode === 'lasso') {
      const points = [...(lasso || []), clampPoint(e)];
      setLasso(null);
      if (points.length < 3) return;
      const box = boundsOf(points);
      if (box.width < MIN_SNIP || box.height < MIN_SNIP) return;
      return finishFrozenSnip(box, frozen ? points : undefined);
    }
    const point = { x: e.clientX, y: e.clientY };
    finishFrozenSnip(
      shot.mode === 'full'
        ? fullShotRect()
        : shot.mode === 'window'
          ? windowAt(point)
          : fixedShotRect(point),
    );
  };
  const shotPreview =
    shot.mode === 'rect'
      ? selection
      : shot.mode === 'lasso'
        ? null
        : shot.mode === 'full'
          ? fullShotRect()
          : shot.mode === 'window'
            ? windowAt(shotPointer)
            : fixedShotRect(shotPointer);
  const panelAbove = position.y + 440 > innerHeight;
  // Folded mini dock shows the tool in use (Listing counts as a tool).
  const miniTool = listing.active
    ? { icon: 'listing', label: t('tool.listing') }
    : [...tools, ...extraTools].some(([type]) => type === active)
      ? { icon: active === 'freedraw' ? 'pen' : active, label: t('tool.' + active) }
      : { icon: 'pen', label: t('tool.freedraw') };
  // One drawing-tool button of the dock.
  const toolButton = (type, key) => {
    const label = t('tool.' + type);
    return (
      <button
        key={type}
        className={`tool-button has-shortcut ${active === type && !passThrough ? 'active' : ''}`}
        style={accentStyle(type)}
        title={`${label} · ${key}`}
        aria-label={label}
        aria-pressed={active === type && !passThrough}
        onClick={() => selectTool(type)}
      >
        <Icon type={type === 'freedraw' ? 'pen' : type} />
        <kbd className="tool-shortcut" aria-hidden="true">
          {key}
        </kbd>
      </button>
    );
  };
  return (
    <div
      className={`app overlay ${controlsVisible ? '' : 'properties-hidden'} ${listing.active ? 'listing-mode' : ''} ${panel === 'listing-notes' ? 'listing-notes-open' : ''} ${passThrough ? 'passthrough' : ''} ${selecting || capturing || zoomImage ? 'zoom-active' : ''} ${desktopSnapshot ? 'has-desktop-snapshot' : ''}`}
    >
      {/* Snapshot zoom mode: frozen desktop behind everything, following the
          main canvas camera. */}
      {desktopSnapshot && <DesktopSnapshotLayer snapshot={desktopSnapshot} view={snapshotView} />}
      {/* Before the canvas host so ink and editor panels paint above the rulers. */}
      {showCoordinates && !staticImage && (
        <CoordinateOverlay
          zoom={
            liveState?.mode?.startsWith('LIVE_ZOOM_') && liveState.view
              ? {
                  scale: liveState.view.scale,
                  // Desktop pixel at the screen's top-left, relative to this monitor.
                  originX: liveState.view.x - (liveState.desktopBounds?.left || 0),
                  originY: liveState.view.y - (liveState.desktopBounds?.top || 0),
                }
              : desktopSnapshot && snapshotView.zoom !== 1
                ? {
                    scale: snapshotView.zoom,
                    originX:
                      (-snapshotView.scrollX * desktopSnapshot.pixelWidth) / desktopSnapshot.width,
                    originY:
                      (-snapshotView.scrollY * desktopSnapshot.pixelHeight) /
                      desktopSnapshot.height,
                  }
                : null
          }
        />
      )}
      <main className="canvas-host" ref={canvasHost} aria-label={t('canvas.aria')}>
        {ready && (
          <Excalidraw
            onExcalidrawAPI={(value) => {
              setApi(value);
              if (desktop?.isTest) window.__inkdeskAPI = value;
            }}
            initialData={
              initialData || {
                appState: {
                  ...fixedViewport,
                  viewBackgroundColor: 'transparent',
                  ...styleDefaults.current,
                  activeTool: { type: 'arrow', customType: null, locked: true },
                },
              }
            }
            onChange={changed}
            onScrollChange={lockCanvasViewport}
            langCode="en"
            theme="light"
            name={name}
            autoFocus
            handleKeyboardGlobally={
              !staticImage && !manualsVisible && liveState?.mode !== 'LIVE_ZOOM_INTERACT'
            }
            viewModeEnabled={Boolean(selecting || capturing || zoomImage)}
            aiEnabled={false}
            validateEmbeddable={false}
          />
        )}
      </main>
      {spotlightOn && !selecting && !capturing && !zoomImage && !staticImage && (
        <Spotlight settings={spotlight} />
      )}
      {!staticImage && <ListingPreview listing={listing} />}
      {!staticImage && listing.active && controlsVisible && (
        <aside className="listing-inspector-host">
          <ListingInspector
            api={api}
            items={listing.items}
            next={listing.next}
            settings={listing.settings}
            sourceColor={listing.sourceColor}
            onSettingsChange={listing.updateSettings}
            onNotes={() => setPanel(panel === 'listing-notes' ? null : 'listing-notes')}
            smart={<SmartListingPanel listing={listing} />}
          />
        </aside>
      )}
      {!staticImage && !desktopInteracting && (
        <button
          className="property-panel-toggle"
          aria-label={propertiesVisible ? t('props.hide') : t('props.show')}
          title={propertiesVisible ? t('props.hide') : t('props.show')}
          aria-expanded={propertiesVisible}
          onClick={toggleProperties}
        >
          <Icon type="sidebar" />
        </button>
      )}
      {liveState?.mode === 'LIVE_ZOOM_PAN' && (
        <div
          className="live-pan-surface"
          aria-label={t('live.panAria')}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            desktop.liveZoom('pan-start').catch((error) => setZoomError(error.message));
          }}
          onPointerUp={() =>
            desktop.liveZoom('pan-end').catch((error) => setZoomError(error.message))
          }
          onPointerCancel={() =>
            desktop.liveZoom('pan-end').catch((error) => setZoomError(error.message))
          }
        />
      )}
      {miniFolded && (
        <button
          type="button"
          className="dock-mini-button"
          title={t('dockView.open') + ' · ' + miniTool.label}
          aria-label={t('dockView.open') + ' · ' + miniTool.label}
          onClick={() => setMiniOpen(true)}
        >
          <Icon type={miniTool.icon} />
        </button>
      )}
      <div
        className={`dock-position ${panelAbove && !mini ? 'panel-above' : ''} ${mini ? 'is-mini' : ''}`}
        style={mini ? undefined : { left: position.x, top: position.y }}
        hidden={miniFolded}
      >
        <nav
          className={`floating-dock ${collapsed ? 'collapsed' : ''}`}
          ref={dock}
          aria-label={t('dock.nav')}
          onContextMenu={(event) => event.preventDefault()}
        >
          {!collapsed && (
            <div className="tool-row">
              <div
                className="dock-grip"
                role="button"
                tabIndex={0}
                aria-label={t('dock.drag')}
                title={t(mini ? 'dock.gripTitleMini' : 'dock.gripTitle')}
                onPointerDown={mini ? undefined : beginDrag}
                onPointerMove={mini ? undefined : moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onKeyDown={(e) => {
                  const delta = {
                    ArrowLeft: [-20, 0],
                    ArrowRight: [20, 0],
                    ArrowUp: [0, -20],
                    ArrowDown: [0, 20],
                  }[e.key];
                  if (delta && !mini) {
                    e.preventDefault();
                    setPosition(clamp({ x: position.x + delta[0], y: position.y + delta[1] }));
                  }
                }}
              >
                <Icon type="grip" />
              </div>
              {/* Drawing tools (Listing sits before Eraser), then More. */}
              <div className="drawing-tools">
                {tools
                  .filter(([type]) => type !== PRESENT_TOOL)
                  .map(([type, key]) => (
                    <React.Fragment key={type}>
                      {type === 'eraser' && showItem('listing') && (
                        <button
                          className={`tool-button has-shortcut listing-tool ${listing.active && !passThrough ? 'active' : ''}`}
                          style={accentStyle('listing')}
                          title={t('tool.listing') + ' · N / Shift+L'}
                          aria-label={t('tool.listing')}
                          aria-pressed={listing.active && !passThrough}
                          onClick={startListing}
                        >
                          <Icon type="listing" />
                          <kbd className="tool-shortcut" aria-hidden="true">
                            ⇧ L
                          </kbd>
                        </button>
                      )}
                      {showItem(type) && toolButton(type, key)}
                    </React.Fragment>
                  ))}
              </div>
              {showItem('moreTools') && (
                <button
                  className={`tool-button more-tools ${panel === 'tools' ? 'active' : ''}`}
                  title={t('dock.moreTools')}
                  aria-label={t('dock.moreTools')}
                  aria-expanded={panel === 'tools'}
                  aria-controls="inkdesk-options"
                  onClick={() => setPanel(panel === 'tools' ? null : 'tools')}
                >
                  <Icon type="moreVertical" />
                </button>
              )}
              {/* Presentation: laser pointer, spotlight, fading ink. */}
              {['laser', 'spotlight', 'fadingInk'].some(showItem) && (
                <span className="separator" aria-hidden="true" />
              )}
              {showItem('laser') && toolButton('laser', laserKey)}
              {showItem('spotlight') && (
                <button
                  className={`tool-button has-shortcut spotlight-tool ${spotlightOn ? 'active' : ''}`}
                  title={t('dock.spotlightTitle')}
                  aria-label={t('dock.spotlight')}
                  aria-pressed={spotlightOn}
                  onClick={() => setSpotlightOn((on) => !on)}
                >
                  <Icon type="spotlight" />
                  <kbd className="tool-shortcut" aria-hidden="true">
                    S
                  </kbd>
                </button>
              )}
              {showItem('fadingInk') && (
                <button
                  className={`tool-button has-shortcut fading-ink-tool ${fadingOn ? 'active' : ''}`}
                  title={t('dock.fadingInkTitle', { s: fading.holdMs / 1000 })}
                  aria-label={t('dock.fadingInk')}
                  aria-pressed={fadingOn}
                  onClick={() => setFadingOn((on) => !on)}
                >
                  <Icon type="fadingInk" />
                  <kbd className="tool-shortcut" aria-hidden="true">
                    ⇧ F
                  </kbd>
                </button>
              )}
              {/* Capture: screenshot, screen recording. */}
              {(showItem('screenshot') || (showItem('record') && recording.supported)) && (
                <span className="separator" aria-hidden="true" />
              )}
              {showItem('screenshot') && (
                <button
                  ref={zoomTrigger}
                  className="tool-button screenshot-tool"
                  title={t('dock.screenshotTitle')}
                  aria-label={t('dock.screenshot')}
                  onClick={() => beginScreenshot()}
                >
                  <Icon type="screenshot" />
                </button>
              )}
              {showItem('record') && recording.supported && (
                <button
                  className={`tool-button record-tool ${recordingLive ? 'active is-recording' : ''}`}
                  title={t(recordingLive ? 'dock.recordStop' : 'dock.recordTitle')}
                  aria-label={t(recordingLive ? 'dock.recordStop' : 'dock.record')}
                  aria-pressed={recordingLive}
                  disabled={recording.status === 'starting' || recording.status === 'saving'}
                  onClick={recording.toggle}
                >
                  <Icon type={recordingLive ? 'recordStop' : 'record'} />
                  {recordingLive && (
                    <span className="record-elapsed">{formatElapsed(recording.elapsed)}</span>
                  )}
                </button>
              )}
              {(showItem('undo') || showItem('redo')) && <span className="separator" />}
              {showItem('undo') && (
                <button
                  className="icon-button history-button has-shortcut"
                  title={t('dock.undo') + ' · Ctrl+Z'}
                  onClick={() => history(false)}
                >
                  <Icon type="undo" />
                </button>
              )}
              {showItem('redo') && (
                <button
                  className="icon-button history-button has-shortcut"
                  title={t('dock.redo') + ' · Ctrl+Shift+Z'}
                  onClick={() => history(true)}
                >
                  <Icon type="redo" />
                </button>
              )}
              {showItem('clearAll') && (
                <>
                  <span className="separator" aria-hidden="true" />
                  <button
                    className="icon-button clear-all"
                    aria-label={t('dock.clearAll')}
                    title={t('dock.clearAllTitle', { key: formatAccelerator(appKeys.clearAll) })}
                    onClick={clearAll}
                  >
                    <Icon type="trash" />
                  </button>
                </>
              )}
            </div>
          )}
        </nav>
        {(recording.status === 'saving' || recording.result) && !panel && (
          <div
            className={`record-status ${recording.result?.error ? 'is-error' : ''}`}
            role={recording.result?.error ? 'alert' : 'status'}
          >
            {recording.status === 'saving' ? (
              t('record.saving')
            ) : recording.result.error ? (
              t('record.failed', { message: recording.result.error })
            ) : (
              <>
                <span>{t('record.saved', { name: recording.result.name })}</span>
                <button type="button" onClick={() => recording.open(false)}>
                  {t('record.open')}
                </button>
                <button type="button" onClick={() => recording.open(true)}>
                  {t('record.reveal')}
                </button>
              </>
            )}
            {recording.result && (
              <button
                type="button"
                className="record-status-close"
                aria-label={t('record.dismiss')}
                onClick={recording.dismiss}
              >
                <Icon type="close" size={12} />
              </button>
            )}
          </div>
        )}
        {menuHint && !panel && (
          <div className="dock-menu-hint" role="status" onClick={dismissMenuHint}>
            {t('dock.menuHint')}
          </div>
        )}
        {panel && (!desktopInteracting || panel !== 'listing-notes') && (
          <section
            ref={floatingPanel}
            style={{ right: 'auto', bottom: 'auto' }}
            id="inkdesk-options"
            className={`floating-panel panel-${panel}`}
            aria-label={
              panel === 'help'
                ? t('panel.settings')
                : panel === 'tools'
                  ? t('panel.moreTools')
                  : panel === 'listing-notes'
                    ? t('panel.listingNotes')
                    : t('panel.settings')
            }
          >
            {panel === 'listing-notes' && (
              <ListingNotes api={api} items={listing.items} onClose={() => setPanel(null)} />
            )}
            {panel === 'tools' && (
              <>
                <div className="panel-title">{t('panel.moreTools').toUpperCase()}</div>
                <div className="menu-grid extra-tools">
                  {extraTools.map(([type, key]) => (
                    <button
                      key={type}
                      className={active === type && !passThrough ? 'active' : ''}
                      style={accentStyle(type)}
                      aria-label={t('tool.' + type)}
                      aria-pressed={active === type && !passThrough}
                      title={t('tool.' + type) + ' · ' + key}
                      onClick={() => selectTool(type)}
                    >
                      <Icon type={type} />
                      <span>{t('tool.' + type)}</span>
                      <kbd>{key}</kbd>
                    </button>
                  ))}
                </div>
              </>
            )}
            {panel === 'help' && (
              <SettingsSheet
                version={__INKDESK_VERSION__}
                onClose={() => setPanel(null)}
                sections={[
                  {
                    id: 'language',
                    icon: 'languages',
                    label: t('settings.language'),
                    content: (
                      <div
                        className="language-switch"
                        role="radiogroup"
                        aria-label={t('settings.language')}
                      >
                        {LANGUAGES.map(({ code, label }) => (
                          <button
                            key={code}
                            type="button"
                            role="radio"
                            lang={code}
                            aria-checked={language === code}
                            onClick={() => setLanguage(code)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    ),
                  },
                  {
                    id: 'toolbar',
                    icon: 'layout',
                    label: t('dockView.title'),
                    content: (
                      <>
                        <div
                          className="zoom-mode-switch dock-view-switch"
                          role="radiogroup"
                          aria-label={t('dockView.title')}
                        >
                          {DOCK_VIEWS.map((view) => (
                            <button
                              key={view}
                              type="button"
                              role="radio"
                              className="setting-switch"
                              aria-checked={dockView.view === view}
                              onClick={() => changeDockView({ ...dockView, view })}
                            >
                              <Icon
                                type={
                                  view === 'full' ? 'expand' : view === 'mini' ? 'collapse' : 'grid'
                                }
                                size={18}
                              />
                              <span className="setting-switch-text">
                                <strong>{t('dockView.' + view)}</strong>
                                <small>{t('dockView.' + view + 'Hint')}</small>
                              </span>
                            </button>
                          ))}
                        </div>
                        {dockView.view === 'custom' && (
                          <div
                            className="dock-item-list"
                            role="group"
                            aria-label={t('dockView.customItems')}
                          >
                            <p>{t('dockView.customItems')}</p>
                            {DOCK_ITEMS.map(([id, icon, labelKey]) => (
                              <button
                                key={id}
                                type="button"
                                role="switch"
                                aria-checked={dockView.custom.includes(id)}
                                onClick={() => changeDockView(toggleDockItem(dockView, id))}
                              >
                                <Icon type={icon} size={16} />
                                <span>{t(labelKey)}</span>
                                <span className="switch-track" aria-hidden="true">
                                  <span className="switch-thumb" />
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ),
                  },
                  {
                    id: 'display',
                    icon: 'eye',
                    label: t('settings.display'),
                    content: (
                      <>
                        <button
                          type="button"
                          role="switch"
                          className="setting-switch"
                          aria-checked={showCoordinates}
                          onClick={() => setShowCoordinates((value) => !value)}
                        >
                          <Icon type="grid" size={18} />
                          <span className="setting-switch-text">
                            <strong>{t('settings.grid')}</strong>
                            <small>{t('settings.gridHint')}</small>
                          </span>
                          <span className="switch-track" aria-hidden="true">
                            <span className="switch-thumb" />
                          </span>
                        </button>
                        <button
                          type="button"
                          role="switch"
                          className="setting-switch"
                          aria-checked={grid.on}
                          onClick={() => changeGrid({ ...grid, on: !grid.on })}
                        >
                          <Icon type="frame" size={18} />
                          <span className="setting-switch-text">
                            <strong>{t('gridLines.title')}</strong>
                            <small>{t('gridLines.hint')}</small>
                          </span>
                          <span className="switch-track" aria-hidden="true">
                            <span className="switch-thumb" />
                          </span>
                        </button>
                        {grid.on && (
                          <div
                            className="language-switch grid-size-switch"
                            role="radiogroup"
                            aria-label={t('gridLines.size')}
                          >
                            {GRID_SIZES.map((size) => (
                              <button
                                key={size}
                                type="button"
                                role="radio"
                                aria-checked={grid.size === size}
                                onClick={() => changeGrid({ ...grid, size })}
                              >
                                {size} px
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ),
                  },
                  {
                    id: 'zoom',
                    icon: 'zoom',
                    label: t('zoomMode.title'),
                    content: (
                      <div
                        className="zoom-mode-switch"
                        role="radiogroup"
                        aria-label={t('zoomMode.title')}
                      >
                        {ZOOM_MODES.map((value) => {
                          const adapter = getZoomAdapter(value);
                          return (
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              className="setting-switch"
                              aria-checked={zoomMode === value}
                              disabled={zoomModeBusy || adapter.comingSoon}
                              onClick={() => chooseZoomMode(value)}
                            >
                              <Icon type={adapter.icon} size={18} />
                              <span className="setting-switch-text">
                                <strong>{t(adapter.labelKey)}</strong>
                                <small>{t(adapter.hintKey)}</small>
                              </span>
                              {adapter.comingSoon && (
                                <span className="coming-soon-badge">
                                  {t('zoomMode.comingSoon')}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ),
                  },
                  {
                    id: 'presentation',
                    icon: 'laser',
                    label: t('settings.presentation'),
                    content: (
                      <>
                        <h3 className="settings-heading">{t('fadingInk.title')}</h3>
                        <div
                          className="language-switch fading-ink-switch"
                          role="radiogroup"
                          aria-label={t('fadingInk.hold')}
                        >
                          {FADE_HOLD_OPTIONS.map((ms) => (
                            <button
                              key={ms}
                              type="button"
                              role="radio"
                              aria-checked={fading.holdMs === ms}
                              onClick={() => setFading({ holdMs: ms })}
                            >
                              {t('fadingInk.seconds', { s: ms / 1000 })}
                            </button>
                          ))}
                        </div>
                        <h3 className="settings-heading">{t('spotlight.title')}</h3>
                        {[
                          ['size', SPOTLIGHT_SIZES],
                          ['dim', SPOTLIGHT_DIMS],
                        ].map(([field, values]) => (
                          <div
                            key={field}
                            className="language-switch spotlight-switch"
                            role="radiogroup"
                            aria-label={t('spotlight.' + field)}
                          >
                            {Object.keys(values).map((value) => (
                              <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={spotlight[field] === value}
                                onClick={() => setSpotlight({ [field]: value })}
                              >
                                {t(`spotlight.${field}.${value}`)}
                              </button>
                            ))}
                          </div>
                        ))}
                      </>
                    ),
                  },
                  {
                    id: 'updates',
                    icon: 'download',
                    label: t('updates.title'),
                    heading: false,
                    content: <UpdateSettings desktop={desktop} />,
                  },
                  {
                    id: 'shortcuts',
                    icon: 'keyboard',
                    label: t('settings.shortcuts'),
                    content: (
                      <>
                        <p>{t('settings.shortcutsHint')}</p>
                        <ShortcutSettings desktop={desktop} />
                      </>
                    ),
                  },
                  {
                    id: 'keys',
                    icon: 'help',
                    label: t('settings.drawingKeys'),
                    content: (
                      <>
                        <dl>
                          <dt>{t('help.zoomKey')}</dt>
                          <dd>{t('help.zoom')}</dd>
                          <dt>{t('help.panKey')}</dt>
                          <dd>{t('help.pan')}</dd>
                          <dt>Shift L</dt>
                          <dd>{t('help.listing')}</dd>
                          <dt>V · P · R · D · O · A · K · L · T · E</dt>
                          <dd>{t('help.tools')}</dd>
                          <dt>B · F · 9 · Shift X</dt>
                          <dd>{t('help.extraTools')}</dd>
                          <dt>{t('help.radialKey')}</dt>
                          <dd>{t('help.radial')}</dd>
                          <dt>Ctrl S / Ctrl O</dt>
                          <dd>{t('help.file')}</dd>
                          <dt>Ctrl Z / Ctrl Shift Z</dt>
                          <dd>{t('help.undo')}</dd>
                        </dl>
                        <p>{t('help.footer')}</p>
                        <LiveZoomShortcuts
                          desktop={desktop}
                          state={liveState}
                          snapshotOnly={getZoomAdapter('live').comingSoon}
                        />
                      </>
                    ),
                  },
                ]}
              />
            )}
          </section>
        )}
        {passThrough && !panel && (
          <div className="pass-hint">
            {t('passHint.title')}{' '}
            <span>{t('passHint.back', { key: formatAccelerator(appKeys.drawOn) })}</span>
          </div>
        )}
      </div>
      {selecting && (
        <div
          className={`region-selector shot-mode-${shot.mode} ${frozen ? 'is-frozen' : ''}`}
          aria-label={t('region.aria')}
          onPointerDown={shotPointerDown}
          onPointerMove={shotPointerMove}
          onPointerUp={shotPointerUp}
          onPointerCancel={() => {
            zoomStart.current = null;
            setSelection(null);
            setLasso(null);
          }}
        >
          {frozen && <div className="snip-frozen" ref={frozenHost} aria-hidden="true" />}
          <svg
            className="snip-dim"
            width="100%"
            height="100%"
            viewBox={`0 0 ${innerWidth} ${innerHeight}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={dimPath(
                innerWidth,
                innerHeight,
                shot.mode === 'lasso' ? lasso : shot.mode === 'full' ? null : shotPreview,
              )}
              fillRule="evenodd"
              className={shot.mode === 'full' ? 'is-clear' : ''}
            />
            {lasso?.length > 1 && (
              <polyline
                className="snip-lasso"
                points={lasso.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            )}
          </svg>
          <ScreenshotPanel
            settings={shot}
            onChange={changeShot}
            onCapture={() => finishFrozenSnip(fullShotRect())}
            onCancel={closeZoom}
            hideKey={formatAccelerator(appKeys.hide)}
            windowsAvailable={!desktop?.captureRegion || Boolean(desktop?.listSnipWindows)}
          />
          {shotPreview && (
            <div
              className={`region-box ${shot.mode !== 'rect' ? 'is-preset' : ''} ${shot.mode === 'window' ? 'is-window' : ''}`}
              style={{
                left: shotPreview.x,
                top: shotPreview.y,
                width: shotPreview.width,
                height: shotPreview.height,
              }}
            >
              <span>
                {Math.round(shotPreview.width)} × {Math.round(shotPreview.height)} px
              </span>
            </div>
          )}
        </div>
      )}
      {capturing && (
        <div className="zoom-backdrop">
          <div className="capture-loading" role="status">
            {t('capture.loading')}
          </div>
        </div>
      )}
      {zoomImage && (
        <div
          className="zoom-backdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) closeZoom();
          }}
        >
          <section
            className="zoom-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('zoom.aria')}
            ref={zoomDialog}
          >
            <header className="zoom-header">
              <span className="zoom-mark">
                <Icon type="zoom" />
              </span>
              <div>
                <strong>{t('zoom.title')}</strong>
                <p>
                  {t('zoom.info', {
                    w: Math.round(zoomImage.width),
                    h: Math.round(zoomImage.height),
                  })}
                </p>
              </div>
              <div className="zoom-controls">
                <button
                  title={t('zoom.out')}
                  aria-label={t('zoom.out')}
                  disabled={zoomScale <= 0.5}
                  onClick={() => setZoomScale((v) => Math.max(0.5, v - 0.25))}
                >
                  <Icon type="minus" />
                </button>
                <output aria-label={t('zoom.level')}>{Math.round(zoomScale * 100)}%</output>
                <button
                  title={t('zoom.in')}
                  aria-label={t('zoom.in')}
                  disabled={zoomScale >= 8}
                  onClick={() => setZoomScale((v) => Math.min(8, v + 0.25))}
                >
                  <Icon type="plus" />
                </button>
                <span className="separator" />
                <button
                  title={t('zoom.actual')}
                  onClick={() =>
                    setZoomScale(
                      Math.min(
                        8,
                        Math.max(
                          0.5,
                          zoomImage.pixelWidth / (zoomImage.width * (window.devicePixelRatio || 1)),
                        ),
                      ),
                    )
                  }
                >
                  1:1
                </button>
                <button
                  className="fit-button"
                  title={t('zoom.fit')}
                  onClick={() => setZoomScale(fitZoom(zoomImage))}
                >
                  <Icon type="fit" />
                  <span>{t('zoom.fit')}</span>
                </button>
                <button
                  className="zoom-close"
                  aria-label={t('zoom.close')}
                  title={t('zoom.close')}
                  onClick={closeZoom}
                >
                  <Icon type="close" />
                </button>
              </div>
            </header>
            <div
              className="zoom-viewport"
              ref={zoomViewport}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                pan.current = { x: e.clientX, y: e.clientY, offset: zoomOffset };
              }}
              onPointerMove={(e) => {
                if (pan.current)
                  setZoomOffset(
                    clampZoomOffset({
                      x: pan.current.offset.x + e.clientX - pan.current.x,
                      y: pan.current.offset.y + e.clientY - pan.current.y,
                    }),
                  );
              }}
              onPointerUp={() => {
                pan.current = null;
              }}
              onPointerCancel={() => {
                pan.current = null;
              }}
            >
              <div
                className="zoom-image-wrap"
                style={{ '--pan-x': `${zoomOffset.x}px`, '--pan-y': `${zoomOffset.y}px` }}
              >
                <SharpZoomImage image={zoomImage} scale={zoomScale} onError={setZoomError} />
              </div>
            </div>
            <footer className="zoom-footer">
              <span>{t('zoom.footer', { w: zoomImage.pixelWidth, h: zoomImage.pixelHeight })}</span>
              <div className="zoom-footer-actions">
                <button
                  onClick={() => {
                    setStaticImage(zoomImage);
                    setZoomImage(null);
                  }}
                >
                  {t('zoom.draw')}
                </button>
                <button disabled={savingZoom} onClick={saveZoom}>
                  {savingZoom ? t('capture.saving') : t('zoom.savePng')}
                </button>
                <button onClick={() => beginScreenshot(true)}>{t('zoom.another')}</button>
              </div>
            </footer>
          </section>
        </div>
      )}
      {staticImage && (
        <StaticCapture
          key={captureKey(staticImage)}
          onApiChange={(value) => {
            staticEditorRef.current = value;
          }}
          image={staticImage}
          desktop={desktop}
          propertiesVisible={propertiesVisible}
          controlsAvailable={!desktopInteracting}
          onToggleProperties={toggleProperties}
          onClose={() => {
            setStaticImage(null);
            desktop?.startDrawing?.();
          }}
        />
      )}
      {radial && !staticImage && !manualsOpen && (
        <RadialToolMenu
          at={radial}
          active={listing.active ? 'listing' : active}
          onPick={pickRadial}
          onClose={closeRadial}
        />
      )}
      {manualsOpen && (
        <Suspense fallback={null}>
          <ManualsLayer hidden={manualsAway} onClose={closeManuals} onCapture={captureForManual} />
        </Suspense>
      )}
      {zoomError && (
        <div className="zoom-error" role="alert">
          <span>{zoomError}</span>
          <button aria-label={t('error.dismiss')} onClick={() => setZoomError(null)}>
            <Icon type="close" />
          </button>
        </div>
      )}
    </div>
  );
}
