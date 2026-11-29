import React from 'react';
import { useMt } from '../i18n.js';
import { useManualsHost } from '../host.js';
import Icon from '../../../shared/ui/Icon.jsx';

/** Inside InkDesk: leave Manuals and go back to the drawing overlay. */
export default function BackToDrawing() {
  const mt = useMt();
  const host = useManualsHost();
  if (!host.close) return null;
  return (
    <button
      type="button"
      className="mc-btn mc-btn--icon mc-backtodraw"
      onClick={host.close}
      aria-label={mt('host.backToDrawing')}
      title={mt('host.backToDrawingTitle')}
    >
      <Icon type="pen" size={16} strokeWidth={2} />
    </button>
  );
}
