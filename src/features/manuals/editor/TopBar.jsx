import React from 'react';
import { useMt } from '../i18n.js';
import { displayTitle, versionLabel } from '../model/format.js';
import { hrefFor } from '../router.js';
import { UndoIcon, RedoIcon, CheckIcon, EyeIcon, DownloadIcon } from '../shared/icons.jsx';
import logoUrl from '../../../../assets/icon.svg?url';
import BackToDrawing from '../shared/BackToDrawing.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

export default function TopBar({
  manual,
  saveState,
  onRetrySave,
  undo,
  redo,
  canUndo,
  canRedo,
  onPreview,
  onExport,
  onPublish,
  onUnpublish,
}) {
  const mt = useMt();
  return (
    <header className="mc-editorbar">
      <nav className="mc-crumbs" aria-label={mt('editor.breadcrumb')}>
        <a className="mc-brand" href={hrefFor({ name: 'list' })}>
          <img src={logoUrl} alt="" width="28" height="28" />
          <span>InkDesk</span>
        </a>
        <span className="mc-crumbs__sep" aria-hidden="true">
          /
        </span>
        <a className="mc-crumbs__link" href={hrefFor({ name: 'list' })}>
          {mt('nav.manuals')}
        </a>
        <span className="mc-crumbs__sep" aria-hidden="true">
          /
        </span>
        <span className="mc-crumbs__current mc-jp" aria-current="page">
          {displayTitle(manual) || mt('list.untitled')}
        </span>
        {manual.version && <span className="mc-pill">{versionLabel(manual.version)}</span>}
        <span className={`mc-badge mc-badge--${manual.status}`}>
          {mt('status.' + manual.status)}
        </span>
      </nav>
      <div className="mc-spacer" />
      <BackToDrawing />
      <SaveStatus state={saveState} onRetry={onRetrySave} />
      <div className="mc-btngroup">
        <button
          type="button"
          className="mc-btn mc-btn--icon"
          aria-label={mt('editor.undo')}
          title={mt('editor.undo')}
          onClick={undo}
          disabled={!canUndo}
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          className="mc-btn mc-btn--icon"
          aria-label={mt('editor.redo')}
          title={mt('editor.redo')}
          onClick={redo}
          disabled={!canRedo}
        >
          <RedoIcon />
        </button>
      </div>
      <button
        type="button"
        className="mc-btn mc-btn--icon"
        aria-label={mt('editor.preview')}
        title={mt('editor.preview')}
        onClick={onPreview}
      >
        <EyeIcon size={16} />
      </button>
      <button
        type="button"
        className="mc-btn mc-btn--icon mc-btn--outline"
        aria-label={mt('list.exportPdf')}
        title={mt('list.exportPdf')}
        onClick={onExport}
      >
        <DownloadIcon size={16} />
      </button>
      {manual.status === 'published' ? (
        <button type="button" className="mc-btn mc-btn--sm" onClick={onUnpublish}>
          <Icon type="eye-off" size={15} strokeWidth={2} />
          {mt('publish.unpublish')}
        </button>
      ) : (
        <button type="button" className="mc-btn mc-btn--sm mc-btn--primary" onClick={onPublish}>
          <Icon type="send" size={15} strokeWidth={2} />
          {mt('editor.publish')}
        </button>
      )}
    </header>
  );
}

function SaveStatus({ state, onRetry }) {
  const mt = useMt();
  if (state === 'error')
    return (
      <span className="mc-savestatus is-error" role="alert">
        {mt('editor.saveFailed')}
        <button type="button" className="mc-linkbtn" onClick={onRetry}>
          {mt('list.retry')}
        </button>
      </span>
    );
  const saved = state === 'saved';
  return (
    <span className={`mc-savestatus${saved ? ' is-saved' : ''}`} role="status" aria-live="polite">
      {saved && <CheckIcon />}
      {saved ? mt('editor.saved') : mt('editor.saving')}
    </span>
  );
}
