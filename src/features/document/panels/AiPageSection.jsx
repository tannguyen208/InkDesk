import React, { useEffect, useRef, useState } from 'react';
import { useDt } from '../i18n.js';
import { api } from '../../manuals/api.js';
import { buildPageFromSpec } from '../../manuals/model/fromSpec.js';
import Icon from '../../../shared/ui/Icon.jsx';
import { Section } from './fields.jsx';

const MAX_REPAIRS = 2;
const requestId = () => `aip-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * Page tab → Generate with AI: Claude writes one content page (title, intro,
 * steps, notes) in TOON (electron/ai-generate.cjs generatePage), checked by
 * buildPageFromSpec; `onApply(page, mode)` adds it as a new page after the
 * active one or rewrites the active page's text (one undo step either way).
 * `context(mode)` gives the manual title, chapter, page list and page text.
 */
export default function AiPageSection({ language, context, onApply }) {
  const dt = useDt();
  const ai = api.ai;
  const [settings, setSettings] = useState(null);
  const [keyText, setKeyText] = useState('');
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('new');
  const [sources, setSources] = useState([]);
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const current = useRef(null);

  useEffect(() => {
    ai?.status().then(setSettings, (e) => setError(e.message));
    return ai?.onProgress((p) => {
      if (p.requestId === current.current)
        setRun((r) => (r ? { ...r, stage: p.stage, chars: p.chars ?? r.chars } : r));
    });
  }, [ai]);

  if (!ai)
    return (
      <Section title={dt('ai.title')}>
        <p className="doc-muted doc-small">{dt('ai.desktopOnly')}</p>
      </Section>
    );

  const saveKey = async () => {
    setError('');
    try {
      setSettings(await ai.configure({ apiKey: keyText }));
      setKeyText('');
    } catch (e) {
      setError(e.message);
    }
  };
  const addSources = async () => {
    setError('');
    try {
      const added = await ai.pickSources();
      setSources((s) => [...s, ...added].slice(0, 5));
    } catch (e) {
      setError(e.message);
    }
  };
  const generate = async () => {
    setError('');
    setDone('');
    let repair = null;
    try {
      for (let attempt = 0; attempt <= MAX_REPAIRS; attempt++) {
        const id = requestId();
        current.current = id;
        setRun({ id, stage: 'request', chars: 0, attempt });
        const result = await ai.generatePage({
          requestId: id,
          prompt,
          language,
          mode,
          context: context(mode),
          sources: sources.map((s) => s.token),
          repair,
        });
        if (result.status === 'canceled') return;
        let errors = result.errors || [];
        if (result.status === 'ok') {
          const built = buildPageFromSpec(result.spec, { language });
          errors = built.errors;
          if (!errors.length) {
            onApply(built.page, mode);
            setDone(
              dt(mode === 'new' ? 'ai.addedPage' : 'ai.rewrotePage', { title: built.page.title }),
            );
            return;
          }
        }
        repair = { previous: result.toon || '', errors };
        if (attempt === MAX_REPAIRS)
          throw new Error(dt('ai.invalid', { errors: errors.slice(0, 3).join(' · ') }));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      current.current = null;
      setRun(null);
    }
  };

  const stage = run
    ? run.stage === 'writing'
      ? dt('ai.writing', { n: run.chars })
      : dt('ai.waiting')
    : '';
  return (
    <Section title={dt('ai.title')}>
      {settings?.keySource === 'none' && (
        <form
          className="doc-ai__key"
          onSubmit={(e) => {
            e.preventDefault();
            saveKey();
          }}
        >
          <label className="doc-field">
            <span className="doc-field__label">{dt('ai.apiKey')}</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-ant-…"
              value={keyText}
              onChange={(e) => setKeyText(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="doc-btn"
            disabled={!keyText.trim() || !settings.canSaveKey}
          >
            {dt('ai.saveKey')}
          </button>
          <p className="doc-muted doc-small">
            {settings.canSaveKey ? dt('ai.keyHint') : dt('ai.keyNoEncryption')}
          </p>
        </form>
      )}
      <div className="doc-segmented" role="radiogroup" aria-label={dt('ai.mode')}>
        {['new', 'replace'].map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={mode === m ? 'is-on' : ''}
            disabled={!!run}
            onClick={() => setMode(m)}
          >
            {dt('ai.mode.' + m)}
          </button>
        ))}
      </div>
      <label className="doc-field">
        <span className="doc-field__label">{dt('ai.prompt')}</span>
        <textarea
          className="doc-ai__prompt"
          rows={4}
          value={prompt}
          disabled={!!run}
          placeholder={dt(mode === 'new' ? 'ai.promptNew' : 'ai.promptReplace')}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>
      <div className="doc-ai__sources">
        {sources.map((s) => (
          <span key={s.token} className="doc-ai__chip" title={s.name}>
            <span className="doc-ai__chipname">{s.name}</span>
            <button
              type="button"
              className="doc-ai__chipx"
              aria-label={dt('ai.removeSource', { name: s.name })}
              disabled={!!run}
              onClick={() => setSources((list) => list.filter((x) => x.token !== s.token))}
            >
              <Icon type="close" size={11} />
            </button>
          </span>
        ))}
        <button
          type="button"
          className="doc-linkbtn"
          onClick={addSources}
          disabled={!!run || sources.length >= 5}
        >
          {dt('ai.addSource')}
        </button>
      </div>
      {mode === 'replace' && <p className="doc-muted doc-small">{dt('ai.replaceHint')}</p>}
      {run && (
        <p className="doc-ai__status doc-small" role="status">
          <span className="doc-ai__spinner" aria-hidden="true" />
          {stage}
          {run.attempt > 0 && ` · ${dt('ai.repairing', { n: run.attempt })}`}
        </p>
      )}
      {error && (
        <p className="doc-ai__error doc-small" role="alert">
          {error}
        </p>
      )}
      {done && !run && !error && (
        <p className="doc-muted doc-small" role="status">
          {done}
        </p>
      )}
      <div className="doc-ai__actions">
        {run ? (
          <button type="button" className="doc-btn" onClick={() => ai.cancel(run.id)}>
            {dt('ai.stop')}
          </button>
        ) : (
          <button
            type="button"
            className="doc-btn doc-btn--primary"
            onClick={generate}
            disabled={!prompt.trim() && !sources.length && mode === 'new'}
          >
            <Icon type="sparkles" size={14} />
            {dt(mode === 'new' ? 'ai.generateNew' : 'ai.generateReplace')}
          </button>
        )}
      </div>
    </Section>
  );
}
