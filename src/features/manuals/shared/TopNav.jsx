import React from 'react';
import { useMt } from '../i18n.js';
import { initials } from '../model/format.js';
import { hrefFor } from '../router.js';
import logoUrl from '../../../../assets/icon.svg?url';
import BackToDrawing from './BackToDrawing.jsx';

/** App header: logo, nav (only Manuals exists today), user avatar. */
export default function TopNav({ user, children }) {
  const mt = useMt();
  return (
    <header className="mc-topnav">
      <a className="mc-brand" href={hrefFor({ name: 'list' })}>
        <img src={logoUrl} alt="" width="28" height="28" />
        <span>InkDesk</span>
      </a>
      {children ?? (
        <nav className="mc-nav" aria-label="InkDesk">
          <span className="mc-nav__item" aria-disabled="true" title={mt('nav.comingSoon')}>
            {mt('nav.projects')}
          </span>
          <a
            className="mc-nav__item is-active"
            aria-current="page"
            href={hrefFor({ name: 'list' })}
          >
            {mt('nav.manuals')}
          </a>
          <span className="mc-nav__item" aria-disabled="true" title={mt('nav.comingSoon')}>
            {mt('nav.templates')}
          </span>
        </nav>
      )}
      <div className="mc-spacer" />
      <BackToDrawing />
      <div className="mc-avatar" title={user} aria-label={user}>
        {initials(user)}
      </div>
    </header>
  );
}
