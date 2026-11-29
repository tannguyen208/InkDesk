import React from 'react';
import { useMt } from '../i18n.js';
import { countIssues } from '../model/validate.js';
import { AlertIcon, CheckIcon } from '../shared/icons.jsx';
import Icon from '../../../shared/ui/Icon.jsx';

/**
 * Issues tab: every validation issue of the manual, in document order, each
 * with a link to the page (and the marker or step) it is about. All issues
 * are warnings: advice only, nothing is blocked.
 */
export default function IssuesPanel({ issues, onGoTo }) {
  const mt = useMt();
  const { warnings } = countIssues(issues);
  if (!issues.length)
    return (
      <p className="mc-issues__ok" role="status">
        <CheckIcon />
        {mt('issues.none')}
      </p>
    );
  return (
    <section className="mc-issues" aria-label={mt('props.issues', { count: issues.length })}>
      <p className="mc-issues__summary" role="status">
        {mt('issues.summary', { warnings })}
      </p>
      <ul className="mc-issues__list">
        {issues.map((issue) => (
          <li key={issue.id} className={`mc-issue mc-issue--${issue.severity}`}>
            <AlertIcon />
            <span className="mc-issue__text">
              <span className="mc-sr">{mt('issues.' + issue.severity)}: </span>
              {issue.target.kind === 'cover'
                ? `${mt('editor.cover')} — `
                : issue.params.page
                  ? `p.${issue.params.page} — `
                  : ''}
              {mt('issues.code.' + issue.code, issue.params)}{' '}
              <button
                type="button"
                className="mc-iconlink"
                aria-label={
                  issue.target.kind === 'cover' ? mt('issues.goToCover') : mt('issues.goToPage')
                }
                title={
                  issue.target.kind === 'cover' ? mt('issues.goToCover') : mt('issues.goToPage')
                }
                onClick={() => onGoTo(issue)}
              >
                <Icon type="arrow-right" size={14} strokeWidth={2.2} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
