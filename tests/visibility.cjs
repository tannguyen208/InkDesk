const assert = require('node:assert/strict');
const create = require('../electron/overlay-visibility.cjs');
(async () => {
  const check = (label, value) => {
    assert.ok(value, label);
    console.log('PASS ' + label);
  };
  let visible = true,
    resolveExit,
    events = [];
  const win = {
    isDestroyed: () => false,
    hide: () => {
      visible = false;
      events.push('hide');
    },
    show: () => {
      visible = true;
      events.push('show');
    },
    focus() {},
    setFocusable() {},
  };
  const overlay = create({
    win,
    exitLive: () =>
      new Promise((resolve) => {
        resolveExit = resolve;
      }),
  });
  const hiding = overlay.hide();
  await new Promise((resolve) => setImmediate(resolve));
  check('Hide waits for native exit acknowledgement', visible && overlay.isHidden());
  resolveExit();
  await hiding;
  check('Confirmed native exit hides window without destroying it', !visible && overlay.isHidden());
  await overlay.show();
  check('Show reveals existing window', visible && !overlay.isHidden());
  events = [];
  const pending = overlay.hide();
  await new Promise((resolve) => setImmediate(resolve));
  const showing = overlay.show();
  resolveExit();
  await pending;
  await showing;
  check('F1 during native exit prevents a late hide', visible && !events.includes('hide'));
  const quick = create({ win });
  const a = quick.hide(),
    b = quick.show(),
    c = quick.hide();
  await Promise.all([a, b, c]);
  check('Rapid Escape/F1/Escape obeys the last request', quick.isHidden() && !visible);
  const broken = create({
    win,
    exitLive: async () => {
      throw new Error('native restore failed');
    },
  });
  await assert.rejects(() => broken.hide(), /restore failed/);
  check('Failed native restoration keeps recovery UI visible', visible && !broken.isHidden());
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
