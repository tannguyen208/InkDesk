// Rich text ⇄ contenteditable DOM.
//   text → text node (\n → <br>)   bold → <b>   ui → <span class="pg-ui">label</span>
// In the editor the [ ] around a UI label are drawn by CSS, so the editable
// content is only the label; the printed page renders literal brackets.

const escape = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = (s) => escape(s).replace(/\n/g, '<br>');

export function toHtml(richText) {
  const html = (richText || [])
    .map((s) =>
      s.t === 'bold'
        ? `<b>${lines(s.v)}</b>`
        : s.t === 'ui'
          ? `<span class="pg-ui">${escape(s.v)}</span>`
          : lines(s.v),
    )
    .join('');
  // A trailing line break needs a second <br> to be visible/editable.
  return /<br>(<\/b>)?$/.test(html) ? html + '<br>' : html;
}

const BLOCK = new Set(['DIV', 'P', 'LI']);
const ZW = /[​﻿]/g;

/** Reads a contenteditable element back into rich text segments. */
export function fromDom(root) {
  const out = [];
  const push = (t, v) => {
    if (!v) return;
    const prev = out[out.length - 1];
    if (prev && prev.t === t && t !== 'ui') prev.v += v;
    else out.push({ t, v });
  };
  const walk = (node, bold) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) push(bold ? 'bold' : 'text', child.data.replace(ZW, ''));
      else if (child.nodeType !== 1) continue;
      else if (child.tagName === 'BR') push(bold ? 'bold' : 'text', '\n');
      else if (child.classList.contains('pg-ui')) {
        const label = child.textContent
          .replace(ZW, '')
          .replace(/^\[|\]$/g, '')
          .trim();
        if (label) out.push({ t: 'ui', v: label });
      } else {
        // Pasted or Enter-created blocks become line breaks.
        if (BLOCK.has(child.tagName) && out.length && !/\n$/.test(out[out.length - 1].v))
          push('text', '\n');
        const isBold =
          bold ||
          child.tagName === 'B' ||
          child.tagName === 'STRONG' ||
          Number(child.style?.fontWeight) >= 600;
        walk(child, isBold);
      }
    }
  };
  walk(root, false);
  // contenteditable keeps a placeholder <br> at the end; drop trailing newlines.
  const last = out[out.length - 1];
  if (last && last.t !== 'ui') {
    last.v = last.v.replace(/\n+$/, '');
    if (!last.v) out.pop();
  }
  return out;
}
