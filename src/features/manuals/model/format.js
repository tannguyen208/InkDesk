// Display helpers shared by the list, editor and page templates.

/** "3Dイラスト" + "基本操作マニュアル" → "3Dイラスト 基本操作マニュアル". */
export const displayTitle = (manual) =>
  [manual?.title, manual?.subtitle]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean)
    .join(' ');

/** "1.20.00" → "Ver. 1.20.00" (left alone when it already has a prefix). */
export const versionLabel = (version) => {
  const v = String(version ?? '').trim();
  return !v ? '' : /^v/i.test(v) ? v : `Ver. ${v}`;
};

/** Up to two initials from a user name ("tanna" → "TA", "Tan Nguyen" → "TN"). */
export function initials(name) {
  const words = String(name ?? '')
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/**
 * "2 min ago", "yesterday", or a short date after a week, in the UI language.
 * @param {string} iso
 */
export function relativeTime(iso, language = 'en', now = Date.now()) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  const seconds = Math.round((time - now) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  if (abs < 45) return rtf.format(0, 'second');
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour');
  if (abs < 7 * 86400) return rtf.format(Math.round(seconds / 86400), 'day');
  return new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric' }).format(time);
}
