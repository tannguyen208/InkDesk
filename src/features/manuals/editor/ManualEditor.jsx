import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useMt } from '../i18n.js';
import { api } from '../api.js';
import { useManualEditor } from '../store/useManualEditor.js';
import { pageNumbers } from '../model/numbering.js';
import { findPage, findAnnotation, deleteAnnotation } from '../model/ops.js';
import { markerNumbers } from '../model/numbering.js';
import { ANNOTATION_COLORS } from '../model/schema.js';
import ConfirmDialog from '../shared/ConfirmDialog.jsx';
import { displayTitle } from '../model/format.js';
import { hrefFor } from '../router.js';
import TopBar from './TopBar.jsx';
import Outline from './Outline.jsx';
import PageCanvas from './PageCanvas.jsx';
import PropertiesPanel from './PropertiesPanel.jsx';
import TopNav from '../shared/TopNav.jsx';
import { useToast, Toast } from '../shared/Toast.jsx';

/** Manual Editor (#/manuals/:id): top bar · outline · A4 canvas · properties. */
export default function ManualEditor({ id, user }) {
  const mt = useMt();
  const editor = useManualEditor(id);
  const { manual, apply, undo, redo } = editor;
  const [selection, setSelection] = useState(null);
  const [toast, showToast] = useToast();
  // Annotation editing state shared by toolbar, canvas and properties.
  const [tool, setTool] = useState('select');
  const [color, setColor] = useState(ANNOTATION_COLORS.red);
  const [annotationSelection, setAnnotationSelection] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const pageId = selection?.kind === 'page' ? selection.id : null;
  useEffect(() => setAnnotationSelection(null), [pageId]);
  // Drop the selection when its annotation disappears (undo, delete).
  useEffect(() => {
    if (!annotationSelection?.annotationId || !manual || !pageId) return;
    const page = findPage(manual, pageId)?.page;
    if (!page || !findAnnotation(page, annotationSelection.annotationId))
      setAnnotationSelection(null);
  }, [manual, pageId, annotationSelection]);

  /** Deletes an annotation; a marker asks whether its step goes too. */
  const requestDeleteAnnotation = useCallback(
    (annotationId) => {
      const page = pageId && findPage(manual, pageId)?.page;
      const found = page && findAnnotation(page, annotationId);
      if (!found) return;
      const run = (deleteStep) => {
        setConfirm(null);
        apply((m) => deleteAnnotation(m, page.id, annotationId, { deleteStep }));
        setAnnotationSelection(null);
      };
      if (found.annotation.type !== 'marker') return run(false);
      const step = page.steps.find((s) => s.markerId === annotationId);
      if (!step) return run(false);
      setConfirm({
        title: mt('marker.deleteTitle', { n: markerNumbers(page).get(annotationId) }),
        run,
      });
    },
    [manual, pageId, apply, mt],
  );

  // Tool shortcuts V / N / R / A / T (not while typing).
  useEffect(() => {
    const keys = { v: 'select', n: 'marker', r: 'box', a: 'arrow', t: 'text' };
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !pageId) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const next = keys[event.key.toLowerCase()];
      if (next) {
        event.preventDefault();
        setTool(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageId]);

  // Start on the first content page (or the cover for an empty manual), and
  // fall back to the cover if the selected page disappears (undo of an add).
  useEffect(() => {
    if (!manual) return;
    const valid = selection && (selection.kind !== 'page' || findPage(manual, selection.id));
    if (valid) return;
    const first = manual.chapters.find((c) => c.pages.length)?.pages[0];
    setSelection(first ? { kind: 'page', id: first.id } : { kind: 'cover' });
  }, [manual, selection]);

  useEffect(() => {
    if (manual) document.title = `${displayTitle(manual) || mt('list.untitled')} · InkDesk`;
  }, [manual?.title, manual?.subtitle, mt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z always use the editor history, also inside
  // text fields (controlled inputs have no reliable native undo); typing in
  // one field within 1 s is one step.
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      const isUndo = key === 'z' && !event.shiftKey;
      const isRedo = key === 'y' || (key === 'z' && event.shiftKey);
      if (!isUndo && !isRedo) return;
      event.preventDefault();
      if (isUndo) undo();
      else redo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const numbers = useMemo(() => (manual ? pageNumbers(manual) : null), [manual]);
  const assetUrl = useCallback(
    (assetId) => (manual ? api.assetUrl(manual.id, manual.assets[assetId]) : ''),
    [manual?.id, manual?.assets], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (editor.status === 'loading')
    return (
      <>
        <TopNav user={user} />
        <main className="mc-main">
          <p className="mc-muted">{mt('editor.loading')}</p>
        </main>
      </>
    );
  if (editor.status === 'error')
    return (
      <>
        <TopNav user={user} />
        <main className="mc-main">
          <a className="mc-link" href={hrefFor({ name: 'list' })}>
            ← {mt('editor.back')}
          </a>
          <p className="mc-muted" role="alert">
            {mt('editor.notFound')}
          </p>
        </main>
      </>
    );
  if (!selection) return null;
  return (
    <div className="mc-editor">
      <TopBar
        manual={manual}
        saveState={editor.saveState}
        onRetrySave={editor.retrySave}
        undo={undo}
        redo={redo}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
      />
      <div className="mc-editor__body">
        <Outline
          manual={manual}
          numbers={numbers}
          selection={selection}
          onSelect={setSelection}
          apply={apply}
        />
        <main className="mc-editor__center" aria-label={mt('editor.canvas')}>
          <PageCanvas
            manual={manual}
            numbers={numbers}
            selection={selection}
            assetUrl={assetUrl}
            onSelect={setSelection}
            apply={apply}
            showToast={showToast}
            annotations={{
              tool,
              setTool,
              color,
              setColor,
              selection: annotationSelection,
              setSelection: setAnnotationSelection,
              requestDelete: requestDeleteAnnotation,
            }}
          />
        </main>
        <PropertiesPanel
          manual={manual}
          selection={selection}
          apply={apply}
          assetUrl={assetUrl}
          annotationSelection={annotationSelection}
          requestDeleteAnnotation={requestDeleteAnnotation}
        />
      </div>
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          confirmLabel={mt('marker.deleteWithStep')}
          secondaryLabel={mt('marker.keepStep')}
          cancelLabel={mt('list.cancel')}
          danger
          onConfirm={() => confirm.run(true)}
          onSecondary={() => confirm.run(false)}
          onCancel={() => setConfirm(null)}
        >
          {mt('marker.deleteText')}
        </ConfirmDialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
