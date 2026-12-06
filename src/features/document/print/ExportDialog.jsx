import React, { useEffect, useState } from 'react';
import { useDt } from '../i18n.js';
import { api } from '../../manuals/api.js';
import { DPI_OPTIONS, EXPORT_FORMATS, EXPORT_RANGES, exportPageIds } from '../model/exportPlan.js';
import { flatten, numberNodes } from '../model/structure.js';
import { encodeOptions } from './DocPrintPage.jsx';

const fileSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Export as PDF, as one self-contained web page (HTML), or as the whole
 * document's data in TOON text (both desktop app only). PDF/HTML options:
 * which pages (all, current, selected, a range, a chapter or a
 * section), image resolution, bookmarks, optional watermark. In the desktop
 * app the PDF is written by printToPDF; in a browser the print view opens and
 * the browser saves the PDF.
 */
export default function ExportDialog({
  record,
  pages,
  structure,
  activeId,
  pickedIds,
  title,
  onClose,
  beforeExport,
}) {
  const dt = useDt();
  const [range, setRange] = useState(pickedIds.length > 1 ? 'selected' : 'all');
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(pages.length);
  const nodes = flatten(structure);
  const numbers = numberNodes(structure);
  const chapters = nodes.filter((f) =>
    ['chapter', 'appendix', 'part', 'volume'].includes(f.node.type),
  );
  const sections = nodes.filter((f) =>
    ['section', 'subsection', 'topic', 'subtopic'].includes(f.node.type),
  );
  const [nodeId, setNodeId] = useState('');
  const [dpi, setDpi] = useState(300);
  const [watermark, setWatermark] = useState('');
  const [bookmarks, setBookmarks] = useState(true);
  const [format, setFormat] = useState('pdf');
  const html = format === 'html';
  const data = format === 'toon'; // whole document; page options do not apply
  const [state, setState] = useState({ status: 'idle' });
  useEffect(
    () =>
      api.onExportProgress?.((p) =>
        setState((s) => (s.status === 'busy' ? { ...s, stage: p.stage } : s)),
      ),
    [],
  );
  const options = {
    range: range === 'current' ? 'selected' : range,
    from,
    to,
    pageIds: range === 'current' ? [activeId] : pickedIds,
    nodeId: nodeId || null,
    dpi,
    watermark,
    bookmarks,
    format,
  };
  const count = exportPageIds(pages, structure, options, { activeId }).length;
  const run = async () => {
    const latest = (await beforeExport?.()) || record;
    if (data) {
      setState({ status: 'busy', stage: 'save-dialog' });
      try {
        const result = await api.exportToon({ manual: latest, fileName: title || 'document' });
        setState(result.status === 'saved' ? { status: 'saved', ...result } : { status: 'idle' });
      } catch (error) {
        setState({ status: 'error', message: error.message });
      }
      return;
    }
    if (api.canExport) {
      setState({ status: 'busy', stage: 'save-dialog' });
      try {
        const result = await api.exportPdf({
          manual: latest,
          options,
          fileName: title || 'document',
        });
        setState(result.status === 'saved' ? { status: 'saved', ...result } : { status: 'idle' });
      } catch (error) {
        setState({ status: 'error', message: error.message });
      }
    } else {
      window.open(
        `manuals.html#/docprint/${encodeURIComponent(record.id)}?o=${encodeOptions(options)}`,
        '_blank',
      );
      onClose();
    }
  };
  const field = (label, control) => (
    <label className="doc-field">
      <span className="doc-field__label">{label}</span>
      {control}
    </label>
  );
  return (
    <div
      className="doc-modal"
      role="dialog"
      aria-modal="true"
      aria-label={dt('export.title')}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="doc-modal__card">
        <h2>{dt('export.title')}</h2>
        <fieldset className="doc-exportformat">
          <legend className="doc-field__label">{dt('export.format')}</legend>
          {EXPORT_FORMATS.map((f) => (
            <label key={f} className="doc-toggle">
              <input
                type="radio"
                name="export-format"
                value={f}
                checked={format === f}
                disabled={(f === 'html' && !api.canExport) || (f === 'toon' && !api.canExportToon)}
                onChange={() => setFormat(f)}
              />
              <span>{dt('export.format.' + f)}</span>
            </label>
          ))}
        </fieldset>
        {html && <p className="doc-muted doc-small">{dt('export.htmlHint')}</p>}
        {data && <p className="doc-muted doc-small">{dt('export.toonHint')}</p>}
        {!data && (
          <>
            {!api.canExport && <p className="doc-muted doc-small">{dt('export.htmlDesktop')}</p>}
            {field(
              dt('export.pages'),
              <select value={range} onChange={(e) => setRange(e.target.value)}>
                {EXPORT_RANGES.map((r) => (
                  <option
                    key={r}
                    value={r}
                    disabled={
                      (r === 'selected' && pickedIds.length < 1) ||
                      (r === 'chapter' && !chapters.length) ||
                      (r === 'section' && !sections.length)
                    }
                  >
                    {dt('export.range.' + r)}
                  </option>
                ))}
              </select>,
            )}
            {range === 'range' && (
              <div className="doc-row2">
                {field(
                  dt('master.from'),
                  <input
                    type="number"
                    min={1}
                    max={pages.length}
                    value={from}
                    onChange={(e) => setFrom(Number(e.target.value))}
                  />,
                )}
                {field(
                  dt('master.to'),
                  <input
                    type="number"
                    min={1}
                    max={pages.length}
                    value={to}
                    onChange={(e) => setTo(Number(e.target.value))}
                  />,
                )}
              </div>
            )}
            {(range === 'chapter' || range === 'section') &&
              field(
                dt('export.range.' + range),
                <select value={nodeId} onChange={(e) => setNodeId(e.target.value)}>
                  <option value="">–</option>
                  {(range === 'chapter' ? chapters : sections).map((f) => (
                    <option key={f.node.id} value={f.node.id}>
                      {numbers.get(f.node.id)?.number} {f.node.title}
                    </option>
                  ))}
                </select>,
              )}
            {field(
              dt('export.dpi'),
              <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                {DPI_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} DPI
                  </option>
                ))}
              </select>,
            )}
            {field(
              dt('export.watermark'),
              <input
                type="text"
                value={watermark}
                maxLength={60}
                placeholder={dt('export.watermarkHint')}
                onChange={(e) => setWatermark(e.target.value)}
              />,
            )}
            <label className="doc-toggle" hidden={html}>
              <input
                type="checkbox"
                checked={bookmarks}
                onChange={(e) => setBookmarks(e.target.checked)}
              />
              <span>{dt('export.bookmarks')}</span>
            </label>
            <p className="doc-muted doc-small">{dt('export.summary', { n: count })}</p>
            {!api.canExport && <p className="doc-muted doc-small">{dt('export.browser')}</p>}
          </>
        )}
        {state.status === 'busy' && (
          <p role="status">{dt('export.stage.' + (state.stage || 'layout'))}</p>
        )}
        {state.status === 'error' && (
          <p role="alert" className="doc-error">
            {state.message}
          </p>
        )}
        {state.status === 'saved' && (
          <p role="status">
            {state.format === 'toon'
              ? dt('export.toonSaved', {
                  size: fileSize(state.bytes),
                  saved: Math.max(0, Math.round((1 - state.bytes / state.jsonBytes) * 100)),
                })
              : dt('export.saved', { n: state.pages })}{' '}
            <button
              type="button"
              className="doc-linkbtn"
              // A .toon file has no app to open it on most PCs: show it instead.
              onClick={() =>
                api
                  .openExported(state.filePath, state.format === 'toon')
                  .catch((error) => setState({ status: 'error', message: error.message }))
              }
            >
              {dt(state.format === 'toon' ? 'export.reveal' : 'export.open')}
            </button>
          </p>
        )}
        <div className="doc-modal__actions">
          <button type="button" className="doc-btn" onClick={onClose}>
            {dt('export.close')}
          </button>
          <button
            type="button"
            className="doc-btn doc-btn--primary"
            disabled={(!data && !count) || state.status === 'busy'}
            onClick={run}
          >
            {dt('export.run')}
          </button>
        </div>
      </div>
    </div>
  );
}
