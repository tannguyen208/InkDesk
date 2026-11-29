// Smart Listing numbering engine. Pure: works on plain node data (the
// customData.inkdesk of each node's body element) and group configs, so it is
// unit-tested without the drawing engine.
//
// Node (adapted from the spec's ListingNode; stored in customData.inkdesk):
//   { id, groupId, order, presetId, number, numberOverride?, lockedNumber?,
//     title?, description?, status?, icon?, prefix?, suffix?, styleOverrides?,
//     anchor?, createdAt }
//   `number` is the value assigned at creation (used by stable numbering and
//   kept for older Listing data); `order` is the sequence position.
// Group (spec's ListingGroup; stored on every node as `group`):
//   { id, name, startNumber, increment, padding, format, prefix, suffix,
//     numberingMode: 'dynamic'|'stable', presetId, autoConnect, parent }
import { formatLabel, FORMATS } from './formats.js';

export const DEFAULT_GROUP_ID = 'listing-default';
const int = (value, fallback) =>
  Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback;

export function normalizeGroup(group = {}) {
  return {
    id: typeof group.id === 'string' && group.id ? group.id : DEFAULT_GROUP_ID,
    name: typeof group.name === 'string' ? group.name : '',
    startNumber: int(group.startNumber, 1),
    increment: int(group.increment, 1) || 1,
    padding: Math.max(0, Math.min(8, int(group.padding, 0))),
    format: FORMATS.includes(group.format) ? group.format : 'numeric',
    prefix: typeof group.prefix === 'string' ? group.prefix.slice(0, 24) : '',
    suffix: typeof group.suffix === 'string' ? group.suffix.slice(0, 24) : '',
    numberingMode: group.numberingMode === 'stable' ? 'stable' : 'dynamic',
    presetId: typeof group.presetId === 'string' ? group.presetId : 'circle',
    autoConnect: group.autoConnect === true,
    // Started to continue another group's numbering (preset change): its
    // start number only holds while that numbering is on the canvas.
    continued: group.continued === true,
    parent: int(group.parent, 1),
  };
}

/** Node data with defaults for Listing markers made before Smart Listing. */
export function normalizeNode(data = {}, id = data.id) {
  const number = int(data.number, 1);
  return {
    ...data,
    id,
    groupId: data.groupId || data.group?.id || DEFAULT_GROUP_ID,
    order: Number.isFinite(Number(data.order)) ? Number(data.order) : number,
    number,
    presetId: data.presetId || 'circle',
    createdAt: data.createdAt || '',
  };
}

/** Nodes of one group in sequence order (order, then creation, then id). */
export function orderedNodes(nodes, groupId) {
  return nodes
    .filter((n) => n.groupId === groupId)
    .sort(
      (a, b) =>
        a.order - b.order ||
        String(a.createdAt).localeCompare(String(b.createdAt)) ||
        String(a.id).localeCompare(String(b.id)),
    );
}

const has = (v) => v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v));

/**
 * Value of every node of an ordered group.
 * - dynamic: start + k × increment along the sequence. A node with
 *   `numberOverride` takes that value and the count continues from it; a node
 *   with `lockedNumber` keeps its value and is skipped by the count.
 * - stable: each node keeps the number it was created with (gaps stay after
 *   deletions) unless overridden or locked.
 * @returns {Map<string, number>}
 */
export function computeValues(ordered, groupConfig) {
  const group = normalizeGroup(groupConfig);
  const values = new Map();
  let running = group.startNumber;
  for (const node of ordered) {
    if (has(node.lockedNumber)) {
      values.set(node.id, int(node.lockedNumber));
      continue;
    }
    if (group.numberingMode === 'stable') {
      values.set(node.id, has(node.numberOverride) ? int(node.numberOverride) : node.number);
      continue;
    }
    if (has(node.numberOverride)) running = int(node.numberOverride);
    values.set(node.id, running);
    running += group.increment;
  }
  return values;
}

/** Label text of every node: value spelled in the group's format. */
export function computeLabels(ordered, groupConfig) {
  const group = normalizeGroup(groupConfig);
  const values = computeValues(ordered, group);
  const labels = new Map();
  for (const node of ordered) {
    const { text, circledFallback } = formatLabel(values.get(node.id), {
      format: group.format,
      padding: group.padding,
      prefix: node.prefix ?? group.prefix,
      suffix: node.suffix ?? group.suffix,
      total: ordered.length,
      parent: group.parent,
    });
    labels.set(node.id, { value: values.get(node.id), text, circledFallback });
  }
  return labels;
}

/** Value the next placed node will get (for the cursor preview). */
export function nextValue(ordered, groupConfig) {
  const group = normalizeGroup(groupConfig);
  if (group.numberingMode === 'stable') {
    const numbers = ordered.filter((n) => !has(n.lockedNumber)).map((n) => n.number);
    return numbers.length ? Math.max(...numbers) + group.increment : group.startNumber;
  }
  const values = computeValues(ordered, group);
  const last = [...ordered].reverse().find((n) => !has(n.lockedNumber));
  return last ? values.get(last.id) + group.increment : group.startNumber;
}

/** Label of the next node (preview), including the fraction's new total. */
export function nextLabel(ordered, groupConfig) {
  const group = normalizeGroup(groupConfig);
  return formatLabel(nextValue(ordered, group), {
    format: group.format,
    padding: group.padding,
    prefix: group.prefix,
    suffix: group.suffix,
    total: ordered.length + 1,
    parent: group.parent,
  });
}

/** Order for a node appended at the end. */
export const appendOrder = (ordered) =>
  ordered.length ? ordered[ordered.length - 1].order + 1 : 1;

/** Order for a node inserted right after `afterId` (or first when null). */
export function insertOrder(ordered, afterId) {
  if (!ordered.length) return 1;
  const index = afterId ? ordered.findIndex((n) => n.id === afterId) : -1;
  if (index < 0) return ordered[0].order - 1;
  const before = ordered[index].order;
  const after = ordered[index + 1]?.order;
  return after === undefined ? before + 1 : (before + after) / 2;
}

/**
 * Reindex (R): orders become 1..n in sequence; in stable mode numbers are
 * reassigned start, start+increment, … (locked numbers stay). Ids, positions
 * and styles are untouched.
 * @returns {Map<string, { order: number, number: number }>}
 */
export function reindex(ordered, groupConfig) {
  const group = normalizeGroup(groupConfig);
  const out = new Map();
  let running = group.startNumber;
  ordered.forEach((node, index) => {
    let number = node.number;
    if (!has(node.lockedNumber)) {
      number = running;
      running += group.increment;
    }
    out.set(node.id, { order: index + 1, number });
  });
  return out;
}

/** Number stored on a new node (stable numbering keeps it for good). */
export const creationNumber = (ordered, groupConfig) => nextValue(ordered, groupConfig);

/**
 * A new group (Shift+N): unique id, numbering restarts at the start value,
 * style and preset inherited from the current group; a hierarchical list
 * moves on to the next parent number.
 */
export function newGroup(current, existingGroups = [], id) {
  const base = normalizeGroup(current);
  const parents = existingGroups.map((g) => normalizeGroup(g).parent);
  return {
    ...base,
    id,
    name: '',
    parent: base.format === 'hierarchical' ? Math.max(base.parent, ...parents) + 1 : base.parent,
  };
}
