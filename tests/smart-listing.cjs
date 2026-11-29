// Smart Listing pure modules: formats, numbering engine, presets, geometry,
// element builder, scene sync (with a fake drawing-engine kit), keyboard map.
// No browser, no SDK: `node tests/smart-listing.cjs`.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = (file) =>
  import(pathToFileURL(path.join(__dirname, '..', 'src/features/listing/smart', file)).href);

let passed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log('  ok', name);
  } catch (error) {
    console.error('  FAIL', name);
    throw error;
  }
};

(async () => {
  const formats = await load('formats.js');
  const numbering = await load('numbering.js');
  const presets = await load('presets.js');
  const geometry = await load('geometry.js');
  const build = await load('build.js');
  const scene = await load('scene.js');
  const keys = await load('keys.js');

  // ── Formats ──
  await test('numeric and zero padding', () => {
    assert.equal(formats.formatLabel(7, { format: 'numeric' }).text, '7');
    assert.equal(formats.formatLabel(7, { format: 'zero-padding', padding: 3 }).text, '007');
    assert.equal(formats.formatLabel(1234, { format: 'zero-padding', padding: 3 }).text, '1234');
  });
  await test('alphabet continues beyond Z', () => {
    assert.equal(formats.toAlphabet(1), 'A');
    assert.equal(formats.toAlphabet(26), 'Z');
    assert.equal(formats.toAlphabet(27), 'AA');
    assert.equal(formats.toAlphabet(28), 'AB');
    assert.equal(formats.toAlphabet(52), 'AZ');
    assert.equal(formats.toAlphabet(53), 'BA');
    assert.equal(formats.toAlphabet(702), 'ZZ');
    assert.equal(formats.toAlphabet(703), 'AAA');
    assert.equal(formats.toAlphabet(28, false), 'ab');
  });
  await test('roman numerals beyond X', () => {
    const want = {
      1: 'I',
      4: 'IV',
      9: 'IX',
      10: 'X',
      11: 'XI',
      14: 'XIV',
      40: 'XL',
      49: 'XLIX',
      90: 'XC',
      400: 'CD',
      1994: 'MCMXCIV',
      3999: 'MMMCMXCIX',
    };
    for (const [n, r] of Object.entries(want)) assert.equal(formats.toRoman(Number(n)), r);
    assert.equal(formats.toRoman(12, false), 'xii');
    assert.equal(formats.toRoman(4000), '4000');
  });
  await test('circled numbers with fallback beyond 50', () => {
    assert.equal(formats.toCircled(1), '①');
    assert.equal(formats.toCircled(20), '⑳');
    assert.equal(formats.toCircled(21), '㉑');
    assert.equal(formats.toCircled(50), '㊿');
    assert.equal(formats.toCircled(51), null);
    const label = formats.formatLabel(51, { format: 'japanese-circle' });
    assert.deepEqual(label, { text: '51', circledFallback: true });
  });
  await test('kanji numerals', () => {
    const want = {
      1: '一',
      10: '十',
      11: '十一',
      21: '二十一',
      100: '百',
      110: '百十',
      999: '九百九十九',
      2025: '二千二十五',
      10000: '一万',
      12345: '一万二千三百四十五',
    };
    for (const [n, k] of Object.entries(want)) assert.equal(formats.toKanji(Number(n)), k);
  });
  await test('fraction, hierarchical, prefix and suffix', () => {
    assert.equal(formats.formatLabel(2, { format: 'fraction', total: 5 }).text, '2/5');
    assert.equal(formats.formatLabel(3, { format: 'hierarchical', parent: 2 }).text, '2.3');
    assert.equal(
      formats.formatLabel(7, { format: 'zero-padding', padding: 2, prefix: 'STEP-' }).text,
      'STEP-07',
    );
    assert.equal(formats.formatLabel(1, { format: 'numeric', suffix: '-A' }).text, '1-A');
    assert.equal(
      formats.formatLabel(3, { format: 'zero-padding', padding: 3, prefix: 'BUG-' }).text,
      'BUG-003',
    );
  });

  // ── Numbering engine ──
  const node = (id, order, extra = {}) => ({
    id,
    groupId: 'g',
    order,
    number: order,
    createdAt: String(order).padStart(4, '0'),
    ...extra,
  });
  const values = (nodes, group = {}) => [
    ...numbering.computeValues(numbering.orderedNodes(nodes, 'g'), { id: 'g', ...group }).values(),
  ];
  await test('dynamic numbering: start + k × increment', () => {
    const nodes = [node('a', 1), node('b', 2), node('c', 3)];
    assert.deepEqual(values(nodes), [1, 2, 3]);
    assert.deepEqual(values(nodes, { startNumber: 10, increment: 5 }), [10, 15, 20]);
    assert.equal(
      numbering.nextValue(numbering.orderedNodes(nodes, 'g'), {
        id: 'g',
        startNumber: 10,
        increment: 5,
      }),
      25,
    );
  });
  await test('delete renumbers (dynamic) but keeps gaps (stable)', () => {
    const nodes = [node('a', 1), node('c', 3)]; // b deleted
    assert.deepEqual(values(nodes), [1, 2]);
    assert.deepEqual(values(nodes, { numberingMode: 'stable' }), [1, 3]);
    assert.equal(
      numbering.nextValue(numbering.orderedNodes(nodes, 'g'), { id: 'g', numberingMode: 'stable' }),
      4,
    );
  });
  await test('insert between nodes renumbers the rest', () => {
    const nodes = [node('a', 1), node('b', 2), node('c', 3)];
    const ordered = numbering.orderedNodes(nodes, 'g');
    const order = numbering.insertOrder(ordered, 'a');
    assert.ok(order > 1 && order < 2);
    const next = [...nodes, node('x', order)];
    const ordered2 = numbering.orderedNodes(next, 'g');
    assert.deepEqual(
      ordered2.map((n) => n.id),
      ['a', 'x', 'b', 'c'],
    );
    assert.deepEqual(values(next), [1, 2, 3, 4]);
    assert.equal(numbering.insertOrder(ordered, null), 0); // before the first
    assert.equal(numbering.insertOrder(ordered, 'c'), 4); // after the last
  });
  await test('locked numbers stay; overrides restart the count', () => {
    const nodes = [
      node('a', 1),
      node('b', 2, { lockedNumber: 99 }),
      node('c', 3),
      node('d', 4, { numberOverride: 10 }),
      node('e', 5),
    ];
    assert.deepEqual(values(nodes), [1, 99, 2, 10, 11]);
    const stable = [node('a', 1), node('b', 5, { lockedNumber: 7 }), node('c', 9, { number: 9 })];
    assert.deepEqual(values(stable, { numberingMode: 'stable' }), [1, 7, 9]);
  });
  await test('labels: fraction total follows the node count', () => {
    const nodes = [node('a', 1), node('b', 2), node('c', 3)];
    const labels = numbering.computeLabels(numbering.orderedNodes(nodes, 'g'), {
      id: 'g',
      format: 'fraction',
    });
    assert.deepEqual(
      [...labels.values()].map((l) => l.text),
      ['1/3', '2/3', '3/3'],
    );
    assert.equal(
      numbering.nextLabel(numbering.orderedNodes(nodes, 'g'), { id: 'g', format: 'fraction' }).text,
      '4/4',
    );
  });
  await test('reindex: orders 1..n, stable numbers reassigned, locked kept', () => {
    const nodes = [
      node('a', 1),
      node('b', 2.5, { number: 8 }),
      node('c', 7, { number: 3, lockedNumber: 3 }),
    ];
    const result = numbering.reindex(numbering.orderedNodes(nodes, 'g'), {
      id: 'g',
      numberingMode: 'stable',
    });
    assert.deepEqual(
      [...result.entries()],
      [
        ['a', { order: 1, number: 1 }],
        ['b', { order: 2, number: 2 }],
        ['c', { order: 3, number: 3 }],
      ],
    );
  });
  await test('groups count independently; new group restarts', () => {
    const nodes = [node('a', 1), node('b', 2), { ...node('x', 1), groupId: 'h' }];
    assert.deepEqual(values(nodes), [1, 2]);
    const h = numbering.orderedNodes(nodes, 'h');
    assert.equal(numbering.nextValue(h, { id: 'h' }), 2);
    const g2 = numbering.newGroup(
      { id: 'g', format: 'hierarchical', parent: 1 },
      [{ id: 'g', parent: 1 }],
      'g2',
    );
    assert.equal(g2.id, 'g2');
    assert.equal(g2.parent, 2);
    assert.equal(g2.startNumber, 1);
    assert.equal(numbering.nextValue([], g2), 1);
  });
  await test('legacy Listing data normalizes (order = number)', () => {
    const legacy = numbering.normalizeNode({ kind: 'listing', number: 4, note: 'x' }, 'm');
    assert.equal(legacy.groupId, numbering.DEFAULT_GROUP_ID);
    assert.equal(legacy.order, 4);
    assert.equal(legacy.presetId, 'circle');
  });

  // ── Presets ──
  await test('every preset resolves to known format/shape/connector', () => {
    assert.equal(presets.PRESETS.length, 36);
    assert.equal(new Set(presets.PRESETS.map((p) => p.id)).size, 36);
    const counts = {};
    for (const p of presets.PRESETS) {
      counts[p.category] = (counts[p.category] || 0) + 1;
      assert.ok(formats.FORMATS.includes(p.format), p.id);
      assert.ok(presets.SHAPES.includes(p.shape), p.id);
      assert.ok(!p.connector || presets.CONNECTORS.includes(p.connector), p.id);
      assert.ok(!p.rich || presets.RICH_LAYOUTS.includes(p.rich), p.id);
    }
    assert.deepEqual(counts, {
      basic: 6,
      shapes: 6,
      annotation: 6,
      custom: 6,
      connected: 4,
      rich: 6,
      technical: 2,
    });
  });
  await test('format, shape and connector are independent overrides', () => {
    const c = presets.resolveConfig(
      { presetId: 'workflow', format: 'roman-upper', style: { shape: 'hexagon' } },
      {},
    );
    assert.equal(c.format, 'roman-upper');
    assert.equal(c.shape, 'hexagon');
    assert.equal(c.connector, 'arrow');
    const n = presets.resolveConfig(
      { presetId: 'square' },
      { styleOverrides: { shape: 'diamond' } },
    );
    assert.equal(n.shape, 'diamond');
  });

  // ── Geometry ──
  await test('every shape and rich layout renders a body and a label', () => {
    for (const p of presets.PRESETS) {
      const g = geometry.nodeGeometry({
        shape: p.shape,
        rich: p.rich,
        label: '12',
        node: { title: 'T', description: 'D', status: 'completed' },
        contrast: p.contrast,
      });
      assert.equal(g.primitives.filter((x) => x.role === 'body').length, 1, p.id);
      assert.ok(
        g.primitives.some((x) => x.t === 'text' && x.text === '12'),
        p.id,
      );
      assert.ok(g.box.w > 0 && g.box.h > 0, p.id);
    }
  });
  await test('multi-digit labels shrink to fit fixed shapes', () => {
    const one = geometry
      .nodeGeometry({ shape: 'circle', label: '1' })
      .primitives.find((p) => p.role === 'label');
    const many = geometry
      .nodeGeometry({ shape: 'circle', label: '1000' })
      .primitives.find((p) => p.role === 'label');
    assert.ok(many.fontSize < one.fontSize);
    const wide = geometry.nodeGeometry({ shape: 'rounded', label: 'STEP-001' });
    assert.ok(wide.box.w > geometry.nodeGeometry({ shape: 'rounded', label: '1' }).box.w);
  });
  await test('annotation shapes put the anchor at the tip', () => {
    for (const shape of ['pin', 'bubble', 'flag', 'target']) {
      const g = geometry.nodeGeometry({ shape, label: '3' });
      assert.deepEqual(g.tip, { x: 0, y: 0 }, shape);
      assert.ok(g.annotation, shape);
    }
    const callout = geometry.nodeGeometry({ shape: 'callout', label: '3' });
    assert.ok(callout.center.x > 0 && callout.center.y < 0);
  });
  await test('connector paths are trimmed by the node radius', () => {
    const [start, end] = geometry.connectorPath(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { gapA: 10, gapB: 20 },
    );
    assert.deepEqual(start, [10, 0]);
    assert.deepEqual(end, [80, 0]);
    const elbow = geometry.connectorPath(
      { x: 0, y: 0 },
      { x: 100, y: 50 },
      { route: 'elbow', gapA: 5, gapB: 5 },
    );
    assert.deepEqual(elbow, [
      [5, 0],
      [100, 0],
      [100, 45],
    ]);
    assert.equal(
      geometry.connectorPath({ x: 0, y: 0 }, { x: 100, y: 0 }, { route: 'curved' }).length,
      3,
    );
  });
  await test('rotation transform', () => {
    const p = geometry.rotatePoint(10, 0, 90);
    assert.ok(Math.abs(p.x) < 1e-9 && Math.abs(p.y - 10) < 1e-9);
  });

  // ── Builder + scene sync (fake drawing engine) ──
  const kit = {
    convert: (skeletons) =>
      skeletons.map((s) => ({
        width: s.width ?? 0,
        height: s.height ?? 0,
        version: 1,
        isDeleted: false,
        groupIds: [],
        ...s,
        id: s.id || globalThis.crypto.randomUUID(),
      })),
    measure: (text, size) => String(text).length * size * 0.6,
    // Like the real classic marker: an ellipse of the settings' size.
    circle: ({ id, label, origin, group, data, settings }) => [
      {
        id,
        type: 'ellipse',
        x: origin.x - (settings.width || 16) / 2,
        y: origin.y - (settings.height || 16) / 2,
        width: settings.width || 16,
        height: settings.height || 16,
        groupIds: [group],
        customData: { inkdesk: { ...data, kind: 'listing' } },
      },
      {
        id: id + '-t',
        type: 'text',
        text: label,
        x: origin.x,
        y: origin.y,
        width: 8,
        height: 8,
        groupIds: [group],
        customData: { inkdesk: { kind: 'listing-label', markerId: id } },
      },
    ],
    markDeleted: (e) => ({ ...e, isDeleted: true }),
  };
  const place = (elements, id, point, group, extra = {}) => {
    const nodes = scene.sceneNodes(elements);
    const ordered = numbering.orderedNodes(nodes, group.id);
    const data = {
      groupId: group.id,
      order: numbering.appendOrder(ordered),
      number: numbering.creationNumber(ordered, group),
      presetId: group.presetId,
      createdAt: String(Date.now() + elements.length),
      stroke: { zoom: 1 },
      ...extra,
    };
    const built = scene.buildNode(kit, {
      id,
      node: data,
      group,
      label: '?',
      origin: point,
      groupElementId: id + '-g',
      settings: extra.settings || {},
    });
    return scene.syncScene([...elements, ...built], kit, { groups: { [group.id]: group } })
      .elements;
  };
  const labelsOf = (elements) =>
    scene
      .sceneNodes(elements)
      .map(
        (n) =>
          elements.find(
            (e) =>
              !e.isDeleted &&
              e.customData?.inkdesk?.kind === 'listing-label' &&
              e.customData.inkdesk.markerId === n.id,
          )?.text,
      );

  await test('classic circle preset stays ellipse + label', () => {
    const group = { id: 'g', presetId: 'circle' };
    let els = place([], 'a', { x: 10, y: 10 }, group);
    els = place(els, 'b', { x: 50, y: 10 }, group);
    els = place(els, 'c', { x: 90, y: 10 }, group);
    assert.equal(els.filter((e) => !e.isDeleted).length, 6);
    assert.deepEqual(labelsOf(els), ['1', '2', '3']);
    // Delete b → c becomes 2.
    els = els.map((e) => (e.id === 'b' || e.id === 'b-t' ? { ...e, isDeleted: true } : e));
    els = scene.syncScene(els, kit, { groups: { g: group } }).elements;
    assert.deepEqual(labelsOf(els), ['1', '2']);
  });
  await test('smart shapes: serialization round-trip keeps node data', () => {
    const group = {
      id: 'g',
      presetId: 'prefix',
      format: 'zero-padding',
      padding: 2,
      prefix: 'STEP-',
      style: {},
    };
    let els = place([], 'a', { x: 10, y: 10 }, group, { title: 'Open' });
    els = place(els, 'b', { x: 80, y: 10 }, group);
    assert.deepEqual(labelsOf(els), ['STEP-01', 'STEP-02']);
    const body = els.find((e) => e.id === 'a');
    assert.equal(body.type, 'rectangle');
    const saved = JSON.parse(JSON.stringify(els));
    const again = scene.syncScene(saved, kit, { groups: { g: group } });
    assert.equal(again.changed, false, 'a saved scene loads without changes');
    const data = saved.find((e) => e.id === 'a').customData.inkdesk;
    assert.equal(data.title, 'Open');
    assert.equal(data.groupId, 'g');
    assert.equal(data.group.prefix, 'STEP-');
  });
  await test('anchor survives moves (origin offset)', () => {
    const group = { id: 'g', presetId: 'map-pin', style: {} };
    let els = place([], 'a', { x: 100, y: 200 }, group);
    const body = els.find((e) => e.id === 'a');
    assert.deepEqual(build.nodeOrigin(body), { x: 100, y: 200 });
    const moved = { ...body, x: body.x + 30, y: body.y - 5 };
    assert.deepEqual(build.nodeOrigin(moved), { x: 130, y: 195 });
  });
  await test('connectors follow the sequence and are rebuilt after moves', () => {
    const group = { id: 'g', presetId: 'workflow', connector: 'arrow', style: {} };
    let els = place([], 'a', { x: 0, y: 0 }, group);
    els = place(els, 'b', { x: 100, y: 0 }, group);
    els = place(els, 'c', { x: 200, y: 0 }, group);
    const live = (list) =>
      list.filter((e) => !e.isDeleted && e.customData?.inkdesk?.kind === 'listing-connector');
    assert.equal(live(els).length, 2);
    assert.deepEqual(
      live(els).map((e) => [e.customData.inkdesk.from, e.customData.inkdesk.to]),
      [
        ['a', 'b'],
        ['b', 'c'],
      ],
    );
    const first = live(els)[0];
    // Move b: both connectors change, ids are kept.
    els = els.map((e) => (e.groupIds?.[0] === 'b-g' ? { ...e, y: e.y + 50 } : e));
    const synced = scene.syncScene(els, kit, { groups: { g: group } });
    assert.ok(synced.changed);
    assert.ok(live(synced.elements).some((e) => e.id === first.id));
    // Delete b: a → c.
    els = synced.elements.map((e) =>
      e.customData?.inkdesk?.markerId === 'b' || e.id === 'b' ? { ...e, isDeleted: true } : e,
    );
    els = scene.syncScene(els, kit, { groups: { g: group } }).elements;
    assert.deepEqual(
      live(els).map((e) => [e.customData.inkdesk.from, e.customData.inkdesk.to]),
      [['a', 'c']],
    );
    // Connector "none" removes them.
    els = scene.syncScene(els, kit, { groups: { g: { ...group, connector: 'none' } } }).elements;
    assert.equal(live(els).length, 0);
  });
  await test('coordinate transform: creation zoom scales node geometry', () => {
    const config = { ...presets.resolveConfig({ presetId: 'square' }, {}), style: { size: 20 } };
    const at1 = build.nodeSkeletons({
      id: 'a',
      data: {},
      config,
      label: '1',
      origin: { x: 0, y: 0 },
      group: 'g',
      scale: 1,
      measure: kit.measure,
    });
    const at2 = build.nodeSkeletons({
      id: 'a',
      data: {},
      config,
      label: '1',
      origin: { x: 0, y: 0 },
      group: 'g',
      scale: 0.5,
      measure: kit.measure,
    });
    assert.equal(at1[0].width, 20);
    assert.equal(at2[0].width, 10);
    assert.equal(at2[0].x, -5);
  });

  await test('text color from the Listing settings reaches every shape', () => {
    const style = scene.styleFrom({ textColor: '#1e1e1e', backgroundColor: '#ffec99' });
    for (const shape of presets.SHAPES) {
      const g = geometry.nodeGeometry({ shape, label: '5', style });
      assert.equal(g.primitives.find((x) => x.role === 'label').color, '#1e1e1e', shape);
    }
    // White is the automatic default: outline shapes keep a readable label.
    const auto = scene.styleFrom({
      textColor: '#ffffff',
      fillStyle: 'none',
      strokeColor: '#1971c2',
    });
    assert.equal(auto.textColor, undefined);
  });

  await test('a node resized with the handles keeps its size after renumbering', () => {
    const group = { id: 'g', presetId: 'circle' };
    let els = place([], 'a', { x: 10, y: 10 }, group);
    els = place(els, 'b', { x: 100, y: 100 }, group);
    // The editor scales b around its top-left to 2×.
    els = els.map((e) =>
      e.id === 'b' || e.customData?.inkdesk?.markerId === 'b'
        ? { ...e, width: e.width * 2, height: e.height * 2 }
        : e,
    );
    const synced = scene.syncScene(els, kit, { groups: { g: group } });
    assert.ok(synced.changed);
    let b = synced.elements.find((e) => e.id === 'b' && !e.isDeleted);
    assert.equal(b.width, 32);
    assert.equal(b.customData.inkdesk.settings.width, 32);
    assert.deepEqual(b.customData.inkdesk.built, { w: 32, h: 32 });
    assert.equal(scene.syncScene(synced.elements, kit, { groups: { g: group } }).changed, false);
    // Delete a: b is renumbered to 1 and keeps its new size.
    els = synced.elements.map((e) =>
      e.id === 'a' || e.customData?.inkdesk?.markerId === 'a' ? { ...e, isDeleted: true } : e,
    );
    els = scene.syncScene(els, kit, { groups: { g: group } }).elements;
    b = els.find((e) => e.id === 'b' && !e.isDeleted);
    assert.equal(b.width, 32);
    assert.deepEqual(labelsOf(els), ['1']);
  });
  await test('an uneven handle drag keeps the marker round', () => {
    const group = { id: 'g', presetId: 'circle' };
    let els = place([], 'a', { x: 50, y: 50 }, group, { settings: { width: 16, height: 16 } });
    // Side handle: only the width grows (3×); then an uneven corner drag.
    for (const [fx, fy, want] of [
      [3, 1, 48],
      [0.5, 0.75, 24],
    ]) {
      els = els.map((e) =>
        e.id === 'a' || e.customData?.inkdesk?.markerId === 'a'
          ? { ...e, width: e.width * fx, height: e.height * fy }
          : e,
      );
      els = scene.syncScene(els, kit, { groups: { g: group } }).elements;
      const a = els.find((e) => e.id === 'a' && !e.isDeleted);
      assert.equal(a.width, want);
      assert.equal(a.height, want, 'still a circle');
    }
  });
  await test('other shapes adopt a handle resize as their marker size', () => {
    const group = { id: 'g', presetId: 'square', style: {} };
    let els = place([], 'a', { x: 50, y: 50 }, group, { settings: { width: 16, height: 16 } });
    const before = els.find((e) => e.id === 'a');
    assert.equal(before.width, 24); // max(16, 16) + 8
    els = els.map((e) =>
      e.id === 'a' || e.customData?.inkdesk?.markerId === 'a'
        ? { ...e, width: e.width * 2, height: e.height * 2 }
        : e,
    );
    els = scene.syncScene(els, kit, { groups: { g: group } }).elements;
    const after = els.find((e) => e.id === 'a' && !e.isDeleted);
    assert.equal(after.width, 48);
    assert.equal(after.customData.inkdesk.settings.width, 40);
  });

  // ── Keyboard map ──
  const ev = (code, extra = {}) => ({ code, key: extra.key || code, ...extra });
  await test('shortcut conflicts: R is Rectangle unless Listing is in use', () => {
    assert.equal(
      keys.listingKeyAction(ev('KeyR', { key: 'r' }), { active: false, selected: 0 }),
      null,
    );
    assert.deepEqual(
      keys.listingKeyAction(ev('KeyR', { key: 'r' }), { active: true, selected: 0 }),
      { type: 'reindex' },
    );
    assert.deepEqual(
      keys.listingKeyAction(ev('KeyR', { key: 'r' }), { active: false, selected: 2 }),
      { type: 'reindex' },
    );
    assert.deepEqual(
      keys.listingKeyAction(ev('KeyN', { key: 'n' }), { active: false, selected: 0 }),
      { type: 'activate' },
    );
    assert.deepEqual(
      keys.listingKeyAction(ev('KeyN', { key: 'N', shiftKey: true }), {
        active: false,
        selected: 0,
      }),
      { type: 'new-group' },
    );
    assert.deepEqual(
      keys.listingKeyAction(ev('BracketRight', { key: ']' }), { active: true, selected: 0 }),
      { type: 'resize', delta: 2 },
    );
    assert.equal(
      keys.listingKeyAction(ev('BracketRight', { key: ']' }), { active: false, selected: 0 }),
      null,
    );
    assert.equal(
      keys.listingKeyAction(ev('Escape', { key: 'Escape' }), { active: false, selected: 1 }),
      null,
    );
    assert.deepEqual(
      keys.listingKeyAction(ev('Escape', { key: 'Escape' }), { active: true, selected: 0 }),
      { type: 'exit' },
    );
    assert.equal(
      keys.listingKeyAction(ev('Delete', { key: 'Delete' }), { active: false, selected: 1 }),
      null,
    );
  });
  await test('undo/redo and layering chords are never taken', () => {
    const state = { active: true, selected: 1 };
    assert.equal(keys.listingKeyAction(ev('KeyZ', { key: 'z', ctrlKey: true }), state), null);
    assert.equal(
      keys.listingKeyAction(ev('KeyZ', { key: 'Z', ctrlKey: true, shiftKey: true }), state),
      null,
    );
    assert.equal(
      keys.listingKeyAction(ev('BracketLeft', { key: '[', ctrlKey: true }), state),
      null,
    );
    assert.equal(keys.listingKeyAction(ev('KeyR', { key: 'r', altKey: true }), state), null);
  });
  await test('keys inside a popup belong to the popup', () => {
    const popup = { closest: (selector) => (selector.includes('[role="dialog"]') ? {} : null) };
    assert.equal(
      keys.listingKeyAction(ev('Escape', { key: 'Escape', target: popup }), {
        active: true,
        selected: 0,
      }),
      null,
    );
  });
  await test('typing in fields is isolated', () => {
    const field = { closest: (selector) => (selector.includes('input') ? {} : null) };
    for (const code of ['KeyN', 'KeyR', 'BracketLeft', 'Delete'])
      assert.equal(
        keys.listingKeyAction(ev(code, { target: field }), { active: true, selected: 1 }),
        null,
        code,
      );
  });
  await test('N and [ ] do not collide with tool shortcuts', async () => {
    const { tools, extraTools } = await import(
      pathToFileURL(path.join(__dirname, '..', 'src/features/toolbar/toolbarConfig.js')).href
    );
    const used = [...tools, ...extraTools].map(([, key]) => key.replace('⇧', '').trim());
    assert.ok(!used.includes('N'));
    assert.ok(!used.includes('['));
    assert.ok(!used.includes(']'));
  });

  console.log(`smart-listing: ${passed} passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
