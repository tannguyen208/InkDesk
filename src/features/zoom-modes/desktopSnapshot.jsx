import React, { useLayoutEffect, useRef } from 'react';

// Snapshot zoom mode: the desktop frozen at full native resolution becomes the
// background of the main drawing canvas. It lives outside the Excalidraw scene
// (no huge file in autosave / undo / exports) and simply follows the main
// canvas camera, so ink stays glued to the image at every zoom level.
//
// Camera convention (Excalidraw): screen = (scene + scroll) * zoom. The image
// covers scene (0,0)–(width,height), i.e. exactly the overlay at zoom 1.

export const IDENTITY_VIEW = { scrollX: 0, scrollY: 0, zoom: 1 };
export const MAX_SNAPSHOT_ZOOM = 8;

// Keep the image covering the whole screen (no zooming out past 1:1 and no
// panning beyond its edges), like Live Zoom on the real desktop.
export function clampView(view, width, height) {
  const zoom = Math.max(1, Math.min(MAX_SNAPSHOT_ZOOM, Number(view.zoom) || 1));
  const minX = -(width - width / zoom),
    minY = -(height - height / zoom);
  return {
    zoom,
    scrollX: Math.max(minX, Math.min(0, Number(view.scrollX) || 0)),
    scrollY: Math.max(minY, Math.min(0, Number(view.scrollY) || 0)),
  };
}

// New view at `zoom`, keeping the screen point `pointer` over the same pixel.
export function zoomViewAround(view, zoom, pointer, width, height) {
  const px = pointer?.x ?? width / 2,
    py = pointer?.y ?? height / 2;
  const next = Math.max(1, Math.min(MAX_SNAPSHOT_ZOOM, zoom));
  return clampView(
    {
      zoom: next,
      scrollX: view.scrollX + px / next - px / view.zoom,
      scrollY: view.scrollY + py / next - py / view.zoom,
    },
    width,
    height,
  );
}

export const panView = (view, dx, dy, width, height) =>
  clampView(
    { ...view, scrollX: view.scrollX + dx / view.zoom, scrollY: view.scrollY + dy / view.zoom },
    width,
    height,
  );

// What the snapshot looks like on screen inside `region` (overlay DIP), at full
// pixel density, in the same shape as a desktop capture. Used by the
// Screenshot feature so a snip in snapshot mode shows the frozen image.
export function renderSnapshotRegion(snapshot, view, region) {
  const density = snapshot.pixelWidth / snapshot.width;
  const width = Math.max(1, Math.round(region.width * density)),
    height = Math.max(1, Math.round(region.height * density));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  context.imageSmoothingQuality = 'high';
  const scale = density * view.zoom;
  context.setTransform(
    scale,
    0,
    0,
    scale,
    (view.scrollX * view.zoom - region.x) * density,
    (view.scrollY * view.zoom - region.y) * density,
  );
  context.drawImage(snapshot.canvas, 0, 0, snapshot.width, snapshot.height);
  return {
    rgba: context.getImageData(0, 0, width, height).data,
    width: region.width,
    height: region.height,
    pixelWidth: width,
    pixelHeight: height,
    backend: 'desktop-snapshot',
  };
}

export function DesktopSnapshotLayer({ snapshot, view }) {
  const host = useRef(null);
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    element.replaceChildren(snapshot.canvas);
    return () => element.replaceChildren();
  }, [snapshot]);
  return (
    <div
      className="desktop-snapshot"
      ref={host}
      aria-hidden="true"
      style={{
        width: snapshot.width,
        height: snapshot.height,
        transform: `translate(${view.scrollX * view.zoom}px, ${view.scrollY * view.zoom}px) scale(${view.zoom})`,
      }}
    />
  );
}
