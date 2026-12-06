# Writing rules for InkDesk manuals

InkDesk prints manuals in the Japanese operation-manual style (取扱説明書):
cover, contents, one task per content page, numbered markers on the
screenshot that match numbered steps, notes in boxes. Write for that.

## Structure

- **One page, one task.** The page title names the task the reader finishes
  ("イラストを配置する", "Export a PDF", "Xuất file PDF"), not a screen name.
- **Chapters** group tasks in the order a new user meets them: start /
  set up → everyday tasks → settings → troubleshooting. A `sectionGroup`
  (e.g. 基本操作 / 応用操作) groups chapters on the contents page.
- **≤ 8 steps per page.** Split longer tasks into two pages ("… (1/2)" is
  not needed: give each page its own sub-task title).
- **Intro**: one sentence of purpose or result, no steps in it.

## Steps

- One action per step, imperative or polite form, present tense:
  - ja: 「[保存] をクリックします。」 — です・ます調, end with 。
  - en: "Click [Save]." — imperative, end with a period.
  - vi: "Bấm [Lưu]." — câu mệnh lệnh ngắn.
- Put the target first when it helps scanning: 「ツールバーの [3Dイラスト] をクリックします。」
- UI labels exactly as on screen, in `[ ]`. Keys too: `[Ctrl]`, `[Enter]`.
  Use `**bold**` only for a value the reader types or a term defined here.
- A result the reader just observes can be its own unmarked step at the end
  ("…が表示されます。" / "The file opens.").
- Steps ≤ 80 characters in Japanese, ≤ 160 in English/Vietnamese.

## Markers

- Marker n sits on the control of step n, on the visible centre of the
  button / field / menu item, not on its label text far away.
- Only steps that act on something in the screenshot get a marker. Markers
  must not cover the label they point at more than needed; if two controls
  are very close, place markers on their edges and keep the order readable.

## Notes

- `warning` (注意 / Caution / Cảnh báo): data loss, irreversible actions,
  safety. Place it on the page of the step it guards.
- `hint` (ヒント / Hint / Gợi ý): shortcuts and faster ways.
- `note` (メモ / Note / Lưu ý): conditions, limits, version differences.
- One message per note, ≤ 2 sentences. No notes that repeat a step.

## Screenshots

- Crop to the part of the window the steps use; full-screen captures make
  markers tiny. Prefer PNG.
- `image_left` for tall, narrow screens (dialogs, phones); `two_images` for
  before/after or two dialogs in sequence.
- Missing screenshots are allowed: the page shows an empty frame and the
  user captures it later in InkDesk (select the image → **Capture again**).

## Consistency

Keep one term per concept for the whole manual (write a short glossary in
`outline.md` at Gate 2), the same verb for the same action (クリック /
選択 / 入力), and the same label spelling as the UI.
