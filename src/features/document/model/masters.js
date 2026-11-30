// Master pages. Pure module.
//
// A master page is a page frame with `settings.master`; it is not part of
// the document (not numbered, not exported). Every element on a master page
// is INHERITED by the pages linked to it: each page gets an instance (a copy
// at the same page-local place) marked customData.inkdesk.inherited =
// { masterId, sourceId, sourceVersion }, locked so it is not edited by
// accident. Editing the master re-syncs every instance except LOCAL
// OVERRIDES (an instance the user chose to override keeps its own content).
// A CONTENT SLOT on a master (customData.inkdesk.slot) is inherited unlocked
// and only its geometry follows the master, so pages fill it themselves.
import { PX_PER_MM } from './units.js';
import {
  isPageFrame,
  mastersOf,
  normalizePageSettings,
  pageCustomData,
  pagesOf,
} from './schema.js';
import { cloneElements, elementId, pageChildren, withChanges } from './pageOps.js';

const inheritedOf = (e) => e.customData?.inkdesk?.inherited || null;
export const isInherited = (e) => !!inheritedOf(e);
export const isOverridden = (e) => inheritedOf(e)?.overridden === true;
export const isSlot = (e) => !!e.customData?.inkdesk?.slot;

const withInherited = (e, inherited) => ({
  ...(e.customData || {}),
  inkdesk: { ...(e.customData?.inkdesk || {}), inherited },
});
const withoutInherited = (e) => {
  const { inherited: _i, ...rest } = e.customData?.inkdesk || {};
  return { ...(e.customData || {}), inkdesk: rest };
};

/**
 * Brings every linked page in line with its master page. Returns the same
 * array when nothing changed.
 */
export function syncMasters(elements) {
  const masters = new Map(mastersOf(elements).map((m) => [m.id, m]));
  const pages = pagesOf(elements);
  const live = elements.filter((e) => !e.isDeleted);
  const byId = new Map(elements.map((e) => [e.id, e]));
  const replace = new Map(); // id → new element (or deleted)
  const added = [];
  // Instances whose master link is gone (page unlinked or master deleted).
  for (const e of live) {
    const inh = inheritedOf(e);
    if (!inh) continue;
    const page = pages.find((p) => p.id === e.frameId);
    const source = byId.get(inh.sourceId);
    const linked = page && page.masterId === inh.masterId && masters.has(inh.masterId);
    if (linked && source && !source.isDeleted && source.frameId === inh.masterId) continue;
    replace.set(
      e.id,
      inh.overridden
        ? withChanges(e, { customData: withoutInherited(e), locked: false })
        : withChanges(e, { isDeleted: true }),
    );
  }
  for (const page of pages) {
    const master = page.masterId && masters.get(page.masterId);
    if (!master) continue;
    const sources = pageChildren(elements, master.id);
    if (!sources.length) continue;
    const instances = new Map();
    for (const e of live)
      if (e.frameId === page.id && inheritedOf(e)?.masterId === master.id && !replace.has(e.id))
        instances.set(inheritedOf(e).sourceId, e);
    const dx = page.x - master.x,
      dy = page.y - master.y;
    const stale = sources.filter((src) => {
      const inst = instances.get(src.id);
      if (!inst) return true;
      if (isOverridden(inst)) return false;
      const inh = inheritedOf(inst);
      if (inh.sourceVersion !== src.version) return true;
      return Math.abs(inst.x - (src.x + dx)) > 1e-6 || Math.abs(inst.y - (src.y + dy)) > 1e-6;
    });
    if (!stale.length) continue;
    // Re-clone every non-overridden source together so references between
    // them (bound text, layout parents, arrow bindings) point to instances.
    const cloneSet = sources.filter((src) => !isOverridden(instances.get(src.id) || {}));
    const { copies } = cloneElements(cloneSet, dx, dy, {
      frameId: page.id,
      idFor: (src) => instances.get(src.id)?.id ?? elementId('el'),
    });
    // References to overridden instances keep pointing at them.
    const overridden = new Map(
      [...instances].filter(([, i]) => isOverridden(i)).map(([s, i]) => [s, i.id]),
    );
    copies.forEach((copy, i) => {
      const src = cloneSet[i];
      const existing = instances.get(src.id);
      let next = {
        ...copy,
        locked: !isSlot(src),
        customData: withInherited(copy, {
          masterId: master.id,
          sourceId: src.id,
          sourceVersion: src.version,
        }),
      };
      if (next.containerId && overridden.has(next.containerId))
        next.containerId = overridden.get(next.containerId);
      const parent = next.customData.inkdesk.item?.parentId;
      if (parent && overridden.has(parent))
        next.customData.inkdesk.item = {
          ...next.customData.inkdesk.item,
          parentId: overridden.get(parent),
        };
      if (existing) {
        // Keep the instance's identity, bump its version.
        next = { ...next, version: (existing.version || 0) + 1, index: existing.index };
        replace.set(existing.id, next);
      } else added.push(next);
    });
  }
  if (!replace.size && !added.length) return elements;
  const out = elements.map((e) => replace.get(e.id) || e);
  // New instances go right after their page's frame children (behind page content).
  return [...out, ...added];
}

/** Links pages to a master page (null unlinks). */
export function assignMaster(elements, pageIds, masterId) {
  const set = new Set(pageIds);
  return elements.map((e) => {
    if (!set.has(e.id) || !isPageFrame(e)) return e;
    const s = normalizePageSettings(e.customData?.inkdesk?.page);
    if (s.master) return e;
    return withChanges(e, {
      customData: pageCustomData(e, { ...s, masterId, inheritSettings: true }),
    });
  });
}

/** Detaches a page from its master: instances become ordinary elements. */
export function detachPage(elements, pageId) {
  return elements.map((e) => {
    if (e.id === pageId && isPageFrame(e)) {
      const s = normalizePageSettings(e.customData?.inkdesk?.page);
      return withChanges(e, { customData: pageCustomData(e, { ...s, masterId: null }) });
    }
    if (e.frameId === pageId && inheritedOf(e) && !e.isDeleted)
      return withChanges(e, { customData: withoutInherited(e), locked: false });
    return e;
  });
}

/** Makes inherited elements local overrides (unlocked, no longer synced). */
export function overrideElements(elements, ids) {
  const set = new Set(ids);
  return elements.map((e) =>
    set.has(e.id) && inheritedOf(e)
      ? withChanges(e, {
          locked: false,
          customData: withInherited(e, { ...inheritedOf(e), overridden: true }),
        })
      : e,
  );
}

/** Drops a page's local overrides; the next sync restores the master content. */
export function resetOverrides(elements, pageId) {
  return elements.map((e) =>
    e.frameId === pageId && isOverridden(e) && !e.isDeleted
      ? withChanges(e, { isDeleted: true })
      : e,
  );
}

/**
 * Applies a master to pages by rule: 'all' | 'odd' | 'even' | 'range'
 * (1-based `from`..`to`) | explicit `ids`.
 */
export function masterTargets(pages, rule, { from = 1, to = pages.length, ids = [] } = {}) {
  return pages
    .map((p, i) => ({ p, n: i + 1 }))
    .filter(({ p, n }) =>
      rule === 'all'
        ? true
        : rule === 'odd'
          ? n % 2 === 1
          : rule === 'even'
            ? n % 2 === 0
            : rule === 'range'
              ? n >= from && n <= to
              : ids.includes(p.id),
    )
    .map(({ p }) => p.id);
}

/** Where master pages sit on the canvas: a column left of the document pages. */
export function masterPosition(elements, gapMm = 40) {
  const pages = pagesOf(elements);
  const masters = mastersOf(elements);
  const left = Math.min(0, ...pages.map((p) => p.x));
  const top = Math.min(0, ...pages.map((p) => p.y));
  const below = masters.length
    ? Math.max(...masters.map((m) => m.y + m.height)) + gapMm * PX_PER_MM
    : top;
  const width = Math.max(210 * PX_PER_MM, ...masters.map((m) => m.width));
  return { x: left - width - gapMm * 2 * PX_PER_MM, y: below };
}
