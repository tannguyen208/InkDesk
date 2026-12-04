// Spotlight settings, geometry and keys (src/features/spotlight/spotlight.js).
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
  const S = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/spotlight/spotlight.js')).href
  );

  check(
    'fresh install: medium size, medium darkness',
    S.readSpotlight().size === 'medium' && S.readSpotlight().dim === 'medium',
  );
  S.storeSpotlight({ size: 'large', dim: 'strong' });
  check(
    'settings are remembered',
    S.readSpotlight().size === 'large' && S.readSpotlight().dim === 'strong',
  );
  store.set('inkdesk.spotlight', '{broken');
  check('unreadable settings fall back to defaults', S.readSpotlight().size === 'medium');
  check(
    'unknown values are dropped',
    S.normalizeSpotlight({ size: 'huge', dim: 'pitch' }).size === 'medium' &&
      S.normalizeSpotlight({ size: 'huge', dim: 'pitch' }).dim === 'medium',
  );
  check(
    'Shift+S cycles small → medium → large → small',
    S.nextSpotlightSize('small') === 'medium' &&
      S.nextSpotlightSize('medium') === 'large' &&
      S.nextSpotlightSize('large') === 'small',
  );

  const bg = S.spotlightBackground({ x: 100.4, y: 50.6 }, { size: 'medium', dim: 'light' });
  check(
    'the circle is clear around the pointer, then the dim colour',
    bg === 'radial-gradient(circle at 100px 51px, transparent 130px, rgba(0, 0, 0, 0.4) 146px)',
  );
  check(
    'the radius follows the UI scale',
    S.spotlightBackground({ x: 0, y: 0 }, { size: 'small', dim: 'strong' }, 1.5).includes(
      'transparent 120px',
    ) && S.spotlightBackground({ x: 0, y: 0 }, { size: 'small' }, 0).includes('transparent 80px'),
  );

  const key = (over) => ({
    code: 'KeyS',
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    target: { closest: () => null },
    ...over,
  });
  check('S toggles the spotlight', S.spotlightKey(key()) === 'toggle');
  check('Shift+S changes its size', S.spotlightKey(key({ shiftKey: true })) === 'size');
  check(
    'Ctrl+S, other keys, IME composition and typing in fields are left alone',
    S.spotlightKey(key({ ctrlKey: true })) === null &&
      S.spotlightKey(key({ code: 'KeyD' })) === null &&
      S.spotlightKey(key({ isComposing: true })) === null &&
      S.spotlightKey(key({ target: { closest: () => ({}) } })) === null,
  );

  console.log(`\n${checks.length} spotlight checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
