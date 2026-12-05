import { tools } from './toolbarConfig.js';

// How the dock (control bar) is shown while InkDesk is open:
//   full    every control, as before
//   mini    a single icon in the top-right corner; clicking it opens the dock
//           there, and it folds back into the icon when drawing starts
//   custom  the full dock with only the controls the user picked
// Settings, collapse and quit always stay visible so a view can be changed back.
export const DOCK_VIEWS = ['full', 'mini', 'custom'];

// Every control the custom view can show or hide, in dock order:
// [id, icon, i18n label key]. Groups, separated in the dock:
//   draw     drawing tools (Listing before Eraser), More tools
//   present  laser pointer, spotlight, fading ink
//   capture  screenshot, screen recording
//   history  undo, redo · clear all
export const DOCK_ITEMS = [
  ...tools
    .filter(([type]) => type !== 'laser')
    .flatMap(([type]) => [
      ...(type === 'eraser' ? [['listing', 'listing', 'tool.listing']] : []),
      [type, type === 'freedraw' ? 'pen' : type, 'tool.' + type],
    ]),
  ['moreTools', 'moreVertical', 'dock.moreTools'],
  ['laser', 'laser', 'tool.laser'],
  ['spotlight', 'spotlight', 'dock.spotlight'],
  ['fadingInk', 'fadingInk', 'dock.fadingInk'],
  ['screenshot', 'screenshot', 'dock.screenshot'],
  ['record', 'record', 'dock.record'],
  ['undo', 'undo', 'dock.undo'],
  ['redo', 'redo', 'dock.redo'],
  ['clearAll', 'trash', 'dock.clearAll'],
];
const ITEM_IDS = DOCK_ITEMS.map(([id]) => id);

// The usual presentation set: select, pen, arrow, laser, text, eraser, history.
export const DEFAULT_CUSTOM_ITEMS = [
  'selection',
  'freedraw',
  'arrow',
  'laser',
  'text',
  'eraser',
  'screenshot',
  'undo',
  'redo',
];

const STORAGE_KEY = 'inkdesk.dock-view';
export const DEFAULT_DOCK_VIEW = { view: 'full', custom: DEFAULT_CUSTOM_ITEMS };

export function normalizeDockView(value) {
  const view = DOCK_VIEWS.includes(value?.view) ? value.view : DEFAULT_DOCK_VIEW.view;
  const custom = Array.isArray(value?.custom)
    ? ITEM_IDS.filter((id) => value.custom.includes(id))
    : DEFAULT_CUSTOM_ITEMS;
  return { view, custom };
}

export function readDockView() {
  try {
    return normalizeDockView(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return DEFAULT_DOCK_VIEW;
  }
}

export function storeDockView(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeDockView(value)));
  } catch {}
}

// Whether a dock control is shown in the given view.
export const isDockItemVisible = (state, id) =>
  state.view !== 'custom' || state.custom.includes(id);

// Toggle one control in the custom view, keeping dock order.
export const toggleDockItem = (state, id) =>
  normalizeDockView({
    ...state,
    custom: state.custom.includes(id)
      ? state.custom.filter((item) => item !== id)
      : [...state.custom, id],
  });
