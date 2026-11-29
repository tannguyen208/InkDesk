import React, { useEffect, useState } from 'react';

/**
 * A screenshot's drawing elements (arrows, shapes, Listing markers, text) as
 * a vector SVG over the image, rendered by the drawing engine itself and
 * numbered by the page's step order. While rendering it carries
 * data-scene-pending (the PDF print view waits until none is left); the
 * previous drawing stays visible during a re-render.
 */
export default function SceneOverlay({ scene, steps }) {
  const [svg, setSvg] = useState(null);
  const [pending, setPending] = useState(true);
  const stepKey = steps.map((s) => s.markerId || '').join(',');
  useEffect(() => {
    let live = true;
    setPending(true);
    import('../drawing/scene.js')
      .then((m) => m.sceneSvg(scene, steps))
      .then(
        (markup) => live && setSvg(markup),
        (error) => {
          console.error('Screenshot drawing could not be rendered', error);
          if (live) setSvg('');
        },
      )
      .finally(() => live && setPending(false));
    return () => {
      live = false;
    };
  }, [scene, stepKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      className="pg-scene"
      data-scene-pending={pending ? '' : undefined}
      // The markup is the drawing engine's own SVG export of our scene.
      dangerouslySetInnerHTML={{ __html: svg || '' }}
    />
  );
}
