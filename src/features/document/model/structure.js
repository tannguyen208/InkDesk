// Document structure (hierarchy) and document data. Pure module.
//
// The structure, document variables and saved page templates live in ONE
// scene element — the document data element (a locked, invisible 1 × 1
// rectangle outside every page) — so the drawing editor's undo / redo,
// save and load cover them exactly like page and content changes.
//
// Structure node: { id, type, title, pageId, collapsed, children: [] }.
// A node starts at its page; numbering follows the node types:
//   volume / part     I, II, …          chapter       1, 2, …
//   section           1.1               subsection    1.1.1
//   topic / subtopic  1.1.1.1 / …       appendix      A, B, …
//   pageGroup / sectionGroup            unnumbered groups
import { withChanges } from './pageOps.js';

export const NODE_TYPES = [
  'volume',
  'part',
  'chapter',
  'section',
  'subsection',
  'topic',
  'subtopic',
  'appendix',
  'pageGroup',
  'sectionGroup',
];
export const DATA_ID = 'inkdesk-document-data';

let counter = 0;
export function nodeId() {
  counter = (counter + 1) % 1296;
  return `nd-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeNode(n) {
  if (!n || typeof n !== 'object') return null;
  return {
    id: typeof n.id === 'string' && n.id ? n.id : nodeId(),
    type: NODE_TYPES.includes(n.type) ? n.type : 'chapter',
    title: typeof n.title === 'string' ? n.title : '',
    pageId: typeof n.pageId === 'string' ? n.pageId : null,
    collapsed: n.collapsed === true,
    children: (Array.isArray(n.children) ? n.children : []).map(normalizeNode).filter(Boolean),
  };
}

export function normalizeData(d) {
  const variables = {};
  if (d?.variables && typeof d.variables === 'object')
    for (const [k, v] of Object.entries(d.variables))
      if (/^[\w.-]+$/.test(k) && (typeof v === 'string' || typeof v === 'number'))
        variables[k] = String(v);
  return {
    structure: (Array.isArray(d?.structure) ? d.structure : []).map(normalizeNode).filter(Boolean),
    variables,
    // Revision history (改訂履歴), oldest first: [{ version, date, note }].
    revisions: (Array.isArray(d?.revisions) ? d.revisions : [])
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        version: String(r.version ?? ''),
        date: String(r.date ?? ''),
        note: String(r.note ?? ''),
      })),
    templates: (Array.isArray(d?.templates) ? d.templates : []).filter(
      (t) => t && typeof t.id === 'string' && Array.isArray(t.elements) && t.page,
    ),
  };
}

export const dataElementOf = (elements) =>
  elements.find((e) => e.id === DATA_ID && !e.isDeleted) || null;
export const documentData = (elements) =>
  normalizeData(dataElementOf(elements)?.customData?.inkdesk?.documentData);

/**
 * Elements with the document data replaced by `data` (the element is
 * created with `makeElement()` when missing).
 */
export function setDocumentData(elements, data, makeElement) {
  const current = dataElementOf(elements);
  const customData = (e) => ({
    ...(e.customData || {}),
    inkdesk: { ...(e.customData?.inkdesk || {}), documentData: normalizeData(data) },
  });
  if (current)
    return elements.map((e) => (e === current ? withChanges(e, { customData: customData(e) }) : e));
  const created = makeElement();
  return [
    ...elements.filter((e) => e.id !== DATA_ID),
    { ...created, customData: customData(created) },
  ];
}

// ── Tree operations (immutable) ──
export function flatten(nodes, depth = 0, out = [], parent = null) {
  for (const n of nodes) {
    out.push({ node: n, depth, parent });
    flatten(n.children, depth + 1, out, n);
  }
  return out;
}
export function findNode(nodes, id) {
  return flatten(nodes).find((f) => f.node.id === id) || null;
}
function mapTree(nodes, fn) {
  return nodes.map((n) => fn({ ...n, children: mapTree(n.children, fn) }));
}
export const updateNode = (nodes, id, patch) =>
  mapTree(nodes, (n) => (n.id === id ? { ...n, ...patch } : n));
export function removeNode(nodes, id) {
  return nodes
    .filter((n) => n.id !== id)
    .map((n) => ({ ...n, children: removeNode(n.children, id) }));
}
/** Inserts `node` into the list that contains `siblingId`, after it (or at the end of the root). */
export function insertAfter(nodes, siblingId, node) {
  if (!siblingId) return [...nodes, node];
  const index = nodes.findIndex((n) => n.id === siblingId);
  if (index >= 0) return [...nodes.slice(0, index + 1), node, ...nodes.slice(index + 1)];
  return nodes.map((n) => ({ ...n, children: insertAfter(n.children, siblingId, node) }));
}
export function addChild(nodes, parentId, node) {
  if (!parentId) return [...nodes, node];
  return mapTree(nodes, (n) => (n.id === parentId ? { ...n, children: [...n.children, node] } : n));
}
/** Moves a node one place up / down among its siblings. */
export function moveNode(nodes, id, delta) {
  const index = nodes.findIndex((n) => n.id === id);
  if (index >= 0) {
    const to = index + delta;
    if (to < 0 || to >= nodes.length) return nodes;
    const out = [...nodes];
    out.splice(to, 0, out.splice(index, 1)[0]);
    return out;
  }
  return nodes.map((n) => ({ ...n, children: moveNode(n.children, id, delta) }));
}
/** Makes a node a child of its previous sibling. */
export function indentNode(nodes, id) {
  const index = nodes.findIndex((n) => n.id === id);
  if (index > 0) {
    const prev = nodes[index - 1];
    const out = nodes.filter((n) => n.id !== id);
    out[index - 1] = { ...prev, children: [...prev.children, nodes[index]] };
    return out;
  }
  if (index === 0) return nodes;
  return nodes.map((n) => ({ ...n, children: indentNode(n.children, id) }));
}
/** Moves a node out of its parent, right after the parent. */
export function outdentNode(nodes, id) {
  for (let i = 0; i < nodes.length; i++) {
    const child = nodes[i].children.findIndex((c) => c.id === id);
    if (child >= 0) {
      const node = nodes[i].children[child];
      const parent = { ...nodes[i], children: nodes[i].children.filter((c) => c.id !== id) };
      return [...nodes.slice(0, i), parent, node, ...nodes.slice(i + 1)];
    }
  }
  return nodes.map((n) => ({ ...n, children: outdentNode(n.children, id) }));
}
/** Copy of a node (and its subtree, new ids) after it. */
export function duplicateNode(nodes, id) {
  const found = findNode(nodes, id);
  if (!found) return nodes;
  const copy = (n) => ({ ...n, id: nodeId(), children: n.children.map(copy) });
  return insertAfter(nodes, id, copy(found.node));
}
/** Moves node `id` to just after `targetId` (drag and drop); never into its own subtree. */
export function moveNodeAfter(nodes, id, targetId) {
  const found = findNode(nodes, id);
  if (!found || id === targetId) return nodes;
  if (flatten(found.node.children).some((f) => f.node.id === targetId)) return nodes;
  return insertAfter(removeNode(nodes, id), targetId, found.node);
}

const ROMAN = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
export function roman(n) {
  let out = '';
  for (const [v, s] of ROMAN)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
}
const letter = (n) => {
  let s = '';
  while (n > 0) {
    n--;
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
};

/**
 * Numbers for every node: Map(id → { number, label, level }).
 * Chapters count through the whole document (across parts); sections and
 * deeper count inside their chapter; appendices count separately (A, B, …).
 */
export function numberNodes(nodes) {
  const out = new Map();
  let volume = 0,
    part = 0,
    chapter = 0,
    appendix = 0;
  const walk = (list, prefix) => {
    let local = 0;
    for (const n of list) {
      let number = '';
      let childPrefix = prefix;
      if (n.type === 'volume') {
        number = roman(++volume);
        childPrefix = null;
      } else if (n.type === 'part') {
        number = roman(++part);
        childPrefix = null;
      } else if (n.type === 'chapter') {
        number = String(++chapter);
        childPrefix = number;
      } else if (n.type === 'appendix') {
        number = letter(++appendix);
        childPrefix = number;
      } else if (n.type === 'pageGroup' || n.type === 'sectionGroup') {
        childPrefix = prefix;
      } else {
        local++;
        number = prefix ? `${prefix}.${local}` : String(local);
        childPrefix = number;
      }
      out.set(n.id, { number, type: n.type });
      walk(n.children, childPrefix);
    }
  };
  walk(nodes, null);
  return out;
}

const LEVEL = {
  volume: 0,
  part: 1,
  chapter: 2,
  appendix: 2,
  section: 3,
  subsection: 4,
  topic: 5,
  subtopic: 6,
};

/**
 * Structure context of every page: Map(pageId → { chapter, section, … })
 * where each entry is { number, title, id } of the latest node of that kind
 * starting on or before the page (in page order). Higher levels reset lower ones.
 */
export function pageContexts(nodes, pageIds) {
  const numbers = numberNodes(nodes);
  const index = new Map(pageIds.map((id, i) => [id, i]));
  const starts = flatten(nodes)
    .map((f, order) => ({
      node: f.node,
      order,
      at: index.has(f.node.pageId) ? index.get(f.node.pageId) : null,
    }))
    .filter((s) => s.at !== null && LEVEL[s.node.type] !== undefined)
    .sort((a, b) => a.at - b.at || a.order - b.order);
  const out = new Map();
  let current = {};
  let k = 0;
  pageIds.forEach((pageId, i) => {
    while (k < starts.length && starts[k].at <= i) {
      const { node } = starts[k];
      const level = LEVEL[node.type];
      const kind = node.type === 'appendix' ? 'chapter' : node.type;
      const entry = { id: node.id, title: node.title, number: numbers.get(node.id).number };
      // Starting a chapter clears its sections, etc.
      const next = {};
      for (const [key, value] of Object.entries(current)) if (LEVEL[key] < level) next[key] = value;
      next[kind] = entry;
      current = next;
      k++;
    }
    out.set(pageId, current);
  });
  return out;
}

/** Table of contents entries: [{ id, depth, number, title, page (1-based) | null }]. */
export function tocEntries(nodes, pageIds) {
  const numbers = numberNodes(nodes);
  const index = new Map(pageIds.map((id, i) => [id, i + 1]));
  return flatten(nodes).map((f) => ({
    id: f.node.id,
    depth: f.depth,
    type: f.node.type,
    number: numbers.get(f.node.id).number,
    title: f.node.title,
    page: index.get(f.node.pageId) ?? null,
  }));
}
