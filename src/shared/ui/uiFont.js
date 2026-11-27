// The UI font is the Cascadia file bundled in fonts/ (the same file Excalidraw
// ships), registered under its own family name so the UI never depends on what
// is installed in Windows. Japanese glyphs fall back to Yu Gothic UI / Meiryo.
export const UI_FONT_FAMILY = 'InkDesk UI';

export function loadUiFont() {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const base = window.EXCALIDRAW_ASSET_PATH || document.baseURI;
  const url = new URL('fonts/Cascadia/CascadiaCode-Regular.woff2', base).href;
  const face = new FontFace(UI_FONT_FAMILY, `url("${url}") format("woff2")`, {
    style: 'normal',
    display: 'block',
  });
  document.fonts.add(face);
  face.load().catch((error) => console.warn('InkDesk UI font failed to load:', error));
}
