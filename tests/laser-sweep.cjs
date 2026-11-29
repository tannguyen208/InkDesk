const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const laser = await import(
    pathToFileURL(path.resolve(__dirname, '../scripts/laser-duration.mjs')).href
  );
  const checks = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS ' + label);
  };
  check(
    'Hold, then line, then arrowhead - all within the laser lifetime',
    laser.LASER_HOLD_MS > 0 &&
      laser.LASER_LINE_MS > 0 &&
      laser.LASER_HEAD_MS > 0 &&
      laser.LASER_HOLD_MS + laser.LASER_LINE_MS + laser.LASER_HEAD_MS === laser.LASER_DURATION_MS,
  );
  for (const flavor of ['dev', 'prod']) {
    const file = path.resolve(
      __dirname,
      `../node_modules/@excalidraw/excalidraw/dist/${flavor}/index.js`,
    );
    const out = laser.extendLaserDuration(fs.readFileSync(file, 'utf8'), file);
    check(`SDK ${flavor} build: laser patch applies`, typeof out === 'string');
    check(
      `SDK ${flavor} build: arrow is clipped from start to end instead of fading as a whole`,
      out.includes('inkdesk-laser-clip-') &&
        out.includes("setAttribute('clip-path'") &&
        !out.includes('style.opacity/100*fade'),
    );
    check(
      `SDK ${flavor} build: sweep starts after the hold`,
      out.includes(`(age-${laser.LASER_HOLD_MS})/${laser.LASER_LINE_MS}`),
    );
    check(
      `SDK ${flavor} build: the line is swept first, then the end arrowhead from base to tip`,
      out.includes("__inkdeskArrowLine.setAttribute('clip-path'") &&
        out.includes("__inkdeskArrowHead.setAttribute('clip-path'") &&
        out.includes(`(age-${laser.LASER_HOLD_MS + laser.LASER_LINE_MS})/${laser.LASER_HEAD_MS}`) &&
        out.includes('head.getBBox()') &&
        out.includes('endArrowhead:null') &&
        !out.includes('headFade'),
    );
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
