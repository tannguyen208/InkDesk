import React, { useEffect, useId, useState } from 'react';
import { useMt } from '../i18n.js';
import { activeRichEditor, toggleBold, toggleUiLabel } from './RichEditor.jsx';
import Icon from '../../../shared/ui/Icon.jsx';
import { CameraIcon, SparkIcon, LayoutIcon } from '../shared/icons.jsx';

const LAYOUTS = ['image_top', 'image_left', 'two_images'];

/**
 * Toolbar above the page canvas. Screenshot drawings (arrows, shapes,
 * numbered Listing markers, text…) are made in InkDesk's own image editor
 * (Static Capture, manual mode) with the same tools as desktop drawing:
 * "Edit drawing" opens it (as does clicking a screenshot). Also: text
 * formatting for the focused step or note, layout, note blocks, Capture from
 * InkDesk (snip the screen; its drawings stay editable). AI suggest is a
 * placeholder (handoff §6).
 */
export default function AnnotationToolbar({ page, onEditImage, onCapture, onLayout, onAddNote }) {
  const mt = useMt();
  const layoutId = useId();
  const soon = mt('nav.comingSoon');
  // Formatting buttons are enabled while a rich text field has focus.
  const [richFocused, setRichFocused] = useState(false);
  useEffect(() => {
    let timer = 0;
    const update = () => setRichFocused(!!activeRichEditor());
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 0);
    };
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', later);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', later);
    };
  }, []);
  // Buttons must not take focus away from the text being formatted.
  const keepFocus = (event) => event.preventDefault();
  return (
    <div className="mc-toolbar" role="toolbar" aria-label={mt('toolbar.label')}>
      <button
        type="button"
        className="mc-toolbtn mc-toolbtn--icon mc-toolbtn--edit"
        disabled={!onEditImage}
        aria-label={mt('page.editDrawing')}
        title={onEditImage ? mt('page.editDrawingTitle') : mt('toolbar.editNeedsImage')}
        onClick={onEditImage ?? undefined}
      >
        <Icon type="pen" size={16} strokeWidth={2} />
      </button>
      <div className="mc-toolsep" />
      <div
        className="mc-toolgroup mc-toolgroup--plain"
        role="group"
        aria-label={mt('toolbar.text')}
      >
        <button
          type="button"
          className="mc-tool mc-tool--text"
          aria-label={mt('toolbar.bold')}
          title={mt('toolbar.bold')}
          disabled={!richFocused}
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={toggleBold}
        >
          <Icon type="bold" size={16} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          className="mc-tool mc-tool--text"
          aria-label={mt('toolbar.uiLabel')}
          title={mt('toolbar.uiLabelTitle')}
          disabled={!richFocused}
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={() => toggleUiLabel()}
        >
          <Icon type="brackets" size={16} strokeWidth={2} />
        </button>
      </div>
      <div className="mc-toolsep" />
      <label className="mc-toolselect" htmlFor={layoutId}>
        <LayoutIcon />
        <span className="mc-sr">{mt('props.layout')}</span>
        <select
          id={layoutId}
          value={page.layout}
          onChange={(event) => onLayout(event.target.value)}
        >
          {LAYOUTS.map((layout) => (
            <option key={layout} value={layout}>
              {mt('layout.' + layout)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="mc-toolbtn mc-toolbtn--icon"
        aria-label={mt('toolbar.addNote')}
        title={mt('toolbar.addNote')}
        onClick={onAddNote}
      >
        <Icon type="sticky-note" size={16} strokeWidth={2} />
      </button>
      <div className="mc-spacer" />
      <button
        type="button"
        className="mc-toolbtn mc-toolbtn--icon mc-toolbtn--future"
        disabled={!onCapture}
        aria-label={mt('toolbar.capture')}
        title={onCapture ? mt('toolbar.captureTitle') : mt('toolbar.captureNeedsApp')}
        onClick={onCapture ?? undefined}
      >
        <CameraIcon size={16} />
      </button>
      <button
        type="button"
        className="mc-toolbtn mc-toolbtn--icon mc-toolbtn--future"
        disabled
        aria-label={mt('toolbar.ai')}
        title={`${mt('toolbar.ai')} · ${soon}`}
      >
        <SparkIcon size={16} />
      </button>
    </div>
  );
}
