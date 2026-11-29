// Screenshot drawings with the InkDesk drawing engine (Excalidraw SDK):
// converting pre-scene annotations, renumbering Listing markers, rendering a
// scene to vector SVG for the A4 pages and the PDF. Loaded on demand
// (dynamic import), so the model and the list never load the SDK.
import { convertToExcalidrawElements } from '@excalidraw/excalidraw';
import {
  createListingMarker,
  renumberListingElements,
  readListingSettings,
} from '../../listing/listing.js';
import { exportToSvg } from '../../drawing/export.js';
import { markerNumbersFromSteps, needsMigration } from '../model/sceneSync.js';
import { toMarkup } from '../model/richText.js';

// An image that spans the content width of an A4 page is ~499pt wide; old
// annotation sizes were in page pt, scene units are image pixels.
const PAGE_CONTENT_PT = 499;

function convertImage(image, steps) {
  const width = image.naturalWidth || 640,
    height = image.naturalHeight || 400;
  const k = width / PAGE_CONTENT_PT;
  const numbers = markerNumbersFromSteps(steps);
  const notes = new Map(
    steps.filter((s) => s.markerId).map((s) => [s.markerId, toMarkup(s.richText)]),
  );
  const elements = [];
  const skeletons = [];
  for (const a of image.annotations) {
    if (a.type === 'marker') {
      const size = Math.round((a.size || 22) * k);
      elements.push(
        ...createListingMarker({
          id: a.id,
          number: numbers.get(a.id) ?? 0,
          point: { x: a.x * width, y: a.y * height },
          note: notes.get(a.id) || '',
          settings: {
            ...readListingSettings(),
            width: size,
            height: size,
            fontSize: Math.max(10, Math.round(size * 0.5)),
            strokeWidth: 2,
          },
          sourceColor: a.color,
        }),
      );
    } else if (a.type === 'box')
      skeletons.push({
        type: 'rectangle',
        id: a.id,
        x: a.x * width,
        y: a.y * height,
        width: a.w * width,
        height: a.h * height,
        strokeColor: a.color,
        backgroundColor: 'transparent',
        strokeWidth: Math.max(1, (a.strokeWidth || 2) * k),
        roughness: 0,
      });
    else if (a.type === 'arrow')
      skeletons.push({
        type: 'arrow',
        id: a.id,
        x: a.x * width,
        y: a.y * height,
        width: (a.x2 - a.x) * width,
        height: (a.y2 - a.y) * height,
        strokeColor: a.color,
        strokeWidth: Math.max(1, (a.strokeWidth || 2) * k),
        roughness: 0,
        endArrowhead: 'arrow',
      });
    else if (a.type === 'text') {
      const fontSize = Math.max(8, (a.size || 11) * k);
      skeletons.push({
        type: 'text',
        id: a.id,
        x: a.x * width,
        y: a.y * height - fontSize * 0.625,
        text: a.text || '',
        fontSize,
        fontFamily: 2,
        strokeColor: a.color,
      });
    }
  }
  if (skeletons.length)
    elements.push(...convertToExcalidrawElements(skeletons, { regenerateIds: false }));
  return { frame: { width, height }, elements, files: {} };
}

/**
 * Converts every screenshot that still has pre-scene annotations into a
 * drawing scene (markers become Listing markers with the step text as note).
 * @returns {{ manual, changed: boolean }}
 */
export function migrateManual(manual) {
  let changed = false;
  const chapters = manual.chapters.map((chapter) => ({
    ...chapter,
    pages: chapter.pages.map((page) => {
      if (!page.images.some(needsMigration)) return page;
      changed = true;
      return {
        ...page,
        images: page.images.map((image) =>
          needsMigration(image)
            ? { ...image, scene: convertImage(image, page.steps), annotations: [] }
            : image,
        ),
      };
    }),
  }));
  return { manual: changed ? { ...manual, chapters } : manual, changed };
}

/** Listing markers numbered by the page's step order. */
export const relabelScene = (elements, steps) =>
  renumberListingElements(elements, markerNumbersFromSteps(steps));

const cache = new Map();
const CACHE_LIMIT = 200;

/**
 * Vector SVG (markup) of a scene, clipped to its frame, with markers numbered
 * by `steps`. '' for an empty scene. Results are cached by content.
 */
export function sceneSvg(scene, steps) {
  const elements = relabelScene(
    (scene?.elements || []).filter((e) => !e.isDeleted),
    steps,
  );
  if (!elements.length) return Promise.resolve('');
  const key = JSON.stringify([scene.frame, elements, Object.keys(scene.files || {})]);
  if (cache.has(key)) return cache.get(key);
  const [frame] = convertToExcalidrawElements([
    {
      type: 'frame',
      x: 0,
      y: 0,
      width: scene.frame.width,
      height: scene.frame.height,
      children: [],
    },
  ]);
  const result = exportToSvg({
    elements,
    files: scene.files || {},
    appState: {
      exportBackground: false,
      viewBackgroundColor: 'transparent',
      exportWithDarkMode: false,
    },
    exportingFrame: frame,
    exportPadding: 0,
  }).then((svg) => {
    const element =
      typeof svg === 'string'
        ? new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
        : svg;
    element.removeAttribute('width');
    element.removeAttribute('height');
    element.setAttribute('preserveAspectRatio', 'none');
    element.setAttribute('aria-hidden', 'true');
    return element.outerHTML;
  });
  cache.set(key, result);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  result.catch(() => cache.delete(key));
  return result;
}
