// Manual CMS screens in a real browser (Playwright) against the built app.
// Needs `npm run build` first; starts its own `vite preview` on port 4175.
// Without Electron the CMS uses its in-browser store (src/features/manuals/api.js).
const { chromium } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const PORT = 4175;
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

async function startPreview() {
  const root = path.resolve(__dirname, '..');
  const server = spawn(
    process.execPath,
    [
      path.join(root, 'node_modules/vite/bin/vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(PORT),
      '--strictPort',
    ],
    { cwd: root, windowsHide: true, stdio: 'pipe' },
  );
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/manuals.html`)).ok) return server;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  server.kill();
  throw new Error('vite preview did not start (run npm run build first)');
}

(async () => {
  const output = path.resolve(__dirname, '../work/manuals-ui');
  await fs.mkdir(output, { recursive: true });
  const server = await startPreview();
  const executablePath = BROWSERS.find((file) => existsSync(file));
  const browser = await chromium.launch({ executablePath, headless: true });
  const checks = [],
    errors = [];
  const check = (label, value) => {
    assert.ok(value, label);
    checks.push(label);
    console.log('PASS: ' + label);
  };
  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
    await context.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    const url = `http://127.0.0.1:${PORT}/manuals.html#/manuals`;
    await page.goto(url);
    const rows = page.locator('.mc-table tbody tr');
    const sample = rows.filter({ hasText: '3Dイラスト 基本操作マニュアル' });
    await sample.waitFor();
    check('first run seeds the sample manual', (await rows.count()) === 1);
    const cells = await sample.locator('td').allInnerTexts();
    check(
      'sample row shows version, 10 pages, JA, Draft and author',
      cells[1] === '1.20.00' &&
        cells[2] === '10' &&
        cells[3] === 'JA' &&
        cells[4] === 'Draft' &&
        /browser/.test(cells[5]),
    );
    check('product is shown under the title', cells[0].includes('InkDesk 3D Illustration'));
    check(
      'Draft badge uses the draft colors',
      (await sample.locator('.mc-badge').evaluate((el) => getComputedStyle(el).backgroundColor)) ===
        'rgb(255, 244, 220)',
    );
    await page.screenshot({ path: path.join(output, 'list.png') });

    // Filters
    await page.getByRole('searchbox').fill('zzz');
    await page.getByText('No manuals match these filters.').waitFor();
    check('search with no match shows a message', (await rows.count()) === 0);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByRole('searchbox').fill('3d illustration');
    check('search matches the product, case-insensitively', (await rows.count()) === 1);
    await page.getByRole('searchbox').fill('');
    await page.getByLabel('Status:').selectOption('published');
    check('status filter hides drafts', (await rows.count()) === 0);
    await page.getByLabel('Status:').selectOption('');
    await page.getByLabel('Product:').selectOption('InkDesk 3D Illustration');
    check('product filter lists the products in use', (await rows.count()) === 1);
    await page.getByLabel('Product:').selectOption('');

    // Row menu: keyboard opens and focuses the first item.
    const more = sample.getByRole('button', { name: /More actions for/ });
    await more.focus();
    await page.keyboard.press('ArrowDown');
    check(
      'row menu opens from the keyboard with focus on Open',
      (await page.evaluate(() => document.activeElement?.textContent)) === 'Open',
    );
    await page.keyboard.press('Escape');
    check(
      'Escape closes the menu and returns focus',
      (await more.getAttribute('aria-expanded')) === 'false' &&
        (await more.evaluate((el) => el === document.activeElement)),
    );

    // Duplicate
    await more.click();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    const copy = rows.filter({ hasText: '3Dイラスト (copy) 基本操作マニュアル' });
    await copy.waitFor();
    check(
      'duplicate adds a draft copy at the top',
      (await rows.count()) === 2 && (await rows.first().innerText()).includes('(copy)'),
    );
    await page.getByRole('status').getByText('Duplicated').waitFor();
    check('duplicate confirms with a toast', true);

    // Delete (with confirmation; Cancel keeps it)
    await copy.getByRole('button', { name: /More actions for/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog');
    check(
      'delete asks for confirmation and mentions the Recycle Bin',
      (await dialog.innerText()).includes('Recycle Bin'),
    );
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    check('cancel keeps the manual', (await rows.count()) === 2);
    await copy.getByRole('button', { name: /More actions for/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.mc-table tbody tr').length === 1);
    check('confirming deletes the copy only', (await sample.count()) === 1);

    // Delete the last one → empty state; never re-seeded.
    await sample.getByRole('button', { name: /More actions for/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('heading', { name: 'No manuals yet' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'No manuals yet' }).waitFor();
    check('empty state appears and the sample is not re-seeded', (await rows.count()) === 0);

    // New manual → editor route
    await page.locator('.mc-empty').getByRole('button', { name: 'New manual' }).click();
    await page.waitForURL(/#\/manuals\/mn-/);
    await page.locator('.mc-canvas .pg-page--cover').waitFor();
    check(
      'New manual opens the editor on its cover',
      (await page.locator('.mc-crumbs__current').innerText()) === 'Untitled manual' &&
        (await page.locator('.mc-canvas .pg-cover__title').innerText()) === 'Untitled manual',
    );
    await page.getByRole('link', { name: 'Manuals', exact: true }).first().click();
    await rows.first().waitFor();
    check('the new manual is listed', (await rows.first().innerText()).includes('Untitled manual'));

    // Narrow window: the table scrolls, the page does not.
    await page.setViewportSize({ width: 600, height: 800 });
    const overflow = await page.evaluate(() => {
      const wrap = document.querySelector('.mc-tablewrap');
      return {
        table: wrap.scrollWidth > wrap.clientWidth,
        page: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    check(
      'table scrolls horizontally on narrow windows without page overflow',
      overflow.table && !overflow.page,
    );
    await page.screenshot({ path: path.join(output, 'list-narrow.png') });

    // ═════ Editor (fresh browser profile → sample manual) ═════
    const edContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await edContext.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const ed = await edContext.newPage();
    ed.on('pageerror', (error) => errors.push(error.message));
    ed.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await ed.goto(url);
    await ed.getByRole('link', { name: /3Dイラスト/ }).click();
    await ed.locator('.mc-canvas .pg-page--content').waitFor();
    const outlineRows = () =>
      ed
        .locator('.mc-outline [data-row]')
        .evaluateAll((nodes) => nodes.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    const pageRow = (title) => ed.locator('.mc-row--page', { hasText: title });
    const chapterRow = (title) => ed.locator('.mc-row--chapter', { hasText: title });
    const pageNo = async (title) =>
      (await pageRow(title).first().locator('.mc-row__page').innerText()).trim();
    const saved = () => ed.locator('.mc-savestatus.is-saved').waitFor();
    await ed.screenshot({ path: path.join(output, 'editor.png') });

    let oRows = await outlineRows();
    check(
      'outline lists Cover p.1, Contents p.2, chapters 01–05 and Support p.10',
      oRows[0] === 'Cover p.1' &&
        oRows[1].startsWith('Contents') &&
        oRows.some((r) => r === '05 画像の変更') &&
        oRows[oRows.length - 1] === 'Support & Legal p.10',
    );
    check(
      'the first content page is selected and rendered with its chapter number',
      (await ed.locator('.mc-row.is-selected').innerText()).includes('起動と配置') &&
        (await ed.locator('.mc-canvas .pg-heading').innerText()).replace(/\s+/g, ' ') ===
          '01 施工計画書での利用',
    );
    check(
      'the canvas shows a scaled A4 page (210×297mm) with three numbered markers',
      (await ed
        .locator('.mc-canvas .pg-page')
        .evaluate((el) => [el.offsetWidth, el.offsetHeight].join('x'))) === '794x1123' &&
        (await ed.locator('.mc-canvas .pg-shot .pg-marker').count()) === 3,
    );

    // Drag & drop: シーンの保存 (p.8) onto chapter 01's header → first page of 01.
    const dragTo = async (source, target, dy = 0) => {
      const from = await source.boundingBox();
      const to = await target.boundingBox();
      await ed.mouse.move(from.x + 40, from.y + from.height / 2);
      await ed.mouse.down();
      await ed.mouse.move(from.x + 40, from.y + from.height / 2 + 8, { steps: 3 });
      await ed.mouse.move(to.x + 40, to.y + to.height / 2 + dy, { steps: 8 });
      await ed.mouse.up();
    };
    await dragTo(pageRow('シーンの保存'), chapterRow('施工計画書での利用'));
    check(
      'dragging a page onto a chapter header moves it there and renumbers pages',
      (await pageNo('シーンの保存')) === 'p.3' && (await pageNo('角度・移動量の設定')) === 'p.8',
    );
    await ed.keyboard.press('Control+z');
    check('Ctrl+Z undoes the move', (await pageNo('シーンの保存')) === 'p.8');
    await ed.keyboard.press('Control+y');
    check('Ctrl+Y redoes it', (await pageNo('シーンの保存')) === 'p.3');
    await ed.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
    check('the Undo button undoes too', (await pageNo('シーンの保存')) === 'p.8');

    // Drag a page between pages of another chapter (lower half → after).
    await dragTo(pageRow('看板画像の差し替え'), pageRow('イラスト選択画面'), 6);
    oRows = await outlineRows();
    check(
      'dropping on the lower half of a row inserts after it',
      oRows.indexOf('看板画像の差し替え p.6') === oRows.indexOf('イラスト選択画面 p.5') + 1 &&
        oRows.includes('05 画像の変更'),
    );
    check('an emptied chapter says so', (await ed.locator('.mc-chapter__empty').count()) === 1);
    await ed.keyboard.press('Control+z');

    // Drag a chapter: 05 above 01.
    await dragTo(chapterRow('画像の変更'), chapterRow('施工計画書での利用'), -10);
    check(
      'dragging a chapter reorders and renumbers chapters',
      (await chapterRow('画像の変更').innerText()).startsWith('01') &&
        (await chapterRow('施工計画書での利用').innerText()).startsWith('02') &&
        (await pageNo('看板画像の差し替え')) === 'p.3',
    );
    await ed.keyboard.press('Control+z');

    // Keyboard: Alt+ArrowUp moves the focused chapter / page.
    await chapterRow('サイガードでの利用').focus();
    await ed.keyboard.press('Alt+ArrowUp');
    check(
      'Alt+ArrowUp moves a chapter and keeps focus on it',
      (await chapterRow('サイガードでの利用').innerText()).startsWith('01') &&
        (await chapterRow('サイガードでの利用').evaluate((el) => el === document.activeElement)),
    );
    await pageRow('プレビュー操作').focus();
    await ed.keyboard.press('Alt+ArrowDown');
    oRows = await outlineRows();
    check(
      'Alt+ArrowDown moves a page across into the next chapter',
      oRows.indexOf('プレビュー操作 p.6') === oRows.indexOf('04 可動部の編集') + 1,
    );
    await ed.keyboard.press('Control+z');
    await ed.keyboard.press('Control+z');

    // F2 rename
    await chapterRow('施工計画書での利用').focus();
    await ed.keyboard.press('F2');
    await ed
      .locator('.mc-outline')
      .getByRole('textbox', { name: 'Chapter title' })
      .fill('施工計画書で使う');
    await ed.keyboard.press('Enter');
    await pageRow('起動と配置').first().click();
    check(
      'F2 renames a chapter; the page heading follows',
      (await chapterRow('施工計画書で使う').count()) === 1 &&
        (await ed.locator('.mc-canvas .pg-heading').innerText()).includes('施工計画書で使う'),
    );

    // Add page after the selected one; it starts in rename mode.
    await ed.getByRole('button', { name: '+ Add page' }).click();
    await ed.locator('.mc-outline').getByRole('textbox', { name: 'Page title' }).fill('追加ページ');
    await ed.keyboard.press('Enter');
    check(
      'Add page inserts after the selected page and selects it',
      (await pageNo('追加ページ')) === 'p.4' &&
        (await ed.locator('.mc-row.is-selected').innerText()).includes('追加ページ') &&
        (await outlineRows()).at(-1) === 'Support & Legal p.11',
    );

    // Context menu → Delete page; selection moves to a neighbour.
    await pageRow('追加ページ').click({ button: 'right' });
    await ed.getByRole('menuitem', { name: 'Delete' }).click();
    check(
      'right-click → Delete removes the page and selects a neighbour',
      (await pageRow('追加ページ').count()) === 0 &&
        (await ed.locator('.mc-row.is-selected').count()) === 1,
    );

    // Delete a chapter with pages asks first.
    await ed.getByRole('button', { name: 'Chapter actions for 画像の変更' }).click();
    await ed.getByRole('menuitem', { name: 'Delete' }).click();
    check(
      'deleting a chapter with pages asks for confirmation',
      (await ed.getByRole('dialog').innerText()).includes('1 page'),
    );
    await ed.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    check('confirming deletes the chapter', (await chapterRow('画像の変更').count()) === 0);
    await ed.keyboard.press('Control+z');
    check('Ctrl+Z restores a deleted chapter', (await chapterRow('画像の変更').count()) === 1);

    // Add chapter: creates a chapter with one page and renames it.
    await ed.getByRole('button', { name: 'Add chapter' }).click();
    await ed.locator('.mc-outline').getByRole('textbox', { name: 'Chapter title' }).fill('新章');
    await ed.keyboard.press('Enter');
    check(
      'Add chapter appends 06 with a first page',
      (await chapterRow('新章').innerText()).startsWith('06') &&
        (await pageNo('New page')) === 'p.10',
    );

    // Page tab: layout and fields.
    await pageRow('イラスト選択画面').click();
    await ed.getByRole('radio', { name: 'Image left, text right' }).click();
    check(
      'the layout picker changes the page layout',
      (await ed.locator('.mc-canvas .pg-page.pg-layout--image_left').count()) === 1,
    );
    const titleField = ed.locator('.mc-props').getByLabel('Page title', { exact: true });
    await titleField.fill('イラスト選択画面（改）');
    check(
      'page title edits show on the canvas and in the outline',
      (await ed.locator('.mc-canvas .pg-pagetitle').innerText()) === 'イラスト選択画面（改）' &&
        (await pageRow('（改）').count()) === 1,
    );
    await titleField.press('Control+z');
    check(
      'Ctrl+Z in a field undoes the typing as one step',
      (await titleField.inputValue()) === 'イラスト選択画面',
    );
    await titleField.press('Control+y');

    // Autosave
    await ed.locator('.mc-savestatus', { hasText: 'Saving…' }).waitFor();
    await saved();
    check('changes autosave (Saving… → Saved)', true);

    // Cover settings with live preview
    await ed.locator('[data-row="cover"]').click();
    await ed.getByLabel('Manual title').fill('3Dイラスト PRO');
    check(
      'editing the cover title updates the A4 cover live',
      (await ed.locator('.mc-canvas .pg-cover__title').innerText()) === '3Dイラスト PRO',
    );
    await ed.getByRole('radio', { name: '#0F766E' }).click();
    check(
      'the accent color recolors the cover bar',
      (await ed
        .locator('.mc-canvas .pg-cover__bar')
        .evaluate((el) => getComputedStyle(el).backgroundColor)) === 'rgb(15, 118, 110)',
    );
    await ed.getByLabel('Release date').fill('2027-01-15');
    check(
      'the release date prints in the manual language',
      (await ed.locator('.mc-canvas .pg-cover__meta').innerText()).includes('2027.01.15'),
    );
    await ed.getByLabel('Manual language').selectOption('en');
    check(
      'switching the manual language switches printed labels',
      (await ed.locator('.mc-canvas .pg-cover__meta').innerText()).includes('Release date'),
    );
    await ed.getByLabel('Manual language').selectOption('ja');
    await ed.screenshot({ path: path.join(output, 'editor-cover.png') });
    await saved();

    // Reload: everything persisted.
    await ed.reload();
    await ed.locator('.mc-canvas .pg-page').waitFor();
    check(
      'after reload the edits are still there',
      (await chapterRow('施工計画書で使う').count()) === 1 &&
        (await chapterRow('新章').count()) === 1 &&
        (await ed.locator('.mc-crumbs__current').innerText()).includes('3Dイラスト PRO'),
    );
    await ed.getByRole('link', { name: 'Manuals', exact: true }).first().click();
    await ed.locator('.mc-table tbody tr').first().waitFor();
    check(
      'the list shows the new page count',
      (await ed.locator('.mc-table tbody tr').first().locator('td').nth(2).innerText()) === '11',
    );

    // Narrow window: panes stack without page-level horizontal overflow.
    await ed.goBack();
    await ed.locator('.mc-canvas .pg-page').waitFor();
    await ed.setViewportSize({ width: 1000, height: 800 });
    await ed.waitForTimeout(200);
    check(
      'the three panes stack on narrow windows',
      await ed.evaluate(() => {
        const o = document.querySelector('.mc-outline').getBoundingClientRect();
        const p = document.querySelector('.mc-props').getBoundingClientRect();
        const root = document.documentElement;
        return p.top > o.top + 50 && root.scrollWidth <= root.clientWidth;
      }),
    );
    await ed.screenshot({ path: path.join(output, 'editor-narrow.png'), fullPage: true });
    await edContext.close();

    // ═════ Page editor (fresh profile) ═════
    const peContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await peContext.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const pe = await peContext.newPage();
    pe.on('pageerror', (error) => errors.push(error.message));
    pe.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await pe.goto(url);
    await pe.getByRole('link', { name: /3Dイラスト/ }).click();
    await pe.locator('.mc-row--page', { hasText: 'イラスト選択画面' }).click();
    await pe.locator('.mc-canvas .pg-heading', { hasText: 'イラストの選択' }).waitFor();
    const stepTexts = () => pe.locator('.mc-step__text').allInnerTexts();
    const markerNumbers = () => pe.locator('.mc-canvas .pg-shot .pg-marker').allInnerTexts();
    const stepEditor = (n) => pe.getByRole('textbox', { name: `Step ${n}`, exact: true });
    const caretToEnd = async (locator) => {
      await locator.click();
      await pe.keyboard.press('Control+End');
    };

    // Steps: type, Enter creates the next step, typed [label] becomes a UI label.
    await caretToEnd(stepEditor(3));
    await pe.keyboard.press('Enter');
    check(
      'Enter in a step adds the next step and focuses it',
      (await stepTexts()).length === 4 &&
        (await stepEditor(4).evaluate((el) => el === document.activeElement)),
    );
    check(
      'a step without a marker is flagged in the editor',
      (await pe.locator('.mc-step').nth(3).locator('.pg-marker--step.is-unlinked').count()) === 1,
    );
    await pe.keyboard.type('最後に [保存] をクリックします。');
    await pe.locator('.mc-canvas .pg-pagetitle').click();
    const typed = {
      label: await stepEditor(4).locator('.pg-ui').allInnerTexts(),
      text: await stepEditor(4).evaluate((el) => el.textContent),
    };
    // The [ ] around a label are drawn by CSS, so textContent has the label only.
    check(
      `typed [保存] turns into a UI label when the step loses focus (${JSON.stringify(typed)})`,
      typed.label.join() === '保存' && typed.text === '最後に 保存 をクリックします。',
    );
    // Bold via the toolbar on a selection.
    await stepEditor(4).click();
    await pe.keyboard.press('Home');
    await pe.keyboard.down('Shift');
    for (let i = 0; i < 3; i++) await pe.keyboard.press('ArrowRight');
    await pe.keyboard.up('Shift');
    await pe.getByRole('button', { name: 'Bold (Ctrl+B)' }).click();
    check(
      'the Bold button bolds the selection',
      (await stepEditor(4).locator('b').innerText()) === '最後に',
    );
    // UI label button wraps a selection.
    await caretToEnd(stepEditor(1));
    await pe.keyboard.down('Shift');
    for (let i = 0; i < 2; i++) await pe.keyboard.press('ArrowLeft');
    await pe.keyboard.up('Shift');
    await pe.getByRole('button', { name: 'UI label' }).click();
    check(
      'the [ ] button makes the selection a UI label',
      (await stepEditor(1).locator('.pg-ui').last().innerText()) === 'す。',
    );
    await pe.keyboard.press('Control+z');
    check(
      'Ctrl+Z inside a step undoes the formatting',
      (await stepEditor(1).locator('.pg-ui').count()) === 0,
    );

    // Backspace on an empty step removes it.
    await pe.getByRole('button', { name: '+ Add step' }).click();
    check(
      '+ Add step appends an empty, focused step',
      (await stepTexts()).length === 5 &&
        (await stepEditor(5).evaluate((el) => el === document.activeElement)),
    );
    await pe.keyboard.press('Backspace');
    check('Backspace in an empty step removes it', (await stepTexts()).length === 4);

    // Reorder: Alt+ArrowDown on step 1 swaps the marker numbers.
    const markerBefore = await markerNumbers();
    await stepEditor(1).click();
    await pe.keyboard.press('Alt+ArrowDown');
    check(
      'moving a step renumbers the markers on the screenshot',
      markerBefore.join() === '1,2,3' &&
        (await markerNumbers()).join() === '2,1,3' &&
        (await stepTexts())[1].startsWith('検索ボックス'),
    );
    await pe.keyboard.press('Control+z');

    // Deleting a step that has a marker asks.
    await pe.locator('.mc-step').nth(1).hover();
    await pe.locator('.mc-step').nth(1).getByRole('button', { name: 'Delete' }).click();
    const stepDialog = pe.getByRole('dialog');
    check(
      'deleting a step with a marker asks what to do with the marker',
      (await stepDialog.getByRole('button').allInnerTexts()).join('|') ===
        'Cancel|Keep marker|Delete step and marker',
    );
    await stepDialog.getByRole('button', { name: 'Keep marker' }).click();
    check(
      'Keep marker leaves the marker with an empty step under the same number',
      (await markerNumbers()).join() === '1,2,3' &&
        (await stepTexts())[1] === '' &&
        (await stepTexts()).length === 4,
    );
    await pe.keyboard.press('Control+z');
    await pe.locator('.mc-step').nth(1).hover();
    await pe.locator('.mc-step').nth(1).getByRole('button', { name: 'Delete' }).click();
    await pe.getByRole('dialog').getByRole('button', { name: 'Delete step and marker' }).click();
    check(
      'deleting step and marker renumbers the rest',
      (await markerNumbers()).join() === '1,2' && (await stepTexts()).length === 3,
    );
    await pe.keyboard.press('Control+z');
    check('Ctrl+Z restores the step and its marker', (await markerNumbers()).join() === '1,2,3');

    // Page title in place.
    await pe.locator('.mc-canvas .pg-pagetitle').click();
    await pe.keyboard.press('Control+a');
    await pe.keyboard.type('イラストを選ぶ');
    check(
      'the page title is editable on the page and updates the outline',
      (await pe.locator('.mc-row--page', { hasText: 'イラストを選ぶ' }).count()) === 1,
    );
    await pe.keyboard.press('Enter');
    check(
      'Enter in the title does not add a line',
      (await pe.locator('.mc-canvas .pg-pagetitle').innerText()) === 'イラストを選ぶ',
    );

    // Notes
    await pe.getByRole('button', { name: '+ Note block' }).click();
    await pe.keyboard.type('ヒントの本文');
    const notes = pe.locator('.mc-note');
    check(
      '+ Note block adds a focused hint note',
      (await notes.count()) === 2 &&
        (await notes.nth(1).innerText()).includes('ヒント') &&
        (await notes.nth(1).innerText()).includes('ヒントの本文'),
    );
    await notes.nth(1).getByLabel('Note type').selectOption('note');
    check(
      'the note type can be changed',
      (await pe.locator('.mc-canvas .pg-note--note').count()) === 1,
    );
    await notes.nth(1).getByRole('button', { name: 'Move up (Alt+↑)' }).click();
    check('notes can be reordered', (await notes.nth(0).innerText()).includes('ヒントの本文'));
    await notes.nth(0).hover();
    await notes.nth(0).getByRole('button', { name: 'Delete' }).click();
    check('notes can be deleted', (await notes.count()) === 1);

    // Screenshots on a new page: pick, remove, paste, drop.
    await pe.getByRole('button', { name: '+ Add page' }).click();
    await pe.locator('.mc-outline').getByRole('textbox', { name: 'Page title' }).fill('画像テスト');
    await pe.keyboard.press('Enter');
    await pe.locator('.mc-dropzone').waitFor();
    const pngBase64 = await pe.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 200;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#2457D6';
      ctx.fillRect(0, 0, 320, 200);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await pe.locator('.mc-dropzone input[type=file]').setInputFiles({
      name: 'shot.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngBase64, 'base64'),
    });
    await pe.locator('.mc-canvas .pg-shot img').waitFor();
    check(
      'choosing a file fills the screenshot slot with the right proportions',
      (await pe.locator('.mc-canvas .pg-shot img').evaluate((img) => img.naturalWidth)) === 320 &&
        Math.abs(
          (await pe
            .locator('.mc-canvas .pg-shot')
            .evaluate((el) => el.offsetWidth / el.offsetHeight)) - 1.6,
        ) < 0.02,
    );
    await pe.locator('.mc-canvas .pg-shot').hover();
    await pe.getByRole('button', { name: 'Remove' }).click();
    check('Remove empties the slot again', (await pe.locator('.mc-dropzone').count()) === 1);
    await pe.evaluate((b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], 'clip.png', { type: 'image/png' }));
      document.body.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true }),
      );
    }, pngBase64);
    await pe.locator('.mc-canvas .pg-shot img').waitFor();
    check(
      'Ctrl+V pastes a screenshot into the empty slot',
      (await pe.locator('.mc-dropzone').count()) === 0,
    );
    await pe.locator('.mc-toolselect select').selectOption('two_images');
    await pe.locator('.mc-dropzone').waitFor();
    await pe.locator('.mc-dropzone').evaluate((zone, b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], 'drop.png', { type: 'image/png' }));
      for (const type of ['dragover', 'drop'])
        zone.dispatchEvent(
          new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }),
        );
    }, pngBase64);
    await pe.waitForFunction(
      () => document.querySelectorAll('.mc-canvas .pg-shot img').length === 2,
    );
    check(
      'the two-image layout has a second slot that accepts a dropped file',
      (await pe.locator('.mc-dropzone').count()) === 0,
    );
    await pe.screenshot({ path: path.join(output, 'page-editor.png') });

    // Everything persisted.
    await pe.locator('.mc-savestatus.is-saved').waitFor();
    await pe.reload();
    await pe.locator('.mc-row--page', { hasText: 'イラストを選ぶ' }).click();
    await pe.locator('.mc-step').first().waitFor();
    check(
      'after reload the steps keep their formatting',
      (await stepEditor(4).locator('.pg-ui').innerText()) === '保存' &&
        (await stepEditor(4).locator('b').innerText()) === '最後に',
    );
    await pe.locator('.mc-row--page', { hasText: '画像テスト' }).click();
    await pe.waitForFunction(
      () => document.querySelectorAll('.mc-canvas .pg-shot img').length === 2,
    );
    check('after reload both screenshots are there', true);
    await peContext.close();

    // ═════ Annotations (fresh profile) ═════
    const anContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await anContext.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const an = await anContext.newPage();
    an.on('pageerror', (error) => errors.push(error.message));
    an.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await an.goto(url);
    await an.getByRole('link', { name: /3Dイラスト/ }).click();
    await an.locator('.mc-row--page', { hasText: '角度・移動量の設定' }).click();
    await an.locator('.mc-canvas .pg-heading', { hasText: '可動部の編集' }).waitFor();
    const shot = an.locator('.mc-canvas .pg-shot').first();
    const at = async (rx, ry) => {
      const b = await shot.boundingBox();
      return { x: b.x + rx * b.width, y: b.y + ry * b.height };
    };
    const clickAt = async (rx, ry) => {
      const p = await at(rx, ry);
      await an.mouse.click(p.x, p.y);
    };
    const dragOn = async ([x0, y0], [x1, y1]) => {
      const a = await at(x0, y0),
        b = await at(x1, y1);
      await an.mouse.move(a.x, a.y);
      await an.mouse.down();
      await an.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
      await an.mouse.move(b.x, b.y, { steps: 4 });
      await an.mouse.up();
    };
    const markers = () => shot.locator('.pg-marker').allInnerTexts();
    const markerAt = (n) => shot.locator('.pg-marker', { hasText: new RegExp(`^${n}$`) });
    const steps = () => an.locator('.mc-step__text').allInnerTexts();
    const tool = (name) => an.getByRole('button', { name, exact: true });
    const body = () => an.locator('.mc-canvas .pg-header').click();

    // Marker tool: click places the next number and a linked step (focused).
    await body();
    await an.keyboard.press('n');
    check(
      'N selects the marker tool',
      (await tool('Numbered marker (N)').getAttribute('aria-pressed')) === 'true',
    );
    await clickAt(0.1, 0.85);
    check(
      'clicking the image places marker 4 and creates step 4 with the caret in it',
      (await markers()).join() === '1,2,3,4' &&
        (await steps()).length === 4 &&
        (await an
          .getByRole('textbox', { name: 'Step 4', exact: true })
          .evaluate((el) => el === document.activeElement)),
    );
    await an.keyboard.type('新しい手順');
    check(
      'the new marker is selected and its step highlighted',
      (await markerAt(4).getAttribute('class')).includes('is-selected') &&
        (await an.locator('.mc-step.is-active').innerText()).includes('新しい手順'),
    );

    // Select tool: drag moves a marker in one undo step.
    await tool('Select (V)').click();
    const before = await markerAt(4).evaluate((el) => el.style.left);
    {
      const m = await markerAt(4).boundingBox();
      const target = await at(0.3, 0.6);
      await an.mouse.move(m.x + m.width / 2, m.y + m.height / 2);
      await an.mouse.down();
      await an.mouse.move(target.x - 20, target.y, { steps: 5 });
      await an.mouse.move(target.x, target.y, { steps: 5 });
      await an.mouse.up();
    }
    const after = await markerAt(4).evaluate((el) => parseFloat(el.style.left));
    check(
      'dragging moves the marker to where it is dropped',
      Math.abs(after - 30) < 1.5 && before !== `${after}%`,
    );
    await an.keyboard.press('Control+z');
    check(
      'one Ctrl+Z puts the whole drag back',
      (await markerAt(4).evaluate((el) => el.style.left)) === before,
    );

    // Selecting a marker highlights its step and shows its properties.
    await markerAt(2).click();
    check(
      'clicking marker 2 highlights step 2 and opens the Selection tab',
      (await an.locator('.mc-step.is-active').innerText()).includes('スライダー') &&
        (await an.getByRole('tab', { name: 'Selection' }).getAttribute('aria-selected')) ===
          'true' &&
        (await an.locator('.mc-props').getByLabel('Number').inputValue()) === '2',
    );
    await an.locator('.mc-props').getByLabel('Number').fill('1');
    check(
      'changing the number in Properties reorders the step and renumbers both',
      (await steps())[0].includes('スライダー') &&
        (await markerAt(1).getAttribute('class')).includes('is-selected'),
    );
    await an.keyboard.press('Control+z');
    await an.getByRole('textbox', { name: 'Step 3', exact: true }).click();
    check(
      'focusing step 3 selects marker 3 (blue ring)',
      (await markerAt(3).getAttribute('class')).includes('is-selected'),
    );

    // Delete a marker from the keyboard: it asks about the step.
    await markerAt(4).click();
    await an.keyboard.press('Delete');
    check(
      'Delete on a marker asks about its step',
      (await an.getByRole('dialog').innerText()).includes('Delete marker 4?'),
    );
    await an.getByRole('dialog').getByRole('button', { name: 'Keep step text' }).click();
    check(
      'keeping the step leaves it without a marker',
      (await markers()).join() === '1,2,3' &&
        (await steps()).length === 4 &&
        (await an.locator('.mc-step').nth(3).locator('.is-unlinked').count()) === 1,
    );
    // With that step selected, the marker tool links it instead of adding a step.
    await an.getByRole('textbox', { name: 'Step 4', exact: true }).click();
    await tool('Numbered marker (N)').click();
    await clickAt(0.15, 0.85);
    check(
      'placing a marker while an unlinked step is selected links that step',
      (await markers()).join() === '1,2,3,4' &&
        (await steps()).length === 4 &&
        (await an.locator('.is-unlinked').count()) === 0,
    );

    // Box: drag draws, handles resize, toolbar color recolors.
    await body();
    await an.keyboard.press('r');
    await clickAt(0.05, 0.05);
    check(
      'a click without dragging does not create a box',
      (await shot.locator('rect[data-annotation]').count()) === 0,
    );
    await dragOn([0.05, 0.3], [0.35, 0.5]);
    const rect = shot.locator('rect[data-annotation]');
    check(
      'dragging with the box tool draws a selected box with four handles',
      (await rect.count()) === 1 &&
        (await shot.locator('.mc-handle').count()) === 4 &&
        (await an.locator('.mc-props').getByLabel('Width', { exact: true }).inputValue()) === '30',
    );
    {
      const h = await shot.locator('.mc-handle--se').boundingBox();
      const target = await at(0.45, 0.55);
      await an.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
      await an.mouse.down();
      await an.mouse.move(target.x, target.y, { steps: 6 });
      await an.mouse.up();
    }
    check(
      'dragging the corner handle resizes the box',
      Math.abs(
        Number(await an.locator('.mc-props').getByLabel('Width', { exact: true }).inputValue()) -
          40,
      ) < 1,
    );
    await an.getByRole('button', { name: 'Orange', exact: true }).click();
    check(
      'a toolbar color recolors the selected box',
      (await rect.getAttribute('stroke')) === '#E8720C',
    );

    // Arrow
    await an.keyboard.press('a');
    await dragOn([0.6, 0.9], [0.8, 0.7]);
    const arrowLine = shot.locator('line[marker-end]');
    check(
      'the arrow tool draws an arrow with an arrowhead and two end handles',
      (await arrowLine.count()) === 1 &&
        (await shot.locator('.mc-handle--point').count()) === 2 &&
        (await shot.locator('marker path').count()) >= 1,
    );

    // Text label: placed, edited in Properties, nudged with the arrow keys.
    await an.keyboard.press('t');
    await clickAt(0.5, 0.1);
    const label = shot.locator('.pg-textlabel');
    check(
      'the text tool places a label and returns to Select',
      (await label.innerText()) === 'Text' &&
        (await tool('Select (V)').getAttribute('aria-pressed')) === 'true',
    );
    await an.locator('.mc-props').getByLabel('Text', { exact: true }).fill('保存ボタン');
    check('the label text is edited in Properties', (await label.innerText()) === '保存ボタン');
    await label.click();
    const left = await label.evaluate((el) => parseFloat(el.style.left));
    await an.keyboard.press('Shift+ArrowRight');
    check(
      'Shift+→ nudges the selected label',
      Math.abs((await label.evaluate((el) => parseFloat(el.style.left))) - left - 2) < 0.01,
    );

    // Delete a box: no question.
    await rect.click({ position: { x: 4, y: 4 } });
    await an.keyboard.press('Delete');
    check(
      'Delete removes a selected box directly',
      (await shot.locator('rect[data-annotation]').count()) === 0,
    );
    await an.keyboard.press('Control+z');
    check('Ctrl+Z brings it back', (await shot.locator('rect[data-annotation]').count()) === 1);
    await an.screenshot({ path: path.join(output, 'annotations.png') });

    // Markers stay on the same spot of the screenshot when the page size changes.
    const relativeCenter = () =>
      markerAt(2).evaluate((el) => {
        const s = el.closest('.pg-shot').getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return [
          (r.left + r.width / 2 - s.left) / s.width,
          (r.top + r.height / 2 - s.top) / s.height,
        ];
      });
    const wide = await relativeCenter();
    await an.setViewportSize({ width: 1000, height: 900 });
    await an.waitForTimeout(200);
    const narrow = await relativeCenter();
    check(
      'markers keep their position relative to the screenshot at another page width',
      Math.abs(wide[0] - narrow[0]) < 0.005 && Math.abs(wide[1] - narrow[1]) < 0.005,
    );
    await an.setViewportSize({ width: 1440, height: 900 });

    await an.locator('.mc-savestatus.is-saved').waitFor();
    await an.reload();
    await an.locator('.mc-row--page', { hasText: '角度・移動量の設定' }).click();
    await shot.locator('.pg-textlabel').waitFor();
    check(
      'after reload every annotation is still there',
      (await markers()).join() === '1,2,3,4' &&
        (await shot.locator('rect[data-annotation]').count()) === 1 &&
        (await shot.locator('line[marker-end]').count()) === 1 &&
        (await shot.locator('.pg-textlabel').innerText()) === '保存ボタン',
    );
    await anContext.close();

    // ═════ Preview and pagination (fresh profile) ═════
    const pvContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await pvContext.addInitScript(() => localStorage.setItem('inkdesk.language', 'en'));
    const pv = await pvContext.newPage();
    pv.on('pageerror', (error) => errors.push(error.message));
    pv.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await pv.goto(url);
    await pv.getByRole('link', { name: /3Dイラスト/ }).click();
    await pv.locator('.mc-canvas .pg-page').waitFor();
    const pageLabel = () => pv.locator('.mc-previewbar__page').innerText();
    const previewPages = pv.locator('.mc-preview__pages .pg-page');

    await pv.getByRole('button', { name: 'Preview' }).click();
    await pv.locator('.mc-preview').waitFor();
    await pv.waitForFunction(
      () => document.querySelector('.mc-previewbar__page')?.textContent === 'Page 3 of 10',
    );
    check(
      'Preview opens on the selected page and shows all 10 pages with thumbnails',
      /#\/manuals\/[^/]+\/preview$/.test(pv.url()) &&
        (await previewPages.count()) === 10 &&
        (await pv.locator('.mc-thumb').count()) === 10 &&
        (await pv.locator('.mc-thumb[aria-current="page"] .mc-thumb__no').innerText()) === '3',
    );
    check(
      'Preview pages are the print templates (no editing chrome)',
      (await pv.locator('.mc-preview__pages [contenteditable]').count()) === 0 &&
        (await pv.locator('.mc-preview__pages .mc-edit-only').count()) === 0 &&
        (await pv.locator('.mc-preview__pages [data-annotation]').count()) === 0,
    );
    check(
      'markers and arrowheads render in Preview',
      (await pv.locator('.mc-preview__pages .pg-shot .pg-marker').count()) >= 21,
    );
    await pv.keyboard.press('PageDown');
    await pv.waitForFunction(
      () => document.querySelector('.mc-previewbar__page')?.textContent === 'Page 4 of 10',
    );
    await pv.keyboard.press('End');
    await pv.waitForFunction(
      () => document.querySelector('.mc-previewbar__page')?.textContent === 'Page 10 of 10',
    );
    check('PgDn and End move through the pages', (await pageLabel()) === 'Page 10 of 10');
    await pv.locator('.mc-thumb[data-thumb="2"]').click();
    await pv.waitForFunction(
      () => document.querySelector('.mc-previewbar__page')?.textContent === 'Page 2 of 10',
    );
    await pv.locator('.mc-preview__pages .pg-toc__row', { hasText: '可動部の編集' }).click();
    await pv.waitForFunction(
      () => document.querySelector('.mc-previewbar__page')?.textContent === 'Page 7 of 10',
    );
    check(
      'a TOC row jumps to its page inside Preview',
      /#\/manuals\/[^/]+\/preview$/.test(pv.url()),
    );
    await pv.getByLabel('Zoom level', { exact: true }).selectOption('0.5');
    const width50 = await previewPages.first().evaluate((el) => el.getBoundingClientRect().width);
    await pv.getByRole('button', { name: 'Zoom in (Ctrl++)' }).click();
    const width75 = await previewPages.first().evaluate((el) => el.getBoundingClientRect().width);
    check(
      'zoom sets the page size (50 % → 75 %)',
      Math.abs(width50 - 396.7) < 2 && Math.abs(width75 - 595) < 2,
    );
    await pv.screenshot({ path: path.join(output, 'preview.png') });
    await pv.keyboard.press('Escape');
    await pv.locator('.mc-editor').waitFor();
    check('Esc returns to the editor', !/preview$/.test(pv.url()));

    // Overflow: make シーンの保存 too long for one sheet.
    await pv.locator('.mc-row--page', { hasText: 'シーンの保存' }).click();
    await pv.getByRole('textbox', { name: 'Step 3', exact: true }).click();
    await pv.keyboard.press('Control+End');
    for (let i = 4; i <= 16; i++) {
      await pv.keyboard.press('Enter');
      await pv.keyboard.type(
        `手順 ${i}：設定内容を確認し、必要に応じて値を変更してから [OK] をクリックして画面を閉じます。`,
      );
    }
    await pv.locator('.mc-overflow').waitFor();
    check(
      'the editor warns that the page continues on the next sheet',
      (await pv.locator('.mc-overflow').innerText()).includes('p.8–9'),
    );
    check(
      'outline page numbers follow the real layout',
      (await pv
        .locator('.mc-row--page', { hasText: '看板画像の差し替え' })
        .locator('.mc-row__page')
        .innerText()) === 'p.10' &&
        (await pv.locator('[data-row="support"] .mc-row__page').innerText()) === 'p.11',
    );
    await pv.getByRole('button', { name: 'Preview' }).click();
    await pv.waitForFunction(
      () => document.querySelector('.mc-previewbar__page')?.textContent === 'Page 8 of 11',
    );
    const sheets = pv
      .locator('.mc-preview__pages .pg-page--content')
      .filter({ hasText: 'シーンの保存' });
    const continued = pv
      .locator('.mc-preview__pages .pg-page--content')
      .filter({ hasText: '可動部の編集（続き）' });
    const stepsOnSheets = await pv
      .locator('.mc-preview__pages .pg-page')
      .evaluateAll((pages) =>
        pages
          .filter((pg) => pg.dataset.page === '8' || pg.dataset.page === '9')
          .map((pg) =>
            [...pg.querySelectorAll('.pg-steps li .pg-marker--step')].map((m) => m.textContent),
          ),
      );
    check(
      'the long page prints on two sheets: header, “（続き）” heading and footer repeat',
      (await sheets.count()) === 1 &&
        (await continued.count()) === 1 &&
        (await continued.locator('.pg-header').count()) === 1 &&
        (await continued.locator('.pg-footer').innerText()).includes('— 9 —'),
    );
    check(
      'all 16 steps are printed once, in order, across the two sheets',
      stepsOnSheets.flat().join() === Array.from({ length: 16 }, (_, i) => i + 1).join() &&
        stepsOnSheets[1].length > 0,
    );
    check(
      'no sheet content runs past the bottom of the page',
      await pv.locator('.mc-preview__pages .pg-page').evaluateAll((pages) =>
        pages.every((pg) => {
          const footer = pg.querySelector('.pg-footer, .pg-cover__copyright');
          const limit = pg.getBoundingClientRect().bottom + 0.5;
          return (
            [...pg.children].every((child) => child.getBoundingClientRect().bottom <= limit) &&
            (!footer || footer.getBoundingClientRect().bottom <= limit)
          );
        }),
      ),
    );
    await pv.locator('.mc-thumb[data-thumb="2"]').click();
    check(
      'the TOC uses the real page numbers (05 → p.10, Support → p.11)',
      (await pv
        .locator('.mc-preview__pages .pg-toc__row', { hasText: '画像の変更' })
        .locator('.pg-toc__page')
        .innerText()) === '10' &&
        (await pv
          .locator('.mc-preview__pages .pg-toc__row', { hasText: 'サポート' })
          .locator('.pg-toc__page')
          .innerText()) === '11',
    );
    await pv.locator('.mc-thumb[data-thumb="9"]').click();
    await pv.waitForTimeout(400);
    await pv.screenshot({ path: path.join(output, 'preview-continued.png') });
    await pvContext.close();

    // Vietnamese UI
    await page.evaluate(() => localStorage.setItem('inkdesk.language', 'vi'));
    await context.clearCookies();
    const vi = await context.newPage();
    await vi.addInitScript(() => localStorage.setItem('inkdesk.language', 'vi'));
    await vi.goto(url);
    await vi.getByRole('heading', { name: 'Tài liệu hướng dẫn' }).waitFor();
    check('the CMS follows the app UI language', true);

    check('no page errors', errors.length === 0);
  } finally {
    if (errors.length) console.error(errors);
    await browser.close();
    server.kill();
  }
  console.log(`\nmanuals-ui: ${checks.length} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
