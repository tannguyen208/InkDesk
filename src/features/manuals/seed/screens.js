// Mock screenshots for the sample manual, as SVG (640×400). They stand in for
// real captures until "Capture from InkDesk" exists. Text inside an SVG image
// uses system fonts (an <img> cannot see the page's web fonts).
const W = 640,
  H = 400;
const FONT = "font-family=\"'Yu Gothic UI','Meiryo',sans-serif\"";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, size = 12, fill = '#1B1F24', weight = 400) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" ${FONT}>${esc(s)}</text>`;
const rect = (x, y, w, h, fill, stroke = 'none', r = 3) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const button = (x, y, w, label, primary = false) =>
  rect(x, y, w, 24, primary ? '#2457D6' : '#FFFFFF', primary ? 'none' : '#C4CAD3') +
  txt(x + w / 2 - label.length * 6, y + 16, label, 12, primary ? '#FFFFFF' : '#1B1F24');
const frame = (title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
  rect(0, 0, W, H, '#F3F4F6', '#C4CAD3', 0) +
  rect(0, 0, W, 28, '#E6E9EE', 'none', 0) +
  txt(12, 19, title, 12, '#3A414A', 600) +
  body +
  '</svg>';

/** A host application window with a toolbar button that starts 3D Illustration. */
export function launcherScreen(appName, menuLabel) {
  const tools = ['ファイル', '編集', menuLabel, '表示', 'ヘルプ'];
  let body = rect(0, 28, W, 30, '#FFFFFF', 'none', 0);
  tools.forEach((t, i) => (body += txt(14 + i * 70, 48, t, 12, '#3A414A')));
  body += rect(0, 58, W, 40, '#FAFBFC', 'none', 0);
  ['新規', '開く', '保存'].forEach((t, i) => (body += button(12 + i * 60, 66, 52, t)));
  body +=
    rect(200, 64, 112, 28, '#EAF0FD', '#2457D6') + txt(214, 83, '3Dイラスト', 13, '#1A43A8', 700);
  body += rect(24, 112, 592, 272, '#FFFFFF', '#D5DAE1');
  for (let i = 0; i < 6; i++) body += rect(48, 136 + i * 34, 300 + ((i * 53) % 200), 10, '#E3E6EB');
  body +=
    rect(420, 260, 170, 104, '#F4F5F7', '#D5DAE1') +
    txt(448, 318, 'イラスト配置位置', 12, '#5B6470');
  return frame(appName, body);
}

/** The 3D Illustration picker: search, folder tree, thumbnails, OK/Cancel. */
export function selectScreen() {
  let body = rect(16, 40, 180, 26, '#FFFFFF', '#C4CAD3') + txt(26, 58, '検索…', 12, '#8A929C');
  ['重機', '仮設・足場', '標識・看板', '人物'].forEach(
    (t, i) =>
      (body += txt(
        22,
        96 + i * 26,
        '▸ ' + t,
        12,
        i === 0 ? '#1A43A8' : '#3A414A',
        i === 0 ? 700 : 400,
      )),
  );
  body += rect(16, 80, 180, 270, 'none', '#D5DAE1');
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) {
      const x = 214 + c * 104,
        y = 40 + r * 102;
      const selected = r === 0 && c === 1;
      body += rect(
        x,
        y,
        94,
        92,
        selected ? '#EAF0FD' : '#FFFFFF',
        selected ? '#2457D6' : '#D5DAE1',
      );
      body += `<path d="M${x + 20} ${y + 66}h54l-10-22h-12l-8-14h-10z" fill="#F2B233" stroke="#7A4B00"/>`;
      body += `<circle cx="${x + 30}" cy="${y + 70}" r="6" fill="#3A414A"/><circle cx="${x + 64}" cy="${y + 70}" r="6" fill="#3A414A"/>`;
    }
  body += button(470, 364, 72, 'キャンセル') + button(552, 364, 72, 'OK', true);
  return frame('イラスト選択', body);
}

/** The preview window with tabs; `tab` picks which panel is shown. */
export function previewScreen(tab = 1) {
  const tabs = ['プレビュー', '可動部編集', '画像変更'];
  let body = '';
  tabs.forEach((t, i) => {
    const active = i === tab;
    body += rect(
      16 + i * 96,
      38,
      90,
      26,
      active ? '#FFFFFF' : '#E6E9EE',
      active ? '#2457D6' : '#C4CAD3',
    );
    body += txt(28 + i * 96, 56, t, 12, active ? '#1A43A8' : '#3A414A', active ? 700 : 400);
  });
  body += rect(16, 72, 340, 312, '#FFFFFF', '#D5DAE1');
  body += `<path d="M70 300h220l-30-60h-40l-24-44h-40l-30 44z" fill="#F2B233" stroke="#7A4B00" stroke-width="2"/>`;
  body += `<path d="M190 196l70-80 26 12-60 84z" fill="#F2B233" stroke="#7A4B00" stroke-width="2"/>`;
  body += `<circle cx="110" cy="312" r="16" fill="#3A414A"/><circle cx="250" cy="312" r="16" fill="#3A414A"/>`;
  body += rect(368, 72, 256, 312, '#FFFFFF', '#D5DAE1');
  if (tab === 2) {
    body += txt(384, 100, '看板の画像', 12, '#3A414A', 700);
    body +=
      rect(384, 112, 224, 120, '#F4F5F7', '#D5DAE1') +
      txt(450, 178, '安全第一', 22, '#24663A', 700);
    body += button(384, 248, 80, '参照') + button(528, 348, 80, '適用', true);
  } else {
    [
      ['ブーム角度', '35°', 62],
      ['アーム角度', '-20°', 35],
      ['バケット角度', '60°', 80],
    ].forEach(([label, value, fill], i) => {
      const y = 100 + i * 52;
      body += txt(384, y, label, 12, '#3A414A') + txt(578, y, value, 12, '#1B1F24', 700);
      body +=
        rect(384, y + 12, 224, 4, '#E3E6EB', 'none', 2) +
        rect(384, y + 12, 224 * (fill / 100), 4, '#2457D6', 'none', 2);
    });
    body += txt(384, 270, 'シーン', 12, '#3A414A', 700);
    body += rect(384, 280, 224, 26, '#FFFFFF', '#C4CAD3') + txt(394, 298, '掘削姿勢', 12);
    body +=
      button(384, 318, 68, '保存', true) +
      button(460, 318, 68, '上書き') +
      button(536, 318, 68, '削除');
  }
  return frame('3Dイラスト プレビュー', body);
}
