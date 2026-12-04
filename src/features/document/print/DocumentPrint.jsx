// Printable pages of a builder document. Each page is one box of its exact
// physical size (CSS @page with that size, so one PDF may mix A4 portrait,
// A3 landscape, Letter…) holding the page as vector SVG from the drawing
// SDK's exporter — text stays text (selectable, searchable) with the fonts
// embedded, shapes stay vectors. On top, invisible HTML adds what PDF viewers
// use: headings for the bookmarks outline, links (element links, TOC entries
// jump to their page). Grid, guides, margins, rulers, selection and page
// shadows are editor layers and never part of the scene.
//
// Used by the hidden Electron print window (printToPDF) and by the browser
// print view (#/docprint/:id), which share this exact rendering.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PX_PER_MM } from '../model/units.js';
import { normalizeDocumentRecord, pagesOf } from '../model/schema.js';
import { documentData, numberNodes, tocEntries } from '../model/structure.js';
import {
  bookmarks,
  exportPageIds,
  normalizeExportOptions,
  targetPixels,
} from '../model/exportPlan.js';
import { pageSvg } from '../canvas/render.js';

const sizeName = (p) => `dp${Math.round(p.widthMm * 100)}x${Math.round(p.heightMm * 100)}`;

/** Images downsampled to the chosen DPI for their placed size (never upsampled). */
async function resampleFiles(elements, files, dpi) {
  const need = new Map();
  for (const e of elements)
    if (e.type === 'image' && e.fileId && files[e.fileId])
      need.set(
        e.fileId,
        Math.max(need.get(e.fileId) || 0, targetPixels(Math.max(e.width, e.height), dpi)),
      );
  const out = { ...files };
  await Promise.all(
    [...need].map(async ([id, target]) => {
      const file = files[id];
      try {
        const img = new Image();
        img.src = file.dataURL;
        await img.decode();
        const longest = Math.max(img.naturalWidth, img.naturalHeight);
        if (longest <= target * 1.05) return;
        const k = target / longest;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const jpeg = file.mimeType === 'image/jpeg';
        out[id] = { ...file, dataURL: canvas.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.92) };
      } catch {
        // Keep the original image.
      }
    }),
  );
  return out;
}

export default function DocumentPrint({
  record: raw,
  options: rawOptions,
  activeId,
  onReady,
  onFailed,
}) {
  const record = useMemo(() => normalizeDocumentRecord(raw), [raw]);
  const options = normalizeExportOptions(rawOptions);
  const elements = record.scene.elements;
  const pages = useMemo(() => pagesOf(elements), [elements]);
  const data = useMemo(() => documentData(elements), [elements]);
  const ids = exportPageIds(pages, data.structure, options, { activeId });
  const printed = pages.filter((p) => ids.includes(p.id));
  const [svgs, setSvgs] = useState(null);
  const host = useRef(null);
  const sent = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const files = await resampleFiles(
        elements.filter((e) => ids.includes(e.frameId)),
        record.scene.files,
        options.dpi,
      );
      const out = [];
      for (const page of printed) {
        const frame = elements.find((e) => e.id === page.id);
        out.push(
          await pageSvg(elements, files, frame, { mode: 'print', background: page.background }),
        );
      }
      if (!cancelled) setSvgs(out);
    })().catch((error) => onFailed?.(error.message));
    return () => {
      cancelled = true;
    };
  }, [record]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!svgs || sent.current) return;
    sent.current = true;
    (async () => {
      await document.fonts?.ready;
      await Promise.all(
        [...host.current.querySelectorAll('img')].map((i) => i.decode().catch(() => {})),
      );
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      onReady?.({ pages: printed.length, sizes: printed.map((p) => [p.widthMm, p.heightMm]) });
    })().catch((error) => onFailed?.(error.message));
  }, [svgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const numbers = numberNodes(data.structure);
  const marks = options.bookmarks ? bookmarks(data.structure, numbers, ids) : [];
  const toc = tocEntries(
    data.structure,
    pages.map((p) => p.id),
  );
  const sizes = [...new Map(printed.map((p) => [sizeName(p), p])).values()];
  const mm = (px) => `${px / PX_PER_MM}mm`;
  return (
    <div className="dp-root" ref={host}>
      <style>{`
        @page { margin: 0; }
        ${sizes.map((p) => `@page ${sizeName(p)} { size: ${p.widthMm}mm ${p.heightMm}mm; margin: 0; }`).join('\n')}
        html, body { margin: 0; padding: 0; background: #fff; }
        .dp-page { position: relative; overflow: hidden; break-after: page; page-break-after: always; }
        .dp-page:last-child { break-after: auto; page-break-after: auto; }
        .dp-page > .dp-svg, .dp-page > .dp-svg > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
        .dp-link { position: absolute; display: block; }
        .dp-bm { position: absolute; left: 0; top: 0; margin: 0; font-size: 1px; line-height: 1px; color: transparent; overflow: hidden; width: 1px; height: 1px; }
        .dp-watermark { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-30deg); font: 700 96pt Inter, 'Noto Sans JP', sans-serif; color: rgba(100, 116, 139, 0.16); white-space: nowrap; pointer-events: none; }
        @media screen { .dp-root { background: #e6e9ee; padding: 16px 0; } .dp-page { margin: 0 auto 16px; box-shadow: 0 2px 10px rgba(0,0,0,.15); } }
      `}</style>
      {printed.map((page, i) => {
        const pageElements = elements.filter((e) => !e.isDeleted && e.frameId === page.id);
        const links = pageElements.filter(
          (e) => typeof e.link === 'string' && /^(https?:|mailto:)/i.test(e.link),
        );
        const tocTexts = pageElements.filter(
          (e) => e.type === 'text' && e.customData?.inkdesk?.template?.trim() === '{{toc}}',
        );
        return (
          <section
            key={page.id}
            id={`dp-${page.id}`}
            className="dp-page"
            style={{
              width: `${page.widthMm}mm`,
              height: `${page.heightMm}mm`,
              page: sizeName(page),
              // Used by the HTML export to scale pages down on narrow screens.
              '--dp-ar': `${page.widthMm} / ${page.heightMm}`,
            }}
            data-page-size={`${page.widthMm}x${page.heightMm}`}
          >
            <div className="dp-svg" dangerouslySetInnerHTML={{ __html: svgs?.[i] || '' }} />
            {marks
              .filter((m) => m.pageId === page.id)
              .map((m, j) => {
                const H = `h${m.depth + 1}`;
                return (
                  <H key={j} className="dp-bm">
                    {m.label}
                  </H>
                );
              })}
            {links.map((e) => (
              <a
                key={e.id}
                className="dp-link"
                href={e.link}
                style={{
                  left: mm(e.x - page.x),
                  top: mm(e.y - page.y),
                  width: mm(e.width),
                  height: mm(e.height),
                }}
                aria-label={e.link}
              />
            ))}
            {tocTexts.flatMap((e) => {
              const line = (e.fontSize || 16) * (e.lineHeight || 1.25);
              return toc
                .map((entry, j) => ({ entry, j }))
                .filter(({ entry }) => entry.page && ids.includes(pages[entry.page - 1]?.id))
                .map(({ entry, j }) => (
                  <a
                    key={`${e.id}-${j}`}
                    className="dp-link"
                    href={`#dp-${pages[entry.page - 1].id}`}
                    aria-label={entry.title}
                    style={{
                      left: mm(e.x - page.x),
                      top: mm(e.y - page.y + j * line),
                      width: mm(e.width),
                      height: mm(line),
                    }}
                  />
                ));
            })}
            {options.watermark && <div className="dp-watermark">{options.watermark}</div>}
          </section>
        );
      })}
    </div>
  );
}
