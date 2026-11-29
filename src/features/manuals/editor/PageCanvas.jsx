import React from 'react';
import ScaledPage from './ScaledPage.jsx';
import PageEditor from './PageEditor.jsx';
import { CoverPage, TocPage, SupportPage } from '../templates/pages.jsx';
import { findPage } from '../model/ops.js';

/**
 * Center pane: the selected page rendered with the shared A4 templates.
 * Content pages are editable in place (PageEditor); Cover, Contents and
 * Support are edited in the Page tab and shown here as live previews.
 */
export default function PageCanvas({
  manual,
  numbers,
  selection,
  assetUrl,
  onSelect,
  apply,
  showToast,
  annotations,
  overflow,
}) {
  if (selection.kind === 'page') {
    const found = findPage(manual, selection.id);
    if (!found) return null;
    return (
      <PageEditor
        key={found.page.id}
        manual={manual}
        found={found}
        number={numbers.pages.get(found.page.id)}
        assetUrl={assetUrl}
        apply={apply}
        showToast={showToast}
        annotations={annotations}
        overflow={overflow?.get(found.page.id)}
      />
    );
  }
  let page;
  if (selection.kind === 'cover') page = <CoverPage manual={manual} assetUrl={assetUrl} />;
  else if (selection.kind === 'toc') page = <TocPage manual={manual} numbers={numbers} />;
  else page = <SupportPage manual={manual} number={numbers.support} />;
  // TOC rows are #page-n links (internal PDF links). In the editor they
  // select that page instead of changing the window's route.
  const onClick = (event) => {
    const link = event.target.closest('a[href^="#page-"]');
    if (!link) return;
    event.preventDefault();
    const n = Number(link.getAttribute('href').slice(6));
    if (n === numbers.support) return onSelect({ kind: 'support' });
    for (const [id, number] of numbers.pages)
      if (number === n) return onSelect({ kind: 'page', id });
  };
  return (
    <div className="mc-canvas" onClick={onClick}>
      <ScaledPage>{page}</ScaledPage>
    </div>
  );
}
