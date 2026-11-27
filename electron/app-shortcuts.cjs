const fs = require('node:fs/promises');
const path = require('node:path');
const { t } = require('./i18n.cjs');

// User-configurable global shortcuts for the overlay itself (Live Zoom keeps its
// own set in live-integration.cjs). Accelerators use Electron syntax and are
// persisted in userData/app-shortcuts.json.
const DEFAULTS = {
  show: 'F11',
  restore: 'Shift+F11',
  clearAll: 'Control+F11',
  drawToggle: 'CommandOrControl+Alt+T',
  drawOn: 'CommandOrControl+Alt+D',
  hide: 'Escape',
};
// Labels follow the current UI language (see i18n.cjs).
const label = (action) => t('shortcut.' + action);
const labels = () =>
  Object.fromEntries(Object.keys(DEFAULTS).map((action) => [action, label(action)]));
const MODIFIERS = {
  commandorcontrol: 'ctrl',
  cmdorctrl: 'ctrl',
  control: 'ctrl',
  ctrl: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  super: 'super',
  meta: 'super',
  command: 'super',
  cmd: 'super',
};
const KEY =
  /^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Escape|Space|Tab|Backspace|Delete|Insert|Enter|Up|Down|Left|Right|Home|End|PageUp|PageDown|Pause|num[0-9]|numadd|numsub|nummult|numdiv|numdec|Plus|[-=[\];',./\\`])$/;
// In-app editor shortcuts that a global registration would steal.
const RESERVED = [
  'ctrl+z',
  'ctrl+shift+z',
  'ctrl+s',
  'ctrl+o',
  'ctrl+y',
  'ctrl+c',
  'ctrl+v',
  'ctrl+x',
  'ctrl+a',
];

function parse(accelerator) {
  if (typeof accelerator !== 'string' || !accelerator || accelerator.length > 80)
    throw new Error(t('sc.invalid', { key: String(accelerator) }));
  const parts = accelerator.split('+'),
    key = parts.pop(),
    mods = parts.map((part) => MODIFIERS[part.toLowerCase()]);
  if (!key || mods.some((mod) => !mod)) throw new Error(t('sc.invalid', { key: accelerator }));
  if (new Set(mods).size !== mods.length)
    throw new Error(t('sc.dupModifier', { key: accelerator }));
  const name = key === 'Esc' ? 'Escape' : key === 'Return' ? 'Enter' : key;
  if (!KEY.test(name)) throw new Error(t('sc.unsupported', { key }));
  return { mods, key: name };
}
// Canonical form for comparisons: sorted modifiers, lower-case key.
function normalize(accelerator) {
  const { mods, key } = parse(accelerator);
  return [...mods.sort(), key.toLowerCase()].join('+');
}
function validate(action, accelerator, taken) {
  const { mods, key } = parse(accelerator);
  const functionKey = /^F\d+$/.test(key) || key === 'Pause';
  const strong = mods.some((mod) => mod !== 'shift');
  // Without Ctrl/Alt/Win a global hotkey would break normal typing everywhere.
  if (!strong && !functionKey && !(action === 'hide' && key === 'Escape' && !mods.length))
    throw new Error(t('sc.needModifier', { esc: action === 'hide' ? ', Esc' : '' }));
  const value = normalize(accelerator);
  if (RESERVED.includes(value)) throw new Error(t('sc.reserved'));
  const clash = taken.find((item) => item.value === value);
  if (clash) throw new Error(t('sc.duplicate', { label: clash.label }));
}
// Electron accelerator for a keyboard input (before-input-event).
function fromInput(input) {
  const code = input.code || '';
  let key = /^Key[A-Z]$/.test(code)
    ? code.slice(3)
    : /^Digit\d$/.test(code)
      ? code.slice(5)
      : /^F\d+$/.test(code)
        ? code
        : {
            Escape: 'Escape',
            Space: 'Space',
            Tab: 'Tab',
            Enter: 'Enter',
            NumpadEnter: 'Enter',
            Backspace: 'Backspace',
            Delete: 'Delete',
            Insert: 'Insert',
            ArrowUp: 'Up',
            ArrowDown: 'Down',
            ArrowLeft: 'Left',
            ArrowRight: 'Right',
            Home: 'Home',
            End: 'End',
            PageUp: 'PageUp',
            PageDown: 'PageDown',
            Pause: 'Pause',
          }[code];
  if (!key && /^Numpad\d$/.test(code)) key = 'num' + code.slice(6);
  if (!key) return null;
  return [
    input.control && 'Control',
    input.alt && 'Alt',
    input.shift && 'Shift',
    input.meta && 'Super',
    key,
  ]
    .filter(Boolean)
    .join('+');
}

module.exports = function createAppShortcuts({
  app,
  globalShortcut,
  handlers,
  otherShortcuts = () => [],
  onChange = () => {},
}) {
  const file = path.join(app.getPath('userData'), 'app-shortcuts.json');
  let config = { ...DEFAULTS },
    suspended = false,
    hideWanted = false,
    hideRegistered = null,
    conflicts = [];
  const registered = new Map();

  const takenBy = (action) => [
    ...Object.entries(config)
      .filter(([other]) => other !== action)
      .map(([other, value]) => ({ value: normalize(value), label: label(other) })),
    ...otherShortcuts()
      .map(({ accelerator, label }) => {
        try {
          return { value: normalize(accelerator), label };
        } catch {
          return null;
        }
      })
      .filter(Boolean),
  ];
  function registerAction(action) {
    if (suspended || action === 'hide' || registered.has(action)) return true;
    const accelerator = config[action];
    if (!globalShortcut.register(accelerator, handlers[action])) return false;
    registered.set(action, accelerator);
    return true;
  }
  function unregisterAction(action) {
    const accelerator = registered.get(action);
    if (accelerator) globalShortcut.unregister(accelerator);
    registered.delete(action);
  }
  function registerHide() {
    hideWanted = true;
    if (suspended) return true;
    if (hideRegistered === config.hide) return true;
    if (hideRegistered) globalShortcut.unregister(hideRegistered);
    hideRegistered = globalShortcut.register(config.hide, handlers.hide) ? config.hide : null;
    return Boolean(hideRegistered);
  }
  function unregisterHide(keepWanted = false) {
    if (!keepWanted) hideWanted = false;
    if (hideRegistered) globalShortcut.unregister(hideRegistered);
    hideRegistered = null;
  }
  function registerAll() {
    conflicts = Object.keys(config)
      .filter((action) => action !== 'hide' && !registerAction(action))
      .map((action) => config[action]);
    if (hideWanted && !registerHide()) conflicts.push(config.hide);
    return conflicts;
  }
  const state = () => ({
    config: { ...config },
    defaults: { ...DEFAULTS },
    labels: labels(),
    conflicts: [...conflicts],
    suspended,
  });
  return {
    DEFAULTS,
    state,
    get: (action) => config[action],
    async load() {
      try {
        const stored = JSON.parse(await fs.readFile(file, 'utf8'));
        for (const action of Object.keys(DEFAULTS)) {
          if (typeof stored?.[action] !== 'string') continue;
          try {
            validate(action, stored[action], takenBy(action));
            config[action] = stored[action];
          } catch (error) {
            console.warn('Ignoring stored shortcut', action, error.message);
          }
        }
      } catch {}
      return state();
    },
    registerAll,
    registerHide,
    unregisterHide,
    // Re-arm the reopen key if another app released/stole it meanwhile.
    ensureShow() {
      if (suspended) return;
      if (!globalShortcut.isRegistered(config.show)) {
        registered.delete('show');
        registerAction('show');
      }
    },
    // While the renderer records a new key, every app hotkey is released so
    // the pressed keys reach the recorder instead of firing actions.
    suspend(value) {
      if (value === suspended) return state();
      if (value) {
        for (const action of [...registered.keys()]) unregisterAction(action);
        unregisterHide(true);
        suspended = true;
      } else {
        suspended = false;
        registerAll();
      }
      onChange(state());
      return state();
    },
    isSuspended: () => suspended,
    async set(action, accelerator) {
      if (!(action in DEFAULTS)) throw new Error('Unknown shortcut action');
      accelerator = accelerator == null ? DEFAULTS[action] : accelerator;
      validate(action, accelerator, takenBy(action));
      const previous = config[action];
      if (normalize(previous) === normalize(accelerator)) {
        config[action] = accelerator;
      } else {
        // Probe availability without firing anything.
        if (!globalShortcut.register(accelerator, () => {}))
          throw new Error(t('sc.busy', { key: accelerator }));
        globalShortcut.unregister(accelerator);
        if (action === 'hide') {
          const wanted = hideWanted;
          unregisterHide();
          config[action] = accelerator;
          if (wanted) registerHide();
        } else {
          unregisterAction(action);
          config[action] = accelerator;
          if (!registerAction(action)) {
            config[action] = previous;
            registerAction(action);
            throw new Error(t('sc.registerFailed', { key: accelerator }));
          }
        }
      }
      await fs.writeFile(file, JSON.stringify(config, null, 2));
      conflicts = conflicts.filter((value) => value !== previous);
      onChange(state());
      return state();
    },
    // Does this keyboard input (before-input-event) match an action's key?
    matchesInput(action, input) {
      const accelerator = fromInput(input);
      if (!accelerator) return false;
      try {
        return normalize(accelerator) === normalize(config[action]);
      } catch {
        return false;
      }
    },
    dispose() {
      for (const action of [...registered.keys()]) unregisterAction(action);
      unregisterHide();
    },
  };
};
module.exports.DEFAULTS = DEFAULTS;
module.exports.normalize = normalize;
