import { useSyncExternalStore } from 'react';
import vi from './locales/vi.js';
import en from './locales/en.js';
import ja from './locales/ja.js';

// UI language. Add a language: create locales/<code>.js with the same keys as
// vi.js and list it here; missing keys fall back to Vietnamese.
export const LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
];
const catalogs = { vi, en, ja };
const STORAGE_KEY = 'inkdesk.language';

function initial() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (catalogs[stored]) return stored;
  } catch {}
  return 'vi';
}
let language = initial();
const listeners = new Set();
if (typeof document !== 'undefined') document.documentElement.lang = language;
// Keep the main process (tray, dialogs) in step with the stored UI choice.
try {
  window.inkdesk?.setLanguage?.(language)?.catch?.(() => {});
} catch {}

export const getLanguage = () => language;

// t('dock.clearAll') or t('notice.saved', { name }) — "{name}" placeholders.
export function t(key, params) {
  const text = catalogs[language]?.[key] ?? catalogs.vi[key] ?? key;
  return params ? text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '') : text;
}

export function setLanguage(code) {
  if (!catalogs[code] || code === language) return;
  language = code;
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {}
  document.documentElement.lang = code;
  // The main process (tray menu, dialogs, error messages) follows the UI.
  window.inkdesk?.setLanguage?.(code)?.catch?.(() => {});
  for (const listener of listeners) listener();
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
// Re-render a component when the language changes; returns the code.
export const useLanguage = () => useSyncExternalStore(subscribe, getLanguage, getLanguage);
