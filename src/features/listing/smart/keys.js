// Smart Listing keyboard map. Pure: decides what a key does from the tool
// state, so shortcut conflicts are unit-tested.
//
//   N            activate Listing                 (always; no tool uses N)
//   Shift+N      new group, activate Listing       (always)
//   Esc          exit Listing                      (Listing active)
//   R            reindex                           (Listing active or nodes selected;
//                                                   otherwise R stays Rectangle)
//   [ / ]        smaller / larger (Shift: ×4 step) (Listing active or nodes selected)
//   Delete/Bksp  delete selected nodes             (Listing active and nodes selected;
//                                                   otherwise the editor deletes)
// Typing in a field or using a popup (Esc closes the popup, not Listing),
// Ctrl/Cmd/Alt chords (undo/redo Ctrl+Z / Ctrl+Shift+Z,
// layering Ctrl+[ / Ctrl+]) are never taken.

const TYPING =
  'input,textarea,select,[contenteditable="true"],[contenteditable=""],[role="dialog"],.settings-overflow-popup';
export const isTypingTarget = (target) => Boolean(target?.closest?.(TYPING));

/**
 * @param {{ key: string, code: string, shiftKey?: boolean, ctrlKey?: boolean,
 *   metaKey?: boolean, altKey?: boolean, target?: Element }} event
 * @param {{ active: boolean, selected: number }} state
 * @returns {null | { type: 'activate'|'new-group'|'exit'|'reindex'|'resize'|'delete', delta?: number }}
 */
export function listingKeyAction(event, { active, selected }) {
  if (isTypingTarget(event.target)) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.code === 'KeyN') return { type: event.shiftKey ? 'new-group' : 'activate' };
  if (!active && !selected) return null;
  if (event.key === 'Escape' && active && !event.shiftKey) return { type: 'exit' };
  if (event.code === 'KeyR' && !event.shiftKey) return { type: 'reindex' };
  if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
    const step = event.shiftKey ? 8 : 2;
    return { type: 'resize', delta: event.code === 'BracketLeft' ? -step : step };
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && active && selected)
    return { type: 'delete' };
  return null;
}
