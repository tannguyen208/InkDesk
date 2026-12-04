const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
(async () => {
  const store = new Map();
  global.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  const view = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/toolbar/dockView.js')).href
  );
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  check('Three dock views exist', view.DOCK_VIEWS.join() === 'full,mini,custom');
  check('Fresh install shows the full dock', view.readDockView().view === 'full');
  check(
    'Every dock control can be toggled, in dock order',
    view.DOCK_ITEMS.map(([id]) => id).join() ===
      'selection,freedraw,rectangle,diamond,ellipse,arrow,laser,line,text,listing,eraser,moreTools,screenshot,record,fadingInk,spotlight,undo,redo,clearAll',
  );
  const full = { view: 'full', custom: [] };
  check(
    'Full view shows everything',
    view.DOCK_ITEMS.every(([id]) => view.isDockItemVisible(full, id)),
  );
  const custom = { view: 'custom', custom: ['freedraw', 'undo'] };
  check(
    'Custom view shows only the chosen controls',
    view.isDockItemVisible(custom, 'freedraw') && !view.isDockItemVisible(custom, 'rectangle'),
  );
  check(
    'Toggling keeps dock order and removes again',
    view.toggleDockItem(custom, 'selection').custom.join() === 'selection,freedraw,undo' &&
      view.toggleDockItem(custom, 'undo').custom.join() === 'freedraw',
  );
  view.storeDockView({ view: 'mini', custom: ['text', 'bogus'] });
  const saved = view.readDockView();
  check(
    'Choice is saved and unknown ids are dropped',
    saved.view === 'mini' && saved.custom.join() === 'text',
  );
  store.set('inkdesk.dock-view', '{"view":"weird"}');
  check('Corrupt saved data falls back to defaults', view.readDockView().view === 'full');
  store.set('inkdesk.dock-view', 'not json');
  check('Unreadable saved data falls back to defaults', view.readDockView().custom.length > 0);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
