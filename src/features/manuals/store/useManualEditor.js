// Editor state for one manual: load, edit through pure ops with undo/redo,
// and autosave ~1 s after the last change.
//
//   const editor = useManualEditor(id);
//   const { id: pageId } = editor.apply((m) => ops.addPage(m, chapterId), { coalesce });
//
// `apply` takes a function of the current manual returning either a manual or
// an op result `{ manual, ... }`, records one undo step (edits with the same
// `coalesce` key within 1 s merge, e.g. typing), and returns the op result.
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { api } from '../api.js';
import * as history from '../model/history.js';

export const AUTOSAVE_MS = 1000;

function reducer(state, action) {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        status: 'ready',
        history: history.createHistory(action.manual),
        // A converted document (old annotations → drawings) is saved at once.
        version: action.converted ? 1 : 0,
        savedVersion: 0,
      };
    case 'failed':
      return { ...state, status: 'error', error: action.error };
    case 'push': {
      const next = history.push(state.history, action.manual, { coalesce: action.coalesce });
      return next === state.history
        ? state
        : { ...state, history: next, version: state.version + 1 };
    }
    case 'undo':
      return history.canUndo(state.history)
        ? { ...state, history: history.undo(state.history), version: state.version + 1 }
        : state;
    case 'redo':
      return history.canRedo(state.history)
        ? { ...state, history: history.redo(state.history), version: state.version + 1 }
        : state;
    case 'saving':
      return { ...state, saving: true, saveError: null };
    case 'saved':
      return {
        ...state,
        saving: false,
        savedVersion: Math.max(state.savedVersion, action.version),
        // Stamp the server's updatedAt without an undo step.
        history: history.replacePresent(state.history, {
          ...state.history.present,
          updatedAt: action.updatedAt,
          updatedBy: action.updatedBy,
        }),
      };
    case 'saveFailed':
      return { ...state, saving: false, saveError: action.error, errorVersion: action.version };
    default:
      return state;
  }
}

const initial = {
  status: 'loading',
  error: null,
  history: null,
  version: 0,
  savedVersion: 0,
  saving: false,
  saveError: null,
  errorVersion: -1,
};

export function useManualEditor(id) {
  const [state, dispatch] = useReducer(reducer, initial);
  const latest = useRef(state);
  latest.current = state;
  // The document `apply` builds on. Updated synchronously by apply so several
  // applies in one event handler chain correctly before React re-renders.
  const present = useRef(null);
  present.current = state.history?.present ?? null;

  useEffect(() => {
    let live = true;
    api
      .get(id)
      .then(async (manual) => {
        // Screenshots with pre-scene annotations become drawing scenes.
        const { migrateManual } = await import('../drawing/scene.js');
        return migrateManual(manual);
      })
      .then(
        ({ manual, changed }) => live && dispatch({ type: 'loaded', manual, converted: changed }),
        (error) => live && dispatch({ type: 'failed', error }),
      );
    return () => {
      live = false;
    };
  }, [id]);

  const save = useCallback(async () => {
    const { history: h, version, savedVersion, saving } = latest.current;
    if (!h || saving || version === savedVersion) return;
    dispatch({ type: 'saving' });
    try {
      const stamp = await api.save(h.present);
      dispatch({ type: 'saved', version, ...stamp });
    } catch (error) {
      dispatch({ type: 'saveFailed', error, version });
    }
  }, []);

  // Debounced autosave; re-arms after each change and after a save finishes
  // if edits arrived meanwhile. A failed save waits for retrySave or a new edit.
  useEffect(() => {
    if (state.status !== 'ready' || state.saving || state.version === state.savedVersion) return;
    if (state.saveError && state.errorVersion === state.version) return;
    const timer = setTimeout(save, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [
    state.status,
    state.version,
    state.savedVersion,
    state.saving,
    state.saveError,
    state.errorVersion,
    save,
  ]);

  // Leaving the editor (route change, window close) saves pending edits. The
  // IPC message is sent synchronously, so the main process completes it even
  // when the page unloads.
  useEffect(() => {
    const flush = () => {
      const { version, savedVersion, history: h } = latest.current;
      if (h && version !== savedVersion) api.save(h.present).catch(() => {});
    };
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, []);

  const apply = useCallback((recipe, { coalesce = null } = {}) => {
    const current = present.current;
    if (!current) return null;
    const result = recipe(current);
    const manual = result && result.chapters ? result : result?.manual;
    if (manual && manual !== current) {
      present.current = manual;
      dispatch({ type: 'push', manual, coalesce });
    }
    return result;
  }, []);

  const h = state.history;
  const dirty = state.version !== state.savedVersion;
  return {
    status: state.status,
    error: state.error,
    manual: h?.present ?? null,
    apply,
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: !!h && history.canUndo(h),
    canRedo: !!h && history.canRedo(h),
    /** 'saved' | 'pending' | 'saving' | 'error' */
    saveState: state.saving ? 'saving' : state.saveError ? 'error' : dirty ? 'pending' : 'saved',
    saveError: state.saveError,
    retrySave: save,
  };
}
