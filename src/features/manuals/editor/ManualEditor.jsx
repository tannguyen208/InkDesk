import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { api } from '../api.js';
import { useManualEditor } from '../store/useManualEditor.js';
import { findPage } from '../model/ops.js';
import ConfirmDialog from '../shared/ConfirmDialog.jsx';
import { displayTitle } from '../model/format.js';
import { hrefFor, navigate } from '../router.js';
import { usePagination } from '../templates/document.jsx';
import Preview from '../preview/Preview.jsx';
import ExportDialog from '../export/ExportDialog.jsx';
import { validate, countIssues, issueLevels } from '../model/validate.js';
import { updateManual } from '../model/ops.js';
import TopBar from './TopBar.jsx';
import Outline from './Outline.jsx';
import PageCanvas from './PageCanvas.jsx';
import PropertiesPanel from './PropertiesPanel.jsx';
import TopNav from '../shared/TopNav.jsx';
import { useToast, Toast } from '../shared/Toast.jsx';
import { keyTarget } from '../host.js';

/**
 * Manual Editor (#/manuals/:id): top bar · outline · A4 canvas · properties.
 * Preview (#/manuals/:id/preview) is rendered by the same component, so it
 * shows the live document without a reload.
 */
export default function ManualEditor({ id, view = 'edit', user }) {
  const mt = useMt();
  const editor = useManualEditor(id);
  const { manual, apply, undo, redo } = editor;
  const [selection, setSelection] = useState(null);
  const [toast, showToast] = useToast();
  // Step highlighted on the page after "Go to page" in the Issues panel.
  const [annotationSelection, setAnnotationSelection] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [propsTab, setPropsTab] = useState('page');
  const [publishing, setPublishing] = useState(false);
  // A step to highlight once the Issues panel has switched pages.
  const pendingIssueSelection = useRef(null);
  const pageId = selection?.kind === 'page' ? selection.id : null;
  useEffect(() => {
    const pending = pendingIssueSelection.current;
    pendingIssueSelection.current = null;
    setAnnotationSelection(pending && pending.pageId === pageId ? pending.selection : null);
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
      if (view === 'preview') return;
      // The screenshot editor (Static Capture) has its own undo history.
      if (event.target.closest?.('.static-capture')) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      const isUndo = key === 'z' && !event.shiftKey;
      const isRedo = key === 'y' || (key === 'z' && event.shiftKey);
      if (!isUndo && !isRedo) return;
      event.preventDefault();
      if (isUndo) undo();
      else redo();
    };
    keyTarget().addEventListener('keydown', onKey);
    return () => keyTarget().removeEventListener('keydown', onKey);
  }, [undo, redo, view]);

  const assetUrl = useCallback(
    (assetId) => (manual ? api.assetUrl(manual.id, manual.assets[assetId]) : ''),
    [manual?.id, manual?.assets], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Real A4 pagination (hidden measuring pass): page numbers in the outline,
  // the TOC and the footers match Preview and the PDF.
  const { plan, measurer } = usePagination(manual, assetUrl);
  const numbers = plan?.numbers ?? null;
  // Validation (Issues tab, outline dots, Publish, export dialog).
  const issues = useMemo(() => (manual && plan ? validate(manual, plan) : []), [manual, plan]);
  const issueCounts = countIssues(issues);
  const pageIssues = useMemo(() => issueLevels(issues), [issues]);

  /** "Go to page": select the page (and the marker or step) the issue is about. */
  const goToIssue = (issue) => {
    const { target } = issue;
    setPropsTab('issues');
    if (target.kind === 'cover') return setSelection({ kind: 'cover', via: 'issue' });
    if (!target.pageId) {
      // An empty chapter has no page: focus its outline row instead.
      document.querySelector(`[data-row="chapter:${target.chapterId}"]`)?.focus();
      return;
    }
    const annotation =
      target.annotationId || target.stepId
        ? {
            annotationId: target.annotationId ?? null,
            stepId: target.stepId ?? null,
            source: 'issue',
          }
        : null;
    if (target.pageId === pageId) setAnnotationSelection(annotation);
    else pendingIssueSelection.current = { pageId: target.pageId, selection: annotation };
    setSelection({ kind: 'page', id: target.pageId, via: 'issue' });
  };

  // Publish is never blocked; the confirmation lists remaining warnings.
  const publish = () => setPublishing(true);
  const unpublish = () => {
    apply((m) => updateManual(m, { status: 'draft' }));
    showToast(mt('publish.unpublished'));
  };

  const openPreview = () => navigate({ name: 'editor', id, view: 'preview' });
  const closePreview = () => navigate({ name: 'editor', id });
  const previewStart =
    selection?.kind === 'page'
      ? numbers?.pages.get(selection.id)
      : selection?.kind === 'toc'
        ? numbers?.toc
        : selection?.kind === 'support'
          ? numbers?.support
          : 1;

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
  if (view === 'preview')
    return (
      <>
        <Preview
          manual={manual}
          plan={plan}
          assetUrl={assetUrl}
          startPage={previewStart ?? 1}
          onClose={closePreview}
          onExport={() => setExporting(true)}
        />
        {measurer}
        {exporting && (
          <ExportDialog
            manual={manual}
            live
            issueCounts={issueCounts}
            onClose={() => setExporting(false)}
          />
        )}
      </>
    );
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
        onPreview={openPreview}
        onExport={() => setExporting(true)}
        onPublish={publish}
        onUnpublish={unpublish}
      />
      <div className="mc-editor__body">
        <Outline
          issueLevels={pageIssues}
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
            overflow={plan.overflow}
            annotations={{ selection: annotationSelection }}
          />
        </main>
        <PropertiesPanel
          manual={manual}
          selection={selection}
          apply={apply}
          assetUrl={assetUrl}
          tab={propsTab}
          setTab={setPropsTab}
          issues={issues}
          onGoToIssue={goToIssue}
        />
      </div>
      {publishing && (
        <ConfirmDialog
          title={mt('publish.title')}
          confirmLabel={mt('editor.publish')}
          cancelLabel={mt('list.cancel')}
          onConfirm={() => {
            setPublishing(false);
            apply((m) => updateManual(m, { status: 'published' }));
            showToast(mt('publish.done'));
          }}
          onCancel={() => setPublishing(false)}
        >
          {issueCounts.warnings
            ? mt('publish.textWarnings', { count: issueCounts.warnings })
            : mt('publish.text')}
        </ConfirmDialog>
      )}
      <Toast toast={toast} />
      {measurer}
      {exporting && (
        <ExportDialog
          manual={manual}
          live
          issueCounts={issueCounts}
          onClose={() => setExporting(false)}
        />
      )}
    </div>
  );
}
