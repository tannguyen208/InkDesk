import React from 'react';
import { useMt } from '../i18n.js';
import Icon from '../../../shared/ui/Icon.jsx';
import { CameraIcon, SparkIcon } from '../shared/icons.jsx';

/**
 * Toolbar above the page canvas. Screenshot drawings (arrows, shapes,
 * numbered Listing markers, text…) are made in InkDesk's own image editor
 * (Static Capture, manual mode) with the same tools as desktop drawing:
 * "Edit drawing" opens it (as does clicking a screenshot). Also: Capture from
 * InkDesk (snip the screen; its drawings stay editable). AI suggest is a
 * placeholder (handoff §6).
 */
export default function AnnotationToolbar({ onEditImage, onCapture }) {
  const mt = useMt();
  const soon = mt('nav.comingSoon');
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
