const finite = (...values) => values.every(Number.isFinite);
function clampView(view, bounds) {
  if (
    !view ||
    !bounds ||
    !finite(view.scale, view.x, view.y, bounds.x, bounds.y, bounds.width, bounds.height) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  )
    throw new Error('Invalid magnification geometry');
  const scale = Math.max(1, Math.min(8, view.scale));
  return {
    scale,
    x: Math.round(
      Math.max(bounds.x, Math.min(bounds.x + bounds.width - bounds.width / scale, view.x)),
    ),
    y: Math.round(
      Math.max(bounds.y, Math.min(bounds.y + bounds.height - bounds.height / scale, view.y)),
    ),
  };
}
function zoomAt(view, scale, cursor, bounds) {
  if (!finite(scale, cursor?.x, cursor?.y)) throw new Error('Invalid zoom anchor');
  scale = Math.max(1, Math.min(8, scale));
  const dx = cursor.x - bounds.x,
    dy = cursor.y - bounds.y;
  return clampView(
    { scale, x: view.x + dx / view.scale - dx / scale, y: view.y + dy / view.scale - dy / scale },
    bounds,
  );
}
function panBy(view, dx, dy, bounds) {
  if (!finite(dx, dy)) throw new Error('Invalid pan delta');
  return clampView({ ...view, x: view.x - dx / view.scale, y: view.y - dy / view.scale }, bounds);
}
const inputRectangles = (view, bounds) => ({
  source: {
    left: view.x,
    top: view.y,
    right: view.x + Math.round(bounds.width / view.scale),
    bottom: view.y + Math.round(bounds.height / view.scale),
  },
  destination: {
    left: bounds.x,
    top: bounds.y,
    right: bounds.x + bounds.width,
    bottom: bounds.y + bounds.height,
  },
});
module.exports = { clampView, zoomAt, panBy, inputRectangles };
