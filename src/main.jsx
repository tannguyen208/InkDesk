import './app/bootstrap.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App.jsx';
import ErrorBoundary from './shared/ui/ErrorBoundary.jsx';
import { startUiScale } from './shared/ui/uiScale.js';
import { loadUiFont } from './shared/ui/uiFont.js';

loadUiFont();
startUiScale();

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
