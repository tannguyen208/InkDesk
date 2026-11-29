import React, { useEffect, useState } from 'react';
import { useRoute } from './router.js';
import { api } from './api.js';
import ManualList from './list/ManualList.jsx';
import ManualEditor from './editor/ManualEditor.jsx';
import PrintView from './print/PrintView.jsx';

export default function ManualsApp() {
  const route = useRoute();
  const [user, setUser] = useState('');
  useEffect(() => {
    api.user().then(setUser, () => {});
  }, []);
  // The print view is a bare page sequence (no app chrome or background).
  if (route.name === 'print') return <PrintView jobId={route.jobId} />;
  return (
    <div className="mc-root">
      {route.name === 'editor' ? (
        <ManualEditor key={route.id} id={route.id} view={route.view} user={user} />
      ) : (
        <ManualList user={user} />
      )}
    </div>
  );
}
