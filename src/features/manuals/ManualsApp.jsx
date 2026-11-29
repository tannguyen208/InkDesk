import React, { useEffect, useState } from 'react';
import { useRoute } from './router.js';
import { api } from './api.js';
import ManualList from './list/ManualList.jsx';
import ManualEditor from './editor/ManualEditor.jsx';

export default function ManualsApp() {
  const route = useRoute();
  const [user, setUser] = useState('');
  useEffect(() => {
    api.user().then(setUser, () => {});
  }, []);
  return (
    <div className="mc-root">
      {route.name === 'editor' ? (
        <ManualEditor key={route.id} id={route.id} user={user} />
      ) : (
        <ManualList user={user} />
      )}
    </div>
  );
}
