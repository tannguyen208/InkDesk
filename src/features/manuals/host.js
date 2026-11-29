// How the Manual CMS is hosted. Inside InkDesk it is a layer of the overlay
// window (Manuals mode): it can be closed back to drawing and can ask the
// drawing side for a screenshot. The standalone page (manuals.html: browser
// preview, PDF print view) has neither.
import { createContext, useContext } from 'react';

export const ManualsHost = createContext({
  embedded: false,
  /** Back to the drawing overlay. */
  close: null,
  /** Snip with InkDesk (screen + ink); resolves to a PNG Blob or null. */
  capture: null,
});

export const useManualsHost = () => useContext(ManualsHost);

/**
 * Keyboard and clipboard listeners of the CMS go on <html>: inside InkDesk,
 * App stops these events at <html> so the hidden drawing editor never sees
 * them, and listeners on <html> itself still run.
 */
export const keyTarget = () => document.documentElement;
