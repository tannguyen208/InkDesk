// Keyboard events ↔ Electron accelerators ("Ctrl+Alt+T", "Shift+F11", "Escape").
// Keys come from KeyboardEvent.code so the layout and Shift do not change them.
const NAMED = {
  Escape: 'Escape',
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Pause: 'Pause',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Backquote: '`',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec',
};
const MODIFIER_CODES = /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/;

function keyFromCode(code = '') {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return 'num' + code.slice(6);
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;
  return NAMED[code] || null;
}
const modifiersOf = (event) =>
  [
    event.ctrlKey && 'Ctrl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    event.metaKey && 'Super',
  ].filter(Boolean);

// { accelerator } for a complete combination, { partial } while only modifiers are held.
export function acceleratorFromEvent(event) {
  const mods = modifiersOf(event);
  if (MODIFIER_CODES.test(event.code) || ['Control', 'Alt', 'Shift', 'Meta'].includes(event.key))
    return { partial: mods };
  const key = keyFromCode(event.code);
  if (!key) return { unsupported: event.key || event.code };
  return { accelerator: [...mods, key].join('+') };
}

const CANONICAL = {
  commandorcontrol: 'ctrl',
  cmdorctrl: 'ctrl',
  control: 'ctrl',
  ctrl: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  super: 'super',
  meta: 'super',
  command: 'super',
  cmd: 'super',
};
export function normalizeAccelerator(accelerator) {
  if (!accelerator) return '';
  const parts = String(accelerator).split('+'),
    key = parts.pop();
  const name = key === 'Esc' ? 'escape' : key === 'Return' ? 'enter' : key.toLowerCase();
  return [
    ...parts.map((part) => CANONICAL[part.toLowerCase()] || part.toLowerCase()).sort(),
    name,
  ].join('+');
}
export function eventMatches(event, accelerator) {
  const result = acceleratorFromEvent(event);
  return (
    !!result.accelerator &&
    normalizeAccelerator(result.accelerator) === normalizeAccelerator(accelerator)
  );
}

const DISPLAY = {
  CommandOrControl: 'Ctrl',
  CmdOrCtrl: 'Ctrl',
  Control: 'Ctrl',
  Super: 'Win',
  Meta: 'Win',
  Escape: 'Esc',
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
};
// "CommandOrControl+Alt+T" → ["Ctrl", "Alt", "T"] for <kbd> chips.
export function acceleratorParts(accelerator) {
  if (!accelerator) return [];
  return String(accelerator)
    .split('+')
    .map((part) => DISPLAY[part] || part);
}
export const formatAccelerator = (accelerator) => acceleratorParts(accelerator).join(' + ');
