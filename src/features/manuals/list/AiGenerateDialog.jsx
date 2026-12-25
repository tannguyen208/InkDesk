import React, { useEffect, useId, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { api } from '../api.js';
import { buildFromSpec } from '../model/fromSpec.js';
import { MANUAL_STYLE_LIST } from '../../document/model/templates.js';
import Icon from '../../../shared/ui/Icon.jsx';

const LANGS = ['ja', 'en', 'vi'];
const SIZES = ['compact', 'standard', 'full'];
const MAX_REPAIRS = 2;
// The style list the model chooses from (ids only go to the main process).
const STYLES = MANUAL_STYLE_LIST.map((s) => ({
  id: s.id,
  name: s.name,
  layout: s.layout,
  dark: !!s.dark,
}));
const requestId = () => `ai-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * Generate with AI: describe the manual (and attach sources), Claude replies
 * with a manual spec in TOON (electron/ai-generate.cjs), the spec is built
 * like the manual-master skill's (model/fromSpec.js) and added as a new
 * manual. Builder errors go back to Claude for up to two repair rounds.
 */
export default function AiGenerateDialog({ defaultLanguage, onCreated, onCancel }) {
  const mt = useMt();
  const ai = api.ai;
  const ref = useRef(null);
  const titleId = useId();
  const [settings, setSettings] = useState(null);
  const [editingKey, setEditingKey] = useState(false);
  const [keyText, setKeyText] = useState('');
  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState(
    LANGS.includes(defaultLanguage) ? defaultLanguage : 'ja',
  );
  const [size, setSize] = useState('standard');
  const [style, setStyle] = useState('');
  const [sources, setSources] = useState([]);
  const [run, setRun] = useState(null); // { id, stage, chars, attempt }
  const [error, setError] = useState('');
  const [lastToon, setLastToon] = useState('');
  const current = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.open && dialog.close();
  }, []);
  useEffect(() => {
    ai?.status().then(setSettings, (e) => setError(e.message));
    return ai?.onProgress((p) => {
      if (p.requestId === current.current)
        setRun((r) => (r ? { ...r, stage: p.stage, chars: p.chars ?? r.chars } : r));
    });
  }, [ai]);

  const saveSettings = async (update) => {
    setError('');
    try {
      setSettings(await ai.configure(update));
      setEditingKey(false);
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
    setLastToon('');
    let repair = null;
    try {
      for (let attempt = 0; attempt <= MAX_REPAIRS; attempt++) {
        const id = requestId();
        current.current = id;
        setRun({ id, stage: 'request', chars: 0, attempt });
        const result = await ai.generate({
          requestId: id,
          prompt,
          language,
          size,
          style,
          styles: STYLES,
          sources: sources.map((s) => s.token),
          repair,
        });
        if (result.status === 'canceled') return setRun(null);
        setLastToon(result.toon || '');
        let errors = result.errors || [];
        if (result.status === 'ok') {
          const built = buildFromSpec({
            ...result.spec,
            language: result.spec.language || language,
          });
          errors = built.errors;
          if (!errors.length) {
            setRun((r) => ({ ...r, stage: 'saving' }));
            await onCreated(built.manual, { warnings: built.warnings, toon: result.toon });
            return;
          }
        }
        repair = { previous: result.toon || '', errors };
        if (attempt === MAX_REPAIRS)
          throw new Error(mt('ai.invalid', { errors: errors.slice(0, 3).join(' · ') }));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      current.current = null;
      setRun(null);
    }
  };
  const cancel = () => {
    if (run) ai.cancel(run.id);
    else onCancel();
  };

  const noKey = settings && settings.keySource === 'none';
  const showKeyForm = settings && (editingKey || noKey);
  const canGenerate = !!ai && !run && (prompt.trim() || sources.length);
  const stage = run
    ? run.stage === 'writing'
      ? mt('ai.writing', { n: run.chars })
      : run.stage === 'saving'
        ? mt('ai.saving')
        : mt('ai.waiting')
    : '';

  return (
    <dialog
      ref={ref}
      className="mc-dialog mc-dialog--wide mc-ai"
      aria-labelledby={titleId}
      aria-busy={!!run}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <h2 id={titleId} className="mc-h2">
        {mt('ai.title')}
      </h2>
      <p className="mc-muted">{mt('ai.text')}</p>

      {!ai && <p className="mc-field__error">{mt('ai.desktopOnly')}</p>}

      {ai && settings && (
        <div className="mc-ai__key">
          {showKeyForm ? (
            <form
              className="mc-ai__keyform"
              onSubmit={(event) => {
                event.preventDefault();
                saveSettings({ apiKey: keyText });
              }}
            >
              <label className="mc-field">
                <span className="mc-field__label">{mt('ai.apiKey')}</span>
                <input
                  type="password"
                  className="mc-input"
                  autoComplete="off"
                  spellCheck={false}
                  value={keyText}
                  placeholder="sk-ant-…"
                  onChange={(e) => setKeyText(e.target.value)}
                />
                <span className="mc-field__hint">
                  {settings.canSaveKey ? mt('ai.keyHint') : mt('ai.keyNoEncryption')}
                </span>
              </label>
              <div className="mc-ai__keyactions">
                <button
                  type="submit"
                  className="mc-btn"
                  disabled={!keyText.trim() || !settings.canSaveKey}
                >
                  {mt('ai.saveKey')}
                </button>
                {editingKey && (
                  <button type="button" className="mc-btn" onClick={() => setEditingKey(false)}>
                    {mt('list.cancel')}
                  </button>
                )}
              </div>
            </form>
          ) : (
            <p className="mc-ai__keyline">
              <Icon type="lock" size={14} />
              <span>{mt(settings.keySource === 'env' ? 'ai.keyFromEnv' : 'ai.keySaved')}</span>
              <button type="button" className="mc-linkbtn" onClick={() => setEditingKey(true)}>
                {mt('ai.changeKey')}
              </button>
              {settings.keySource === 'saved' && (
                <button
                  type="button"
                  className="mc-linkbtn"
                  onClick={() => saveSettings({ apiKey: null })}
                >
                  {mt('ai.removeKey')}
                </button>
              )}
            </p>
          )}
        </div>
      )}

      <label className="mc-field">
        <span className="mc-field__label">{mt('ai.prompt')}</span>
        <textarea
          className="mc-input mc-textarea"
          rows={6}
          value={prompt}
          disabled={!!run}
          placeholder={mt('ai.promptPlaceholder')}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>

      <div className="mc-field">
        <span className="mc-field__label">{mt('ai.sources')}</span>
        <div className="mc-ai__sources">
          {sources.map((s) => (
            <span key={s.token} className="mc-ai__chip" title={s.name}>
              <Icon type={s.kind === 'image' ? 'image' : 'file'} size={14} />
              <span className="mc-ai__chipname">{s.name}</span>
              <button
                type="button"
                className="mc-ai__chipx"
                aria-label={mt('ai.removeSource', { name: s.name })}
                disabled={!!run}
                onClick={() => setSources((list) => list.filter((x) => x.token !== s.token))}
              >
                <Icon type="close" size={12} />
              </button>
            </span>
          ))}
          <button
            type="button"
            className="mc-btn mc-btn--sm"
            onClick={addSources}
            disabled={!ai || !!run || sources.length >= 5}
          >
            <Icon type="plus" size={14} />
            {mt('ai.addSource')}
          </button>
        </div>
        <span className="mc-field__hint">{mt('ai.sourcesHint')}</span>
      </div>

      <div className="mc-ai__options">
        <label className="mc-field">
          <span className="mc-field__label">{mt('list.language')}</span>
          <select
            className="mc-input"
            value={language}
            disabled={!!run}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {mt(`ai.lang.${l}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="mc-field">
          <span className="mc-field__label">{mt('ai.size')}</span>
          <select
            className="mc-input"
            value={size}
            disabled={!!run}
            onChange={(e) => setSize(e.target.value)}
          >
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {mt(`ai.size.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="mc-field">
          <span className="mc-field__label">{mt('newManual.style')}</span>
          <select
            className="mc-input"
            value={style}
            disabled={!!run}
            onChange={(e) => setStyle(e.target.value)}
          >
            <option value="">{mt('ai.styleAuto')}</option>
            {MANUAL_STYLE_LIST.map((s) => (
              <option key={s.id} value={s.id}>
                {s.source ? s.name : mt(`newManual.style.${s.id}`)}
              </option>
            ))}
          </select>
        </label>
        {settings && (
          <label className="mc-field">
            <span className="mc-field__label">{mt('ai.model')}</span>
            <select
              className="mc-input"
              value={settings.model}
              disabled={!!run}
              onChange={(e) => saveSettings({ model: e.target.value })}
            >
              {settings.models.map((m) => (
                <option key={m} value={m}>
                  {mt(`ai.model.${m}`)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {run && (
        <p className="mc-ai__status" role="status">
          <span className="mc-ai__spinner" aria-hidden="true" />
          {stage}
          {run.attempt > 0 && ` · ${mt('ai.repairing', { n: run.attempt })}`}
        </p>
      )}
      {error && (
        <p className="mc-field__error" role="alert">
          {error}
        </p>
      )}

      <div className="mc-dialog__actions">
        {lastToon && error && !run && (
          <button
            type="button"
            className="mc-btn"
            onClick={() => ai.saveToon({ toon: lastToon, title: prompt.slice(0, 40) })}
          >
            {mt('ai.saveToon')}
          </button>
        )}
        <div className="mc-spacer" />
        <button type="button" className="mc-btn" onClick={cancel}>
          {run ? mt('ai.stop') : mt('list.cancel')}
        </button>
        <button
          type="button"
          className="mc-btn mc-btn--primary"
          onClick={generate}
          disabled={!canGenerate}
        >
          <Icon type="sparkles" size={15} />
          {mt('ai.generate')}
        </button>
      </div>
    </dialog>
  );
}
