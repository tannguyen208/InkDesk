import React, { useEffect, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import * as ops from '../model/ops.js';
import { ContentPage, NOTE_ICONS } from '../templates/pages.jsx';
import { pageLabels } from '../templates/labels.js';
import ScaledPage from './ScaledPage.jsx';
import RichEditor from './RichEditor.jsx';
import AnnotationToolbar from './AnnotationToolbar.jsx';
import ConfirmDialog from '../shared/ConfirmDialog.jsx';
import { importImage, IMAGE_ACCEPT } from './importImage.js';
import { useAnnotationEngine } from './annotationEngine.jsx';

const NOTE_KINDS = ['hint', 'warning', 'note'];

/**
 * Center pane for a content page: toolbar + the A4 ContentPage template with
 * editable slots (title, intro, steps, notes, screenshot drop zones). What is
 * typed here is exactly what the PDF prints.
 */
export default function PageEditor({
  manual,
  found,
  number,
  assetUrl,
  apply,
  showToast,
  annotations,
}) {
  const mt = useMt();
  const { chapter, chapterIndex, page, pageIndex } = found;
  const labels = pageLabels(manual.language);
  const [targetImage, setTargetImage] = useState(null);
  const [dropImage, setDropImage] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const editors = useRef(new Map());
  const host = useRef(null);
  const { tool, setTool, color, setColor, selection, setSelection, requestDelete } = annotations;
  const engine = useAnnotationEngine({
    page,
    apply,
    tool,
    setTool,
    color,
    selection,
    setSelection,
    defaultText: mt('marker.defaultText'),
    onMarkerPlaced: (stepId) => {
      const step = page.steps.find((s) => s.id === stepId);
      // A new (empty) step gets the caret so its text can be typed right away.
      if (!step || !step.richText.length) setFocusId(stepId);
    },
    onDeleteMarker: (marker) => requestDelete(marker.id),
  });
  const onColor = (next) => {
    setColor(next);
    if (selection?.annotationId)
      apply((m) => ops.updateAnnotation(m, page.id, selection.annotationId, { color: next }));
  };
  const visibleImages =
    page.layout === 'two_images' ? page.images.slice(0, 2) : page.images.slice(0, 1);

  // Focus a step/note created by Enter or a button once it is rendered.
  useEffect(() => {
    if (!focusId) return;
    const element = editors.current.get(focusId);
    if (!element) return;
    element.focus();
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    setFocusId(null);
  });
  const editorRef = (id) => ({
    get current() {
      return editors.current.get(id);
    },
    set current(node) {
      if (node) editors.current.set(id, node);
      else editors.current.delete(id);
    },
  });

  // ── Screenshots ──
  const importInto = async (imageId, blob) => {
    try {
      const asset = await importImage(manual.id, blob);
      apply((m) => ops.setImageAsset(ops.addAsset(m, asset), page.id, imageId, asset));
      setTargetImage(imageId);
    } catch (error) {
      showToast(mt('page.imageFailed', { message: error.message }), 'error');
    }
  };
  // Paste goes to the first empty slot, else the last clicked image, else slot 0.
  const pasteTarget = () =>
    (
      visibleImages.find((i) => !i.assetId) ||
      visibleImages.find((i) => i.id === targetImage) ||
      visibleImages[0]
    )?.id;
  const pasteImage = (file) => {
    const id = pasteTarget();
    if (id) importInto(id, file);
  };
  useEffect(() => {
    const onPaste = (event) => {
      if (event.defaultPrevented) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const file = [...(event.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      event.preventDefault();
      pasteImage(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });
  const imageAt = (target) => target.closest?.('[data-image]')?.dataset.image;
  const dropHandlers = {
    onDragOver: (event) => {
      if (![...event.dataTransfer.types].includes('Files')) return;
      const id = imageAt(event.target);
      if (!id) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      if (dropImage !== id) setDropImage(id);
    },
    onDragLeave: (event) => {
      if (!host.current.contains(event.relatedTarget)) setDropImage(null);
    },
    onDrop: (event) => {
      const id = imageAt(event.target);
      setDropImage(null);
      const file = [...(event.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/'));
      if (!id || !file) return;
      event.preventDefault();
      importInto(id, file);
    },
  };
  const renderEmptyImage = (image) => (
    <ImageDropzone
      key={image.id}
      image={image}
      active={dropImage === image.id}
      label={labels.noImage}
      onPick={(file) => importInto(image.id, file)}
      onFocusSlot={() => setTargetImage(image.id)}
    />
  );
  const renderOverlay = (image) => (
    <>
      <div className="mc-annoverlay mc-edit-only">{engine.renderSelection(image)}</div>
      {renderShotBar(image)}
    </>
  );
  const renderShotBar = (image) => (
    <div
      className={`mc-shotbar mc-edit-only${dropImage === image.id ? ' is-drop' : ''}`}
      onPointerDown={() => setTargetImage(image.id)}
    >
      <FilePickButton
        label={mt('page.replaceImage')}
        onPick={(file) => importInto(image.id, file)}
      />
      <button
        type="button"
        className="mc-shotbar__btn"
        onClick={() => apply((m) => ops.setImageAsset(m, page.id, image.id, null))}
      >
        {mt('page.removeImage')}
      </button>
    </div>
  );

  // ── Steps ──
  const addStep = (index) => {
    const { id } = apply((m) => ops.addStep(m, page.id, { index }));
    setFocusId(id);
  };
  const removeStep = (step, index) => {
    const focusPrevious = () => {
      const previous = page.steps[index - 1] ?? page.steps[index + 1];
      if (previous) setFocusId(previous.id);
    };
    if (!step.markerId) {
      apply((m) => ops.deleteStep(m, page.id, step.id));
      return focusPrevious();
    }
    setConfirm({
      title: mt('page.deleteStepTitle', { n: index + 1 }),
      text: mt('page.deleteStepText'),
      confirmLabel: mt('page.deleteStepAndMarker'),
      secondaryLabel: mt('page.keepMarker'),
      run: (keepMarker) => {
        setConfirm(null);
        apply((m) => ops.deleteStep(m, page.id, step.id, { keepMarker }));
        if (!keepMarker) focusPrevious();
      },
    });
  };
  const moveStep = (step, index, direction) => {
    const to = index + direction;
    if (to < 0 || to >= page.steps.length) return;
    apply((m) => ops.moveStep(m, page.id, step.id, to));
    setFocusId(step.id);
  };
  const steps = (
    <div className="mc-stepsblock">
      <ol className="pg-steps" aria-label={mt('page.steps')}>
        {page.steps.map((step, index) => (
          <li
            key={step.id}
            className={`mc-step${selection?.stepId === step.id ? ' is-active' : ''}`}
          >
            <span
              className={`pg-marker pg-marker--step${step.markerId ? '' : ' is-unlinked'}`}
              title={step.markerId ? undefined : mt('page.noMarker')}
            >
              {index + 1}
            </span>
            <RichEditor
              className="mc-step__text"
              value={step.richText}
              label={mt('page.stepLabel', { n: index + 1 })}
              placeholder={mt('page.stepPlaceholder')}
              editorRef={editorRef(step.id)}
              onChange={(richText) =>
                apply((m) => ops.updateStep(m, page.id, step.id, richText), {
                  coalesce: `step:${step.id}`,
                })
              }
              onEnter={() => addStep(index + 1)}
              onBackspaceEmpty={() => removeStep(step, index)}
              onFocus={() =>
                setSelection({
                  annotationId: step.markerId,
                  stepId: step.id,
                  source: 'step',
                })
              }
              onPasteImage={pasteImage}
              onKeyDown={(event) => {
                if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                  event.preventDefault();
                  moveStep(step, index, event.key === 'ArrowUp' ? -1 : 1);
                }
              }}
            />
            <ItemTools
              mt={mt}
              label={mt('page.stepLabel', { n: index + 1 })}
              onUp={index > 0 ? () => moveStep(step, index, -1) : null}
              onDown={index < page.steps.length - 1 ? () => moveStep(step, index, 1) : null}
              onDelete={() => removeStep(step, index)}
            />
          </li>
        ))}
      </ol>
      <button type="button" className="mc-addinline mc-edit-only" onClick={() => addStep()}>
        + {mt('page.addStep')}
      </button>
    </div>
  );

  // ── Notes ──
  const addNote = (kind = 'hint') => {
    const { id } = apply((m) => ops.addNote(m, page.id, { kind }));
    setFocusId(id);
  };
  const notes = page.notes.map((note, index) => (
    <div key={note.id} className={`pg-note pg-note--${note.kind} mc-note`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={NOTE_ICONS[note.kind]} />
      </svg>
      <span className="mc-note__body">
        <b>{labels[note.kind]}</b>
        {'　'}
        <RichEditor
          as="span"
          className="mc-note__text"
          value={note.richText}
          label={mt('page.noteLabel', { kind: labels[note.kind] })}
          placeholder={mt('page.notePlaceholder')}
          editorRef={editorRef(note.id)}
          onChange={(richText) =>
            apply((m) => ops.updateNote(m, page.id, note.id, { richText }), {
              coalesce: `note:${note.id}`,
            })
          }
          onBackspaceEmpty={() => {
            apply((m) => ops.deleteNote(m, page.id, note.id));
            const last = page.steps[page.steps.length - 1];
            if (last) setFocusId(last.id);
          }}
          onPasteImage={pasteImage}
        />
      </span>
      <ItemTools
        mt={mt}
        label={mt('page.noteLabel', { kind: labels[note.kind] })}
        kind={{
          value: note.kind,
          options: NOTE_KINDS.map((k) => ({ value: k, label: labels[k] })),
          onChange: (kind) => apply((m) => ops.updateNote(m, page.id, note.id, { kind })),
        }}
        onUp={index > 0 ? () => apply((m) => ops.moveNote(m, page.id, note.id, index - 1)) : null}
        onDown={
          index < page.notes.length - 1
            ? () => apply((m) => ops.moveNote(m, page.id, note.id, index + 1))
            : null
        }
        onDelete={() => apply((m) => ops.deleteNote(m, page.id, note.id))}
      />
    </div>
  ));

  return (
    <>
      <AnnotationToolbar
        page={page}
        tool={tool}
        onTool={setTool}
        color={color}
        onColor={onColor}
        onLayout={(layout) => apply((m) => ops.updatePage(m, page.id, { layout }))}
        onAddNote={() => addNote('hint')}
      />
      <div
        className={`mc-canvas mc-canvas--tool-${tool}${engine.dragging ? ' is-dragging' : ''}`}
        ref={host}
        onPointerDown={engine.onPointerDown}
        {...dropHandlers}
      >
        <ScaledPage>
          <ContentPage
            manual={manual}
            chapter={chapter}
            chapterIndex={chapterIndex}
            page={engine.renderPage}
            number={number}
            firstOfChapter={pageIndex === 0}
            selectedAnnotationId={selection?.annotationId}
            assetUrl={assetUrl}
            mode="edit"
            renderOverlay={renderOverlay}
            slots={{
              title: (
                <RichEditor
                  plain
                  as="h2"
                  multiline={false}
                  className="pg-pagetitle"
                  value={page.title}
                  label={mt('editor.pageTitle')}
                  placeholder={mt('page.titlePlaceholder')}
                  onChange={(title) =>
                    apply((m) => ops.updatePage(m, page.id, { title }), {
                      coalesce: `title:${page.id}`,
                    })
                  }
                />
              ),
              intro: (
                <RichEditor
                  plain
                  as="p"
                  className="pg-intro"
                  value={page.intro}
                  label={mt('props.intro')}
                  placeholder={mt('page.introPlaceholder')}
                  onChange={(intro) =>
                    apply((m) => ops.updatePage(m, page.id, { intro }), {
                      coalesce: `intro:${page.id}`,
                    })
                  }
                />
              ),
              steps,
              notes,
              renderEmptyImage,
            }}
          />
        </ScaledPage>
      </div>
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          confirmLabel={confirm.confirmLabel}
          secondaryLabel={confirm.secondaryLabel}
          cancelLabel={mt('list.cancel')}
          danger
          onConfirm={() => confirm.run(false)}
          onSecondary={() => confirm.run(true)}
          onCancel={() => setConfirm(null)}
        >
          {confirm.text}
        </ConfirmDialog>
      )}
    </>
  );
}

function FilePickButton({ label, onPick, className = 'mc-shotbar__btn' }) {
  const input = useRef(null);
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick(file);
        }}
      />
    </>
  );
}

function ImageDropzone({ image, active, label, onPick, onFocusSlot }) {
  const mt = useMt();
  return (
    <div
      className={`pg-shot pg-shot--empty mc-dropzone${active ? ' is-drop' : ''}`}
      data-image={image.id}
      onPointerDown={onFocusSlot}
    >
      <span>{label}</span>
      <FilePickButton label={mt('page.chooseImage')} onPick={onPick} className="mc-dropzone__btn" />
      <span className="mc-dropzone__hint">{mt('page.pasteHint')}</span>
    </div>
  );
}

/** Hover/focus tools on a step or note: kind, move up/down, delete. */
function ItemTools({ mt, label, kind, onUp, onDown, onDelete }) {
  return (
    <div className="mc-itemtools mc-edit-only" role="group" aria-label={label}>
      {kind && (
        <select
          className="mc-itemtools__kind"
          aria-label={mt('page.noteKind')}
          value={kind.value}
          onChange={(event) => kind.onChange(event.target.value)}
        >
          {kind.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        aria-label={mt('page.moveUp')}
        title={mt('page.moveUp')}
        disabled={!onUp}
        onClick={onUp ?? undefined}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={mt('page.moveDown')}
        title={mt('page.moveDown')}
        disabled={!onDown}
        onClick={onDown ?? undefined}
      >
        ↓
      </button>
      <button
        type="button"
        aria-label={mt('page.delete')}
        title={mt('page.delete')}
        onClick={onDelete}
      >
        ×
      </button>
    </div>
  );
}
