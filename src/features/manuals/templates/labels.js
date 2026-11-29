// Fixed wording printed on the A4 pages, in the MANUAL's language (not the
// UI language): a Japanese manual prints 目次 even when the UI is English.

const LABELS = {
  ja: {
    contents: '目次',
    continued: '（続き）',
    legendTitle: '本書の表記について',
    legendMarker: '画面上の番号は手順の番号に対応しています。',
    legendBracket: '[ ] はボタン・メニュー名を表します。',
    targetVersion: '対象バージョン',
    releaseDate: '発行日',
    publisher: '発行',
    copyright:
      '本書の内容の一部または全部を無断で転載することを禁止します。画面は開発中のものであり、実際の製品と異なる場合があります。',
    support: 'サポート・商標について',
    otherGroup: 'その他',
    hint: 'ヒント',
    warning: '注意',
    note: 'メモ',
    noImage: '画像をドロップ、貼り付け、または選択',
  },
  en: {
    contents: 'Contents',
    continued: ' (continued)',
    legendTitle: 'About this manual',
    legendMarker: 'Numbers on the screens correspond to the step numbers.',
    legendBracket: '[ ] indicates a button or menu name.',
    targetVersion: 'Version',
    releaseDate: 'Release date',
    publisher: 'Publisher',
    copyright:
      'No part of this manual may be reproduced without permission. Screens are from a development version and may differ from the actual product.',
    support: 'Support & legal',
    otherGroup: 'Other',
    hint: 'Hint',
    warning: 'Caution',
    note: 'Note',
    noImage: 'Drop, paste or choose a screenshot',
  },
  vi: {
    contents: 'Mục lục',
    continued: ' (tiếp theo)',
    legendTitle: 'Quy ước trong tài liệu',
    legendMarker: 'Số trên màn hình tương ứng với số thứ tự của bước.',
    legendBracket: '[ ] là tên nút hoặc menu.',
    targetVersion: 'Phiên bản',
    releaseDate: 'Ngày phát hành',
    publisher: 'Phát hành',
    copyright:
      'Nghiêm cấm sao chép một phần hoặc toàn bộ tài liệu khi chưa được phép. Màn hình là của phiên bản đang phát triển và có thể khác sản phẩm thực tế.',
    support: 'Hỗ trợ & pháp lý',
    otherGroup: 'Khác',
    hint: 'Mẹo',
    warning: 'Chú ý',
    note: 'Ghi chú',
    noImage: 'Thả, dán hoặc chọn ảnh chụp màn hình',
  },
};

export const pageLabels = (language) => LABELS[language] || LABELS.ja;

/** Release date as printed: 2026.11.29 (ja), Nov 29, 2026 (en), 29/11/2026 (vi). */
export function formatReleaseDate(iso, language) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!match) return String(iso ?? '');
  const [, y, m, d] = match;
  if (language === 'en')
    return new Intl.DateTimeFormat('en', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(Date.UTC(+y, +m - 1, +d));
  if (language === 'vi') return `${d}/${m}/${y}`;
  return `${y}.${m}.${d}`;
}
