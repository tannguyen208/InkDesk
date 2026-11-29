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
    const groups = await host
      .locator(
        '.listing-inspector-fields > .settings-field, .listing-inspector-fields [role=group]',
      )
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label')).filter(Boolean));
    check(
      'Listing inspector edits only stroke, background and text colors',
      ['Màu nét', 'Màu nền', 'Màu chữ'].every((name) => groups.includes(name)) &&
        ['Kiểu nét', 'Độ dày', 'Độ phác', 'Phông chữ', 'Kiểu tô', 'Cỡ chữ', 'Căn chữ'].every(
          (name) => !groups.includes(name),
        ) &&
        (await host.getByRole('spinbutton', { name: 'Rộng', exact: true }).count()) === 0 &&
        (await host.getByRole('slider', { name: 'Độ đục', exact: true }).count()) === 0 &&
        (await host.locator('.listing-inspector-weight').count()) === 0,
    );
    await p.mouse.click(350, 300);
    const first = (await circles())[0];
    check(
      'Listing is smooth, solid, 2 px and opaque regardless of drawing defaults',
      first.strokeStyle === 'solid' &&
        first.roughness === 0 &&
        first.strokeWidth === 2 &&
        first.opacity === 100 &&
        first.width === 16 &&
        (await labelOf(first)).strokeColor === '#ffffff',
    );

    // Configure the three colours.
    await group('Màu nét').getByRole('button', { name: 'Thêm Màu nét' }).click();
    await p.getByLabel('Màu nét tùy chỉnh', { exact: true }).fill('#1971c2');
    await p.getByRole('button', { name: 'Đóng tùy chọn', exact: true }).click();
    await group('Màu nền').getByRole('button', { name: 'Thêm Màu nền' }).click();
    await p
      .getByRole('dialog', { name: 'Màu nền', exact: true })
      .getByRole('button', { name: '#ffec99', exact: true })
      .click();
    await option('Màu chữ', '#1e1e1e').click();
    await p.mouse.click(300, 500);
    const marker = (await circles())[1],
      label = await labelOf(marker);
    check(
      'New marker uses the chosen stroke, background and text colors',
      marker.strokeColor === '#1971c2' &&
        marker.backgroundColor === '#ffec99' &&
        marker.fillStyle === 'solid' &&
        label.strokeColor === '#1e1e1e',
    );
    await option('Màu nền', 'Trong suốt').click();
    await p.mouse.click(500, 500);
    check(
      'Transparent background creates an unfilled circle',
      (await circles()).at(-1).backgroundColor === 'transparent',
    );
    check(
      'No Export JSON button; each marker keeps its settings in the scene',
      (await host.getByRole('button', { name: 'Xuất JSON', exact: true }).count()) === 0 &&
        (await circles()).length === 3 &&
        (await circles())[1].customData.inkdesk.settings.textColor === '#1e1e1e' &&
        (await circles())[1].strokeStyle === 'solid',
    );
    await p.waitForTimeout(800);
    await p.reload();
    await p.waitForFunction(() => window.__inkdeskAPI);
    check(
      'Markers keep their colors after reload',
      (await labelOf((await circles())[1])).strokeColor === '#1e1e1e',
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
