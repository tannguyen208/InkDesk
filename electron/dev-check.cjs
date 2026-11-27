const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = async ({ win }) => {
  const root = path.resolve(__dirname, '..'),
    out = path.resolve(root, 'work/dev-check.json');
  const css = path.join(root, 'src/app/styles/index.css'),
    app = path.join(root, 'src/app/App.jsx');
  const token = 'inkdesk-' + Date.now(),
    marker = `\n/* ${token} */\n:root{--inkdesk-hmr-probe:${token}}\n`;
  const normal = 'aria-label="Công cụ vẽ desktop"',
    probe = 'aria-label="Công cụ vẽ desktop · HMR check"';
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const until = async (code) => {
    for (let i = 0; i < 200; i++) {
      if (await js(code)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('HMR verification timed out: ' + code);
  };
  const checks = [];
  let patched = false;
  try {
    await until('!!window.__inkdeskAPI && !!document.querySelector(".floating-dock")');
    assert.ok((await js('location.href')).startsWith('http://127.0.0.1:'));
    assert.equal(await js('typeof window.inkdesk.captureRegion'), 'function');
    checks.push('Real Electron desktop loads the loopback Vite server with native preload APIs');
    await js('window.__inkdeskHmrApi=window.__inkdeskAPI;window.__inkdeskHmrPage=Date.now()');
    await fs.appendFile(css, marker);
    await until(
      `getComputedStyle(document.documentElement).getPropertyValue('--inkdesk-hmr-probe').trim()===${JSON.stringify(token)}`,
    );
    assert.ok(await js('window.__inkdeskHmrApi===window.__inkdeskAPI'));
    checks.push('CSS hot update applies without reloading page or resetting editor');
    const original = await fs.readFile(app, 'utf8');
    assert.ok(original.includes(normal));
    await fs.writeFile(app, original.replace(normal, probe));
    patched = true;
    await until('!!document.querySelector(\'[aria-label="Công cụ vẽ desktop · HMR check"]\')');
    assert.ok(await js('window.__inkdeskHmrApi===window.__inkdeskAPI'));
    checks.push('React Fast Refresh updates JSX and preserves the editor instance');
  } catch (error) {
    console.error('DEV HMR CHECK FAILED', error);
    await fs.writeFile(out, JSON.stringify({ passed: false, checks, error: error.stack }, null, 2));
    return;
  } finally {
    const text = await fs.readFile(css, 'utf8');
    if (text.includes(marker)) await fs.writeFile(css, text.replace(marker, ''));
    if (patched) {
      const text = await fs.readFile(app, 'utf8');
      if (text.includes(probe)) await fs.writeFile(app, text.replace(probe, normal));
    }
  }
  try {
    await until('!!document.querySelector(\'[aria-label="Công cụ vẽ desktop"]\')');
    assert.ok(await js('window.__inkdeskHmrApi===window.__inkdeskAPI'));
    await fs.writeFile(
      out,
      JSON.stringify({ passed: true, checks, url: await js('location.href') }, null, 2),
    );
    console.log('DEV HMR CHECK PASSED: ' + checks.join('; '));
    process.send?.({ type: 'inkdesk:dev-verified' });
  } catch (error) {
    console.error(error);
  }
};
