import React, { useEffect, useState } from 'react';
import { useMt } from '../i18n.js';
import * as ops from '../model/ops.js';
import { fromMarkup, toMarkup } from '../model/richText.js';
import { TextField, TextArea, Section } from './fields.jsx';
import CoverSettings from './CoverSettings.jsx';
import SelectionProps from './SelectionProps.jsx';

const LAYOUTS = ['image_top', 'image_left', 'two_images'];

/** Right pane: Selection / Page / Issues tabs. */
export default function PropertiesPanel({
  manual,
  selection,
  apply,
  assetUrl,
  annotationSelection,
  requestDeleteAnnotation,
}) {
  const mt = useMt();
  const [tab, setTab] = useState('page');
  // Selecting another outline item shows its page settings; selecting an
  // annotation on the canvas shows its properties.
  useEffect(() => setTab('page'), [selection.kind, selection.id]);
  const selectedAnnotation = annotationSelection?.annotationId;
  const fromCanvas = annotationSelection?.source === 'canvas';
  useEffect(() => {
    if (selectedAnnotation && fromCanvas) setTab('selection');
  }, [selectedAnnotation, fromCanvas]);
  const page = selection.kind === 'page' ? ops.findPage(manual, selection.id)?.page : null;
  const tabs = [
    ['selection', mt('props.selection')],
    ['page', mt('props.page')],
    ['issues', mt('props.issues', { count: 0 })],
  ];
  return (
    <aside className="mc-props" aria-label={mt('props.title')}>
      <div className="mc-tabs" role="tablist" aria-label={mt('props.title')}>
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`mc-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`mc-tabpanel-${key}`}
            className="mc-tab"
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="mc-props__body"
        role="tabpanel"
        id={`mc-tabpanel-${tab}`}
        aria-labelledby={`mc-tab-${tab}`}
      >
        {tab === 'selection' && (
          <SelectionProps
            page={page}
            annotationId={selectedAnnotation}
            apply={apply}
            onDelete={requestDeleteAnnotation}
          />
        )}
        {tab === 'issues' && <p className="mc-muted">{mt('props.noIssues')}</p>}
        {tab === 'page' && (
          <PageTab manual={manual} selection={selection} apply={apply} assetUrl={assetUrl} />
        )}
      </div>
    </aside>
  );
}

function PageTab({ manual, selection, apply, assetUrl }) {
  const mt = useMt();
  if (selection.kind === 'cover')
    return <CoverSettings manual={manual} apply={apply} assetUrl={assetUrl} />;
  if (selection.kind === 'toc')
    return (
      <Section title={mt('editor.contents')}>
        <p className="mc-muted">{mt('props.tocAuto')}</p>
      </Section>
    );
  if (selection.kind === 'support')
    return (
      <Section title={mt('editor.support')}>
        <TextArea
          label={mt('props.supportText')}
          value={toMarkup(manual.support.richText)}
          onChange={(v) =>
            apply((m) => ops.updateSupport(m, fromMarkup(v)), { coalesce: 'support' })
          }
          rows={14}
          jp
          hint={mt('props.markupHint')}
        />
      </Section>
    );
  const found = ops.findPage(manual, selection.id);
  if (!found) return null;
  const { page, chapter } = found;
  return (
    <>
      <Section title={mt('props.pageSection')}>
        <TextField
          label={mt('editor.pageTitle')}
          value={page.title}
          jp
          onChange={(v) =>
            apply((m) => ops.updatePage(m, page.id, { title: v }), { coalesce: `title:${page.id}` })
          }
        />
        <TextArea
          label={mt('props.intro')}
          value={page.intro}
          rows={4}
          jp
          onChange={(v) =>
            apply((m) => ops.updatePage(m, page.id, { intro: v }), { coalesce: `intro:${page.id}` })
          }
        />
      </Section>
      <Section title={mt('props.layout')}>
        <div className="mc-layouts" role="radiogroup" aria-label={mt('props.layout')}>
          {LAYOUTS.map((layout) => (
            <button
              key={layout}
              type="button"
              role="radio"
              aria-checked={page.layout === layout}
              aria-label={mt('layout.' + layout)}
              title={mt('layout.' + layout)}
              className={`mc-layout mc-layout--${layout}`}
              onClick={() => apply((m) => ops.updatePage(m, page.id, { layout }))}
            >
              <span />
              <span />
              {layout === 'two_images' && (
                <>
                  <span />
                  <span />
                </>
              )}
            </button>
          ))}
        </div>
      </Section>
      <Section title={mt('props.chapterSection')}>
        <TextField
          label={mt('editor.chapterTitle')}
          value={chapter.title}
          jp
          onChange={(v) =>
            apply((m) => ops.updateChapter(m, chapter.id, { title: v }), {
              coalesce: `chapter:${chapter.id}`,
            })
          }
        />
        <TextField
          label={mt('props.sectionGroup')}
          value={chapter.sectionGroup}
          jp
          hint={mt('props.sectionGroupHint')}
          onChange={(v) =>
            apply((m) => ops.updateChapter(m, chapter.id, { sectionGroup: v }), {
              coalesce: `group:${chapter.id}`,
            })
          }
        />
      </Section>
    </>
  );
}
