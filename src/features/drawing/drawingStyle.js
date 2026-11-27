export const defaults = {
  currentItemStrokeColor: '#e03131',
  currentItemStrokeWidthKey: 'medium',
  currentItemOpacity: 100,
  currentItemRoughness: 0,
  currentItemBackgroundColor: 'transparent',
  currentItemFillStyle: 'solid',
  currentItemFontSize: 14,
  currentItemFontFamily: 2,
};

export function readDrawingStyles() {
  try {
    const stored = JSON.parse(localStorage.getItem('inkdesk.styles')) || {};
    if (!stored.currentItemStrokeWidthKey && stored.currentItemStrokeWidth)
      stored.currentItemStrokeWidthKey =
        stored.currentItemStrokeWidth >= 6
          ? 'extraBold'
          : stored.currentItemStrokeWidth >= 4
            ? 'bold'
            : stored.currentItemStrokeWidth <= 1
              ? 'thin'
              : 'medium';
    delete stored.currentItemStrokeWidth;
    return { ...defaults, ...stored };
  } catch {
    return defaults;
  }
}
