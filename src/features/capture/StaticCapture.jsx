import { ListingNotes } from '../listing/ListingNotes.jsx';
import { activateListing, useListing } from '../listing/listing.js';
import ListingPreview from '../listing/ListingPreview.jsx';
import SmartListingPanel from '../listing/smart/SmartListingPanel.jsx';
import ListingInspector from '../tool-settings/ToolSettingsInspector.jsx';
import { exportToBlob } from '../drawing/export.js';
import React, { useEffect, useRef, useState } from 'react';
import {
  CaptureUpdateAction,
  Excalidraw,
  loadFromBlob,
  convertToExcalidrawElements,
  sceneCoordsToViewportCoords,
  viewportCoordsToSceneCoords,
} from '@excalidraw/excalidraw';
import { t, useLanguage } from '../../shared/i18n/index.js';
import Icon from '../../shared/ui/Icon.jsx';
import { tools, extraTools, toolForKeyEvent } from '../toolbar/toolbarConfig.js';
import { blobToBase64 } from './snip.js';
import { readDrawingStyles } from '../drawing/drawingStyle.js';

// Canvas behind the frozen image: the blueprint tint of the main UI.
const EDITOR_BACKGROUND = '#e8eef9';

export default function StaticCapture({
  image,
  onClose,
  desktop,
  propertiesVisible = true,
  controlsAvailable = true,
  onToggleProperties,
  onApiChange,
  // Manual CMS screenshot editing: { title, elements, files, onDone, onCancel,
  // doneLabel, cancelLabel }. The capture is the screenshot, `elements` its
  // drawings (scene units = image.width × image.height). Done returns the
  // edited drawings; crop/copy/save are not offered.
  manual = null,
}) {
  useLanguage();
  const [initial, setInitial] = useState(null),
    [api, setApi] = useState(null),
    [initialized, setInitialized] = useState(false),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false),
    [pan, setPan] = useState(false),
    [notice, setNotice] = useState(''),
    // Mirrors of the editor state for the dock (same dock as the main UI).
    [activeTool, setActiveTool] = useState('freedraw'),
    [zoomLevel, setZoomLevel] = useState(1),
    [moreTools, setMoreTools] = useState(false);
  // Snipping Tool style crop: the exported area, in scene (capture DIP) units.
  const fullBounds = { x: 0, y: 0, width: image.width, height: image.height };
  const [crop, setCrop] = useState(null),
    [cropping, setCropping] = useState(false),
    [cropDrag, setCropDrag] = useState(null),
    [, setViewTick] = useState(0);
  const bounds = crop || fullBounds;
  const editorHost = useRef(null);
  useEffect(() => {
    onApiChange?.(api);
    return () => onApiChange?.(null);
  }, [api]);
  const [listingPanel, setListingPanel] = useState(false);
  const listing = useListing(api, editorHost, {
    enabled: !pan && controlsAvailable,
    onPlace: () => setListingPanel(false),
  });
  useEffect(() => {
    if (!controlsAvailable)
      api?.updateScene({ appState: { openPopup: null }, captureUpdate: CaptureUpdateAction.NEVER });
  }, [api, controlsAvailable]);
  const startListing = () => {
    desktop?.startDrawing?.();
    setPan(false);
    if (!propertiesVisible) onToggleProperties?.();
    activateListing(api, editorHost.current);
    setListingPanel(false);
  };
  const captureOffsets = () => {
    let offsets = api?.getViewportOffsets() || { top: 24, right: 24, bottom: 24, left: 24 };
    const host = editorHost.current?.getBoundingClientRect();
    // Keep the image clear of the floating dock at the top.
    const dock = editorHost.current?.parentElement?.querySelector('.capture-dock');
    if (host && dock)
      offsets = {
        ...offsets,
        top: Math.max(offsets.top || 0, dock.getBoundingClientRect().bottom - host.top + 16),
      };
    const inspector = editorHost.current?.querySelector('.capture-listing-inspector');
    if (host && inspector) {
      const bounds = inspector.getBoundingClientRect();
      return { ...offsets, left: Math.max(offsets.left || 0, bounds.right - host.left + 24) };
    }
    return offsets;
  };
  const held = useRef(false),
    view = useRef({ zoom: { value: 1 }, scrollX: 0, scrollY: 0 });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (image.restoredScene) {
        const restored = await loadFromBlob(
          new Blob([image.restoredScene], { type: 'application/json' }),
        );
        if (!cancelled)
          setInitial({
            ...restored,
            appState: { ...restored.appState, viewBackgroundColor: EDITOR_BACKGROUND },
          });
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = image.pixelWidth;
      canvas.height = image.pixelHeight;
      const context = canvas.getContext('2d');
      if (image.rgba) {
        const data = image.rgba.data || image.rgba;
        const bytes =
          data instanceof Uint8Array
            ? new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
            : Uint8ClampedArray.from(data);
        context.putImageData(new ImageData(bytes, image.pixelWidth, image.pixelHeight), 0, 0);
      } else {
        const bitmap = new Image();
        await new Promise((resolve, reject) => {
          bitmap.onload = resolve;
          bitmap.onerror = () => reject(new Error('Cannot load frozen capture'));
          bitmap.src = image.dataUrl;
        });
        context.drawImage(bitmap, 0, 0);
      }
      const dataURL = canvas.toDataURL('image/png'),
        id = 'frozen-desktop';
      const elements = convertToExcalidrawElements(
        [
          {
            type: 'image',
            id: 'capture-background',
            x: 0,
            y: 0,
            width: image.width,
            height: image.height,
            fileId: id,
            locked: true,
          },
        ],
        { regenerateIds: false },
      );
      if (!cancelled)
        setInitial({
          elements: manual ? [...elements, ...(manual.elements || [])] : elements,
          files: {
            ...(manual?.files || {}),
            [id]: { id, dataURL, mimeType: 'image/png', created: Date.now() },
          },
          appState: {
            viewBackgroundColor: EDITOR_BACKGROUND,
            currentItemFontSize: 14,
            currentItemFontFamily: 2,
            currentItemStrokeColor: '#e03131',
            currentItemStrokeWidthKey: 'medium',
            currentItemOpacity: 100,
            // Manual screenshots use the same current style as desktop drawing.
            ...(manual ? readDrawingStyles() : {}),
            activeTool: manual
              ? { type: 'selection', locked: false }
              : { type: 'freedraw', locked: true },
          },
        });
    })().catch((error) => !cancelled && setError(error.message));
    return () => {
      cancelled = true;
    };
  }, [image]);
  const applyFit = () => {
    if (!api || api.isDestroyed) return;
    api.setViewport({
      target: bounds,
      fit: 'contain',
      offsets: captureOffsets(),
      animation: false,
    });
  };
  const fitImage = applyFit;
  useEffect(() => {
    if (!api || !initialized || !editorHost.current) return;
    let frame, settledFrame;
    const fit = () => {
      editorHost.current?.style.setProperty(
        '--capture-editor-height',
        editorHost.current.clientHeight + 'px',
      );
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settledFrame);
      frame = requestAnimationFrame(() => {
        settledFrame = requestAnimationFrame(applyFit);
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(editorHost.current);
    fit();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settledFrame);
    };
  }, [
    api,
    initialized,
    image.width,
    image.height,
    propertiesVisible,
    controlsAvailable,
    listing.active,
    crop,
  ]);
  // Same tool behaviour as the main dock.
  const selectTool = (type) => {
    if (!api) return;
    setPan(false);
    setCropping(false);
    setMoreTools(false);
    api.setActiveTool({ type, locked: !['selection', 'text', 'image'].includes(type) });
    // Give keyboard focus back to the canvas so its own keys (Delete, Ctrl+Z,
    // Ctrl+A…) keep working after a dock click.
    const canvas = editorHost.current?.querySelector('.excalidraw');
    if (canvas && !canvas.contains(document.activeElement)) canvas.focus?.();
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
  const zoom = (scale) => {
    if (!api) return;
    scale = Math.max(0.25, Math.min(8, scale));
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
  // PNG of the (cropped) capture with annotations, at the capture's pixel density.
  const renderPng = async () => {
    const [frame] = convertToExcalidrawElements([{ type: 'frame', ...bounds, children: [] }]);
    const density = image.pixelWidth / image.width;
    return exportToBlob({
      elements: api.getSceneElements(),
      files: api.getFiles(),
      appState: {
        ...api.getAppState(),
        exportBackground: true,
        viewBackgroundColor: '#fff',
        exportWithDarkMode: false,
      },
      exportingFrame: frame,
      exportPadding: 0,
      mimeType: 'image/png',
      getDimensions: () => ({
        width: Math.max(1, Math.round(bounds.width * density)),
        height: Math.max(1, Math.round(bounds.height * density)),
        scale: density,
      }),
    });
  };
  const noticeTimer = useRef(null);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const showNotice = (text) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 2500);
  };
  const copy = async () => {
    if (!api || !desktop?.snipOutput) return;
    setError('');
    try {
      await desktop.snipOutput(await blobToBase64(await renderPng()), false);
      showNotice(t('capture.copied'));
    } catch (error) {
      setError(error.message);
    }
  };
  const toScene = (event) => {
    const state = api.getAppState();
    const point = viewportCoordsToSceneCoords(
      { clientX: event.clientX, clientY: event.clientY },
      state,
    );
    return {
      x: Math.max(0, Math.min(image.width, point.x)),
      y: Math.max(0, Math.min(image.height, point.y)),
    };
  };
  const normalize = (a, b) => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  });
  // Scene rect → position inside the editor host, for the crop overlays.
  const toHost = (rect) => {
    if (!api || !editorHost.current) return null;
    const state = api.getAppState(),
      host = editorHost.current.getBoundingClientRect();
    const a = sceneCoordsToViewportCoords({ sceneX: rect.x, sceneY: rect.y }, state),
      b = sceneCoordsToViewportCoords(
        { sceneX: rect.x + rect.width, sceneY: rect.y + rect.height },
        state,
      );
    return { left: a.x - host.left, top: a.y - host.top, width: b.x - a.x, height: b.y - a.y };
  };
  // Manual mode: the drawings (without the locked screenshot) and the image
  // files they use go back to the manual page.
  const done = () => {
    if (!api || !manual) return;
    const elements = api.getSceneElements().filter((e) => e.id !== 'capture-background');
    const { 'frozen-desktop': _background, ...files } = api.getFiles();
    manual.onDone({ elements, files });
  };
  const save = async () => {
    if (manual) return done();
    if (!api) return;
    setSaving(true);
    setError('');
    try {
      const blob = await renderPng();
      await desktop.save(await blobToBase64(blob), 'InkDesk-capture-annotated', 'png');
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <section
      className={`static-capture ${listing.active ? 'listing-mode' : ''} ${listingPanel ? 'listing-notes-open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Static Capture"
      onKeyDownCapture={(event) => {
        if (event.target.closest('input,textarea,[contenteditable=true]')) return;
        if (listing.handleKey(event, { activate: startListing })) return;
        // Same tool shortcuts as the main dock, even when focus is on the dock.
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
        if (event.code === 'Space') {
          event.preventDefault();
          event.stopPropagation();
          held.current = true;
          setPan(true);
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (cropping) {
            setCropping(false);
            setCropDrag(null);
            return;
          }
          if (manual) done();
          else desktop?.hide?.().catch((error) => setError(error.message));
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          event.stopPropagation();
          save();
        }
        // Ctrl+C copies the whole snip (like Snipping Tool) unless drawings
        // are selected, in which case Excalidraw copies those elements.
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.shiftKey &&
          !event.altKey &&
          event.key.toLowerCase() === 'c' &&
          !manual &&
          api &&
          !Object.keys(api.getAppState().selectedElementIds || {}).length
        ) {
          event.preventDefault();
          event.stopPropagation();
          copy();
        }
      }}
      onKeyUpCapture={(event) => {
        if (event.code === 'Space') {
          held.current = false;
          setPan(false);
        }
      }}
      onBlur={() => {
        held.current = false;
        setPan(false);
      }}
    >
      {/* Same dock as the main UI (markup, classes, icons, shortcuts). */}
      <div className="dock-position capture-dock-position">
        <nav className="floating-dock capture-dock" aria-label={t('capture.title')}>
          <div className="dock-header">
            <div className="drag-handle capture-dock-title">
              <span className="logo">
                <Icon type="image" />
              </span>
              <strong>InkDesk</strong>
              <span className="live-dot" />
              <span className="mode-label">{manual ? manual.title : t('capture.title')}</span>
            </div>
            <div className="header-actions">
              <button
                className="icon-button"
                title={t('zoom.out')}
                aria-label={t('zoom.out')}
                onClick={() => zoom(view.current.zoom.value / 1.25)}
              >
                <Icon type="minus" />
              </button>
              <button
                className="capture-zoom-level"
                title="100%"
                aria-label={t('zoom.level')}
                onClick={() => zoom(1)}
              >
                {Math.round(zoomLevel * 100)}%
              </button>
              <button
                className="icon-button"
                title={t('zoom.in')}
                aria-label={t('zoom.in')}
                onClick={() => zoom(view.current.zoom.value * 1.25)}
              >
                <Icon type="plus" />
              </button>
              <button
                className="icon-button"
                title={t('capture.fit')}
                aria-label={t('capture.fit')}
                disabled={!initialized}
                onClick={fitImage}
              >
                <Icon type="fit" />
              </button>
              <span className="separator" />
              {controlsAvailable && (
                <button
                  className={`icon-button ${propertiesVisible ? 'active' : ''}`}
                  title={propertiesVisible ? t('props.hide') : t('props.show')}
                  aria-label={propertiesVisible ? t('props.hide') : t('props.show')}
                  aria-pressed={propertiesVisible}
                  onClick={() => {
                    api?.updateScene({ appState: { openPopup: null } });
                    onToggleProperties?.();
                  }}
                >
                  <Icon type="sidebar" />
                </button>
              )}
              {!manual && (
                <button
                  className={`icon-button ${cropping ? 'active' : ''}`}
                  title={t('capture.crop') + ' — ' + t('capture.cropHint')}
                  aria-label={t('capture.crop')}
                  aria-pressed={cropping}
                  disabled={!api}
                  onClick={() => {
                    setPan(false);
                    setCropDrag(null);
                    setCropping((value) => !value);
                  }}
                >
                  <Icon type="crop" />
                </button>
              )}
              {crop && (
                <button
                  className="icon-button"
                  title={t('capture.uncrop')}
                  aria-label={t('capture.uncrop')}
                  onClick={() => {
                    setCrop(null);
                    setCropping(false);
                  }}
                >
                  <Icon type="maximize" />
                </button>
              )}
              {!manual && desktop?.snipOutput && (
                <button
                  className="icon-button"
                  title={t('capture.copy') + ' · Ctrl+C'}
                  aria-label={t('capture.copy')}
                  disabled={!api}
                  onClick={copy}
                >
                  <Icon type="copy" />
                </button>
              )}
              {manual ? (
                <>
                  <button
                    className="icon-button close-button"
                    title={manual.cancelLabel}
                    aria-label={manual.cancelLabel}
                    onClick={manual.onCancel}
                  >
                    <Icon type="close" />
                  </button>
                  <span className="separator" />
                  <button
                    className="icon-button capture-done"
                    title={manual.doneLabel + ' · Esc'}
                    aria-label={manual.doneLabel}
                    disabled={!api}
                    onClick={done}
                  >
                    <Icon type="check" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="icon-button"
                    title={(saving ? t('capture.saving') : t('capture.save')) + ' · Ctrl+S'}
                    aria-label={t('capture.save')}
                    disabled={!api || saving}
                    onClick={save}
                  >
                    <Icon type="save" />
                  </button>
                  <span className="separator" />
                  <button
                    className="icon-button close-button"
                    title={t('capture.close')}
                    aria-label={t('capture.close')}
                    onClick={onClose}
                  >
                    <Icon type="close" />
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="tool-row">
            <div className="drawing-tools">
              {tools.map(([type, key]) => {
                const label = t('tool.' + type);
                const on = !pan && !cropping && !listing.active && activeTool === type;
                return (
                  <React.Fragment key={type}>
                    {type === 'eraser' && (
                      <button
                        className={`tool-button has-shortcut listing-tool ${listing.active ? 'active' : ''}`}
                        title={t('tool.listing') + ' · N / Shift+L'}
                        aria-label={t('tool.listing')}
                        aria-pressed={listing.active}
                        disabled={!api}
                        onClick={startListing}
                      >
                        <Icon type="listing" />
                        <kbd className="tool-shortcut" aria-hidden="true">
                          ⇧ L
                        </kbd>
                      </button>
                    )}
                    <button
                      className={`tool-button has-shortcut ${on ? 'active' : ''}`}
                      title={`${label} · ${key}`}
                      aria-label={label}
                      aria-pressed={on}
                      disabled={!api}
                      onClick={() => selectTool(type)}
                    >
                      <Icon type={type === 'freedraw' ? 'pen' : type} />
                      <kbd className="tool-shortcut" aria-hidden="true">
                        {key}
                      </kbd>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            <button
              className={`tool-button more-tools ${moreTools ? 'active' : ''}`}
              title={t('dock.moreTools')}
              aria-label={t('dock.moreTools')}
              aria-expanded={moreTools}
              onClick={() => setMoreTools((value) => !value)}
            >
              <Icon type="moreVertical" />
            </button>
            <span className="separator" aria-hidden="true" />
            <button
              className={`tool-button ${pan ? 'active' : ''}`}
              title={t('capture.pan') + ' · Space'}
              aria-label={t('capture.pan')}
              aria-pressed={pan}
              onClick={() => {
                setCropping(false);
                setPan((value) => !value);
              }}
            >
              <Icon type="pan" />
            </button>
            <span className="separator" />
            <button
              className="icon-button history-button"
              title={t('dock.undo') + ' · Ctrl+Z'}
              aria-label={t('dock.undo')}
              onClick={() => history(false)}
            >
              <Icon type="undo" />
            </button>
            <button
              className="icon-button history-button"
              title={t('dock.redo') + ' · Ctrl+Shift+Z'}
              aria-label={t('dock.redo')}
              onClick={() => history(true)}
            >
              <Icon type="redo" />
            </button>
          </div>
        </nav>
        {moreTools && (
          <section
            className="floating-panel panel-tools capture-more-tools"
            aria-label={t('panel.moreTools')}
          >
            <div className="panel-title">{t('panel.moreTools').toUpperCase()}</div>
            <div className="menu-grid extra-tools">
              {extraTools.map(([type, key]) => (
                <button
                  key={type}
                  className={activeTool === type && !pan ? 'active' : ''}
                  aria-label={t('tool.' + type)}
                  aria-pressed={activeTool === type && !pan}
                  title={t('tool.' + type) + ' · ' + key}
                  onClick={() => selectTool(type)}
                >
                  <Icon type={type} />
                  <span>{t('tool.' + type)}</span>
                  <kbd>{key}</kbd>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      {error && (
        <p className="capture-error" role="alert">
          {error}
        </p>
      )}
      {notice && !error && (
        <p className="capture-error capture-notice" role="status">
          {notice}
        </p>
      )}
      <div className="static-capture-editor" ref={editorHost}>
        {initial && (
          <Excalidraw
            initialState={{
              viewport: {
                target: { x: 0, y: 0, width: image.width, height: image.height },
                fit: 'contain',
                offsets: { ui: true },
              },
            }}
            onInitialize={() => setInitialized(true)}
            initialData={initial}
            onExcalidrawAPI={(value) => {
              setApi(value);
              if (desktop?.isTest) window.__inkdeskStaticAPI = value;
            }}
            onChange={(_elements, state) => {
              const previous = view.current;
              view.current = state;
              setActiveTool(state.activeTool?.type || 'selection');
              setZoomLevel(state.zoom?.value || 1);
              // The crop overlays follow the camera.
              if (
                (crop || cropping) &&
                (previous.scrollX !== state.scrollX ||
                  previous.scrollY !== state.scrollY ||
                  previous.zoom?.value !== state.zoom?.value)
              )
                setViewTick((value) => value + 1);
            }}
            handleKeyboardGlobally={false}
            autoFocus
            aiEnabled={false}
            validateEmbeddable={false}
            langCode="en"
          />
        )}
        {crop &&
          !cropping &&
          api &&
          (() => {
            const box = toHost(crop);
            return box && <div className="capture-crop-mask" style={box} />;
          })()}
        {cropping && api && (
          <div
            className="capture-crop"
            aria-label={t('capture.cropHint')}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              const start = toScene(event);
              setCropDrag({ start, rect: normalize(start, start) });
            }}
            onPointerMove={(event) => {
              if (cropDrag)
                setCropDrag({ ...cropDrag, rect: normalize(cropDrag.start, toScene(event)) });
            }}
            onPointerUp={(event) => {
              if (!cropDrag) return;
              const rect = normalize(cropDrag.start, toScene(event));
              setCropDrag(null);
              const zoom = api.getAppState().zoom.value;
              if (rect.width * zoom < 8 || rect.height * zoom < 8) return;
              setCrop(rect);
              setCropping(false);
            }}
            onPointerCancel={() => setCropDrag(null)}
          >
            {(() => {
              const box = toHost(cropDrag?.rect || bounds);
              return box && <div className="capture-crop-box" style={box} />;
            })()}
          </div>
        )}
        <ListingPreview listing={listing} />
        {listing.active && propertiesVisible && controlsAvailable && (
          <aside className="capture-listing-inspector">
            <ListingInspector
              api={api}
              items={listing.items}
              next={listing.next}
              settings={listing.settings}
              sourceColor={listing.sourceColor}
              onSettingsChange={listing.updateSettings}
              onNotes={() => setListingPanel((value) => !value)}
              smart={<SmartListingPanel listing={listing} />}
            />
          </aside>
        )}
        {listingPanel && listing.active && propertiesVisible && controlsAvailable && (
          <aside className="capture-listing-notes" aria-label={t('notes.title')}>
            <ListingNotes api={api} items={listing.items} onClose={() => setListingPanel(false)} />
          </aside>
        )}
        {pan && (
          <div
            className="capture-pan"
            aria-label={t('capture.panAria')}
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              const state = api.getAppState();
              held.current = {
                x: event.clientX,
                y: event.clientY,
                scrollX: state.scrollX,
                scrollY: state.scrollY,
                scale: state.zoom.value,
              };
            }}
            onPointerMove={(event) => {
              const start = held.current;
              if (start && typeof start === 'object')
                api.updateScene({
                  appState: {
                    scrollX: start.scrollX + (event.clientX - start.x) / start.scale,
                    scrollY: start.scrollY + (event.clientY - start.y) / start.scale,
                  },
                });
            }}
            onPointerUp={() => {
              held.current = false;
            }}
            onPointerCancel={() => {
              held.current = false;
              setPan(false);
            }}
          />
        )}
      </div>
    </section>
  );
}
