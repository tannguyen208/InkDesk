import React, { useEffect, useId, useState } from 'react';
import { useMt } from '../i18n.js';
import { ANNOTATION_COLORS } from '../model/schema.js';
import { activeRichEditor, toggleBold, toggleUiLabel } from './RichEditor.jsx';
import {
  PointerIcon,
  BoxIcon,
  ArrowIcon,
  TextIcon,
  CameraIcon,
  SparkIcon,
  LayoutIcon,
} from '../shared/icons.jsx';

const LAYOUTS = ['image_top', 'image_left', 'two_images'];

/**
 * Toolbar above the page canvas: annotation tools (V/N/R/A/T) and color for
 * new annotations (also recolors the selected one), text formatting for the
 * focused step or note, layout, note blocks. Capture from InkDesk and AI
 * suggest are placeholders (handoff §6).
 */
export default function AnnotationToolbar({
  page,
  tool,
  onTool,
  color,
  onColor,
  onLayout,
  onAddNote,
}) {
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
  const tools = [
    ['select', 'V', <PointerIcon key="i" />],
    [
      'marker',
      'N',
      <span key="i" className="mc-toolmarker">
        1
      </span>,
    ],
    ['box', 'R', <BoxIcon key="i" />],
    ['arrow', 'A', <ArrowIcon key="i" />],
    ['text', 'T', <TextIcon key="i" />],
  ];
  return (
    <div className="mc-toolbar" role="toolbar" aria-label={mt('toolbar.label')}>
      <div className="mc-toolgroup" role="group" aria-label={mt('toolbar.tools')}>
        {tools.map(([name, key, icon]) => (
          <button
            key={name}
            type="button"
            className="mc-tool"
            aria-label={`${mt('tool.' + name)} (${key})`}
            title={`${mt('tool.' + name)} (${key})`}
            aria-pressed={tool === name}
            onClick={() => onTool(name)}
          >
            {icon}
            {name === 'marker' && <span className="mc-tool__label">{mt('tool.markerShort')}</span>}
          </button>
        ))}
      </div>
      <div className="mc-toolsep" />
      <div className="mc-swatchrow" role="group" aria-label={mt('toolbar.color')}>
        {Object.entries(ANNOTATION_COLORS).map(([name, value]) => (
          <button
            key={name}
            type="button"
            className="mc-colorbtn"
            style={{ background: value, color: value }}
            aria-label={mt('color.' + name)}
            title={mt('color.' + name)}
            aria-pressed={color === value}
            onClick={() => onColor(value)}
          />
        ))}
      </div>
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
          <b>B</b>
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
          [ ]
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
      <button type="button" className="mc-toolbtn" onClick={onAddNote}>
        + {mt('toolbar.addNote')}
      </button>
      <div className="mc-spacer" />
      <button type="button" className="mc-toolbtn mc-toolbtn--future" disabled title={soon}>
        <CameraIcon />
        {mt('toolbar.capture')}
      </button>
      <button type="button" className="mc-toolbtn mc-toolbtn--future" disabled title={soon}>
        <SparkIcon />
        {mt('toolbar.ai')}
      </button>
    </div>
  );
}
