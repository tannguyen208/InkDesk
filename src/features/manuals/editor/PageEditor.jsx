import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import { api } from '../api.js';
import * as ops from '../model/ops.js';
import { ContentPage, NOTE_ICONS } from '../templates/pages.jsx';
import { pageLabels } from '../templates/labels.js';
import ScaledPage from './ScaledPage.jsx';
import RichEditor from './RichEditor.jsx';
import AnnotationToolbar from './AnnotationToolbar.jsx';
import ConfirmDialog from '../shared/ConfirmDialog.jsx';
import { importImage, IMAGE_ACCEPT } from './importImage.js';
import { newId } from '../model/schema.js';
import {
  listingMarkers,
  sceneFrame,
  syncStepsWithScene,
  usedFiles,
  withStepNotes,
} from '../model/sceneSync.js';
import { keyTarget, useManualsHost } from '../host.js';
import Icon from '../../../shared/ui/Icon.jsx';

const NOTE_KINDS = ['hint', 'warning', 'note'];
// The Static Capture editor (InkDesk's image editor), in manual mode.
const StaticCapture = lazy(() => import('../../capture/StaticCapture.jsx'));

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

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
  overflow,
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
  // Step highlighted by the Issues panel ("Go to page").
  const { selection } = annotations;
  const manualsHost = useManualsHost();
  // The screenshot being edited in the Static editor.
  const [editing, setEditing] = useState(null);
  const [editorProperties, setEditorProperties] = useState(true);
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
  /**
   * Drawings of one screenshot after editing (or a capture): the page's steps
   * follow its Listing markers (notes ⇄ step text, new markers → new steps)
   * and the markers are numbered by step order.
   */
  const commitScene = async (image, { frame, elements, files }) => {
    const before = new Set(listingMarkers(image.scene?.elements || []).map((m) => m.id));
    const steps = syncStepsWithScene(page.steps, before, elements, newId);
    const { relabelScene } = await import('../drawing/scene.js');
    const relabeled = relabelScene(elements, steps);
    return {
      scene: { frame, elements: relabeled, files: usedFiles(relabeled, files) },
      steps,
    };
  };
  // Opens the screenshot in the Static editor with its drawings; the step
  // texts are written into the Listing notes first.
  const openEditor = async (imageId) => {
    const image = page.images.find((i) => i.id === imageId);
    if (!image?.assetId || !manualsHost.embedded) return;
    try {
      const blob = await api.assetBlob(manual.id, manual.assets[image.assetId]);
      const dataUrl = await blobToDataUrl(blob);
      const { relabelScene } = await import('../drawing/scene.js');
      const frame = sceneFrame(image);
      setEditing({
        imageId,
        frame,
        image: {
          dataUrl,
          width: frame.width,
          height: frame.height,
          pixelWidth: image.naturalWidth || frame.width,
          pixelHeight: image.naturalHeight || frame.height,
        },
        elements: withStepNotes(relabelScene(image.scene?.elements || [], page.steps), page.steps),
        files: image.scene?.files || {},
      });
    } catch (error) {
      showToast(mt('page.editFailed', { message: error.message }), 'error');
    }
  };
  const finishEditing = async ({ elements, files }) => {
    const target = editing;
    const image = page.images.find((i) => i.id === target.imageId);
    setEditing(null);
    if (!image) return;
    const result = await commitScene(image, { frame: target.frame, elements, files });
    apply((m) => ops.setImageScene(m, page.id, image.id, result));
  };
  // Capture from InkDesk: the snipped desktop becomes the screenshot and the
  // drawings inside the snip stay editable drawings (Listing → steps).
  const placeCapture = async ({ blob, elements = [], files = {}, frame }) => {
    const imageId = pasteTarget();
    const image = page.images.find((i) => i.id === imageId);
    if (!image) return;
    try {
      const asset = await importImage(
        manual.id,
        new File([blob], 'capture.png', { type: 'image/png' }),
      );
      const result = await commitScene(image, {
        frame: frame || { width: asset.width, height: asset.height },
        elements,
        files,
      });
      apply((m) =>
        ops.setImageScene(
          ops.setImageAsset(ops.addAsset(m, asset), page.id, image.id, asset),
          page.id,
          image.id,
          result,
        ),
      );
      setTargetImage(image.id);
    } catch (error) {
      showToast(mt('page.imageFailed', { message: error.message }), 'error');
    }
  };
  const captureFromInkDesk = manualsHost.capture
    ? async () => {
        const result = await manualsHost.capture();
        if (result?.blob) placeCapture(result);
      }
    : null;
  // Image to edit from the toolbar: the last clicked one, else the first one.
  const editTarget = () =>
    (
      visibleImages.find((i) => i.id === targetImage && i.assetId) ||
      visibleImages.find((i) => i.assetId)
    )?.id;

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
    keyTarget().addEventListener('paste', onPaste);
    return () => keyTarget().removeEventListener('paste', onPaste);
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
      {manualsHost.embedded && (
        <button
          type="button"
          className="mc-shotedit mc-edit-only"
          aria-label={mt('page.editDrawing')}
          title={mt('page.editDrawingTitle')}
          onPointerDown={() => setTargetImage(image.id)}
          onClick={() => openEditor(image.id)}
        />
      )}
      {renderShotBar(image)}
    </>
  );
  const renderShotBar = (image) => (
    <div
      className={`mc-shotbar mc-edit-only${dropImage === image.id ? ' is-drop' : ''}`}
      onPointerDown={() => setTargetImage(image.id)}
    >
      {manualsHost.embedded && (
        <button
          type="button"
          className="mc-shotbar__btn mc-shotbar__btn--icon mc-shotbar__btn--primary"
          aria-label={mt('page.editDrawing')}
          title={mt('page.editDrawingTitle')}
          onClick={() => openEditor(image.id)}
        >
          <Icon type="pen" size={16} strokeWidth={2} />
        </button>
      )}
      <FilePickButton
        label={mt('page.replaceImage')}
        icon="replace"
        className="mc-shotbar__btn mc-shotbar__btn--icon"
        onPick={(file) => importInto(image.id, file)}
      />
      <button
        type="button"
        className="mc-shotbar__btn mc-shotbar__btn--icon"
        aria-label={mt('page.removeImage')}
        title={mt('page.removeImage')}
        onClick={() => apply((m) => ops.setImageAsset(m, page.id, image.id, null))}
      >
        <Icon type="trash" size={16} strokeWidth={2} />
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
      <button
        type="button"
        className="mc-addinline mc-edit-only"
        aria-label={mt('page.addStep')}
        title={mt('page.addStep')}
        onClick={() => addStep()}
      >
        <Icon type="plus" size={14} strokeWidth={2.2} />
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

  const editor = editing && (
    <div className="mc-imageeditor">
      <Suspense fallback={null}>
        <StaticCapture
          image={editing.image}
          desktop={window.inkdesk}
          propertiesVisible={editorProperties}
          onToggleProperties={() => setEditorProperties((value) => !value)}
          controlsAvailable
          onClose={() => setEditing(null)}
          manual={{
            title: page.title || mt('editor.untitledPage'),
            elements: editing.elements,
            files: editing.files,
            doneLabel: mt('page.editDone'),
            cancelLabel: mt('list.cancel'),
            onCancel: () => setEditing(null),
            onDone: finishEditing,
          }}
        />
      </Suspense>
    </div>
  );

  return (
    <>
      {editor}
      <AnnotationToolbar
        page={page}
        onEditImage={
          manualsHost.embedded && visibleImages.some((i) => i.assetId)
            ? () => openEditor(editTarget())
            : null
        }
        onCapture={captureFromInkDesk}
        onLayout={(layout) => apply((m) => ops.updatePage(m, page.id, { layout }))}
        onAddNote={() => addNote('hint')}
      />
      {overflow && (
        <div className="mc-overflow" role="status">
          {overflow.parts > 1
            ? mt('page.overflow', { from: number, to: number + overflow.parts - 1 })
            : mt('page.tooTall')}
        </div>
      )}
      <div className="mc-canvas" ref={host} {...dropHandlers}>
        <ScaledPage>
          <ContentPage
            manual={manual}
            chapter={chapter}
            chapterIndex={chapterIndex}
            page={page}
            number={number}
            firstOfChapter={pageIndex === 0}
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

/** File picker button; with `icon` it is icon-only (label as tooltip). */
function FilePickButton({ label, onPick, icon, showLabel = !icon, className = 'mc-shotbar__btn' }) {
  const input = useRef(null);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={showLabel ? undefined : label}
        title={showLabel ? undefined : label}
        onClick={() => input.current?.click()}
      >
        {icon && <Icon type={icon} size={16} strokeWidth={2} />}
        {showLabel && label}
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
      <FilePickButton
        label={mt('page.chooseImage')}
        icon="image-plus"
        showLabel
        onPick={onPick}
        className="mc-dropzone__btn"
      />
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
        <Icon type="chevron-up" size={16} strokeWidth={2} />
      </button>
      <button
        type="button"
        aria-label={mt('page.moveDown')}
        title={mt('page.moveDown')}
        disabled={!onDown}
        onClick={onDown ?? undefined}
      >
        <Icon type="chevron-down" size={16} strokeWidth={2} />
      </button>
      <button
        type="button"
        aria-label={mt('page.delete')}
        title={mt('page.delete')}
        onClick={onDelete}
      >
        <Icon type="trash" size={15} strokeWidth={2} />
      </button>
    </div>
  );
}
