// Page guides. A guide is a line on one page at a position in page mm:
// axis 'x' = vertical line at X, axis 'y' = horizontal line at Y. Guides are
// editor-only (never exported). Pure module.

let counter = 0;
export function guideId() {
  counter = (counter + 1) % 1296;
  return `gd-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeGuide(g) {
  if (!g || (g.axis !== 'x' && g.axis !== 'y') || !Number.isFinite(g.position)) return null;
  return {
    id: typeof g.id === 'string' && g.id ? g.id : guideId(),
    axis: g.axis,
    position: g.position,
    locked: g.locked === true,
  };
}

export const addGuide = (guides, axis, position) => [
  ...guides,
  { id: guideId(), axis, position, locked: false },
];
export const moveGuide = (guides, id, position) =>
  guides.map((g) => (g.id === id && !g.locked ? { ...g, position } : g));
export const removeGuide = (guides, id) => guides.filter((g) => g.id !== id);
export const setGuideLocked = (guides, id, locked) =>
  guides.map((g) => (g.id === id ? { ...g, locked } : g));
/** Copy of a guide `offset` mm further along its axis. */
export function duplicateGuide(guides, id, offset = 5) {
  const g = guides.find((guide) => guide.id === id);
  return g ? addGuide(guides, g.axis, g.position + offset) : guides;
}
/** Removes all unlocked guides. */
export const clearGuides = (guides) => guides.filter((g) => g.locked);
