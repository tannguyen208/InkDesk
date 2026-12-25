import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useMt } from '../i18n.js';
import { useLanguage } from '../../../shared/i18n/index.js';
import { api, ensureSeeded } from '../api.js';
import { newId } from '../model/schema.js';
import { displayTitle, relativeTime } from '../model/format.js';
import { hrefFor, navigate } from '../router.js';
import TopNav from '../shared/TopNav.jsx';
import { PlusIcon, SearchIcon } from '../shared/icons.jsx';
import RowMenu from './RowMenu.jsx';
import ConfirmDialog from '../shared/ConfirmDialog.jsx';
import NewManualDialog from './NewManualDialog.jsx';
import AiGenerateDialog from './AiGenerateDialog.jsx';
import { useToast, Toast } from '../shared/Toast.jsx';
import Icon from '../../../shared/ui/Icon.jsx';
import { createDocumentRecord } from '../../document/model/schema.js';

const STATUSES = ['draft', 'in_review', 'published'];
const LANGS = ['ja', 'en', 'vi'];
// New manuals default to the UI language when it is a manual language.
const manualLanguage = (ui) => (LANGS.includes(ui) ? ui : 'ja');

export default function ManualList({ user }) {
  const mt = useMt();
  const language = useLanguage();
  const [state, setState] = useState({ status: 'loading', manuals: [] });
  const [query, setQuery] = useState('');
  const [product, setProduct] = useState('');
  const [status, setStatus] = useState('');
  const [lang, setLang] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [choosingStarter, setChoosingStarter] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();

  const load = useCallback(async () => {
    try {
      await ensureSeeded();
      setState({ status: 'ready', manuals: await api.list() });
    } catch (error) {
      setState((s) => ({ ...s, status: 'error', error }));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    document.title = `InkDesk · ${mt('nav.manuals')}`;
  }, [mt]);

  const products = useMemo(
    () => [...new Set(state.manuals.map((m) => m.product).filter(Boolean))].sort(),
    [state.manuals],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.manuals.filter(
      (m) =>
        (!q || `${displayTitle(m)} ${m.product}`.toLowerCase().includes(q)) &&
        (!product || m.product === product) &&
        (!status || m.status === status) &&
        (!lang || m.language === lang),
    );
  }, [state.manuals, query, product, status, lang]);
  const filtering = !!(query || product || status || lang);
  const clearFilters = () => {
    setQuery('');
    setProduct('');
    setStatus('');
    setLang('');
  };

  const run = async (task) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      showToast(mt('list.failed', { message: error.message }), 'error');
    } finally {
      setBusy(false);
    }
  };
  // One kind of document: a new one opens in the document editor and starts
  // with the page set picked in NewManualDialog (or one blank page).
  const createNew = (starter, style) =>
    run(async () => {
      setChoosingStarter(false);
      const doc = createDocumentRecord({
        id: newId('mn'),
        title: mt('list.untitled'),
        user,
        language: manualLanguage(language),
        starter,
        style,
      });
      await api.create(doc);
      navigate({ name: 'document', id: doc.id });
    });
  const duplicate = (m) =>
    run(async () => {
      const copy = await api.duplicate(m.id, { title: mt('list.copyTitle', { title: m.title }) });
      showToast(mt('list.duplicated', { title: displayTitle(m) }));
      setState({ status: 'ready', manuals: await api.list() });
      return copy;
    });
  // A .toon (or JSON) export → a new manual, shown at once in the list.
  const importFile = () =>
    run(async () => {
      const result = await api.importToon();
      if (result.status !== 'imported') return;
      setState({ status: 'ready', manuals: await api.list() });
      showToast(mt('list.imported', { title: result.title || mt('list.untitled') }));
    });
  // Generate with AI: the dialog builds the manual from Claude's TOON spec;
  // it is stored like an import and opened in the document editor.
  const createFromAi = async (manual, { warnings }) => {
    const created = await api.create({ ...manual, createdBy: user, updatedBy: user });
    setGenerating(false);
    const title = created.title || mt('list.untitled');
    showToast(
      warnings.length
        ? mt('list.aiWarnings', { title, n: warnings.length })
        : mt('list.aiCreated', { title }),
    );
    navigate({ name: 'document', id: created.id });
  };
  const confirmDelete = () =>
    run(async () => {
      const m = pendingDelete;
      setPendingDelete(null);
      await api.remove(m.id);
      showToast(mt('list.deleted', { title: displayTitle(m) || m.id }));
      setState({ status: 'ready', manuals: await api.list() });
    });

  return (
    <>
      <TopNav user={user} />
      <main className="mc-main">
        {api.kind === 'browser' && <p className="mc-banner">{mt('list.browserMode')}</p>}
        <div className="mc-pagehead">
          <div className="mc-pagehead__text">
            <h1 className="mc-h1">{mt('list.title')}</h1>
            <p className="mc-muted">{mt('list.subtitle')}</p>
          </div>
          <div className="mc-spacer" />
          <button
            type="button"
            className="mc-btn mc-btn--icon mc-btn--lg"
            disabled={!api.canImport || busy}
            onClick={importFile}
            aria-label={mt('list.import')}
            title={api.canImport ? mt('list.importTitle') : mt('list.importDesktop')}
          >
            <Icon type="import" size={17} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="mc-btn"
            onClick={() => setGenerating(true)}
            disabled={busy}
            title={api.ai ? mt('list.aiTitle') : mt('ai.desktopOnly')}
          >
            <Icon type="sparkles" size={16} />
            {mt('list.ai')}
          </button>
          <button
            type="button"
            className="mc-btn mc-btn--primary"
            onClick={() => setChoosingStarter(true)}
            disabled={busy}
          >
            <PlusIcon />
            {mt('list.new')}
          </button>
        </div>

        <div className="mc-filters" role="search">
          <label className="mc-search">
            <SearchIcon />
            <span className="mc-sr">{mt('list.search')}</span>
            <input
              type="search"
              value={query}
              placeholder={mt('list.searchPlaceholder')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Filter
            label={mt('list.product')}
            value={product}
            onChange={setProduct}
            all={mt('list.all')}
          >
            {products.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Filter>
          <Filter
            label={mt('list.status')}
            value={status}
            onChange={setStatus}
            all={mt('list.all')}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {mt('status.' + s)}
              </option>
            ))}
          </Filter>
          <Filter label={mt('list.language')} value={lang} onChange={setLang} all={mt('list.all')}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {mt('langName.' + l)}
              </option>
            ))}
          </Filter>
        </div>

        {state.status === 'loading' && <p className="mc-muted">{mt('list.loading')}</p>}
        {state.status === 'error' && (
          <div className="mc-card mc-empty" role="alert">
            <p>{mt('list.loadFailed', { message: state.error?.message })}</p>
            <button type="button" className="mc-btn" onClick={load}>
              {mt('list.retry')}
            </button>
          </div>
        )}
        {state.status === 'ready' && !state.manuals.length && (
          <div className="mc-card mc-empty">
            <h2 className="mc-h2">{mt('list.emptyTitle')}</h2>
            <p className="mc-muted">{mt('list.emptyText')}</p>
            <button
              type="button"
              className="mc-btn mc-btn--primary"
              onClick={() => setChoosingStarter(true)}
              disabled={busy}
            >
              <PlusIcon />
              {mt('list.new')}
            </button>
          </div>
        )}
        {state.status === 'ready' && state.manuals.length > 0 && (
          <div className="mc-card mc-tablewrap">
            <table className="mc-table">
              <thead>
                <tr>
                  <th scope="col">{mt('list.col.manual')}</th>
                  <th scope="col">{mt('list.col.version')}</th>
                  <th scope="col">{mt('list.col.pages')}</th>
                  <th scope="col">{mt('list.col.lang')}</th>
                  <th scope="col">{mt('list.col.status')}</th>
                  <th scope="col">{mt('list.col.updated')}</th>
                  <th scope="col">
                    <span className="mc-sr">{mt('list.col.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <Row
                    key={m.id}
                    manual={m}
                    language={language}
                    onDuplicate={() => duplicate(m)}
                    onDelete={() => setPendingDelete(m)}
                  />
                ))}
              </tbody>
            </table>
            {!filtered.length && (
              <div className="mc-empty mc-empty--inline">
                <p className="mc-muted">{mt('list.noMatch')}</p>
                {filtering && (
                  <button type="button" className="mc-btn" onClick={clearFilters}>
                    {mt('list.clearFilters')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>
      {choosingStarter && (
        <NewManualDialog onCreate={createNew} onCancel={() => setChoosingStarter(false)} />
      )}
      {generating && (
        <AiGenerateDialog
          defaultLanguage={manualLanguage(language)}
          onCreated={createFromAi}
          onCancel={() => setGenerating(false)}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          title={mt('list.deleteTitle', { title: displayTitle(pendingDelete) || pendingDelete.id })}
          confirmLabel={mt('list.delete')}
          cancelLabel={mt('list.cancel')}
          danger
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        >
          {mt('list.deleteText')}
        </ConfirmDialog>
      )}
      <Toast toast={toast} />
    </>
  );
}

function Filter({ label, value, onChange, all, children }) {
  return (
    <label className={`mc-filter${value ? ' is-set' : ''}`}>
      <span>{label}:</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {children}
      </select>
    </label>
  );
}

function Row({ manual, language, onDuplicate, onDelete }) {
  const mt = useMt();
  // Every row opens in the document editor (older manuals are converted there).
  const route = { name: 'document', id: manual.id };
  const href = hrefFor(route);
  const title = displayTitle(manual) || mt('list.untitled');
  if (manual.broken)
    return (
      <tr className="is-broken">
        <td colSpan={6}>
          <span className="mc-strong">{manual.id}</span>
          <div className="mc-muted mc-small">{mt('list.broken', { message: manual.broken })}</div>
        </td>
        <td className="mc-table__actions">
          <RowMenu
            label={mt('list.more', { title: manual.id })}
            items={[{ label: mt('list.delete'), icon: 'trash', danger: true, onSelect: onDelete }]}
          />
        </td>
      </tr>
    );
  return (
    <tr>
      <td>
        <div className="mc-manualcell">
          <MiniA4 accent={manual.accentColor} />
          <div className="mc-manualcell__text">
            <a className="mc-manualcell__title mc-jp" href={href}>
              {title}
            </a>
            {manual.product && <span className="mc-muted mc-small">{manual.product}</span>}
          </div>
        </div>
      </td>
      <td className="mc-num">{manual.version}</td>
      <td className="mc-num">{manual.pages}</td>
      <td>{mt('lang.' + manual.language)}</td>
      <td>
        <span className={`mc-badge mc-badge--${manual.status}`}>
          {mt('status.' + manual.status)}
        </span>
      </td>
      <td className="mc-muted">
        {[relativeTime(manual.updatedAt, language), manual.updatedBy].filter(Boolean).join(' · ')}
      </td>
      <td className="mc-table__actions">
        <RowMenu
          label={mt('list.more', { title })}
          items={[
            {
              label: mt('list.open'),
              icon: 'arrow-right',
              onSelect: () => navigate(route),
            },
            { label: mt('list.duplicate'), icon: 'copy', onSelect: onDuplicate },
            { label: mt('list.delete'), icon: 'trash', danger: true, onSelect: onDelete },
          ]}
        />
      </td>
    </tr>
  );
}

/** Tiny A4 cover sketch: accent bar + two text lines. */
function MiniA4({ accent }) {
  return (
    <div className="mc-minia4" aria-hidden="true">
      <span style={{ background: accent || '#2457D6' }} />
      <span />
      <span />
    </div>
  );
}
