import React, { useEffect, useRef } from 'react';

// Grid (Settings → Hiển thị → Grid): desktop coordinate rulers with origin O
// at the top-left of the overlay's monitor,
// x grows right, y grows down, in physical screen pixels (CSS px × dpr), so
// values match screenshots at any Windows scale.
//
// During Live Zoom the rulers and readout follow the magnified desktop, not the
// screen: `zoom` = { scale, originX, originY } where origin is the desktop
// pixel shown at the screen's top-left. A screen point maps to
// origin + screenPx / scale, so ticks spread out and labels shift as the user
// zooms and pans.
//
// Purely visual: pointer-events are disabled.
const RULER = 18,
  STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500];

function drawRulers(canvas, pointer, zoom) {
  const dpr = window.devicePixelRatio || 1,
    w = innerWidth,
    h = innerHeight;
  const pw = Math.round(w * dpr),
    ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const { scale, originX, originY } = zoom;
  // CSS px between two desktop pixels; pick the smallest step that keeps
  // minor ticks at least 6 CSS px apart (10 px at 100%).
  const unit = scale / dpr,
    minor = STEPS.find((step) => step * unit >= 6) || STEPS.at(-1),
    mid = minor * 5,
    major = minor * 10;
  const toX = (v) => (v - originX) * unit,
    toY = (v) => (v - originY) * unit;

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // Blueprint theme: paper-white rulers, navy ticks, a blue tint while zoomed.
  ctx.fillStyle = scale > 1 ? 'rgba(232, 239, 252, 0.94)' : 'rgba(253, 253, 254, 0.92)';
  ctx.fillRect(0, 0, w, RULER);
  ctx.fillRect(0, RULER, RULER, h - RULER);
  ctx.fillStyle = 'rgba(11, 58, 168, 0.45)';
  ctx.fillRect(RULER, RULER - 1, w - RULER, 1);
  ctx.fillRect(RULER - 1, RULER, 1, h - RULER);

  const length = (v) => (v % major === 0 ? RULER : v % mid === 0 ? RULER * 0.55 : RULER * 0.3);
  const firstX = Math.ceil(originX / minor) * minor,
    lastX = originX + w / unit,
    firstY = Math.ceil(originY / minor) * minor,
    lastY = originY + h / unit;
  ctx.strokeStyle = 'rgba(11, 58, 168, 0.62)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let v = firstX; v <= lastX; v += minor) {
    const x = Math.round(toX(v)) + 0.5;
    if (x < RULER) continue;
    ctx.moveTo(x, RULER);
    ctx.lineTo(x, RULER - length(v));
  }
  for (let v = firstY; v <= lastY; v += minor) {
    const y = Math.round(toY(v)) + 0.5;
    if (y < RULER) continue;
    ctx.moveTo(RULER, y);
    ctx.lineTo(RULER - length(v), y);
  }
  ctx.stroke();

  ctx.fillStyle = '#0b2b86';
  ctx.font = "9px 'Cascadia Mono', Consolas, monospace";
  ctx.textBaseline = 'top';
  for (let v = Math.ceil(originX / major) * major; v <= lastX; v += major) {
    const x = toX(v);
    if (x > RULER + 4 && x < w - 24) ctx.fillText(String(v), x + 2, 2);
  }
  for (let v = Math.ceil(originY / major) * major; v <= lastY; v += major) {
    const y = toY(v);
    if (y < RULER + 4 || y > h - 24) continue;
    ctx.save();
    ctx.translate(2, y + 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(String(v), 0, -RULER + 4);
    ctx.restore();
  }
  // Origin corner: "O" at 100%, the zoom percentage while magnified.
  const mono = "'Cascadia Mono', Consolas, monospace";
  ctx.font = 'bold 10px ' + mono;
  ctx.textBaseline = 'middle';
  if (scale > 1) {
    ctx.font = 'bold 7px ' + mono;
    ctx.fillText(Math.round(scale * 100) + '%', 1, RULER / 2);
  } else ctx.fillText('O', 5, RULER / 2);
  ctx.font = 'bold 10px ' + mono;
  ctx.fillText('x', w - 12, RULER / 2);
  ctx.fillText('y', RULER / 2 - 3, h - 10);

  if (pointer) {
    ctx.strokeStyle = '#e03131';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pointer.x, 0);
    ctx.lineTo(pointer.x, RULER);
    ctx.moveTo(0, pointer.y);
    ctx.lineTo(RULER, pointer.y);
    ctx.stroke();
  }
}

const NO_ZOOM = { scale: 1, originX: 0, originY: 0 };

export default function CoordinateOverlay({ zoom }) {
  const canvas = useRef(null),
    readout = useRef(null),
    view = useRef(NO_ZOOM),
    redraw = useRef(() => {});
  const scale = zoom?.scale > 0 ? zoom.scale : 1,
    originX = Number.isFinite(zoom?.originX) ? zoom.originX : 0,
    originY = Number.isFinite(zoom?.originY) ? zoom.originY : 0;
  useEffect(() => {
    view.current = { scale, originX, originY };
    redraw.current();
  }, [scale, originX, originY]);
  useEffect(() => {
    let pointer = null,
      frame = 0;
    const render = () => {
      frame = 0;
      if (!canvas.current) return;
      const z = view.current;
      drawRulers(canvas.current, pointer, z);
      const box = readout.current;
      if (!box) return;
      if (!pointer) {
        box.hidden = true;
        return;
      }
      const dpr = window.devicePixelRatio || 1,
        x = Math.round(z.originX + (pointer.x * dpr) / z.scale),
        y = Math.round(z.originY + (pointer.y * dpr) / z.scale);
      box.hidden = false;
      box.textContent =
        `x: ${x}   y: ${y}` + (z.scale > 1 ? `   ·  ${Math.round(z.scale * 100)}%` : '');
      // Offset from the cursor; flip near the right/bottom edges.
      const { width, height } = box.getBoundingClientRect();
      const left = pointer.x + 16 + width > innerWidth ? pointer.x - 12 - width : pointer.x + 16,
        top = pointer.y + 20 + height > innerHeight ? pointer.y - 10 - height : pointer.y + 20;
      box.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(render);
    };
    redraw.current = schedule;
    const move = (event) => {
      pointer = { x: event.clientX, y: event.clientY };
      schedule();
    };
    const leave = () => {
      pointer = null;
      schedule();
    };
    window.addEventListener('pointermove', move, { capture: true, passive: true });
    // Click-through mode forwards mouse moves (not pointer events) from Electron.
    window.addEventListener('mousemove', move, { capture: true, passive: true });
    document.addEventListener('mouseleave', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      redraw.current = () => {};
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move, { capture: true });
      window.removeEventListener('mousemove', move, { capture: true });
      document.removeEventListener('mouseleave', leave);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', schedule);
    };
  }, []);
  return (
    <>
      <canvas ref={canvas} className="coordinate-rulers" aria-hidden="true" />
      <div ref={readout} className="coordinate-readout" role="status" aria-live="off" hidden />
    </>
  );
}
