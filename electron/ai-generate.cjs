// Manual CMS → Generate with AI (main process). The CMS sends a request (what
// the manual is about, language, size, optional style, optional source files
// the user picked here); this module asks Claude for a manual spec written in
// TOON (electron/toon.cjs), checks that the reply decodes, and sends back the
// TOON text and the decoded spec. The renderer builds the manual from the spec
// (src/features/manuals/model/fromSpec.js, the same builder as the
// manual-master skill) and adds it like an import; when the builder reports
// errors it asks again with `repair` (the previous reply + the errors).
//
// The API key is the user's: saved encrypted with Electron safeStorage in
// <userData>/ai-settings.json, or taken from ANTHROPIC_API_KEY. It never goes
// to the renderer. Source files are read only from paths this module handed
// out from its own open dialog (tokens), never from renderer-supplied paths.
//
// Factory-injected (dialog, safeStorage, fs, Anthropic, ...) for tests.
const path = require('node:path');
const crypto = require('node:crypto');
const toon = require('./toon.cjs');

const DEFAULT_MODEL = 'claude-opus-5-5';
const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
const MAX_TOKENS = 64000;
const MAX_PROMPT = 20000;
const MAX_SOURCES = 5;
const MAX_PDF = 30 * 1024 * 1024; // the API takes 32 MB per request
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_TEXT = 400 * 1024;
const SOURCE_KIND = {
  '.pdf': 'pdf',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.txt': 'text',
  '.md': 'text',
  '.csv': 'text',
  '.toon': 'text',
  '.json': 'text',
};
const IMAGE_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const LANGUAGE_NAME = { ja: 'Japanese', en: 'English', vi: 'Vietnamese' };
const SIZES = {
  compact: 'about 5 content pages',
  standard: 'about 10 to 20 content pages',
  full: '20 or more content pages',
};

// The example in the prompt is encoded by our own encoder, so the syntax the
// model copies is exactly what toon.decode reads.
const EXAMPLE = {
  title: 'Photo Studio',
  subtitle: 'Basic operation guide',
  product: 'Photo Studio Pro',
  version: '2.1',
  releaseDate: '2026-12-01',
  publisher: 'Example Inc.',
  language: 'en',
  introText: 'This guide explains the basic operations of Photo Studio.',
  style: 'swiss-grid-systems',
  cover: 'jpCoverBand',
  frontMatter: ['jpReadingGuide'],
  chapterPages: true,
  backMatter: ['jpTroubleshooting', 'jpSpecs', 'jpSupport'],
  troubleshooting: [
    ['The photo does not open', 'The file format is\nnot supported', 'Convert it to\nJPEG or PNG.'],
  ],
  specs: [
    ['OS', 'Windows 11 / 10 (64-bit)'],
    ['Memory', '8 GB or more'],
  ],
  variables: { 'document.code': 'PS-0210', 'support.url': 'https://example.com/support' },
  chapters: [
    {
      title: 'Getting started',
      sectionGroup: 'Basics',
      pages: [
        {
          title: 'Open a photo',
          intro: 'Open a photo from your computer to start editing.',
          steps: [
            'Click [File] on the menu bar.',
            'Click [Open], select the photo and click [OK].',
            'The photo opens in the editor.',
          ],
          notes: [{ kind: 'hint', text: 'Press [Ctrl] + [O] to open a photo quickly.' }],
        },
      ],
    },
  ],
};

const TOON_RULES = `# TOON
The JSON data model written with 2-space indentation instead of braces:
- \`key: value\`; nested objects indent their fields one level;
- primitive arrays inline with their length: \`frontMatter[2]: jpReadingGuide,jpSafety\`;
- arrays of objects or of arrays as lists: \`chapters[3]:\` then one \`- \` item per
  element; an object item puts its first field on the \`- \` line and its other
  fields indented to line up with it; an array item is \`- [N]: a,b,c\`;
  a long string array may also be a list of \`- "text"\` items;
- objects that share the same primitive fields may be a table:
  \`notes[2]{kind,text}:\` then one comma-separated row per object;
- [N] must equal the real number of elements;
- quote a string with "..." when it is empty, has leading/trailing spaces, looks
  like a number/true/false/null, starts with "-", or contains : , " \\ [ ] { }
  or a line break; inside quotes escape \\\\ \\" \\n \\t. UI labels like [OK]
  contain brackets, so step texts with labels must be quoted.`;

const WRITING_RULES = `# Writing rules
- One page = one task; the page title names the task, not a screen.
- Chapters in the order a new user meets the tasks: start / set up -> everyday
  tasks -> settings -> troubleshooting.
- 2 to 8 steps per page; split longer tasks into two pages with their own titles.
- One action per step, at most two sentences; ja ≤ 80 characters, en/vi ≤ 160.
  ja: です・ます調 ending in 。 ; en: imperative ending in a period;
  vi: short imperative sentences.
- UI labels and keys exactly as named, in [ ]: [Save], [Ctrl]. **bold** only for a
  value the reader types or a defined term. No other Markdown.
- A final unmarked step may state the result ("The file opens.").
- Notes: warning = data loss / irreversible / safety, on the page of the step it
  guards; hint = shortcuts; note = conditions and limits. ≤ 2 sentences each,
  never repeating a step.
- Use one term per concept and the same verb for the same action throughout.
- Never invent product facts. Take menu names, labels, limits and versions from
  the request and the attached sources. When a fact is missing, write the step
  generically rather than guessing a label, and leave version, publisher and
  variables out unless they were given.`;

const SYSTEM = `You write operation manuals (取扱説明書 style) for InkDesk's Manual CMS.
Your reply is imported directly: reply with ONE manual spec in TOON and nothing
else - no Markdown fences, no explanation before or after.

${TOON_RULES}

Example (format only - never copy its content):
${toon.encode(EXAMPLE)}

# Spec fields
- language (required): ja, en or vi. title (required). subtitle, product, version,
  releaseDate (YYYY-MM-DD), publisher, introText: cover texts.
- support: back page text (markup). accentColor: #RRGGBB (optional).
- style: one style id from the style list below.
- cover: jpCover, jpCoverBand or jpCoverMinimal.
- frontMatter: any of jpReadingGuide, jpSafety, jpPartNames, jpQuickStart.
- chapterPages: true adds a chapter opener before each chapter.
- backMatter: any of jpTroubleshooting, jpSpecs, jpRevision, jpSupport, jpBackCover.
- troubleshooting: rows of [symptom, cause, remedy], at most 9, "\\n" breaks a
  cell; only with jpTroubleshooting in backMatter.
- specs: rows of [key, value], at most 14; only with jpSpecs in backMatter.
- variables: {"document.code", "support.url", "support.email", "support.phone",
  "support.hours"} - only values the user gave.
- chapters (required, at least one): title, optional sectionGroup, pages.
- pages: title (the task the reader finishes), intro (one sentence),
  steps (strings), notes ({kind: hint | warning | note, text}).
  No screenshots, markers or layouts: the user captures screenshots later.

${WRITING_RULES}`;

// One page for the document editor's Page tab (Generate page with AI).
const PAGE_EXAMPLE = {
  title: 'Export a PDF',
  intro: 'Save the open manual as a PDF file to share or print.',
  steps: [
    'Click [Export] on the toolbar.',
    'Select [PDF] and click [Save].',
    'The PDF file is saved.',
  ],
  notes: [{ kind: 'note', text: 'Pages hidden in the page list are not exported.' }],
};

const PAGE_SYSTEM = `You write ONE content page of an operation manual (取扱説明書 style)
in InkDesk's document editor. The page is inserted directly: reply with ONE page
object in TOON and nothing else - no Markdown fences, no explanation.

${TOON_RULES}

Example (format only - never copy its content):
${toon.encode(PAGE_EXAMPLE)}

# Page fields
- title (required): the task the reader finishes on this page.
- intro: one sentence, what the page achieves.
- steps (required, 2 to 8 strings): numbered steps in order.
- notes: {kind: hint | warning | note, text}, 0 to 3.
No screenshots or markers: the user adds screenshots on the canvas.

${WRITING_RULES}`;

/** Strips a Markdown fence or stray text around the TOON the model returned. */
function extractToon(text) {
  let t = String(text || '').replace(/^﻿/, '');
  const fence = /```[a-zA-Z]*\s*\n([\s\S]*?)\n\s*```/.exec(t);
  if (fence) t = fence[1];
  return t.replace(/^\s*\n/, '').replace(/\s+$/, '') + '\n';
}

/** Request from the renderer → a clean object (strings cut, lists capped). */
function normalizeRequest(r = {}) {
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const styles = Array.isArray(r.styles)
    ? r.styles
        .filter((s) => s && typeof s.id === 'string' && /^[a-z0-9-]{1,80}$/.test(s.id))
        .slice(0, 200)
        .map((s) => ({
          id: s.id,
          name: str(s.name, 80),
          layout: str(s.layout, 20),
          dark: s.dark === true,
        }))
    : [];
  return {
    requestId: str(r.requestId, 64),
    prompt: str(r.prompt, MAX_PROMPT).trim(),
    language: ['ja', 'en', 'vi'].includes(r.language) ? r.language : 'ja',
    size: SIZES[r.size] ? r.size : 'standard',
    style: /^[a-z0-9-]{1,80}$/.test(r.style || '') ? r.style : '',
    sources: Array.isArray(r.sources)
      ? r.sources.filter((s) => typeof s === 'string').slice(0, MAX_SOURCES)
      : [],
    styles,
    repair:
      r.repair && typeof r.repair.previous === 'string'
        ? {
            previous: r.repair.previous.slice(0, 400000),
            errors: (Array.isArray(r.repair.errors) ? r.repair.errors : [])
              .map((e) => str(e, 400))
              .slice(0, 60),
          }
        : null,
  };
}

/** The style list part of the system prompt (stable per app version → cached). */
function styleCatalog(styles) {
  if (!styles.length) return '';
  return (
    '\n\n# Style list (id | name | layout | light/dark)\n' +
    styles
      .map((s) => `${s.id} | ${s.name} | ${s.layout} | ${s.dark ? 'dark' : 'light'}`)
      .join('\n') +
    '\nPick the style that fits the product and audience; prefer light styles for print.'
  );
}

function userText(req) {
  const lines = [
    `Write a manual in ${LANGUAGE_NAME[req.language]} (language: ${req.language}).`,
    `Size: ${SIZES[req.size]}.`,
    req.style ? `Use style: ${req.style}.` : 'Choose the style from the style list.',
    req.sources.length ? 'Use the attached sources as the facts for the manual.' : '',
    '',
    'What the manual is about:',
    req.prompt,
  ];
  return lines.filter((l, i) => l || i === 4).join('\n');
}

/** Page request (document editor) → a clean object. */
function normalizePageRequest(r = {}) {
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const c = r.context && typeof r.context === 'object' ? r.context : {};
  const base = normalizeRequest(r);
  return {
    ...base,
    mode: r.mode === 'replace' ? 'replace' : 'new',
    context: {
      documentTitle: str(c.documentTitle, 300),
      product: str(c.product, 200),
      chapter: str(c.chapter, 300),
      pageName: str(c.pageName, 300),
      pageText: str(c.pageText, 12000),
      pages: (Array.isArray(c.pages) ? c.pages : []).map((x) => str(x, 200)).slice(0, 200),
    },
  };
}

function pageUserText(req) {
  const c = req.context;
  const lines = [
    `Write the page in ${LANGUAGE_NAME[req.language]} (language: ${req.language}).`,
    c.documentTitle && `Manual: ${c.documentTitle}${c.product ? ` (${c.product})` : ''}`,
    c.chapter && `Chapter: ${c.chapter}`,
    c.pages.length && `Pages of the manual, in order:\n${c.pages.map((t) => `- ${t}`).join('\n')}`,
    req.mode === 'replace'
      ? `Rewrite this page${c.pageName ? ` ("${c.pageName}")` : ''}. Its current text:\n${c.pageText || '(empty)'}`
      : `Write a new page that comes after "${c.pageName || 'the current page'}".`,
    req.sources.length && 'Use the attached sources as the facts for the page.',
    '',
    'What the page should cover:',
    req.prompt || '(see the current text and sources)',
  ];
  return lines.filter((l) => l || l === '').join('\n');
}

function friendlyError(error, Anthropic) {
  if (Anthropic && error instanceof Anthropic.APIUserAbortError) return 'canceled';
  if (Anthropic && error instanceof Anthropic.AuthenticationError)
    return 'The API key was not accepted. Check it in the AI settings.';
  if (Anthropic && error instanceof Anthropic.PermissionDeniedError)
    return 'This API key may not use the selected model.';
  if (Anthropic && error instanceof Anthropic.RateLimitError)
    return 'Too many requests right now. Wait a moment and try again.';
  if (Anthropic && error instanceof Anthropic.BadRequestError)
    return `The request was rejected: ${error.message}`;
  if (Anthropic && error instanceof Anthropic.APIConnectionError)
    return 'Cannot reach the Claude API. Check the internet connection.';
  if (Anthropic && error instanceof Anthropic.APIError)
    return `Claude API error ${error.status ?? ''}: ${error.message}`.trim();
  return error?.message || String(error);
}

module.exports = function createAiGenerate({
  dialog,
  app,
  safeStorage,
  fs = require('node:fs/promises'),
  env = process.env,
  Anthropic = require('@anthropic-ai/sdk').default,
  parentWindow = () => null,
  settingsPath = app ? path.join(app.getPath('userData'), 'ai-settings.json') : null,
}) {
  const picked = new Map(); // token → { path, name, size, kind }
  const running = new Map(); // requestId → AbortController

  async function readSettings() {
    try {
      const data = JSON.parse(await fs.readFile(settingsPath, 'utf8'));
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }
  async function writeSettings(data) {
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    await fs.writeFile(settingsPath, JSON.stringify(data, null, 1), 'utf8');
  }
  async function savedKey() {
    const { apiKey } = await readSettings();
    if (!apiKey || !safeStorage?.isEncryptionAvailable?.()) return '';
    try {
      return safeStorage.decryptString(Buffer.from(apiKey, 'base64'));
    } catch {
      return '';
    }
  }

  /** What the dialog shows: where the key comes from (never the key) and the model. */
  async function status() {
    const settings = await readSettings();
    const saved = !!(await savedKey());
    return {
      keySource: saved ? 'saved' : env.ANTHROPIC_API_KEY ? 'env' : 'none',
      canSaveKey: !!safeStorage?.isEncryptionAvailable?.(),
      model: MODELS.includes(settings.model) ? settings.model : DEFAULT_MODEL,
      models: MODELS,
    };
  }

  /** { apiKey?: string | null, model?: string } → status. null / '' removes the saved key. */
  async function configure(update = {}) {
    const settings = await readSettings();
    if (update.model !== undefined) {
      if (!MODELS.includes(update.model)) throw new Error('Unknown model');
      settings.model = update.model;
    }
    if (update.apiKey !== undefined) {
      const key = typeof update.apiKey === 'string' ? update.apiKey.trim() : '';
      if (!key) delete settings.apiKey;
      else {
        if (!/^sk-ant-[A-Za-z0-9_-]{10,}$/.test(key))
          throw new Error('This is not a Claude API key');
        if (!safeStorage?.isEncryptionAvailable?.())
          throw new Error('Windows cannot encrypt the key here; set ANTHROPIC_API_KEY instead');
        settings.apiKey = safeStorage.encryptString(key).toString('base64');
      }
    }
    await writeSettings(settings);
    return status();
  }

  /** Open dialog for source material → [{ token, name, size, kind }]. */
  async function pickSources() {
    const result = await dialog.showOpenDialog(parentWindow(), {
      defaultPath: app?.getPath?.('documents'),
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Sources (PDF, text, images)',
          extensions: ['pdf', 'txt', 'md', 'csv', 'toon', 'json', 'png', 'jpg', 'jpeg'],
        },
      ],
    });
    if (result.canceled) return [];
    const out = [];
    for (const file of (result.filePaths || []).slice(0, MAX_SOURCES)) {
      const ext = path.extname(file).toLowerCase();
      const kind = SOURCE_KIND[ext];
      if (!kind) continue;
      const { size } = await fs.stat(file);
      const limit = kind === 'pdf' ? MAX_PDF : kind === 'image' ? MAX_IMAGE : MAX_TEXT;
      if (size > limit)
        throw new Error(
          `${path.basename(file)} is too large (max ${Math.round(limit / 1048576)} MB)`,
        );
      const token = crypto.randomBytes(12).toString('hex');
      picked.set(token, { path: file, name: path.basename(file), size, kind, ext });
      out.push({ token, name: path.basename(file), size, kind });
    }
    return out;
  }

  async function sourceBlocks(tokens) {
    const blocks = [];
    for (const token of tokens) {
      const source = picked.get(token);
      if (!source) throw new Error('A source file is no longer available; add it again');
      const bytes = await fs.readFile(source.path);
      if (source.kind === 'pdf')
        blocks.push({
          type: 'document',
          title: source.name,
          source: { type: 'base64', media_type: 'application/pdf', data: bytes.toString('base64') },
        });
      else if (source.kind === 'image')
        blocks.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: IMAGE_MIME[source.ext],
            data: bytes.toString('base64'),
          },
        });
      else
        blocks.push({
          type: 'document',
          title: source.name,
          source: { type: 'text', media_type: 'text/plain', data: bytes.toString('utf8') },
        });
    }
    return blocks;
  }

  /**
   * One streamed request whose reply must be a TOON object.
   * → { status: 'ok', toon, spec, model, usage } | { status: 'invalid', toon, errors }
   *   | { status: 'canceled' }
   */
  async function ask({ requestId, system, firstTurn, repair, onProgress, what }) {
    const settings = await status();
    const key = await savedKey();
    // No saved key: the SDK reads ANTHROPIC_API_KEY or an `ant auth login` profile.
    const client = key ? new Anthropic({ apiKey: key }) : new Anthropic();
    const messages = [{ role: 'user', content: firstTurn }];
    if (repair) {
      messages.push({ role: 'assistant', content: repair.previous });
      messages.push({
        role: 'user',
        content:
          `The manual checker rejected that ${what}:\n` +
          repair.errors.map((e) => `- ${e}`).join('\n') +
          `\nReply with the whole corrected ${what} in TOON, nothing else.`,
      });
    }

    const controller = new AbortController();
    const id = requestId || crypto.randomBytes(6).toString('hex');
    running.set(id, controller);
    onProgress({ stage: 'request', chars: 0 });
    try {
      const stream = client.beta.messages.stream(
        {
          model: settings.model,
          max_tokens: MAX_TOKENS,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'medium' },
          // On a policy decline the API re-runs the request on a fallback model.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: settings.model === 'claude-haiku-5-5' ? undefined : 'default',
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages,
        },
        { signal: controller.signal },
      );
      let chars = 0;
      stream.on('text', (delta) => {
        chars += delta.length;
        onProgress({ stage: 'writing', chars });
      });
      const message = await stream.finalMessage();
      if (message.stop_reason === 'refusal')
        throw new Error(`Claude declined to write this ${what}. Rephrase the request.`);
      if (message.stop_reason === 'max_tokens')
        throw new Error(`The ${what} is too long for one reply. Ask for less.`);
      const text = message.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('');
      const toonText = extractToon(text);
      let spec;
      try {
        spec = toon.decode(toonText);
      } catch (error) {
        // Let the renderer run a repair round with the decode error.
        return { status: 'invalid', toon: toonText, errors: [`TOON syntax: ${error.message}`] };
      }
      if (!spec || typeof spec !== 'object' || Array.isArray(spec))
        return { status: 'invalid', toon: toonText, errors: ['The reply is not a TOON object'] };
      onProgress({ stage: 'done', chars });
      return {
        status: 'ok',
        toon: toonText,
        spec,
        model: message.model,
        usage: {
          input: message.usage?.input_tokens ?? 0,
          output: message.usage?.output_tokens ?? 0,
          cached: message.usage?.cache_read_input_tokens ?? 0,
        },
      };
    } catch (error) {
      const text = friendlyError(error, Anthropic);
      if (text === 'canceled' || controller.signal.aborted) return { status: 'canceled' };
      throw new Error(text);
    } finally {
      running.delete(id);
    }
  }

  /** A whole manual (Manual list → Generate with AI); the reply is a manual spec. */
  async function generate(request, onProgress = () => {}) {
    const req = normalizeRequest(request);
    if (!req.prompt && !req.sources.length && !req.repair)
      throw new Error('Describe the manual or add a source file');
    return ask({
      requestId: req.requestId,
      system: SYSTEM + styleCatalog(req.styles),
      firstTurn: [...(await sourceBlocks(req.sources)), { type: 'text', text: userText(req) }],
      repair: req.repair,
      onProgress,
      what: 'manual',
    });
  }

  /** One page (document editor → Page tab); the reply is { title, intro, steps, notes }. */
  async function generatePage(request, onProgress = () => {}) {
    const req = normalizePageRequest(request);
    if (!req.prompt && !req.sources.length && !req.repair && !req.context.pageText)
      throw new Error('Describe the page or add a source file');
    return ask({
      requestId: req.requestId,
      system: PAGE_SYSTEM,
      firstTurn: [...(await sourceBlocks(req.sources)), { type: 'text', text: pageUserText(req) }],
      repair: req.repair,
      onProgress,
      what: 'page',
    });
  }

  function cancel(requestId) {
    const controller = running.get(String(requestId));
    if (controller) controller.abort();
    return !!controller;
  }

  /** Save the generated TOON spec (for the manual-master skill or a later edit). */
  async function saveToon({ toon: text, title } = {}) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Nothing to save');
    const base =
      String(title || 'manual')
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
        .trim()
        .slice(0, 100) || 'manual';
    const result = await dialog.showSaveDialog(parentWindow(), {
      defaultPath: path.join(app?.getPath?.('documents') || '', `${base}.spec.toon`),
      filters: [{ name: 'TOON', extensions: ['toon'] }],
    });
    if (result.canceled || !result.filePath) return { status: 'canceled' };
    await fs.writeFile(result.filePath, text, 'utf8');
    return { status: 'saved', filePath: result.filePath };
  }

  return { status, configure, pickSources, generate, generatePage, cancel, saveToon };
};

module.exports.extractToon = extractToon;
module.exports.normalizeRequest = normalizeRequest;
module.exports.SYSTEM = SYSTEM;
module.exports.EXAMPLE = EXAMPLE;
module.exports.PAGE_EXAMPLE = PAGE_EXAMPLE;
module.exports.PAGE_SYSTEM = PAGE_SYSTEM;
module.exports.DEFAULT_MODEL = DEFAULT_MODEL;
