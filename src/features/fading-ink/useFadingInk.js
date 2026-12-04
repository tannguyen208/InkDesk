import { useEffect, useRef } from 'react';
import { CaptureUpdateAction } from '@excalidraw/excalidraw';
import { fadeStep, observe, startFading } from './fadingInk.js';

const TICK_MS = 50;

/**
 * Runs fading ink on the drawing editor while `on`: watches the scene for new
 * items and fades them out after the hold time. Fading and removal are not
 * undo steps (like the laser trail).
 */
export function useFadingInk(api, on, settings) {
  // Changing the hold time applies to items already fading.
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => {
    if (!api || !on) return undefined;
    const state = startFading(api.getSceneElementsIncludingDeleted());
    let timer = 0;
    const tick = () => {
      timer = 0;
      const now = performance.now();
      const { elements, changed } = fadeStep(
        state,
        api.getSceneElementsIncludingDeleted(),
        api.getAppState(),
        now,
        settingsRef.current,
      );
      if (changed) api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
      if (state.tracked.size) timer = setTimeout(tick, TICK_MS);
    };
    const unsubscribe = api.onChange((elements, appState) => {
      if (observe(state, elements, appState, performance.now()) && !timer)
        timer = setTimeout(tick, TICK_MS);
    });
    return () => {
      unsubscribe?.();
      clearTimeout(timer);
      // Turning the mode off keeps what is still on screen, at full opacity.
      const elements = api.getSceneElementsIncludingDeleted();
      let restored = false;
      const out = elements.map((e) => {
        const t = state.tracked.get(e.id);
        if (!t || e.isDeleted || e.opacity === t.opacity) return e;
        restored = true;
        return {
          ...e,
          opacity: t.opacity,
          version: (e.version || 0) + 1,
          versionNonce: Math.floor(Math.random() * 2 ** 31),
        };
      });
      if (restored) api.updateScene({ elements: out, captureUpdate: CaptureUpdateAction.NEVER });
    };
  }, [api, on]);
}
