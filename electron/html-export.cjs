// Document Builder → one self-contained HTML file (web manual). The hidden
// print window lays the pages out exactly as for PDF (DocumentPrint: each page
// an SVG with embedded fonts and images, TOC / element links, bookmark
// headings); this module wraps that markup in a standalone page with a
// contents sidebar built from the bookmarks. No scripts, no external files:
// the file opens offline in any browser. Pure, so tests can drive it.

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Script the print window runs to hand over its pages and outline. */
const COLLECT_SCRIPT = `(() => {
  const root = document.querySelector('.dp-root');
  if (!root) return null;
  const outline = [...root.querySelectorAll('.dp-bm')].map((h) => ({
    pageId: h.closest('.dp-page')?.id || '',
    depth: Number(h.tagName.slice(1)) - 1,
    label: h.textContent || '',
  }));
  return { root: root.outerHTML, outline };
})()`;

const CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { font-family: 'Noto Sans JP', 'Yu Gothic UI', 'Segoe UI', sans-serif; color: #1b1f24; background: #e6e9ee; }
.hx-layout { display: grid; grid-template-columns: 280px minmax(0, 1fr); min-height: 100vh; }
.hx-nav { position: sticky; top: 0; height: 100vh; overflow: auto; background: #fff; border-right: 1px solid #d5dae1; padding: 20px 16px 32px; }
.hx-nav h1 { font-size: 15px; line-height: 1.4; margin: 0 0 14px; }
.hx-nav ol { list-style: none; margin: 0; padding: 0; }
.hx-nav a { display: block; padding: 5px 8px; border-radius: 6px; color: #1b1f24; text-decoration: none; font-size: 13px; line-height: 1.4; }
.hx-nav a:hover, .hx-nav a:focus-visible { background: #eaf0fd; color: #1a43a8; }
.hx-nav .hx-d1 a { padding-left: 20px; color: #3a414a; }
.hx-nav .hx-d2 a, .hx-nav .hx-d3 a, .hx-nav .hx-d4 a, .hx-nav .hx-d5 a { padding-left: 32px; color: #5b6470; font-size: 12px; }
.hx-main .dp-root { padding: 24px 16px 48px; }
.hx-main .dp-page { max-width: 100%; height: auto !important; aspect-ratio: var(--dp-ar); scroll-margin-top: 16px; }
@media (max-width: 860px) {
  .hx-layout { grid-template-columns: 1fr; }
  .hx-nav { position: static; height: auto; border-right: 0; border-bottom: 1px solid #d5dae1; }
}
@media print {
  .hx-nav { display: none; }
  .hx-layout { display: block; }
  .hx-main .dp-root { padding: 0; background: none; }
  .hx-main .dp-page { max-width: none; height: revert !important; margin: 0; box-shadow: none; }
}
`;

/**
 * The standalone HTML page.
 * @param {{ title: string, lang?: string, root: string, outline?: {pageId, depth, label}[] }} input
 */
function buildHtml({ title, lang = 'ja', root, outline = [] }) {
  if (typeof root !== 'string' || !root.includes('dp-root'))
    throw new Error('The pages could not be read');
  const items = outline
    .filter((o) => o && o.pageId && o.label)
    .map(
      (o) =>
        `<li class="hx-d${Math.max(0, Math.min(5, Number(o.depth) || 0))}"><a href="#${escapeHtml(o.pageId)}">${escapeHtml(o.label)}</a></li>`,
    )
    .join('\n');
  const name = escapeHtml(title || 'Manual');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(['ja', 'en', 'vi'].includes(lang) ? lang : 'ja')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="InkDesk">
<title>${name}</title>
<style>${CSS}</style>
</head>
<body>
<div class="hx-layout">
<nav class="hx-nav" aria-label="Contents">
<h1>${name}</h1>
${items ? `<ol>\n${items}\n</ol>` : ''}
</nav>
<main class="hx-main">
${root}
</main>
</div>
</body>
</html>
`;
}

module.exports = { buildHtml, escapeHtml, COLLECT_SCRIPT };
