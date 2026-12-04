// Fading ink: while the mode is on, everything drawn stays for a few seconds,
// then fades out and is removed — like the laser, but for any tool (pen,
// shapes, arrows, text). Pure model; useFadingInk.js runs it on the scene.
//
// Only items created while the mode is on fade. Items InkDesk manages itself
// (Listing markers, labels, connectors) never fade. An item that is
// still being drawn, typed, or is selected keeps its full opacity and its
// clock restarts, so it never vanishes under the pointer.

export const FADE_HOLD_OPTIONS = [2000, 3000, 5000, 10000];
export const FADE_MS = 800;
export const DEFAULT_FADING_INK = { holdMs: 3000 };
const STORAGE_KEY = 'inkdesk.fading-ink';

export function normalizeFadingInk(value) {
  const holdMs = Number(value?.holdMs);
  return { holdMs: FADE_HOLD_OPTIONS.includes(holdMs) ? holdMs : DEFAULT_FADING_INK.holdMs };
}

export function readFadingInk() {
  try {
    return normalizeFadingInk(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return DEFAULT_FADING_INK;
  }
}

export function storeFadingInk(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeFadingInk(value)));
  } catch {}
}

// Listing markers, labels, connectors and parts (strokes also carry
// customData.inkdesk, for per-item zoom, and do fade).
const managed = (e) =>
  String(e.customData?.inkdesk?.kind || '').startsWith('listing') ||
  !!e.customData?.inkdesk?.markerId;

/** Ids of the items in use right now (being drawn, typed or selected). */
export function busyIds(appState = {}) {
  const ids = new Set(Object.keys(appState.selectedElementIds || {}));
  for (const key of ['newElement', 'multiElement', 'editingTextElement', 'resizingElement'])
    if (appState[key]?.id) ids.add(appState[key].id);
  return ids;
}

/**
 * Starts watching: every item already on the scene is left alone.
 * Returns { ignore: Set, tracked: Map<id, { since, opacity }> }.
 */
export function startFading(elements) {
  return { ignore: new Set(elements.map((e) => e.id)), tracked: new Map() };
}

/**
 * Notes new items and restarts the clock of busy ones (mutates `state`).
 * Returns true when anything is being tracked.
 */
export function observe(state, elements, appState, now) {
  const busy = busyIds(appState);
  for (const e of elements) {
    if (e.isDeleted || state.ignore.has(e.id)) continue;
    if (managed(e)) {
      state.ignore.add(e.id);
      continue;
    }
    const t = state.tracked.get(e.id);
    if (!t) state.tracked.set(e.id, { since: now, opacity: e.opacity ?? 100 });
    else if (busy.has(e.id)) t.since = now;
  }
  return state.tracked.size > 0;
}

/**
 * The scene after one tick: tracked items past their hold time fade
 * (opacity) and, once invisible, are deleted. Returns { elements, changed }.
 */
export function fadeStep(state, elements, appState, now, settings) {
  const { holdMs } = normalizeFadingInk(settings);
  const busy = busyIds(appState);
  let changed = false;
  const out = elements.map((e) => {
    const t = state.tracked.get(e.id);
    if (!t) return e;
    if (e.isDeleted) {
      state.tracked.delete(e.id);
      return e;
    }
    if (busy.has(e.id)) {
      t.since = now;
      if (e.opacity === t.opacity) return e;
      changed = true;
      return bump(e, { opacity: t.opacity });
    }
    const progress = (now - t.since - holdMs) / FADE_MS;
    if (progress <= 0) return e;
    if (progress >= 1) {
      state.tracked.delete(e.id);
      state.ignore.add(e.id);
      changed = true;
      return bump(e, { isDeleted: true });
    }
    const opacity = Math.max(0, Math.round(t.opacity * (1 - progress)));
    if (opacity === e.opacity) return e;
    changed = true;
    return bump(e, { opacity });
  });
  return { elements: changed ? out : elements, changed };
}

const bump = (e, patch) => ({
  ...e,
  ...patch,
  version: (e.version || 0) + 1,
  versionNonce: Math.floor(Math.random() * 2 ** 31),
  updated: Date.now(),
});

/** Whether a key event toggles fading ink (Shift+F); unmodified F stays the frame tool. */
export function fadingInkKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false;
  if (event.code !== 'KeyF' || !event.shiftKey) return false;
  return !event.target?.closest?.('input, textarea, select, [contenteditable="true"]');
}
