// Manual CMS → Generate with AI (electron/ai-generate.cjs) with a fake
// Anthropic client: key storage, the request sent to Claude, the TOON reply
// decoded into a spec, repair rounds, errors and cancel; then the spec built
// into a manual by the renderer's builder (model/fromSpec.js) and stored the
// way the CMS stores it. No network, no real key.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');
const createAi = require('../electron/ai-generate.cjs');
const { createManualStore } = require('../electron/manuals.cjs');
const toon = require('../electron/toon.cjs');

const checks = [];
const check = (label, value) => {
  assert.ok(value, label);
  checks.push(label);
  console.log('PASS: ' + label);
};

// Fake SDK: records each request and answers from a queue of scripted replies.
function fakeSdk() {
  class APIError extends Error {}
  class AuthenticationError extends APIError {}
  class PermissionDeniedError extends APIError {}
  class RateLimitError extends APIError {}
  class BadRequestError extends APIError {}
  class APIConnectionError extends APIError {}
  class APIUserAbortError extends APIError {}
  const calls = [];
  const replies = [];
  class Anthropic {
    constructor(options = {}) {
      this.options = options;
      const client = this;
      this.beta = {
        messages: {
          stream(params, { signal } = {}) {
            calls.push({ params, options: client.options, signal });
            const reply = replies.shift();
            const stream = new EventEmitter();
            stream.finalMessage = async () => {
              if (reply.hang)
                await new Promise((_, reject) =>
                  signal.addEventListener('abort', () => reject(new APIUserAbortError('aborted'))),
                );
              if (reply.error) throw reply.error;
              for (const part of reply.parts || [reply.text]) stream.emit('text', part);
              return {
                model: params.model,
                stop_reason: reply.stop || 'end_turn',
                content: [
                  { type: 'thinking', thinking: '' },
                  { type: 'text', text: (reply.parts || [reply.text]).join('') },
                ],
                usage: { input_tokens: 1200, output_tokens: 800, cache_read_input_tokens: 1000 },
              };
            };
            return stream;
          },
        },
      };
    }
  }
  Object.assign(Anthropic, {
    APIError,
    AuthenticationError,
    PermissionDeniedError,
    RateLimitError,
    BadRequestError,
    APIConnectionError,
    APIUserAbortError,
  });
  return { Anthropic, calls, replies };
}

const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from('enc:' + Buffer.from(s).toString('hex')),
  decryptString: (b) => Buffer.from(b.toString().slice(4), 'hex').toString(),
};

(async () => {
  const { buildFromSpec, buildPageFromSpec } = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/manuals/model/fromSpec.js')).href
  );
  const { MANUAL_STYLE_LIST } = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/document/model/templates.js')).href
  );
  const P = await import(
    pathToFileURL(path.resolve(__dirname, '../src/features/document/model/aiPage.js')).href
  );
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkdesk-ai-'));
  const pdf = path.join(dir, 'source.pdf');
  fs.writeFileSync(pdf, '%PDF-1.4 fake');
  const notes = path.join(dir, 'notes.md');
  fs.writeFileSync(notes, 'Menu: File > Open');
  const sdk = fakeSdk();
  let picks = [pdf, notes];
  const ai = createAi({
    dialog: {
      showOpenDialog: async () => ({ canceled: false, filePaths: picks }),
      showSaveDialog: async () => ({ canceled: false, filePath: path.join(dir, 'out.spec.toon') }),
    },
    app: { getPath: () => dir },
    safeStorage,
    env: {},
    Anthropic: sdk.Anthropic,
    settingsPath: path.join(dir, 'ai-settings.json'),
  });

  // Settings: no key → saved key (encrypted, never returned) → removed.
  let status = await ai.status();
  check(
    'without a key the status says so and the default model is Claude Opus 5.5',
    status.keySource === 'none' && status.model === 'claude-opus-5-5',
  );
  await assert.rejects(ai.configure({ apiKey: 'hello' }), /not a Claude API key/);
  check('a value that is not a Claude API key is refused', true);
  status = await ai.configure({ apiKey: 'sk-ant-api03-TESTKEY_abcdefghijkl' });
  const saved = fs.readFileSync(path.join(dir, 'ai-settings.json'), 'utf8');
  check(
    'the key is stored encrypted and the status never contains it',
    status.keySource === 'saved' &&
      !saved.includes('TESTKEY') &&
      !JSON.stringify(status).includes('TESTKEY'),
  );
  await assert.rejects(ai.configure({ model: 'gpt-x' }), /Unknown model/);
  status = await ai.configure({ model: 'claude-sonnet-5-5' });
  check('the model can be switched to another Claude model', status.model === 'claude-sonnet-5-5');
  await ai.configure({ model: 'claude-opus-5-5' });
  const env = createAi({
    dialog: {},
    app: { getPath: () => dir },
    safeStorage,
    env: { ANTHROPIC_API_KEY: 'sk-ant-x' },
    Anthropic: sdk.Anthropic,
    settingsPath: path.join(dir, 'none.json'),
  });
  check(
    'ANTHROPIC_API_KEY is reported as the key source',
    (await env.status()).keySource === 'env',
  );

  // Sources: only files picked in the module's own dialog can be sent.
  const sources = await ai.pickSources();
  check(
    'picked sources come back as tokens with name and kind (no paths)',
    sources.length === 2 &&
      sources[0].kind === 'pdf' &&
      sources[1].kind === 'text' &&
      !JSON.stringify(sources).includes(dir),
  );
  await assert.rejects(
    ai.generate({ prompt: 'x', sources: ['not-a-token'] }),
    /no longer available/,
  );
  check('a source token the module did not hand out is refused', true);

  // One generation: the reply is a fenced TOON spec.
  const spec = { ...createAi.EXAMPLE, language: 'vi', style: MANUAL_STYLE_LIST[5].id };
  sdk.replies.push({ parts: ['```toon\n', toon.encode(spec), '\n```'] });
  const progress = [];
  const styles = MANUAL_STYLE_LIST.map((s) => ({ id: s.id, name: s.name, layout: s.layout }));
  const result = await ai.generate(
    {
      requestId: 'r1',
      prompt: 'Hướng dẫn Photo Studio',
      language: 'vi',
      size: 'compact',
      styles,
      sources: sources.map((s) => s.token),
    },
    (p) => progress.push(p),
  );
  const call = sdk.calls.at(-1);
  const p = call.params;
  check(
    'the request uses the saved key, Claude Opus 5.5, adaptive thinking and streaming-size output',
    call.options.apiKey === 'sk-ant-api03-TESTKEY_abcdefghijkl' &&
      p.model === 'claude-opus-5-5' &&
      p.thinking.type === 'adaptive' &&
      p.max_tokens === 64000,
  );
  check(
    'refusal fallbacks are on (server-side, default routing)',
    p.fallbacks === 'default' && p.betas.includes('server-side-fallback-2026-07-01'),
  );
  check(
    'the system prompt (TOON rules, example, style list) is one cached block',
    p.system.length === 1 &&
      p.system[0].cache_control?.type === 'ephemeral' &&
      p.system[0].text.includes('# TOON') &&
      p.system[0].text.includes(MANUAL_STYLE_LIST[0].id),
  );
  const content = p.messages[0].content;
  check(
    'sources go first (PDF as a document, text as a text document), then the request text',
    content[0].type === 'document' &&
      content[0].source.media_type === 'application/pdf' &&
      content[1].source.type === 'text' &&
      content[1].source.data.includes('File > Open') &&
      content[2].type === 'text' &&
      content[2].text.includes('Vietnamese') &&
      content[2].text.includes('about 5 content pages'),
  );
  check(
    'the TOON reply is unwrapped from its fence and decoded into the spec',
    result.status === 'ok' &&
      !result.toon.includes('```') &&
      JSON.stringify(result.spec) === JSON.stringify(spec),
  );
  check(
    'progress reports streamed characters, then done',
    progress.some((x) => x.stage === 'writing' && x.chars > 0) && progress.at(-1).stage === 'done',
  );
  check('token usage comes back (cached input included)', result.usage.cached === 1000);

  // The renderer builds the spec and stores it like an import.
  const built = buildFromSpec(result.spec);
  check(
    'the decoded spec builds into a manual without errors',
    built.errors.length === 0 &&
      built.manual.language === 'vi' &&
      built.manual.style === spec.style &&
      built.manual.chapters[0].pages[0].steps.length === 3 &&
      built.manual.documentBuild,
  );
  check(
    'step markup survives ([UI label] becomes a key label)',
    JSON.stringify(built.manual.chapters[0].pages[0].steps[0].richText).includes('File'),
  );
  check(
    'pages without screenshots get a warning, not an error',
    built.warnings.some((w) => /no screenshot/.test(w)),
  );
  const store = createManualStore({ root: path.join(dir, 'store'), user: 'tester' });
  const created = await store.create(built.manual);
  check(
    'the built manual is stored and listed',
    (await store.list()).some((m) => m.id === created.id && m.title === spec.title),
  );

  // Builder errors → a repair round sends the previous reply and the errors.
  const broken = { ...spec, style: 'no-such-style' };
  check(
    'an unknown style is a builder error the dialog sends back',
    buildFromSpec(broken).errors.some((e) => /style/.test(e)),
  );
  sdk.replies.push({ text: toon.encode(spec) });
  await ai.generate({
    prompt: 'x',
    repair: { previous: toon.encode(broken), errors: ['style: unknown style "no-such-style"'] },
  });
  const repair = sdk.calls.at(-1).params.messages;
  check(
    'a repair round replays the previous reply and lists the errors',
    repair.length === 3 &&
      repair[1].role === 'assistant' &&
      repair[1].content.includes('no-such-style') &&
      repair[2].content.includes('unknown style'),
  );

  // Replies that are not TOON → 'invalid' with the parse error (repairable).
  sdk.replies.push({ text: 'title: "unterminated\n' });
  const bad = await ai.generate({ prompt: 'x' });
  check(
    'a reply that does not decode comes back as invalid with the TOON error',
    bad.status === 'invalid' && /TOON syntax/.test(bad.errors[0]),
  );

  // Stop reasons and API errors.
  sdk.replies.push({ text: '', stop: 'refusal' });
  await assert.rejects(ai.generate({ prompt: 'x' }), /declined/);
  sdk.replies.push({ text: 'title: A', stop: 'max_tokens' });
  await assert.rejects(ai.generate({ prompt: 'x' }), /too long/);
  check('refusal and max_tokens stop reasons become readable errors', true);
  sdk.replies.push({ error: new sdk.Anthropic.AuthenticationError('401') });
  await assert.rejects(ai.generate({ prompt: 'x' }), /API key was not accepted/);
  sdk.replies.push({ error: new sdk.Anthropic.APIConnectionError('offline') });
  await assert.rejects(ai.generate({ prompt: 'x' }), /Cannot reach/);
  check('typed API errors map to messages (bad key, offline)', true);
  await assert.rejects(ai.generate({ prompt: '  ' }), /Describe the manual/);
  check('an empty request is refused before calling the API', true);

  // Cancel.
  sdk.replies.push({ hang: true });
  const pending = ai.generate({ requestId: 'r-stop', prompt: 'x' });
  await new Promise((r) => setTimeout(r, 10));
  check('a running request can be canceled by id', ai.cancel('r-stop') === true);
  check('a canceled request resolves as canceled', (await pending).status === 'canceled');

  // Haiku: no server-side fallback list.
  await ai.configure({ model: 'claude-haiku-5-5' });
  sdk.replies.push({ text: toon.encode(spec) });
  await ai.generate({ prompt: 'x' });
  check(
    'Claude Haiku 5.5 is called without fallbacks',
    sdk.calls.at(-1).params.fallbacks === undefined,
  );

  // The reply can be saved as a .spec.toon for the manual-master skill.
  const savedFile = await ai.saveToon({ toon: result.toon, title: 'Photo' });
  check(
    'the TOON reply can be saved and read back by the spec reader',
    savedFile.status === 'saved' &&
      toon.decode(fs.readFileSync(savedFile.filePath, 'utf8')).title === spec.title,
  );

  // Without a saved key the SDK resolves credentials itself (env / ant profile).
  await ai.configure({ apiKey: null, model: 'claude-opus-5-5' });
  sdk.replies.push({ text: toon.encode(spec) });
  await ai.generate({ prompt: 'x' });
  check(
    'with the key removed the client is built without an explicit key',
    sdk.calls.at(-1).options.apiKey === undefined && (await ai.status()).keySource === 'none',
  );

  // ── One page (document editor → Page tab) ──
  await ai.configure({ apiKey: 'sk-ant-api03-TESTKEY_abcdefghijkl', model: 'claude-opus-5-5' });
  const pageSpec = { ...createAi.PAGE_EXAMPLE };
  sdk.replies.push({ text: toon.encode(pageSpec) });
  const pageResult = await ai.generatePage({
    requestId: 'p1',
    prompt: 'Export a PDF',
    language: 'en',
    mode: 'replace',
    context: {
      documentTitle: 'Photo Studio',
      chapter: 'Sharing',
      pageName: 'Export',
      pageText: 'Old text about export',
      pages: ['Cover', 'Contents', 'Export'],
    },
  });
  const pageCall = sdk.calls.at(-1).params;
  check(
    'a page request uses the page prompt and sends the page context',
    pageCall.system[0].text.includes('ONE content page') &&
      pageCall.system[0].cache_control?.type === 'ephemeral' &&
      pageCall.messages[0].content.at(-1).text.includes('Old text about export') &&
      pageCall.messages[0].content.at(-1).text.includes('Chapter: Sharing') &&
      pageCall.messages[0].content.at(-1).text.includes('- Contents'),
  );
  check(
    'the page reply is decoded from TOON',
    pageResult.status === 'ok' && pageResult.spec.steps.length === 3,
  );
  sdk.replies.push({ text: toon.encode(pageSpec) });
  await ai.generatePage({ prompt: 'x', mode: 'new', context: { pageName: 'Export' } });
  check(
    'a new-page request asks for the page after the current one',
    sdk.calls.at(-1).params.messages[0].content.at(-1).text.includes('comes after "Export"'),
  );
  await assert.rejects(ai.generatePage({ prompt: '', mode: 'new' }), /Describe the page/);
  check('an empty new-page request is refused before calling the API', true);

  const builtPage = buildPageFromSpec(pageResult.spec, { language: 'en' });
  check(
    'the page spec passes the checks and keeps markup',
    builtPage.errors.length === 0 && builtPage.page.steps[0] === 'Click [Export] on the toolbar.',
  );
  check(
    'page checks catch a missing title, no steps and a bad note kind',
    buildPageFromSpec({ steps: [], notes: [{ kind: 'tip', text: 'x' }] }).errors.length === 3,
  );
  check(
    'more than 8 steps is an error (repairable)',
    buildPageFromSpec({ title: 'T', steps: Array(9).fill('Click [A].') }).errors.some((e) =>
      /at most 8/.test(e),
    ),
  );

  const style = MANUAL_STYLE_LIST[3].id;
  const items = P.pageContentItems(builtPage.page, { style, language: 'ja', top: 120 });
  check(
    'page content: intro, numbered steps and labelled notes from the given top, top to bottom',
    items.length === 3 &&
      items[0].y === 120 &&
      items[1].text.startsWith('1. Click [Export]') &&
      items[1].text.includes('\n3. ') &&
      items[2].text.startsWith('メモ') &&
      items.every((it, i) => i === 0 || it.y > items[i - 1].y),
  );
  const fresh = P.newPageItems(builtPage.page, { style, language: 'en' });
  check(
    'a new page uses the style content page with a screenshot frame and no {{steps}} field',
    fresh.some((it) => it.kind === 'text' && it.text === '{{section.title}}') &&
      fresh.some((it) => it.kind === 'placeholder') &&
      !fresh.some((it) => it.text === '{{steps}}') &&
      fresh.every((it) => it.y + (it.h || 0) <= 297),
  );
  const shot = fresh.find((it) => it.kind === 'placeholder');
  const stepsItem = fresh.find((it) => it.kind === 'text' && /^1\. /.test(it.text));
  check('steps start below the screenshot frame', stepsItem.y >= shot.y + shot.h);
  const tree = [
    {
      id: 'c1',
      type: 'chapter',
      title: 'C',
      pageId: 'p1',
      children: [
        { id: 's1', type: 'section', title: 'A', pageId: 'p2', children: [] },
        { id: 's2', type: 'section', title: 'B', pageId: 'p3', children: [] },
      ],
    },
  ];
  const node = { id: 'n', type: 'section', title: 'New', pageId: 'p9', children: [] };
  check(
    'a new section goes right after the current page section',
    P.addSectionAfter(tree, { chapter: { id: 'c1' }, section: { id: 's1' } }, node)[0]
      .children.map((n) => n.id)
      .join() === 's1,n,s2',
  );
  check(
    'after a chapter opener it becomes the chapter first section',
    P.addSectionAfter(tree, { chapter: { id: 'c1' } }, node)[0].children[0].id === 'n',
  );
  check(
    'without a chapter it goes at the end',
    P.addSectionAfter(tree, {}, node).at(-1).id === 'n',
  );
  check(
    'rewriting a page renames its section',
    P.renameSectionOf(tree, 'p3', 'Renamed')[0].children[1].title === 'Renamed',
  );
  const els = [
    { id: 'a', type: 'text', frameId: 'p2', y: 50, x: 0, text: 'Second' },
    { id: 'b', type: 'text', frameId: 'p2', y: 10, x: 0, text: 'First' },
    { id: 'c', type: 'text', frameId: 'p2', y: 5, x: 0, text: '{{section.title}}' },
    { id: 'd', type: 'text', frameId: 'p3', y: 5, x: 0, text: 'Other page' },
    { id: 'e', type: 'text', frameId: 'p2', y: 1, x: 0, text: 'Gone', isDeleted: true },
  ];
  check(
    'the page text sent for a rewrite is the page own text, top to bottom, without fields',
    P.pageTextOf(els, 'p2') === 'First\nSecond',
  );
  check(
    'the image bottom (mm) decides where rewritten text starts',
    P.imagesBottomMm(
      [{ type: 'image', frameId: 'p2', y: 100 + 40 * 4, height: 80 * 4 }],
      { id: 'p2', y: 100 },
      4,
    ) === 120 && P.imagesBottomMm([], { id: 'p2', y: 0 }, 4) === null,
  );

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${checks.length} AI generate checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
