// Old manuals (chapters → pages with screenshots, steps and notes) become
// documents when opened: one kind of document, one editor. The result uses
// the Japanese manual page set (cover, 目次, content pages, support):
//   - each manual page → a content page: chapter heading, page title, intro,
//     its screenshot(s) as images with their drawings (Listing markers keep
//     the step texts as notes), the {{steps}} list, notes as text;
//   - chapters → chapter nodes, pages → section nodes (TOC, running headers);
//   - title, subtitle, version, product, publisher, release date → variables.
// The source manual is kept in document.legacyManual.
//
// Generated manuals (manual-master skill) also carry `style` (a manual style
// id, model/templates.js) and `documentBuild`: front / back matter pages,
// one chapter opener per chapter, troubleshooting and specs rows, and
// variables. Everything is drawn in that style.
import { normalizeManual } from '../../manuals/model/schema.js';
import { toMarkup, toPlain } from '../../manuals/model/richText.js';
import { sceneFrame, withStepNotes } from '../../manuals/model/sceneSync.js';
import { PX_PER_MM } from '../model/units.js';
import { DOC_VERSION, normalizeView, pagesOf } from '../model/schema.js';
import { addPage, elementId, withChanges } from '../model/pageOps.js';
import { DATA_ID, nodeId, setDocumentData } from '../model/structure.js';
import {
  DEFAULT_MANUAL_STYLE,
  MANUAL_THEMES,
  PAGE_TEMPLATES,
  isManualStyle,
  templateItems,
} from '../model/templates.js';
import { BACK_STRUCTURE, normalizeBuild } from '../model/manualBuild.js';
import { NOTE_LABEL } from '../model/aiPage.js';
import { makeFrame, rectElement, templateItemElement, textElement } from '../canvas/elements.js';
import { convertToExcalidrawElements } from '@excalidraw/excalidraw';
import { relabelScene } from '../../manuals/drawing/scene.js';

const K = PX_PER_MM;

/** Drawing elements scaled by k and moved by (dx, dy) onto a page. */
export function placeScene(elements, k, dx, dy, frameId) {
  return elements
    .filter((e) => !e.isDeleted)
    .map((e) => ({
      ...e,
      x: dx + e.x * k,
      y: dy + e.y * k,
      width: e.width * k,
      height: e.height * k,
      ...(Array.isArray(e.points) ? { points: e.points.map(([px, py]) => [px * k, py * k]) } : {}),
      ...(e.fontSize ? { fontSize: e.fontSize * k } : {}),
      ...(e.strokeWidth ? { strokeWidth: Math.max(0.5, e.strokeWidth * k) } : {}),
      frameId,
      version: (e.version || 1) + 1,
    }));
}

function itemsToElements(items, page) {
  return items
    .map((it) =>
      templateItemElement(it, {
        id: elementId('el'),
        x: page.x + it.x * K,
        y: page.y + it.y * K,
        k: K,
        frameId: page.id,
      }),
    )
    .filter(Boolean);
}

const dataElement = (page) => ({
  ...rectElement({
    id: DATA_ID,
    x: page.x,
    y: page.y,
    width: 1,
    height: 1,
    strokeColor: 'transparent',
    frameId: null,
  }),
  locked: true,
  opacity: 0,
});

/**
 * @param {object} raw stored manual
 * @param {(asset) => Promise<string>} dataUrlOf image asset → data URL
 * @param {{ migrateScenes?: (manual) => Promise<object> }} options converts pre-scene annotations
 */
export async function manualToDocument(raw, dataUrlOf, { migrateScenes } = {}) {
  let manual = normalizeManual(raw);
  const style = isManualStyle(raw?.style) ? raw.style : DEFAULT_MANUAL_STYLE;
  const th = MANUAL_THEMES[style];
  const build = normalizeBuild(raw?.documentBuild);
  if (migrateScenes) manual = await migrateScenes(manual);
  const lang = NOTE_LABEL[manual.language] ? manual.language : 'ja';
  let elements = [];
  const files = {};
  const structure = [];
  const page = (template, name, extraItems = [], content = null) => {
    const r = addPage(elements, {
      name,
      makeFrame,
      settings: { paperSize: 'A4', orientation: 'portrait' },
    });
    const p = pagesOf(r.elements).find((x) => x.id === r.id);
    elements = [
      ...r.elements,
      ...itemsToElements(
        [...(template ? templateItems(template, 210, 297, style, content) : []), ...extraItems],
        p,
      ),
    ];
    return p;
  };
  // Images of the manual as files.
  const fileOf = async (assetId) => {
    const asset = manual.assets[assetId];
    if (!asset) return null;
    const id = `asset-${assetId}`;
    if (!files[id])
      files[id] = {
        id,
        dataURL: await dataUrlOf(asset),
        mimeType: asset.mime || 'image/png',
        created: Date.now(),
      };
    return { id, asset };
  };
  const image = (file, x, y, width, height, frameId) => ({
    ...convertToExcalidrawElements(
      [{ type: 'image', id: elementId('img'), x, y, width, height, fileId: file.id }],
      { regenerateIds: false },
    )[0],
    x,
    y,
    width,
    height,
    frameId,
  });

  // Cover (with the logo when there is one) and contents.
  const cover = page(build.cover, manual.title || 'Cover');
  if (manual.logoAssetId) {
    const file = await fileOf(manual.logoAssetId);
    if (file) {
      const h = 9 * K,
        w = Math.min(60 * K, (h * (file.asset.width || 1)) / (file.asset.height || 1));
      elements.push(image(file, cover.x + 150 * K, cover.y + 14 * K, w, h, cover.id));
    }
  }
  const templateName = (id) => PAGE_TEMPLATES[id]?.title || id;
  for (const id of build.frontMatter) page(id, templateName(id));
  page('jpToc', lang === 'ja' ? '目次' : 'Contents');

  for (const chapter of manual.chapters) {
    const chapterNode = {
      id: nodeId(),
      type: 'chapter',
      title: chapter.title,
      pageId: null,
      collapsed: false,
      children: [],
    };
    structure.push(chapterNode);
    if (build.chapterPages) {
      // A chapter opener listing the chapter's pages instead of the sample items.
      const items = templateItems('jpChapter', 210, 297, style).filter(
        (it) => !(it.kind === 'text' && it.text.startsWith('・項目')),
      );
      const sample = templateItems('jpChapter', 210, 297, style).find(
        (it) => it.kind === 'text' && it.text.startsWith('・項目'),
      );
      if (sample)
        items.push({
          ...sample,
          text: chapter.pages.map((mp) => '・' + (mp.title || '')).join('\n') || '・',
        });
      const opener = page(null, chapter.title, items);
      chapterNode.pageId = opener.id;
    }
    for (const mp of chapter.pages) {
      const items = templateItems('jpContent', 210, 297, style).filter(
        (it) => it.kind !== 'placeholder' && !(it.kind === 'text' && it.text === '{{steps}}'),
      );
      let y = 46; // mm, below the titles
      if (mp.intro) {
        items.push({ kind: 'text', x: 20, y: 42, text: mp.intro, fontSize: 14, color: th.ink2 });
        y = 50 + Math.min(30, mp.intro.split('\n').length * 6);
      }
      const p = page(null, mp.title || chapter.title, items);
      chapterNode.pageId ??= p.id;
      chapterNode.children.push({
        id: nodeId(),
        type: 'section',
        title: mp.title,
        pageId: p.id,
        collapsed: false,
        children: [],
      });
      // Screenshots with their drawings.
      const shots = mp.layout === 'two_images' ? mp.images.slice(0, 2) : mp.images.slice(0, 1);
      const left = mp.layout === 'image_left';
      const slotW = mp.layout === 'two_images' ? 82 : left ? 95 : 170;
      let bottom = y;
      for (const [i, img] of shots.entries()) {
        if (!img.assetId) continue;
        const file = await fileOf(img.assetId);
        if (!file) continue;
        const frame = sceneFrame(img);
        let w = slotW * K,
          h = (w * frame.height) / frame.width;
        const maxH = (left ? 150 : 120) * K;
        if (h > maxH) {
          w = (w * maxH) / h;
          h = maxH;
        }
        const x = p.x + (20 + i * 88) * K,
          top = p.y + y * K;
        elements.push(image(file, x, top, w, h, p.id));
        // Markers numbered by step order, their notes = the step texts.
        const drawn = withStepNotes(relabelScene(img.scene?.elements || [], mp.steps), mp.steps);
        elements.push(...placeScene(drawn, w / frame.width, x, top, p.id));
        for (const [fid, f] of Object.entries(img.scene?.files || {})) files[fid] ??= f;
        bottom = Math.max(bottom, y + h / K);
      }
      // Steps: linked ones come from the markers ({{steps}}); others as text.
      const textX = left ? 120 : 20;
      let textY = left ? y : bottom + 5;
      if (mp.steps.some((s) => s.markerId)) {
        elements.push(
          textElement({
            id: elementId('el'),
            x: p.x + textX * K,
            y: p.y + textY * K,
            text: '{{steps}}',
            fontSize: 15,
            frameId: p.id,
            strokeColor: th.ink,
          }),
        );
        textY += mp.steps.filter((s) => s.markerId).length * 7 + 3;
      }
      const loose = mp.steps
        .map((s, i) => ({ s, n: i + 1 }))
        .filter(({ s }) => !s.markerId && s.richText.length);
      if (loose.length) {
        elements.push(
          textElement({
            id: elementId('el'),
            x: p.x + textX * K,
            y: p.y + textY * K,
            text: loose.map(({ s, n }) => `${n}. ${toMarkup(s.richText)}`).join('\n'),
            fontSize: 15,
            frameId: p.id,
            strokeColor: th.ink,
          }),
        );
        textY += loose.length * 7 + 3;
      }
      for (const note of mp.notes) {
        elements.push(
          textElement({
            id: elementId('el'),
            x: p.x + textX * K,
            y: p.y + textY * K,
            text: `${NOTE_LABEL[lang][note.kind]}　${toPlain(note.richText)}`,
            fontSize: 14,
            frameId: p.id,
            strokeColor: note.kind === 'warning' ? '#e8710a' : th.accent,
          }),
        );
        textY += 9;
      }
    }
  }
  const supportPage = () => {
    const support = page('jpSupport', lang === 'ja' ? 'サポート' : 'Support');
    const supportText = toMarkup(manual.support.richText);
    if (supportText) {
      // Replace the template's sample line with the manual's support text.
      elements = elements.filter(
        (e) =>
          !(e.frameId === support.id && e.type === 'text' && e.text.startsWith('お問い合わせ')),
      );
      elements.push(
        textElement({
          id: elementId('el'),
          x: support.x + 20 * K,
          y: support.y + 40 * K,
          text: supportText,
          fontSize: 14,
          frameId: support.id,
          strokeColor: th.ink,
        }),
      );
    }
  };
  for (const id of build.backMatter || ['jpSupport']) {
    if (id === 'jpSupport') {
      supportPage();
      continue;
    }
    const content =
      id === 'jpTroubleshooting' && build.troubleshooting.length
        ? { troubleshooting: build.troubleshooting }
        : id === 'jpSpecs' && build.specs.length
          ? { specs: build.specs }
          : null;
    const p = page(id, templateName(id), [], content);
    if (BACK_STRUCTURE[id])
      structure.push({
        id: nodeId(),
        type: BACK_STRUCTURE[id],
        title: templateName(id),
        pageId: p.id,
        collapsed: false,
        children: [],
      });
  }
  const variables = {
    'document.subtitle': manual.subtitle,
    'document.version': manual.version,
    'document.company': manual.publisher,
    'document.releaseDate': manual.releaseDate,
    'software.name': manual.product,
  };
  for (const key of Object.keys(variables)) if (!variables[key]) delete variables[key];
  Object.assign(variables, build.variables);
  elements = setDocumentData(elements, { structure, variables, templates: [] }, () =>
    dataElement(cover),
  );
  return {
    schemaVersion: 1,
    kind: 'document',
    id: manual.id,
    title: manual.title,
    subtitle: manual.subtitle,
    product: manual.product,
    version: manual.version,
    releaseDate: manual.releaseDate,
    publisher: manual.publisher,
    logoAssetId: manual.logoAssetId,
    introText: manual.introText,
    accentColor: manual.accentColor,
    language: manual.language,
    status: manual.status,
    createdBy: manual.createdBy,
    updatedBy: manual.updatedBy,
    createdAt: manual.createdAt,
    updatedAt: manual.updatedAt,
    chapters: [],
    support: { richText: [] },
    assets: manual.assets,
    document: {
      version: DOC_VERSION,
      view: normalizeView(null),
      components: [],
      style,
      legacyManual: raw,
    },
    scene: { elements: elements.map((e) => (e.version ? e : withChanges(e, {}))), files },
  };
}
