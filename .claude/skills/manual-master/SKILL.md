---
name: manual-master
description: Turns source material (specs, release notes, existing docs, a feature description, screenshots) into an InkDesk operation manual — chapters, pages, numbered steps with markers on screenshots, hint/warning/note blocks, drawn in one of 76 page styles (from the ppt-master example decks) with cover, front and back matter templates — written to a .toon file that InkDesk's Manual CMS imports (Manual list → Import). Use when the user asks to write, draft, generate or restructure a manual, user guide, 取扱説明書 / 操作マニュアル, or hướng dẫn sử dụng for InkDesk's Manual app, or says "manual-master".
---

# manual-master

Source material → reviewed outline → manual spec → checked `.toon` file →
the user imports it in InkDesk (Manual CMS → list → **Import**) and finishes
it in the document editor (layout, PDF / HTML export).

The workflow follows the strategist → executor → quality-gate pattern of
ppt-master (github.com/hugohe3/ppt-master, MIT), and the page styles are
taken from its example decks (github.com/hugohe3/ppt-master-examples, MIT),
rewritten for InkDesk
manuals: the output is not a slide deck but InkDesk's own manual data, so
everything stays editable in the app.

## References

- [references/spec-format.md](references/spec-format.md): every spec field.
- [references/templates.md](references/templates.md): the 16 page templates,
  what each shows, which spec fields fill it, variables, page plans.
- [references/styles.md](references/styles.md): the 76 styles (id, layout,
  light/dark, colours, source deck) and how to choose.
- [references/writing-rules.md](references/writing-rules.md): 取扱説明書
  writing rules.
- Live lists: `node scripts/manual-spec.mjs styles [filter]` and
  `node scripts/manual-spec.mjs templates`.

## Rules for the whole run

- Steps run in order. A **⛔ STOP** gate needs the user's explicit answer in
  chat; never answer it yourself and never merge two gates into one message.
- Reply in the user's language. The manual's language is a separate choice
  (`ja`, `en` or `vi`) made at Gate 1.
- Never invent product facts (menu names, button labels, limits, versions).
  Every UI label comes from the sources or a screenshot; if it is missing,
  list it as an open question at the gate instead of guessing.
- Work in a project folder the user agrees to (default
  `work/manuals/<slug>/` inside the InkDesk repo). Keep `sources.md`,
  `outline.md`, `manual.spec.json`, `screenshots/` and the built `.toon` there.
- Announce role changes with one line: `[Strategist]`, `[Writer]`, `[Checker]`.

## 1. Sources [Strategist]

Collect what the user gives: files, pasted text, URLs, screenshots (PNG/JPG).
Read them fully. Write `sources.md`: the product, audience, the tasks a user
must be able to do, the UI labels seen, and gaps. Look at every screenshot
and note what screen it shows. If there are no sources beyond a topic, say
what is missing and ask for it; do not write a manual from imagination.

## 2. ⛔ STOP — Gate 1: contract

Propose, in one message, and wait for the answer:

- title, subtitle, product, version, release date, publisher;
- manual language (`ja` / `en` / `vi`) and audience;
- scope: which tasks are in and out;
- size: Compact (≈5 pages), Standard (≈10–20) or Full (20+);
- **style**: 3–4 style ids from [references/styles.md](references/styles.md)
  that fit the product and audience, one recommended, with one line each on
  why; say which are dark (screen) and which print well (light);
- open questions (labels or facts the sources do not settle).

## 3. ⛔ STOP — Gate 2: outline

Write `outline.md` and show it: chapters (with an optional section group,
e.g. 基本操作), and per page: title, its **page job** (one task the reader
finishes on that page), layout, which screenshot(s), the step list in one
line each, and planned notes. Rules in
[references/writing-rules.md](references/writing-rules.md) (one task per
page, ≤ 8 steps, safety notes before the step they guard). Wait for approval
or changes; the outline is fixed after this gate.

The outline also fixes the **page plan** (see
[references/templates.md](references/templates.md)): the cover design,
front matter pages, chapter openers on/off, back matter pages, the
troubleshooting rows and the 動作環境 rows (only facts from the sources), and
variables such as `document.code` and the support contacts. Mark the
template pages that will keep sample text the user must edit.

## 4. Write the spec [Writer]

Write `manual.spec.json` in the format of
[references/spec-format.md](references/spec-format.md), page by page in
outline order. Re-read the outline and the writing rules every five pages so
the style does not drift. For each step that acts on something visible in a
screenshot, open the image and place a marker `[x, y]` (0–1, relative to the
image) on that control; steps with no visible target get no marker.

## 5. Check [Checker]

Run from the InkDesk repo root:

```
node scripts/manual-spec.mjs check work/manuals/<slug>/manual.spec.json
```

Fix every `ERROR`. Fix `WARNING`s that are style problems (long steps,
several actions in one step, too many steps). Warnings about missing
screenshots or cover fields may stay if the user accepted them at Gate 1;
list them in the final message. Re-run until there are no errors.

## 6. Build and hand over

```
node scripts/manual-spec.mjs build work/manuals/<slug>/manual.spec.json
```

This writes `<slug>/manual.toon` (screenshots embedded). Tell the user:

1. InkDesk → Manuals → list → **Import** → pick the `.toon` file
   (it is added as a new manual; nothing is replaced);
2. open it: the document editor builds the pages in the chosen style
   (cover, front matter, contents, chapter openers, content pages, back
   matter); the style can be changed for pages added later in the
   Templates panel;
3. what is still open (missing screenshots, unverified labels, template
   pages with sample text), and that markers may need a nudge on the canvas.

## Revisions

For changes after import, edit the spec and build again; importing gives a
new copy, so tell the user to delete the old one in the list. Small text
fixes are faster in the app itself.

## Not covered

No PPTX/PDF output from the skill (InkDesk exports PDF/HTML), no web image
search, no image generation. Screenshots come from the user (or are captured
later in InkDesk with **Capture again**).
