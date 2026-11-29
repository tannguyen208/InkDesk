import React, { useEffect, useId, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { api } from '../api.js';
import { displayTitle, versionLabel } from '../model/format.js';
import Icon from '../../../shared/ui/Icon.jsx';

const STAGES = ['save-dialog', 'layout', 'pdf', 'write'];
const LANGS = ['ja', 'en', 'vi'];

/**
 * Export PDF dialog (handoff §1.5): paper, which fixed pages to include,
 * language of the printed wording, file name → Export with progress, then
 * success (open / show in folder) or failure (error + retry).
 *
 * `manual` is the live document when opened from the editor or Preview (so
 * unsaved edits are exported); from the list it is a summary and only its id
 * is sent (the main process reads the saved file).
 */
export default function ExportDialog({ manual, live = false, issueCounts, onClose }) {
  const mt = useMt();
  const ref = useRef(null);
  const titleId = useId();
  const [form, setForm] = useState(() => ({
    paper: 'A4',
    cover: true,
    contents: true,
    support: true,
    language: LANGS.includes(manual.language) ? manual.language : 'ja',
    fileName: [displayTitle(manual) || mt('list.untitled'), versionLabel(manual.version)]
      .filter(Boolean)
      .join(' '),
  }));
  const [state, setState] = useState({ phase: 'form' });
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.open && dialog.close();
  }, []);

  const run = async () => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setState({ phase: 'running', stage: 'save-dialog' });
    const unsubscribe = api.onExportProgress((progress) => {
      if (progress.requestId === requestId) setState({ phase: 'running', stage: progress.stage });
    });
    try {
      const result = await api.exportPdf({
        requestId,
        ...(live ? { manual } : { manualId: manual.id }),
        fileName: form.fileName,
        options: {
          cover: form.cover,
          contents: form.contents,
          support: form.support,
          language: form.language,
        },
      });
      setState(result.status === 'saved' ? { phase: 'done', result } : { phase: 'form' });
    } catch (error) {
      setState({
        phase: 'error',
        message: error.code === 'unsupported' ? mt('export.unsupported') : cleanMessage(error),
      });
    } finally {
      unsubscribe();
    }
  };

  const running = state.phase === 'running';
  const stageIndex = running ? STAGES.indexOf(state.stage) : 0;
  const fileOnly = (p) => String(p).split(/[\\/]/).pop();
  return (
    <dialog
      ref={ref}
      className="mc-dialog mc-exportdialog"
      aria-labelledby={titleId}
      aria-busy={running}
      onCancel={(event) => {
        event.preventDefault();
        if (!running) onClose();
      }}
    >
      <h2 id={titleId} className="mc-h2">
        {mt('export.title')}
      </h2>

      {state.phase === 'form' && (
        <form
          className="mc-exportform"
          onSubmit={(event) => {
            event.preventDefault();
            run();
          }}
        >
          <div className="mc-fieldgrid">
            <label className="mc-field">
              <span className="mc-field__label">{mt('export.paper')}</span>
              <select
                className="mc-input"
                value={form.paper}
                onChange={(e) => set('paper')(e.target.value)}
              >
                <option value="A4">A4 (210 × 297 mm)</option>
              </select>
            </label>
            <label className="mc-field">
              <span className="mc-field__label">{mt('export.language')}</span>
              <select
                className="mc-input"
                value={form.language}
                onChange={(e) => set('language')(e.target.value)}
              >
                {LANGS.map((l) => (
                  <option key={l} value={l}>
                    {mt('langName.' + l)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="mc-checks">
            <legend className="mc-field__label">{mt('export.include')}</legend>
            {[
              ['cover', mt('editor.cover')],
              ['contents', mt('editor.contents')],
              ['support', mt('editor.support')],
            ].map(([key, label]) => (
              <label key={key} className="mc-check">
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => set(key)(e.target.checked)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="mc-field">
            <span className="mc-field__label">{mt('export.fileName')}</span>
            <div className="mc-inputwrap">
              <input
                className="mc-input mc-jp"
                value={form.fileName}
                required
                onChange={(e) => set('fileName')(e.target.value)}
              />
              <span className="mc-inputwrap__suffix mc-inputwrap__suffix--end">.pdf</span>
            </div>
          </label>
          {live && <p className="mc-muted mc-small">{mt('export.liveHint')}</p>}
          {issueCounts?.warnings > 0 && (
            <p className="mc-exportissues" role="note">
              {mt('export.issues', issueCounts)}
            </p>
          )}
          <div className="mc-dialog__actions">
            <button type="button" className="mc-btn" onClick={onClose}>
              {mt('list.cancel')}
            </button>
            <button type="submit" className="mc-btn mc-btn--primary">
              {mt('export.export')}
            </button>
          </div>
        </form>
      )}

      {running && (
        <div className="mc-exportprogress" role="status" aria-live="polite">
          <progress max={STAGES.length} value={stageIndex + 1}>
            {stageIndex + 1}/{STAGES.length}
          </progress>
          <p>{mt('export.stage.' + state.stage)}</p>
        </div>
      )}

      {state.phase === 'done' && (
        <div className="mc-exportresult" role="status">
          <p>
            {mt('export.done', {
              pages: state.result.pages,
              file: fileOnly(state.result.filePath),
            })}
          </p>
          <p className="mc-muted mc-small mc-exportresult__path">{state.result.filePath}</p>
          <div className="mc-dialog__actions">
            <button
              type="button"
              className="mc-btn"
              onClick={() => api.openExported(state.result.filePath, true).catch(() => {})}
            >
              <Icon type="open" size={15} strokeWidth={2} />
              {mt('export.showInFolder')}
            </button>
            <button
              type="button"
              className="mc-btn"
              onClick={() => api.openExported(state.result.filePath).catch(() => {})}
            >
              <Icon type="external" size={15} strokeWidth={2} />
              {mt('export.open')}
            </button>
            <button type="button" className="mc-btn mc-btn--primary" onClick={onClose} autoFocus>
              {mt('export.close')}
            </button>
          </div>
        </div>
      )}

      {state.phase === 'error' && (
        <div className="mc-exportresult" role="alert">
          <p className="mc-exportresult__error">{mt('export.failed')}</p>
          <p className="mc-muted mc-small">{state.message}</p>
          <div className="mc-dialog__actions">
            <button type="button" className="mc-btn" onClick={onClose}>
              {mt('export.close')}
            </button>
            {api.canExport && (
              <button type="button" className="mc-btn mc-btn--primary" onClick={run} autoFocus>
                {mt('list.retry')}
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

// Electron prefixes IPC errors with "Error invoking remote method '…': Error: ".
const cleanMessage = (error) =>
  String(error?.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
