import React, { useState } from 'react';
import { useDt } from '../i18n.js';
import {
  NODE_TYPES,
  addChild,
  duplicateNode,
  indentNode,
  insertAfter,
  moveNode,
  moveNodeAfter,
  nodeId,
  numberNodes,
  outdentNode,
  removeNode,
  updateNode,
} from '../model/structure.js';
import { STRUCTURE_COMPONENTS } from '../model/templates.js';
import { PRESET_TYPE } from './LibraryPanel.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

const NODE_DRAG = 'application/x-inkdesk-node';

/**
 * Document structure: the hierarchy (volumes … subtopics, appendices,
 * groups) with numbering, page links, collapse, reorder, indent, duplicate
 * and drag-and-drop; plus the structure components (dynamic fields and page
 * elements) to drag onto pages.
 */
export default function StructurePanel({
  structure,
  pages,
  activePageId,
  onChange,
  onGoToPage,
  onInsert,
}) {
  const dt = useDt();
  const [selected, setSelected] = useState(null);
  const [type, setType] = useState('chapter');
  const [query, setQuery] = useState('');
  const numbers = numberNodes(structure);
  const pageNumber = new Map(pages.map((p, i) => [p.id, i + 1]));
  const rows = [];
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      rows.push({ n, depth });
      if (!n.collapsed) walk(n.children, depth + 1);
    }
  };
  walk(structure, 0);
  const add = (asChild) => {
    const node = {
      id: nodeId(),
      type,
      title: dt('node.' + type),
      pageId: activePageId,
      collapsed: false,
      children: [],
    };
    onChange(
      asChild && selected
        ? addChild(structure, selected, node)
        : insertAfter(structure, selected, node),
    );
    setSelected(node.id);
  };
  const act = (fn) => selected && onChange(fn(structure, selected));
  const btn = (icon, label, onClick, disabled = !selected) => (
    <button
      type="button"
      className="doc-iconbtn"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon type={icon} size={14} strokeWidth={2} />
    </button>
  );
  const comps = STRUCTURE_COMPONENTS.filter(
    (c) =>
      !query ||
      dt('comp.' + c.id)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="doc-structure" aria-label={dt('side.structure')}>
      <div className="doc-structure__add doc-pad">
        <select
          value={type}
          aria-label={dt('struct.type')}
          onChange={(e) => setType(e.target.value)}
        >
          {NODE_TYPES.map((t) => (
            <option key={t} value={t}>
              {dt('node.' + t)}
            </option>
          ))}
        </select>
        <button type="button" className="doc-btn" onClick={() => add(false)}>
          {dt('struct.add')}
        </button>
        <button type="button" className="doc-btn" disabled={!selected} onClick={() => add(true)}>
          {dt('struct.addChild')}
        </button>
      </div>
      <div className="doc-btnrow doc-structure__tools">
        {btn('chevron-up', dt('pages.moveUp'), () => act((t, id) => moveNode(t, id, -1)))}
        {btn('chevron-down', dt('pages.moveDown'), () => act((t, id) => moveNode(t, id, 1)))}
        {btn('chevron-left', dt('struct.outdent'), () => act(outdentNode))}
        {btn('chevron-right', dt('struct.indent'), () => act(indentNode))}
        {btn('copy', dt('struct.duplicate'), () => act(duplicateNode))}
        <div className="doc-spacer" />
        {btn('trash', dt('struct.delete'), () => {
          act(removeNode);
          setSelected(null);
        })}
      </div>
      {!structure.length && <p className="doc-muted doc-pad doc-small">{dt('struct.empty')}</p>}
      <ul className="doc-tree" role="tree" aria-label={dt('side.structure')}>
        {rows.map(({ n, depth }) => (
          <li
            key={n.id}
            role="treeitem"
            aria-selected={selected === n.id}
            aria-expanded={n.children.length ? !n.collapsed : undefined}
            className={`doc-treerow${selected === n.id ? ' is-active' : ''}`}
            style={{ paddingLeft: 6 + depth * 14 }}
            draggable
            onDragStart={(e) => e.dataTransfer.setData(NODE_DRAG, n.id)}
            onDragOver={(e) => e.dataTransfer.types.includes(NODE_DRAG) && e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData(NODE_DRAG);
              if (id) onChange(moveNodeAfter(structure, id, n.id));
            }}
            onClick={() => setSelected(n.id)}
          >
            <button
              type="button"
              className="doc-treetoggle"
              aria-label={n.collapsed ? dt('struct.expand') : dt('struct.collapse')}
              disabled={!n.children.length}
              onClick={(e) => {
                e.stopPropagation();
                onChange(updateNode(structure, n.id, { collapsed: !n.collapsed }));
              }}
            >
              {n.children.length ? (
                <Icon type={n.collapsed ? 'chevronRight' : 'expand'} size={12} />
              ) : null}
            </button>
            <span className="doc-treenum">{numbers.get(n.id)?.number}</span>
            <input
              key={n.id + n.title}
              className="doc-treetitle"
              defaultValue={n.title}
              aria-label={dt('struct.title')}
              onBlur={(e) =>
                e.target.value !== n.title &&
                onChange(updateNode(structure, n.id, { title: e.target.value }))
              }
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onFocus={() => setSelected(n.id)}
            />
            <select
              className="doc-treepage"
              value={n.pageId || ''}
              aria-label={dt('struct.page')}
              title={dt('struct.page')}
              onChange={(e) =>
                onChange(updateNode(structure, n.id, { pageId: e.target.value || null }))
              }
            >
              <option value="">–</option>
              {pages.map((p, i) => (
                <option key={p.id} value={p.id}>
                  {i + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="doc-iconbtn"
              title={dt('struct.goTo')}
              aria-label={dt('struct.goTo')}
              disabled={!pageNumber.has(n.pageId)}
              onClick={(e) => {
                e.stopPropagation();
                onGoToPage(n.pageId);
              }}
            >
              <Icon type="arrow-right" size={13} strokeWidth={2} />
            </button>
          </li>
        ))}
      </ul>
      <section className="doc-libgroup">
        <h3>{dt('struct.components')}</h3>
        <div className="doc-pad doc-library__search">
          <input
            type="search"
            value={query}
            placeholder={dt('lib.search')}
            aria-label={dt('lib.search')}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <ul className="doc-complist">
          {comps.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="doc-comp"
                draggable
                title={c.text || dt('comp.' + c.id)}
                onDragStart={(e) => {
                  e.dataTransfer.setData(PRESET_TYPE, JSON.stringify({ component: c.id }));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onInsert(c.id)}
              >
                <span>{dt('comp.' + c.id)}</span>
                {c.text && <code>{c.text}</code>}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
