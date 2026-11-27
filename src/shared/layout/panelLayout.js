// Position floating UI inside the visible workspace without covering its anchor.
// Works in screen pixels; the panel may carry a CSS `zoom` (UI scale), which
// also multiplies the lengths written to its own style and its layout sizes.
export function placeControlPanel(panel, anchor, { side = false, avoid = null } = {}) {
  if (!panel || !anchor) return;
  const zoom = parseFloat(getComputedStyle(panel).zoom) || 1;
  const px = (value) => value / zoom + 'px';
  const margin = 8,
    gap = 8,
    widthAvailable = Math.max(1, innerWidth - margin * 2),
    heightAvailable = Math.max(1, innerHeight - margin * 2);
  panel.style.maxWidth = px(widthAvailable);
  panel.style.width = '';
  const a = anchor.getBoundingClientRect(),
    bar = avoid?.getBoundingClientRect();
  const notes = panel.querySelector('.listing-notes'),
    list = notes?.querySelector('ol');
  const naturalHeight =
    (notes
      ? (notes.querySelector('header')?.offsetHeight || 60) +
        (list ? Math.min(list.scrollHeight, 360) : notes.querySelector('p')?.scrollHeight || 70) +
        4
      : panel.scrollHeight) * zoom;
  const wantedHeight = Math.min(naturalHeight, heightAvailable);
  let width = panel.getBoundingClientRect().width,
    left,
    top,
    maxHeight;
  if (side) {
    const rightSpace = innerWidth - margin - a.right - gap,
      leftSpace = a.left - margin - gap;
    if (innerWidth <= 600 || Math.max(rightSpace, leftSpace) < 180) {
      width = Math.min(320, widthAvailable);
      left = margin;
      top = Math.max(margin, (bar?.bottom || 0) + gap);
    } else {
      const right = rightSpace >= 180;
      width = Math.min(width, right ? rightSpace : leftSpace);
      left = right ? a.right + gap : a.left - gap - width;
      top = Math.max(margin, a.top);
      if (bar && left < bar.right + gap && left + width > bar.left - gap) {
        const above = Math.max(0, bar.top - gap - top),
          below = Math.max(0, innerHeight - margin - bar.bottom - gap);
        if (wantedHeight <= above) {
          maxHeight = above;
        } else if (below >= above) {
          top = bar.bottom + gap;
        } else {
          maxHeight = above;
        }
      }
    }
    panel.style.width = px(width);
    maxHeight = Math.min(maxHeight ?? heightAvailable, innerHeight - margin - top);
  } else {
    left = Math.max(margin, Math.min(a.right - width, innerWidth - margin - width));
    const below = Math.max(0, innerHeight - margin - a.bottom - gap),
      above = Math.max(0, a.top - margin - gap);
    const useBelow = below >= wantedHeight || below >= above;
    maxHeight = useBelow ? below : above;
    top = useBelow ? a.bottom + gap : a.top - gap - Math.min(wantedHeight, above);
  }
  panel.style.left = px(Math.max(margin, Math.min(left, innerWidth - margin - width)));
  panel.style.top = px(Math.max(margin, top));
  panel.style.maxHeight = px(Math.max(1, maxHeight));
}
