import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { toHtml, fromDom } from './richDom.js';
import { normalizeTyped, sameRichText } from '../model/richText.js';

const key = (value) => JSON.stringify(value ?? null);

/**
 * In-place text editor on the A4 canvas (contenteditable).
 *
 * Rich mode (`value` = rich text): Ctrl+B bold, UI labels via toggleUiLabel()
 * or by typing "[OK]" (converted when the field loses focus).
 * Plain mode (`plain`, `value` = string): page title / intro.
 *
 * The DOM is only rewritten when `value` changes from outside (undo, another
 * field), so the caret is never disturbed while typing.
 */
export default function RichEditor({
  value,
  onChange,
  plain = false,
  multiline = true,
  placeholder,
  label,
  className = '',
  as: Tag = 'div',
  onEnter,
  onBackspaceEmpty,
  onPasteImage,
  onKeyDown,
  editorRef,
  ...rest
}) {
  const ref = useRef(null);
  const emitted = useRef(undefined);

  useLayoutEffect(() => {
    const element = ref.current;
    if (key(value) === emitted.current) return;
    emitted.current = key(value);
    if (plain) element.textContent = value ?? '';
    else element.innerHTML = toHtml(value);
  }, [value, plain]);
  useEffect(() => {
    if (editorRef) editorRef.current = ref.current;
  });

  const read = () => {
    const segments = fromDom(ref.current);
    return plain ? segments.map((s) => s.v).join('') : segments;
  };
  const emit = (next) => {
    emitted.current = key(next);
    onChange(next);
  };

  return (
    <Tag
      ref={ref}
      className={`mc-rich ${className}${plain ? ' is-plain' : ''}`}
      contentEditable={plain ? 'plaintext-only' : 'true'}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={multiline}
      aria-label={label}
      data-placeholder={placeholder}
      data-rich={plain ? undefined : 'true'}
      spellCheck={false}
      onInput={() => emit(read())}
      onBlur={() => {
        if (plain) return;
        // Typed markup ("[OK]", "**bold**") becomes formatting on blur.
        const current = read();
        const normalized = normalizeTyped(current);
        if (!sameRichText(current, normalized)) {
          emit(normalized);
          ref.current.innerHTML = toHtml(normalized);
        }
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        const mod = event.ctrlKey || event.metaKey;
        if (mod && ['i', 'u'].includes(event.key.toLowerCase())) event.preventDefault();
        if (mod && plain && event.key.toLowerCase() === 'b') event.preventDefault();
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          if (onEnter && !event.shiftKey) onEnter(event);
          else if (multiline) document.execCommand('insertLineBreak');
          else ref.current.blur();
        }
        if (
          event.key === 'Backspace' &&
          onBackspaceEmpty &&
          !ref.current.textContent.replace(/[​﻿]/g, '')
        ) {
          event.preventDefault();
          onBackspaceEmpty();
        }
      }}
      onPaste={(event) => {
        event.preventDefault();
        const image = [...(event.clipboardData?.files || [])].find((f) =>
          f.type.startsWith('image/'),
        );
        if (image) {
          onPasteImage?.(image);
          return;
        }
        const text = event.clipboardData?.getData('text/plain') ?? '';
        document.execCommand(
          'insertText',
          false,
          multiline ? text : text.replace(/\s*\n\s*/g, ' '),
        );
      }}
      onDrop={(event) => {
        // Dropped files go to the screenshot slot, never into the text.
        if (event.dataTransfer?.files?.length) event.preventDefault();
      }}
      {...rest}
    />
  );
}

/** Rich editor that currently has focus, or null. */
export function activeRichEditor() {
  const element = document.activeElement;
  return element?.dataset?.rich === 'true' ? element : null;
}

/** Ctrl+B equivalent for toolbar buttons (keeps the editor's selection). */
export function toggleBold() {
  if (activeRichEditor()) document.execCommand('bold');
}

/**
 * Wraps the selection in a UI label ([OK]); inside a label it unwraps it.
 * With no selection it inserts a label "OK" with its text selected.
 */
export function toggleUiLabel(defaultLabel = 'OK') {
  const editor = activeRichEditor();
  const selection = window.getSelection();
  if (!editor || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const existing = (node.nodeType === 1 ? node : node.parentElement)?.closest('.pg-ui');
  if (existing && editor.contains(existing)) {
    existing.replaceWith(document.createTextNode(existing.textContent));
  } else {
    const span = document.createElement('span');
    span.className = 'pg-ui';
    span.textContent = range.collapsed ? defaultLabel : range.toString().replace(/^\[|\]$/g, '');
    range.deleteContents();
    range.insertNode(span);
    const select = document.createRange();
    select.selectNodeContents(span);
    selection.removeAllRanges();
    selection.addRange(select);
  }
  editor.dispatchEvent(new Event('input', { bubbles: true }));
}
