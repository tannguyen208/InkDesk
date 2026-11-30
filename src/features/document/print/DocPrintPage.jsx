// #/docprint/:id?o=<options> — the browser print view of a builder document
// (outside the desktop app, where printToPDF is not available): the same
// pages as the PDF export, then the browser's print dialog (Save as PDF).
// `?noprint` (tests) only renders and reports readiness on window.
import React, { useEffect, useState } from 'react';
import { api } from '../../manuals/api.js';
import DocumentPrint from './DocumentPrint.jsx';

export function decodeOptions(text) {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(text || ''))));
  } catch {
    return {};
  }
}
export const encodeOptions = (options) =>
  btoa(unescape(encodeURIComponent(JSON.stringify(options))));

export default function DocPrintPage({ id, query }) {
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const params = new URLSearchParams(query || '');
  const options = decodeOptions(params.get('o'));
  useEffect(() => {
    document.title = 'InkDesk · PDF';
    api.getRaw(id).then(setRecord, (e) => setError(e.message));
  }, [id]);
  if (error) return <p role="alert">{error}</p>;
  if (!record) return null;
  return (
    <DocumentPrint
      record={record}
      options={options}
      onReady={(info) => {
        document.title = record.title || 'InkDesk';
        window.__docPrintReady = info;
        if (!params.has('noprint')) window.print();
      }}
      onFailed={(message) => {
        window.__docPrintFailed = message;
        setError(message);
      }}
    />
  );
}
