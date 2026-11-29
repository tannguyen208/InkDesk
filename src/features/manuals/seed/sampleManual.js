// Sample manual matching the approved design (handoff §7):
// 3Dイラスト 基本操作マニュアル, Ver. 1.20.00, chapters 01–05 + Support & Legal.
// Step texts for 03 イラスト選択画面 and 04 角度・移動量の設定 come from the design
// files; the other pages' texts were written to match them.
import { createManual, createChapter, createPage, newId, text } from '../model/schema.js';
import { fromMarkup } from '../model/richText.js';
import { launcherScreen, selectScreen, previewScreen } from './screens.js';

const SCREEN_W = 640,
  SCREEN_H = 400;

// [chapter title, section group, pages[]]; each page:
// { title, intro, screen, steps: [[markup, x, y]], notes: [[kind, markup]] }
// Marker x/y are relative (0..1) to the screenshot.
const CHAPTERS = [
  [
    '施工計画書での利用',
    '各ソフトウェアでの操作',
    [
      {
        title: '起動と配置',
        intro:
          '施工計画書作成支援システムから3Dイラストを起動し、作成中の書類にイラストを配置します。',
        screen: () => launcherScreen('施工計画書作成支援システム', '挿入'),
        steps: [
          ['ツールバーの [3Dイラスト] をクリックします。', 0.31, 0.19],
          [
            'イラスト選択画面が表示されます。配置するイラストを選択して [OK] をクリックします。',
            0.06,
            0.32,
          ],
          [
            'プレビュー画面で向きを調整し、[配置] をクリックすると書類に貼り付けられます。',
            0.73,
            0.62,
          ],
        ],
        notes: [['hint', '配置したイラストをダブルクリックすると、再度編集できます。']],
      },
    ],
  ],
  [
    'サイガードでの利用',
    '各ソフトウェアでの操作',
    [
      {
        title: '起動と配置',
        intro: '安全管理サイガードの安全書類から3Dイラストを起動します。',
        screen: () => launcherScreen('安全管理サイガード', '挿入'),
        steps: [
          ['メニューの [挿入] をクリックし、[3Dイラスト] を選択します。', 0.24, 0.09],
          ['イラストを選択して [OK] をクリックします。', 0.31, 0.19],
          ['[配置] をクリックすると、安全書類にイラストが挿入されます。', 0.73, 0.62],
        ],
        notes: [],
      },
    ],
  ],
  [
    'イラストの選択',
    '３Ｄイラストでの操作',
    [
      {
        title: 'イラスト選択画面',
        intro: '配置するイラストを選択します。フォルダから探すか、キーワードで検索できます。',
        screen: selectScreen,
        steps: [
          ['検索ボックスにキーワードを入力し、フォルダ内のイラストを検索します。', 0.03, 0.1],
          ['フォルダを選択すると、イラストの一覧が表示されます。', 0.03, 0.24],
          [
            '配置するイラストをクリックし、[OK] をクリックします。プレビュー画面が表示されます。',
            0.48,
            0.1,
          ],
        ],
        notes: [
          [
            'warning',
            '3Dイラストデータが未インストールの場合、初回起動時にメッセージが表示されます。[はい] をクリックしてインストールしてください。',
          ],
        ],
      },
      {
        title: 'プレビュー操作',
        intro: 'プレビュー画面では、イラストの向きや大きさを確認しながら調整できます。',
        screen: () => previewScreen(0),
        steps: [
          ['イラストをドラッグすると、視点を回転できます。', 0.28, 0.5],
          ['マウスホイールで拡大・縮小します。', 0.42, 0.72],
          ['[プレビュー] タブで表示を確認し、[OK] で確定します。', 0.04, 0.1],
        ],
        notes: [],
      },
    ],
  ],
  [
    '可動部の編集',
    '３Ｄイラストでの操作',
    [
      {
        title: '角度・移動量の設定',
        intro:
          '可動部があるイラストは、各部の角度や移動量を設定できます。設定した状態はシーンとして保存できます。',
        screen: () => previewScreen(1),
        steps: [
          ['プレビュー画面の [可動部編集] タブをクリックします。', 0.18, 0.1],
          [
            '各可動部の角度または移動量を、スライダーで調整するか数値を入力して設定します。',
            0.57,
            0.24,
          ],
          [
            '設定した状態を [保存] でシーンとして保存します。変更後に [上書き] で更新、[削除] で削除できます。',
            0.57,
            0.8,
          ],
        ],
        notes: [['hint', '可動部のないイラストでは、[可動部編集] タブは表示されません。']],
      },
      {
        title: 'シーンの保存',
        intro: '設定した可動部の状態をシーンとして保存し、後から呼び出せます。',
        screen: () => previewScreen(1),
        steps: [
          ['シーン名を入力します。', 0.57, 0.71],
          ['[保存] をクリックします。', 0.57, 0.8],
          ['一覧からシーンを選択すると、保存した状態に切り替わります。', 0.93, 0.71],
        ],
        notes: [],
      },
    ],
  ],
  [
    '画像の変更',
    '３Ｄイラストでの操作',
    [
      {
        title: '看板画像の差し替え',
        intro: '看板などのイラストは、表示する画像を差し替えられます。',
        screen: () => previewScreen(2),
        steps: [
          ['[画像変更] タブをクリックします。', 0.33, 0.1],
          ['[参照] をクリックし、差し替える画像ファイルを選択します。', 0.57, 0.62],
          ['[適用] をクリックすると、看板に画像が反映されます。', 0.93, 0.87],
        ],
        notes: [['warning', '使用できる画像形式は PNG / JPEG です。']],
      },
    ],
  ],
];

/**
 * Builds the sample manual. `addAsset(manualId, { bytes, mime, width, height })`
 * stores a screenshot and returns the Asset record (manuals:asset-add); it is
 * called after `create(manual)` so the manual folder exists.
 */
export async function buildSampleManual({ user = '', create, addAsset }) {
  const manual = createManual({ title: '3Dイラスト', language: 'ja', user });
  Object.assign(manual, {
    subtitle: '基本操作マニュアル',
    product: 'InkDesk 3D Illustration',
    version: '1.20.00',
    releaseDate: '2026-11-29',
    publisher: '[YOUR COMPANY]',
    introText:
      '本書は、3Dイラストの基本的な操作方法を説明しています。各ソフトウェアからの起動方法、イラストの選択、可動部の編集、画像の変更について、画面に沿って手順を解説します。',
  });
  const stored = await create(manual);
  const encoder = new TextEncoder();
  const assetFor = new Map();
  for (const [title, group, pages] of CHAPTERS) {
    const chapter = createChapter(title, group);
    for (const spec of pages) {
      const page = createPage(spec.title);
      page.intro = spec.intro;
      const svg = spec.screen();
      if (!assetFor.has(svg))
        assetFor.set(
          svg,
          await addAsset(stored.id, {
            bytes: encoder.encode(svg),
            mime: 'image/svg+xml',
            width: SCREEN_W,
            height: SCREEN_H,
          }),
        );
      const asset = assetFor.get(svg);
      stored.assets[asset.id] = asset;
      const image = page.images[0];
      Object.assign(image, {
        assetId: asset.id,
        naturalWidth: asset.width,
        naturalHeight: asset.height,
      });
      for (const [markup, x, y] of spec.steps) {
        const markerId = newId('an');
        image.annotations.push({ id: markerId, type: 'marker', x, y, color: '#D92D20', size: 22 });
        page.steps.push({ id: newId('st'), markerId, richText: fromMarkup(markup) });
      }
      page.notes = spec.notes.map(([kind, markup]) => ({
        id: newId('nt'),
        kind,
        richText: fromMarkup(markup),
      }));
      chapter.pages.push(page);
    }
    stored.chapters.push(chapter);
  }
  stored.support = {
    richText: text(
      'お問い合わせ\n本製品に関するお問い合わせは、販売元のサポート窓口までご連絡ください。\n\n商標について\nInkDesk は InkDesk の商標です。その他、記載されている会社名・製品名は、各社の商標または登録商標です。\n\n免責事項\n本書の内容は、予告なく変更することがあります。本書に記載された画面は開発中のものであり、実際の製品と異なる場合があります。本書の内容の一部または全部を無断で転載することを禁止します。',
    ),
  };
  return stored;
}
