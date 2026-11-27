const { chromium } = require('@playwright/test'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const p = await b.newPage({ viewport: { width: 1366, height: 900 } }),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.inkdesk = {
      isTest: true,
      readRecovery: async () => localStorage.getItem('test.recovery'),
      writeRecovery: async (v) => {
        localStorage.setItem('test.recovery', v);
      },
      onBeforeClose: () => () => {},
      onMode: () => () => {},
      getMode: async () => ({ passThrough: false }),
      startDrawing: async () => {},
      setInteractiveRegions() {},
      setInteractionLock() {},
      save: async (content, name, extension) => {
        window.__listingSaved = { content, name, extension };
        return name;
      },
      captureRegion: async (r) => {
        const c = document.createElement('canvas');
        c.width = r.width * 2;
        c.height = r.height * 2;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#164080';
        ctx.fillRect(0, 0, c.width, c.height);
        return {
          dataUrl: c.toDataURL(),
          width: r.width,
          height: r.height,
          pixelWidth: c.width,
          pixelHeight: c.height,
        };
      },
    };
  });
  const check = (label, v) => {
    assert.ok(v, label);
    console.log('PASS ' + label);
  };
  try {
    await p.goto('http://127.0.0.1:5173');
    await p.waitForFunction(() => window.__inkdeskAPI);
    const markers = () =>
      p.evaluate(() =>
        window.__inkdeskAPI
          .getSceneElements()
          .filter((e) => e.customData?.inkdesk?.kind === 'listing'),
      );
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    const inspector = p.locator('.listing-inspector-host');
    await inspector.getByRole('button', { name: '#1971c2', exact: true }).click();
    await inspector
      .getByRole('group', { name: 'Màu nền', exact: true })
      .getByRole('button', { name: '#a5d8ff', exact: true })
      .click();
    await p.mouse.click(400, 350);
    await p.mouse.click(550, 450);
    await p.mouse.click(700, 550);
    let items = await markers();
    check(
      'Three clicks create three sequential numbered circles',
      items.length === 3 &&
        items.every(
          (e, i) =>
            e.customData.inkdesk.number === i + 1 && e.type === 'ellipse' && e.width === e.height,
        ),
    );
    // Stroke and background are independent listing settings (resolveListingStyle).
    check(
      'Listing uses the chosen Stroke and Background colors',
      items.every((e) => e.strokeColor === '#1971c2' && e.backgroundColor === '#a5d8ff'),
    );
    check(
      'Click positions are circle centers',
      Math.abs(items[0].x + items[0].width / 2 - 400) < 1 &&
        Math.abs(items[0].y + items[0].height / 2 - 350) < 1,
    );
    check(
      'Numbers are centered grouped label text',
      await p.evaluate(() => {
        const a = window.__inkdeskAPI.getSceneElements();
        // Labels are intentionally unbound text grouped with the circle
        // (listing.js markerElements) to avoid SDK auto-resize of small ellipses.
        return a
          .filter((e) => e.type === 'ellipse')
          .every((e) => {
            const t = a.find(
              (t) =>
                t.type === 'text' &&
                t.customData?.inkdesk?.markerId === e.id &&
                t.groupIds[0] === e.groupIds[0],
            );
            return (
              t &&
              Math.abs(t.x + t.width / 2 - e.x - e.width / 2) < 1 &&
              Math.abs(t.y + t.height / 2 - e.y - e.height / 2) < 1
            );
          });
      }),
    );
    await p.getByTitle('Hoàn tác · Ctrl+Z').click();
    await p.waitForTimeout(80);
    check(
      'Undo removes circle and number together',
      (await markers()).length === 2 &&
        (await p.evaluate(
          () => window.__inkdeskAPI.getSceneElements().filter((e) => e.type === 'text').length,
        )) === 2,
    );
    await p.getByTitle('Làm lại · Ctrl+Shift+Z').click();
    await p.waitForTimeout(80);
    check('Redo restores listing', (await markers()).length === 3);
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    await inspector.getByRole('button', { name: 'Ghi chú', exact: true }).click();
    await p.getByRole('textbox', { name: 'Ghi chú #2', exact: true }).fill('Kiểm tra cửa sổ');
    await p.waitForFunction(() =>
      window.__inkdeskAPI
        .getSceneElements()
        .some((e) => e.customData?.inkdesk?.note === 'Kiểm tra cửa sổ'),
    );
    check('Note edits save into scene while typing', true);
    await inspector.getByRole('button', { name: 'Xuất JSON', exact: true }).click();
    let saved = await p.evaluate(() => window.__listingSaved);
    let data = JSON.parse(saved.content);
    check(
      'JSON includes numbered positions, colors, notes and full scene',
      saved.extension === 'json' &&
        data.inkdesk.listing.length === 3 &&
        data.inkdesk.listing[1].note === 'Kiểm tra cửa sổ' &&
        data.inkdesk.listing[0].x === 400 &&
        data.elements.length === 6,
    );
    await p.waitForTimeout(800);
    await p.evaluate((content) => localStorage.setItem('test.recovery', content), saved.content);
    await p.reload();
    await p.waitForFunction(() => window.__inkdeskAPI?.getSceneElements().length === 6);
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    await p.mouse.click(850, 600);
    check(
      'Recovery preserves notes and numbering continues at four',
      (await markers()).at(-1).customData.inkdesk.number === 4 &&
        (await markers())[1].customData.inkdesk.note === 'Kiểm tra cửa sổ',
    );
    await p.getByRole('button', { name: 'Chọn', exact: true }).click();
    const first = await p.evaluate(
      () =>
        window.__inkdeskAPI.getSceneElements().find((e) => e.customData?.inkdesk?.number === 1).id,
    );
    await p.evaluate(
      (id) => window.__inkdeskAPI.updateScene({ appState: { selectedElementIds: { [id]: true } } }),
      first,
    );
    await p.mouse.move(400, 350);
    await p.mouse.down();
    await p.mouse.move(450, 380, { steps: 6 });
    await p.mouse.up();
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    await inspector.getByRole('button', { name: 'Xuất JSON', exact: true }).click();
    data = JSON.parse((await p.evaluate(() => window.__listingSaved)).content);
    check(
      'Export follows moved circle position',
      Math.abs(data.inkdesk.listing[0].x - 450) < 2 &&
        Math.abs(data.inkdesk.listing[0].y - 380) < 2,
    );
    await p.getByRole('button', { name: 'Xóa hết', exact: true }).click();
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    await p.mouse.click(450, 400);
    check(
      'Clear all resets numbering to one',
      (await markers()).length === 1 && (await markers())[0].customData.inkdesk.number === 1,
    );
    await p.getByRole('button', { name: 'Chụp màn hình', exact: true }).click();
    await p.mouse.move(300, 250);
    await p.mouse.down();
    await p.mouse.move(1000, 750, { steps: 6 });
    await p.mouse.up();
    await p.waitForFunction(() =>
      window.__inkdeskStaticAPI?.getSceneElements().some((e) => e.type === 'image'),
    );
    // Accessible name includes the <kbd> hint ("Listing ⇧ L").
    await p
      .locator('.capture-toolbar')
      .getByRole('button', { name: /^Listing\b/ })
      .click();
    const point = await p.evaluate(() => {
      const s = window.__inkdeskStaticAPI.getAppState();
      return {
        x: 250 * s.zoom.value + s.scrollX * s.zoom.value + s.offsetLeft,
        y: 200 * s.zoom.value + s.scrollY * s.zoom.value + s.offsetTop,
      };
    });
    await p.mouse.click(point.x, point.y);
    const captureInspector = p.locator('.capture-listing-inspector');
    await captureInspector.getByRole('button', { name: 'Ghi chú', exact: true }).click();
    await p.getByRole('textbox', { name: 'Ghi chú #1', exact: true }).fill('Ảnh chụp');
    await captureInspector.getByRole('button', { name: 'Xuất JSON', exact: true }).click();
    data = JSON.parse((await p.evaluate(() => window.__listingSaved)).content);
    check(
      'Capture listing uses unzoomed image coordinates and embeds screenshot',
      data.inkdesk.coordinateSpace === 'capture' &&
        Math.abs(data.inkdesk.listing[0].x - 250) < 1 &&
        Math.abs(data.inkdesk.listing[0].y - 200) < 1 &&
        data.inkdesk.listing[0].note === 'Ảnh chụp' &&
        Object.keys(data.files).length === 1,
    );
    await p
      .locator('.capture-toolbar')
      .getByRole('button', { name: 'Lưu PNG', exact: true })
      .click();
    await p.waitForFunction(() => window.__listingSaved.extension === 'png');
    check(
      'PNG export still available',
      (await p.evaluate(() => window.__listingSaved)).extension === 'png',
    );
    // Listing colors are persisted settings (set to blue earlier in this test),
    // so count pixels of the marker's actual fill instead of a fixed red.
    const pixels = await p.evaluate(async () => {
      const marker = window.__inkdeskStaticAPI
        .getSceneElements()
        .find((e) => e.customData?.inkdesk?.kind === 'listing');
      const hex = marker.backgroundColor,
        rgb = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
      const i = new Image();
      i.src = 'data:image/png;base64,' + window.__listingSaved.content;
      await i.decode();
      const c = document.createElement('canvas');
      c.width = i.width;
      c.height = i.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(i, 0, 0);
      const a = ctx.getImageData(0, 0, c.width, c.height).data;
      // Bounding box of the marker fill, then the white label pixels inside it.
      let fill = 0,
        box = { left: c.width, top: c.height, right: -1, bottom: -1 };
      for (let n = 0; n < a.length; n += 4) {
        if (rgb.every((v, k) => Math.abs(a[n + k] - v) < 12) && a[n + 3] > 200) {
          fill++;
          const x = (n / 4) % c.width,
            y = Math.floor(n / 4 / c.width);
          box = {
            left: Math.min(box.left, x),
            top: Math.min(box.top, y),
            right: Math.max(box.right, x),
            bottom: Math.max(box.bottom, y),
          };
        }
      }
      let label = 0;
      for (let y = box.top; y <= box.bottom; y++)
        for (let x = box.left; x <= box.right; x++) {
          const n = (y * c.width + x) * 4;
          if (a[n] > 235 && a[n + 1] > 235 && a[n + 2] > 235 && a[n + 3] > 200) label++;
        }
      return { fill, label, hex };
    });
    check(
      'PNG renders the numbered circle (fill and white label) over the captured image',
      pixels.fill > 100 && pixels.label > 10,
    );
    check('No renderer errors', errors.length === 0);
    await p.screenshot({ path: 'work/listing-preview.png' });
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
