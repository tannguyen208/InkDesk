import { Fonts } from '@excalidraw/excalidraw';
import { FONT_METADATA } from '@excalidraw/common';

// Private font ids retain bold in measurements, the canvas and SVG/PNG exports.
export const LISTING_BOLD_FONTS = { 2: 7102, 3: 7103, 5: 7105, 6: 7106 };
export const listingBaseFont = (id) => ({ 7102: 2, 7103: 3, 7105: 5, 7106: 6 })[id] || id;
export const listingBoldFont = (id) => LISTING_BOLD_FONTS[listingBaseFont(id)] || 7102;
export const listingFontName = (id) =>
  ({ 2: 'Helvetica', 3: 'Cascadia', 5: 'Excalifont', 6: 'Nunito' })[listingBaseFont(id)] ||
  'Helvetica';
for (const [base, alias] of Object.entries(LISTING_BOLD_FONTS)) {
  const entry = Fonts.registered.get(Number(base));
  if (entry) {
    const metadata = { ...FONT_METADATA[base], private: true };
    FONT_METADATA[alias] = metadata;
    Fonts.registered.set(alias, { ...entry, metadata });
  }
}
