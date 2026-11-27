import { CaptureUpdateAction, serializeAsJSON, loadFromBlob } from '@excalidraw/excalidraw';
import { t } from '../../shared/i18n/index.js';

export function createSceneRecovery({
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
  // Snapshot zoom mode background: { get(), clear(), restore(value) }.
  desktopSnapshot = { get: () => null, clear() {}, restore() {} },
}) {
  const availableEditor = async () => {
    for (let i = 0; i < 100; i++) {
      if (editorRef.current) return editorRef.current;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error(t('recovery.notReady'));
  };
  const stashAndClear = async () => {
    const editor = await availableEditor(),
      capture = staticEditorRef.current;
    const mainElements = editor.getSceneElements(),
      captureElements = capture?.getSceneElements() || [];
    const frozenDesktop = desktopSnapshot.get();
    if (mainElements.length || captureElements.length || frozenDesktop) {
      const image = staticImageRef.current;
      const background = captureElements.find((element) => element.id === 'capture-background');
      const dataUrl = background ? capture.getFiles()[background.fileId]?.dataURL : null;
      const snapshot = {
        version: 1,
        removedAt: Date.now(),
        main: serializeAsJSON(
          mainElements,
          { ...editor.getAppState(), ...fixedViewport },
          editor.getFiles(),
          'local',
        ),
        capture: capture
          ? serializeAsJSON(captureElements, capture.getAppState(), capture.getFiles(), 'local')
          : null,
        image: image
          ? {
              width: image.width,
              height: image.height,
              pixelWidth: image.pixelWidth,
              pixelHeight: image.pixelHeight,
              dataUrl: dataUrl || image.dataUrl,
            }
          : null,
        desktop: frozenDesktop
          ? {
              width: frozenDesktop.width,
              height: frozenDesktop.height,
              pixelWidth: frozenDesktop.pixelWidth,
              pixelHeight: frozenDesktop.pixelHeight,
              dataUrl: frozenDesktop.canvas.toDataURL('image/png'),
            }
          : null,
      };
      await desktop.writeLastRemoved(JSON.stringify(snapshot));
    }
    clearAll();
    if (capture)
      capture.updateScene({ elements: [], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    setStaticImage(null);
    setZoomImage(null);
    setPanel(null);
    desktopSnapshot.clear();
    latest.current = serializeAsJSON(
      editor.getSceneElementsIncludingDeleted(),
      { ...editor.getAppState(), ...fixedViewport },
      editor.getFiles(),
      'local',
    );
    // The canvas is already cleared and the stash is saved; a failed autosave
    // here must not report the Esc as failed (that would keep a blank overlay
    // visible). The next autosave retries.
    try {
      await desktop.writeRecovery(latest.current);
    } catch (error) {
      notify(t('recovery.autosaveFailed', { error: error?.message || error }));
    }
  };
  const restoreRemoved = async () => {
    const editor = await availableEditor(),
      raw = await desktop.readLastRemoved();
    if (!raw) {
      notify(t('recovery.nothing'));
      return;
    }
    const snapshot = JSON.parse(raw),
      data = await loadFromBlob(new Blob([snapshot.main], { type: 'application/json' }));
    const current = editor.getSceneElementsIncludingDeleted(),
      map = new Map(current.map((element) => [element.id, element]));
    for (const element of data.elements) {
      const old = map.get(element.id);
      if (!old || old.isDeleted)
        map.set(element.id, {
          ...element,
          isDeleted: false,
          version: Math.max(element.version, old?.version || 0) + 1,
          versionNonce: Math.floor(Math.random() * 2147483647),
          updated: Date.now(),
        });
    }
    if (snapshot.desktop?.dataUrl) await desktopSnapshot.restore(snapshot.desktop);
    editor.addFiles(Object.values(data.files || {}));
    editor.updateScene({
      elements: [...map.values()],
      appState: { selectedElementIds: {} },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    if (snapshot.capture && snapshot.image) {
      const openCapture = staticEditorRef.current;
      if (openCapture?.getSceneElements().some((element) => element.id !== 'capture-background')) {
        notify(t('recovery.captureOpen'));
        return;
      }
      setStaticImage({ ...snapshot.image, restoredScene: snapshot.capture });
    }
    notify(t('recovery.done'));
  };

  return { stashAndClear, restoreRemoved };
}
