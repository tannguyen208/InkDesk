// Fading ink model (src/features/fading-ink/fadingInk.js): which items fade,
// hold time, fade-out, removal, busy items, settings and the Shift+F key.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS: ' + label);
};

(async () => {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const F = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/fading-ink/fadingInk.js')).href
  );
  const el = (id, extra = {}) => ({ id, type: 'freedraw', opacity: 100, version: 1, ...extra });
  const settings = { holdMs: 2000 };
  const byId = (els, id) => els.find((e) => e.id === id);

  const old = el('old');
  const state = F.startFading([old]);
  const marker = el('m', { type: 'ellipse', customData: { inkdesk: { kind: 'listing' } } });
  const label = el('ml', { type: 'text', customData: { inkdesk: { kind: 'listing-label' } } });
  const stroke = el('s', { opacity: 80, customData: { inkdesk: { stroke: { zoom: 1 } } } });
  let scene = [old, marker, label, stroke];
  F.observe(state, scene, {}, 0);
  check(
    'only items drawn after the mode started are tracked; Listing items never fade',
    [...state.tracked.keys()].join() === 's',
  );

  let r = F.fadeStep(state, scene, {}, 1999, settings);
  check('nothing changes during the hold time', !r.changed && r.elements === scene);

  r = F.fadeStep(state, scene, {}, 2000 + F.FADE_MS / 2, settings);
  check(
    'halfway through the fade the item is half as opaque (from its own opacity)',
    r.changed && byId(r.elements, 's').opacity === 40 && byId(r.elements, 's').version === 2,
  );
  check(
    'other items are untouched',
    byId(r.elements, 'old') === old && byId(r.elements, 'm') === marker,
  );
  scene = r.elements;

  r = F.fadeStep(state, scene, {}, 2000 + F.FADE_MS, settings);
  check(
    'at the end the item is removed and no longer tracked',
    byId(r.elements, 's').isDeleted === true && state.tracked.size === 0,
  );
  scene = r.elements;

  // Busy items keep full opacity and restart their clock.
  const pen = el('p');
  scene = [...scene, pen];
  F.observe(state, scene, { newElement: { id: 'p' } }, 10000);
  r = F.fadeStep(state, scene, { newElement: { id: 'p' } }, 20000, settings);
  check('an item still being drawn does not fade', !r.changed);
  r = F.fadeStep(state, scene, {}, 20000 + 1000, settings);
  check('its hold time starts when it is finished', !r.changed);
  r = F.fadeStep(state, scene, {}, 20000 + 2000 + F.FADE_MS / 4, settings);
  check('then it fades', byId(r.elements, 'p').opacity === 75);
  scene = r.elements;
  r = F.fadeStep(state, scene, { selectedElementIds: { p: true } }, 30000, settings);
  check(
    'selecting a fading item brings it back to full opacity',
    r.changed && byId(r.elements, 'p').opacity === 100,
  );
  check(
    'busy ids cover drawing, multi-point, text editing, resizing and selection',
    [
      ...F.busyIds({
        newElement: { id: 'a' },
        multiElement: { id: 'b' },
        editingTextElement: { id: 'c' },
        resizingElement: { id: 'd' },
        selectedElementIds: { e: true },
      }),
    ]
      .sort()
      .join() === 'a,b,c,d,e',
  );

  check('fresh install: 3 s hold', F.readFadingInk().holdMs === 3000);
  F.storeFadingInk({ holdMs: 5000 });
  check('the hold time is remembered', F.readFadingInk().holdMs === 5000);
  check('unknown hold times fall back to 3 s', F.normalizeFadingInk({ holdMs: 7 }).holdMs === 3000);

  const key = (over) => ({
    code: 'KeyF',
    shiftKey: true,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    target: { closest: () => null },
    ...over,
  });
  check('Shift+F toggles fading ink', F.fadingInkKey(key()) === true);
  check(
    'F alone (frame tool), Ctrl+Shift+F and typing in fields are left alone',
    !F.fadingInkKey(key({ shiftKey: false })) &&
      !F.fadingInkKey(key({ ctrlKey: true })) &&
      !F.fadingInkKey(key({ target: { closest: () => ({}) } })),
  );

  console.log(`\n${checks.length} fading ink checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
