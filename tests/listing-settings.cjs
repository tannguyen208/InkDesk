const { chromium } = require('@playwright/test'),
  assert = require('node:assert/strict');
// Listing settings use the shared inspector (ToolSettingsInspector.jsx). The old
// tabbed Vietnamese editor ("Kiểu dáng" tab, comboboxes, "Áp dụng cho N điểm",
// "Khôi phục", font weight "Auto") no longer exists, so those checks were removed.
(async () => {
  const b = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(
    () =>
      (window.inkdesk = {
        isTest: true,
        readRecovery: async () => localStorage.getItem('settings.test.scene'),
        writeRecovery: async (text) => localStorage.setItem('settings.test.scene', text),
        onMode: () => () => {},
        onBeforeClose: () => () => {},
        getMode: async () => ({ passThrough: false }),
        startDrawing: async () => {},
        setInteractiveRegions() {},
        setInteractionLock() {},
        save: async (content) => {
          window.__settingsExport = JSON.parse(content);
          return 'test.json';
        },
      }),
  );
  const check = (n, v) => {
      assert.ok(v, n);
      console.log('PASS ' + n);
    },
    api = () => p.evaluate(() => window.__inkdeskAPI.getSceneElements()),
    circles = async () => (await api()).filter((e) => e.customData?.inkdesk?.kind === 'listing'),
    labelOf = async (marker) =>
      (await api()).find((e) => e.type === 'text' && e.customData?.inkdesk?.markerId === marker.id),
    host = p.locator('.listing-inspector-host'),
    group = (name) => host.getByRole('group', { name, exact: true }),
    option = (groupName, name) => group(groupName).getByRole('button', { name, exact: true }),
    number = (name) => host.getByRole('spinbutton', { name, exact: true });
  try {
    await p.goto('http://127.0.0.1:5173');
    await p.waitForFunction(() => window.__inkdeskAPI);
    await p.evaluate(() =>
      window.__inkdeskAPI.updateScene({
        appState: { currentItemStrokeStyle: 'dashed', currentItemRoughness: 2 },
      }),
    );
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    check(
      'Default style is a solid line and font weight is fixed bold 700',
      (await option('Kiểu nét', 'Nét liền').getAttribute('aria-pressed')) === 'true' &&
        (await host.locator('.listing-inspector-weight').innerText()).includes('700'),
    );
    await p.mouse.click(350, 300);
    const first = (await circles())[0];
    check(
      'Listing is smooth and solid regardless of drawing stroke defaults',
      first.strokeStyle === 'solid' && first.roughness === 0 && first.width === 16,
    );

    // Configure through the shared inspector.
    await number('Rộng').fill('34');
    await number('Cao').fill('34');
    await number('Cỡ chữ tùy chỉnh').fill('24');
    await group('Màu nét').getByRole('button', { name: 'Thêm Màu nét' }).click();
    await p.getByLabel('Màu nét tùy chỉnh', { exact: true }).fill('#1971c2');
    await p.getByRole('button', { name: 'Đóng tùy chọn', exact: true }).click();
    await group('Màu nền').getByRole('button', { name: 'Thêm Màu nền' }).click();
    await p
      .getByRole('dialog', { name: 'Màu nền', exact: true })
      .getByRole('button', { name: '#ffec99', exact: true })
      .click();
    await option('Kiểu tô', 'Gạch lưới').click();
    await option('Kiểu nét', 'Nét gạch').click();
    await option('Độ dày', 'Nét 4 px').click();
    await host.getByRole('slider', { name: 'Độ đục', exact: true }).fill('80');
    const old = (await circles())[0];
    check(
      'Changing defaults preserves existing markers',
      old.width === 16 && old.strokeStyle === 'solid' && old.backgroundColor === '#e03131',
    );

    await p.mouse.click(300, 500);
    const marker = (await circles())[1],
      label = await labelOf(marker);
    check(
      'New marker uses configured size, colors, fill, line, width and opacity',
      marker.width === 34 &&
        marker.height === 34 &&
        marker.backgroundColor === '#ffec99' &&
        marker.strokeColor === '#1971c2' &&
        marker.fillStyle === 'cross-hatch' &&
        marker.strokeStyle === 'dashed' &&
        marker.strokeWidth === 4 &&
        marker.opacity === 80 &&
        marker.customData.inkdesk.settings.fontSize === 24 &&
        label.opacity === 80 &&
        label.fontSize <= 24,
    );

    await option('Màu nền', 'Trong suốt').click();
    await p.mouse.click(500, 500);
    check(
      'Transparent background creates an unfilled circle',
      (await circles()).at(-1).backgroundColor === 'transparent',
    );

    // Markers never grow past the configured bounds; the label shrinks to fit.
    await number('Rộng').fill('12');
    await number('Cao').fill('12');
    await number('Cỡ chữ tùy chỉnh').fill('48');
    await p.mouse.click(700, 450);
    const small = (await circles()).at(-1),
      smallLabel = await labelOf(small);
    check(
      'Large font fits inside the configured circle, which stays round and centered',
      small.width === 12 &&
        small.height === 12 &&
        Math.abs(small.x + small.width / 2 - 700) < 1 &&
        Math.abs(small.y + small.height / 2 - 450) < 1 &&
        smallLabel.fontSize < 48 &&
        smallLabel.x >= small.x - 0.5 &&
        smallLabel.x + smallLabel.width <= small.x + small.width + 0.5,
    );

    await host.getByRole('button', { name: 'Xuất JSON', exact: true }).click();
    check(
      'Export includes settings and actual typography/style of each listing',
      await p.evaluate(() => {
        const data = window.__settingsExport.inkdesk;
        return (
          data.listingSettings.fontWeight === 700 &&
          data.listingSettings.fontSize === 48 &&
          data.listing.length === 4 &&
          data.listing.at(-1).width === 12 &&
          data.listing.at(-1).fontWeight === 700 &&
          data.listing[1].strokeStyle === 'dashed'
        );
      }),
    );

    await p.waitForTimeout(800);
    await p.reload();
    await p.waitForFunction(() => window.__inkdeskAPI);
    await p.getByRole('button', { name: 'Listing', exact: true }).click();
    // Activating Listing deliberately resets size, colors and fill (activateListing);
    // typography, line style and opacity persist.
    check(
      'Listing settings survive reload',
      (await number('Cỡ chữ tùy chỉnh').inputValue()) === '48' &&
        (await option('Kiểu nét', 'Nét gạch').getAttribute('aria-pressed')) === 'true' &&
        (await host.getByRole('slider', { name: 'Độ đục', exact: true }).inputValue()) === '80' &&
        (await number('Rộng').inputValue()) === '16',
    );
    await p.screenshot({ path: 'work/listing-settings-preview.png' });
    check('No runtime errors', errors.length === 0);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
