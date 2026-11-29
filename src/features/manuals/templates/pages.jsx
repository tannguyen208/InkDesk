// A4 page templates shared by the editor canvas, Preview and the PDF print
// view. Sizes are in pt (pages.css): the 595×842 design units are exactly A4
// (210×297 mm), so the print view renders at 1:1 and the editor scales down.
//
// Every template takes { manual, assetUrl(assetId) → url, mode: 'edit'|'print' }.
import React, { useId } from 'react';
import { chapterNo, markerNumbers, pageNumbers } from '../model/numbering.js';
import { displayTitle, versionLabel } from '../model/format.js';
import { pageLabels, formatReleaseDate } from './labels.js';
import inkdeskLogo from '../../../../assets/icon.svg?url';
import SceneOverlay from './SceneOverlay.jsx';

export function RichText({ value }) {
  return (value || []).map((segment, i) => {
    const lines = segment.v.split('\n');
    const content = lines.flatMap((line, j) => (j ? [<br key={j} />, line] : [line]));
    if (segment.t === 'bold') return <b key={i}>{content}</b>;
    if (segment.t === 'ui')
      return (
        <span key={i} className="pg-ui">
          [{content}]
        </span>
      );
    return <React.Fragment key={i}>{content}</React.Fragment>;
  });
}

function Page({ kind, number, children, className = '', measure = false }) {
  return (
    <section
      className={`pg-page pg-page--${kind} ${className}${measure ? ' pg-page--measure' : ''}`}
      id={number ? `page-${number}` : undefined}
      data-page={number}
    >
      {children}
    </section>
  );
}

function Header({ manual, right }) {
  return (
    <div className="pg-header">
      <span>{displayTitle(manual)}</span>
      <span>{right}</span>
    </div>
  );
}

// ── Cover ────────────────────────────────────────────────────────────────

export function CoverPage({ manual, assetUrl }) {
  const l = pageLabels(manual.language);
  const accent = manual.accentColor;
  const logo = manual.logoAssetId && assetUrl(manual.logoAssetId);
  return (
    <Page kind="cover" number={1}>
      <div className="pg-cover__bar" style={{ background: accent }} />
      <div className="pg-cover__brand">
        {logo ? (
          <img className="pg-cover__logo" src={logo} alt="" />
        ) : (
          <>
            <img className="pg-cover__mark" src={inkdeskLogo} alt="" />
            <span>InkDesk</span>
          </>
        )}
      </div>
      <div className="pg-cover__main">
        {manual.product && <span className="pg-cover__product">{manual.product}</span>}
        <h1 className="pg-cover__title">{manual.title}</h1>
        <div className="pg-cover__rule" style={{ background: accent }} />
        {manual.subtitle && <h2 className="pg-cover__subtitle">{manual.subtitle}</h2>}
        {manual.introText && <p className="pg-cover__intro">{manual.introText}</p>}
      </div>
      <div className="pg-cover__meta">
        <div>
          <span>{l.targetVersion}</span>
          <strong className="pg-latin">{versionLabel(manual.version)}</strong>
        </div>
        <div>
          <span>{l.releaseDate}</span>
          <strong className="pg-latin">
            {formatReleaseDate(manual.releaseDate, manual.language)}
          </strong>
        </div>
        <div>
          <span>{l.publisher}</span>
          <strong>{manual.publisher}</strong>
        </div>
      </div>
      <div className="pg-cover__copyright">{l.copyright}</div>
    </Page>
  );
}

// ── Contents ─────────────────────────────────────────────────────────────

/** TOC rows grouped by consecutive section group, plus the Support row. */
export function tocGroups(manual, numbers = pageNumbers(manual)) {
  const l = pageLabels(manual.language);
  const groups = [];
  manual.chapters.forEach((chapter, index) => {
    const label = chapter.sectionGroup || '';
    let group = groups[groups.length - 1];
    if (!group || group.label !== label) groups.push((group = { label, items: [] }));
    const first = chapter.pages[0];
    group.items.push({
      id: chapter.id,
      no: chapterNo(index),
      title: chapter.title,
      page: first ? numbers.pages.get(first.id) : null,
    });
  });
  groups.push({
    label: l.otherGroup,
    items: [{ id: 'support', no: '—', title: l.support, page: numbers.support }],
  });
  return groups;
}

/**
 * Contents page. With `rows` (TOC block keys from pagination) it renders only
 * those rows (a long TOC continues on further pages; group labels repeat);
 * the legend box is printed on the last TOC page.
 */
export function TocPage({
  manual,
  numbers = pageNumbers(manual),
  number = numbers.toc ?? 2,
  rows = null,
  last = true,
  measure = false,
}) {
  const l = pageLabels(manual.language);
  const has = (key) => !rows || rows.includes(key);
  return (
    <Page kind="toc" number={number} measure={measure}>
      <Header
        manual={manual}
        right={<span className="pg-latin">{versionLabel(manual.version)}</span>}
      />
      <h1 className="pg-toc__title">{l.contents}</h1>
      <div className="pg-toc__groups">
        {tocGroups(manual, numbers).map((group, gi) => {
          const items = group.items.filter((item) => has(`i:${item.id}`));
          if (!items.length && !has(`g:${gi}`)) return null;
          return (
            <section key={gi} className="pg-toc__group">
              {group.label && (
                <span className="pg-toc__label" data-block={`g:${gi}`}>
                  {group.label}
                </span>
              )}
              {items.map((item) => (
                <a
                  key={item.id}
                  className="pg-toc__row"
                  data-block={`i:${item.id}`}
                  href={item.page ? `#page-${item.page}` : undefined}
                >
                  <span className="pg-toc__no">{item.no}</span>
                  <span className="pg-toc__text">{item.title}</span>
                  <span className="pg-toc__leader" />
                  <span className="pg-toc__page">{item.page ?? '–'}</span>
                </a>
              ))}
            </section>
          );
        })}
      </div>
      <div className="pg-spacer" />
      {(last || measure) && (
        <div className="pg-legend">
          <b>{l.legendTitle}</b>
          <br />
          <span className="pg-marker pg-marker--inline">1</span> {l.legendMarker}
          {l.legendBracket}
        </div>
      )}
      <Footer number={number} center />
    </Page>
  );
}

function Footer({ manual, number, center = false }) {
  return center ? (
    <div className="pg-footer pg-footer--center">— {number} —</div>
  ) : (
    <div className="pg-footer">
      <span>{versionLabel(manual.version)}</span>
      <span>— {number} —</span>
    </div>
  );
}

// ── Content ──────────────────────────────────────────────────────────────

export function Marker({ number, color, size = 22, selected = false, style, ...rest }) {
  return (
    <span
      className={`pg-marker${selected ? ' is-selected' : ''}`}
      style={{ '--pg-marker-size': `${size}pt`, background: color, ...style }}
      {...rest}
    >
      {number ?? ''}
    </span>
  );
}

/**
 * Screenshot with its annotations. Markers, boxes, arrows and labels are
 * HTML/SVG over the image (vector and sharp in the PDF). SVG coordinates are
 * percentages of the image box, so arrowheads are never distorted.
 * In edit mode every annotation carries data-annotation (for the editor's
 * pointer handling) and arrows get a wide invisible hit line.
 */
export function Shot({
  image,
  assetUrl,
  mode,
  numbers,
  labels,
  renderOverlay,
  renderEmpty,
  selectedId,
  steps = [],
  overlay = true,
}) {
  // Arrowhead <marker> ids must be unique per rendered copy of a page
  // (editor, thumbnails, preview and the hidden measurer all render it).
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const src = image.assetId ? assetUrl(image.assetId) : '';
  if (!src) {
    if (mode !== 'edit') return null;
    if (renderEmpty) return renderEmpty(image);
    return (
      <div className="pg-shot pg-shot--empty" data-image={image.id}>
        {labels.noImage}
      </div>
    );
  }
  const edit = mode === 'edit';
  const w = image.naturalWidth || 16,
    h = image.naturalHeight || 10;
  const pct = (v) => `${v * 100}%`;
  const arrows = image.annotations.filter((a) => a.type === 'arrow');
  const headId = (color) => `ah-${uid}-${color.replace('#', '')}`;
  const tag = (a) => (edit ? { 'data-annotation': a.id } : {});
  return (
    <div
      className="pg-shot"
      data-image={image.id}
      style={{
        aspectRatio: `${w} / ${h}`,
        width: `min(100%, calc(var(--pg-shot-max-h) * ${w} / ${h}))`,
      }}
    >
      <img src={src} alt="" draggable="false" />
      {image.scene ? (
        overlay && <SceneOverlay scene={image.scene} steps={steps} />
      ) : (
        <LegacyAnnotations
          image={image}
          numbers={numbers}
          selectedId={selectedId}
          edit={edit}
          pct={pct}
          headId={headId}
          arrows={arrows}
          tag={tag}
        />
      )}
      {renderOverlay?.(image)}
    </div>
  );
}

/** Pre-scene annotations (shown until the manual is converted on open). */
function LegacyAnnotations({ image, numbers, selectedId, edit, pct, headId, arrows, tag }) {
  return (
    <>
      <svg className="pg-shot__vector" aria-hidden="true">
        {arrows.length > 0 && (
          <defs>
            {[...new Set(arrows.map((a) => a.color))].map((color) => (
              <marker
                key={color}
                id={headId(color)}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="4"
                markerHeight="4"
                orient="auto-start-reverse"
                markerUnits="strokeWidth"
              >
                <path d="M0 0L10 5L0 10z" fill={color} />
              </marker>
            ))}
          </defs>
        )}
        {image.annotations.map((a) =>
          a.type === 'box' ? (
            <rect
              key={a.id}
              className={selectedId === a.id ? 'is-selected' : undefined}
              x={pct(a.x)}
              y={pct(a.y)}
              width={pct(a.w)}
              height={pct(a.h)}
              rx="3"
              fill="none"
              stroke={a.color}
              style={{ strokeWidth: `${a.strokeWidth}pt` }}
              {...tag(a)}
            />
          ) : a.type === 'arrow' ? (
            <g key={a.id} className={selectedId === a.id ? 'is-selected' : undefined}>
              <line
                x1={pct(a.x)}
                y1={pct(a.y)}
                x2={pct(a.x2)}
                y2={pct(a.y2)}
                stroke={a.color}
                strokeLinecap="round"
                markerEnd={`url(#${headId(a.color)})`}
                style={{ strokeWidth: `${a.strokeWidth}pt` }}
              />
              {edit && (
                <line
                  className="pg-hit"
                  x1={pct(a.x)}
                  y1={pct(a.y)}
                  x2={pct(a.x2)}
                  y2={pct(a.y2)}
                  stroke="transparent"
                  strokeWidth="14"
                  {...tag(a)}
                />
              )}
            </g>
          ) : null,
        )}
      </svg>
      {image.annotations
        .filter((a) => a.type === 'text')
        .map((a) => (
          <span
            key={a.id}
            className={`pg-textlabel${selectedId === a.id ? ' is-selected' : ''}`}
            style={{
              left: pct(a.x),
              top: pct(a.y),
              color: a.color,
              fontSize: `${a.size}pt`,
            }}
            {...tag(a)}
          >
            {a.text}
          </span>
        ))}
      {image.annotations
        .filter((a) => a.type === 'marker')
        .map((a) => (
          <Marker
            key={a.id}
            number={numbers.get(a.id)}
            color={a.color}
            size={a.size}
            selected={selectedId === a.id}
            style={{ left: pct(a.x), top: pct(a.y) }}
            {...tag(a)}
          />
        ))}
    </>
  );
}

export const NOTE_ICONS = {
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  warning: 'M12 3 2 20h20L12 3zM12 10v4M12 17h.01',
  note: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
};

export function NoteBlock({ note, labels }) {
  return (
    <div className={`pg-note pg-note--${note.kind}`} data-block={`note:${note.id}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={NOTE_ICONS[note.kind]} />
      </svg>
      <span>
        <b>{labels[note.kind]}</b>　<RichText value={note.richText} />
      </span>
    </div>
  );
}

/**
 * One content page. `chapterIndex`/`page`/`number` place it; `firstOfChapter`
 * makes the chapter heading an <h1> (one PDF bookmark per chapter).
 * `slots` lets the editor replace parts (steps, notes) with editable versions.
 *
 * Pagination: every block carries data-block (see model/paginate.js). With
 * `blocks`, only those blocks are rendered — a page that does not fit on one
 * A4 sheet continues on the next with the header, a "(continued)" heading
 * and the footer repeated. `measure` renders the whole page with unlimited
 * height for the measuring pass.
 */
export function ContentPage({
  manual,
  chapter,
  chapterIndex,
  page,
  number,
  firstOfChapter = true,
  assetUrl,
  mode = 'print',
  slots = {},
  renderOverlay,
  selectedAnnotationId,
  blocks = null,
  measure = false,
}) {
  const labels = pageLabels(manual.language);
  const numbers = markerNumbers(page);
  const has = (key) => !blocks || blocks.includes(key);
  const ChapterHeading = firstOfChapter ? 'h1' : 'div';
  const images = page.layout === 'two_images' ? page.images.slice(0, 2) : page.images.slice(0, 1);
  const shots = images.map((image) => (
    <Shot
      key={image.id}
      image={image}
      assetUrl={assetUrl}
      mode={mode}
      numbers={numbers}
      labels={labels}
      renderOverlay={renderOverlay}
      renderEmpty={slots.renderEmptyImage}
      selectedId={selectedAnnotationId}
      steps={page.steps}
      overlay={!measure}
    />
  ));
  const shownSteps = page.steps
    .map((step, i) => ({ step, n: i + 1 }))
    .filter(({ step }) => has(`step:${step.id}`));
  const steps =
    slots.steps ??
    (shownSteps.length > 0 && (
      <ol className="pg-steps">
        {shownSteps.map(({ step, n }) => (
          <li key={step.id} data-block={`step:${step.id}`}>
            <span className="pg-marker pg-marker--step">{n}</span>
            <span>
              <RichText value={step.richText} />
            </span>
          </li>
        ))}
      </ol>
    ));
  const notes =
    slots.notes ??
    page.notes
      .filter((note) => has(`note:${note.id}`))
      .map((note) => <NoteBlock key={note.id} note={note} labels={labels} />);
  const continued = (
    <div className="pg-heading pg-heading--cont">
      <span className="pg-heading__no">{chapterNo(chapterIndex)}</span>
      <div className="pg-heading__title">
        {chapter.title}
        {labels.continued}
      </div>
    </div>
  );
  return (
    <Page kind="content" number={number} className={`pg-layout--${page.layout}`} measure={measure}>
      <Header manual={manual} right={chapter.sectionGroup} />
      {has('head') ? (
        <div className="pg-head" data-block="head">
          <div className="pg-heading">
            <span className="pg-heading__no">{chapterNo(chapterIndex)}</span>
            <ChapterHeading className="pg-heading__title">{chapter.title}</ChapterHeading>
          </div>
          {slots.title ?? (page.title && <h2 className="pg-pagetitle">{page.title}</h2>)}
          {slots.intro ?? (page.intro && <p className="pg-intro">{page.intro}</p>)}
        </div>
      ) : (
        continued
      )}
      {page.layout === 'image_left'
        ? has('split') && (
            <div className="pg-split" data-block="split">
              <div className="pg-shots">{shots}</div>
              <div className="pg-split__text">
                {steps}
                {notes}
              </div>
            </div>
          )
        : has('shots') &&
          (mode === 'edit' || images.some((image) => image.assetId)) && (
            <div
              className={`pg-shots${page.layout === 'two_images' ? ' pg-shots--two' : ''}`}
              data-block="shots"
            >
              {shots}
            </div>
          )}
      {page.layout !== 'image_left' && (
        <>
          {steps}
          {notes}
        </>
      )}
      <div className="pg-spacer" />
      <Footer manual={manual} number={number} />
      {measure && <div data-measure="cont">{continued}</div>}
    </Page>
  );
}

// ── Support & Legal ──────────────────────────────────────────────────────

export function SupportPage({ manual, number }) {
  const l = pageLabels(manual.language);
  return (
    <Page kind="support" number={number}>
      <Header manual={manual} right={l.otherGroup} />
      <h1 className="pg-support__title">{l.support}</h1>
      <div className="pg-support__body">
        <RichText value={manual.support.richText} />
      </div>
      <div className="pg-spacer" />
      <Footer manual={manual} number={number} />
    </Page>
  );
}
