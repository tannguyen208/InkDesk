import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useRoute } from './router.js';
import { api } from './api.js';
import ManualList from './list/ManualList.jsx';
import ManualEditor from './editor/ManualEditor.jsx';
import PrintView from './print/PrintView.jsx';

// Document Builder: loaded on demand (it brings the drawing editor).
const DocumentEditor = lazy(() => import('../document/DocumentEditor.jsx'));
const DocPrintPage = lazy(() => import('../document/print/DocPrintPage.jsx'));

export default function ManualsApp() {
  const route = useRoute();
  const [user, setUser] = useState('');
  useEffect(() => {
    api.user().then(setUser, () => {});
  }, []);
  // The print view is a bare page sequence (no app chrome or background).
  if (route.name === 'print') return <PrintView jobId={route.jobId} />;
  if (route.name === 'docprint')
    return (
      <Suspense fallback={null}>
        <DocPrintPage id={route.id} query={route.query} />
      </Suspense>
    );
  return (
    <div className="mc-root">
      {route.name === 'document' ? (
        <Suspense fallback={null}>
          <DocumentEditor key={route.id} id={route.id} />
        </Suspense>
      ) : route.name === 'editor' ? (
        <ManualEditor key={route.id} id={route.id} view={route.view} user={user} />
      ) : (
        <ManualList user={user} />
      )}
    </div>
  );
}
