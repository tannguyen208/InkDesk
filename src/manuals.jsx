// Standalone Manual CMS page (manuals.html): the browser preview (npm run
// dev:web) and the hidden PDF print window. Inside InkDesk the CMS is a layer
// of the overlay window instead (features/manuals/embed.jsx). Never loads the
// Excalidraw SDK or the overlay stylesheet.
// The drawing engine (used for screenshot drawings and the PDF) reads its
// font path at import time: bootstrap first.
import './app/bootstrap.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/noto-sans-jp/400.css';
import '@fontsource/noto-sans-jp/500.css';
import '@fontsource/noto-sans-jp/700.css';
import './features/manuals/templates/pages.css';
import './features/manuals/manuals.css';
import './features/manuals/standalone.css';
import ErrorBoundary from './shared/ui/ErrorBoundary.jsx';
import { setLanguage } from './shared/i18n/index.js';
import ManualsApp from './features/manuals/ManualsApp.jsx';

// Follow UI language changes made in the overlay's Settings.
window.addEventListener('storage', (event) => {
  if (event.key === 'inkdesk.language' && event.newValue) setLanguage(event.newValue);
});

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <ManualsApp />
  </ErrorBoundary>,
);
