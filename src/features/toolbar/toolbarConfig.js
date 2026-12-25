// [tool type, shortcut]; labels come from the i18n catalog ('tool.<type>').
export const tools = [
  ['selection', 'V'],
  ['freedraw', 'P'],
  ['rectangle', 'R'],
  ['diamond', 'D'],
  ['ellipse', 'O'],
  ['arrow', 'A'],
  // Laser pointer draws a fading arrow with the arrow settings; it sits next to it.
  ['laser', 'K'],
  ['line', 'L'],
  ['text', 'T'],
  ['eraser', 'E'],
];
export const extraTools = [
  ['bucketfill', 'B'],
  ['frame', 'F'],
  ['image', '9'],
  ['autoshape', '⇧ X'],
];

// Each tool keeps one accent color wherever it appears (dock, radial menu,
// More tools): the icon is drawn in it and the active button is filled with it
// (DESIGN.md, "Tool accents").
export const toolAccents = {
  selection: '#f1e6cc',
  freedraw: '#f5c542',
  rectangle: '#b38bff',
  diamond: '#5cd6d0',
  ellipse: '#2fd08a',
  arrow: '#3fb0ff',
  laser: '#ff5a5a',
  line: '#ff8a3d',
  text: '#ff6fb5',
  eraser: '#e9dfc8',
  listing: '#ffd36b',
  bucketfill: '#9bd65a',
  frame: '#d2b98a',
  image: '#7fc8ff',
  autoshape: '#ff9f7a',
};
export const accentStyle = (type) => ({ '--accent': toolAccents[type] });

// Tool shortcut → tool type, by physical key (event.code), so it works with
// any keyboard layout or IME (e.g. Vietnamese Telex) and wherever the focus is
// inside InkDesk. '⇧ X' means Shift+X; every other key is unmodified.
const codeOf = (key) => (/^\d$/.test(key) ? 'Digit' + key : 'Key' + key);
const shortcutTable = [...tools, ...extraTools].map(([type, label]) => {
  const shift = label.startsWith('⇧');
  return { type, shift, code: codeOf(label.replace('⇧', '').trim()) };
});
export function toolForKeyEvent(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing)
    return null;
  const target = event.target;
  if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return null;
  return (
    shortcutTable.find((entry) => entry.code === event.code && entry.shift === event.shiftKey)
      ?.type || null
  );
}

// The dock defaults to the top-center of the screen. `auto` positions are
// re-centered from the dock's measured width; only a position the user chose
// (drag or arrow keys) is persisted. Older saved values had no `userPlaced`
// flag and were simply the miscentered default, so they are ignored.
export const DOCK_TOP = 16;
export function initialPosition() {
  try {
    const p = JSON.parse(localStorage.getItem('inkdesk.dock'));
    if (p?.userPlaced && Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: p.x, y: p.y };
  } catch {}
  return { x: Math.max(8, (innerWidth - 480) / 2), y: DOCK_TOP, auto: true };
}
