// Undo/redo over whole Manual documents. Ops never mutate documents, so a
// history entry is just the previous document (structural sharing is not
// needed at manual sizes). Consecutive edits with the same `coalesce` key
// inside `window` ms (typing in one field) become one undo step.

export const HISTORY_LIMIT = 100;
export const COALESCE_MS = 1000;

/** @returns {{ present, past: any[], future: any[], lastKey: string|null, lastAt: number }} */
export function createHistory(present) {
  return { present, past: [], future: [], lastKey: null, lastAt: 0 };
}

export function push(
  history,
  next,
  { coalesce = null, now = Date.now(), limit = HISTORY_LIMIT } = {},
) {
  if (next === history.present) return history;
  const merge =
    coalesce !== null &&
    coalesce === history.lastKey &&
    now - history.lastAt < COALESCE_MS &&
    history.past.length > 0;
  const past = merge ? history.past : [...history.past, history.present].slice(-limit);
  return { present: next, past, future: [], lastKey: coalesce, lastAt: now };
}

export const canUndo = (history) => history.past.length > 0;
export const canRedo = (history) => history.future.length > 0;

export function undo(history) {
  if (!canUndo(history)) return history;
  const previous = history.past[history.past.length - 1];
  return {
    present: previous,
    past: history.past.slice(0, -1),
    future: [history.present, ...history.future],
    lastKey: null,
    lastAt: 0,
  };
}

export function redo(history) {
  if (!canRedo(history)) return history;
  const [next, ...future] = history.future;
  return {
    present: next,
    past: [...history.past, history.present],
    future,
    lastKey: null,
    lastAt: 0,
  };
}

/** Replaces the present without an undo step (e.g. stamping updatedAt after a save). */
export const replacePresent = (history, present) => ({ ...history, present });
