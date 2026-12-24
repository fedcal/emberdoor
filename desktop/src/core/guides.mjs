/**
 * The integration guides: the only place that knows the format of their file, `integrations.v1`.
 *
 * The content is written once, in plugins/foundry-core/data/integrations.json, which also generates
 * the documentation site. scripts/bundle-guides.mjs copies it into the app when it is built. Without that copy
 * the page says that the guides could not be read: the app has no sample to show in their place.
 *
 * Reading is strict: a missing language, a field this app does not show, an unknown source, a character that is
 * not seen or an address that is not https stops the build, so that nothing is left out of a guide in silence.
 * A file of another version is not an error: the answer is `{ newer: true }`, and the window asks the
 * person to update the app.
 *
 * The window gets `sections`: lists of `{ texts, label, code, commands, links }`, whose titles are `connect.part.<part>`.
 * A command is `{ run, where, os }`; `guidesFor` keeps those of one kind of system. `links` are ids: `linkOf` has the
 * addresses. `plansOf` has everything that the app says about paid plans.
 */
const LANGUAGES = ['en', 'it'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SCHEMA = 'integrations.v1';
const OTHER_VERSION = /^integrations\.v\d+$/;
const WHERE = ['terminal', 'powershell', 'claude', 'browser'];
const SYSTEMS = ['unix', 'windows'];
/** A command is copied and run as it is seen, so nothing in it, or in any other text, may be unseen. */
const UNSEEN = /[\p{C}\p{Zl}\p{Zp}]/u;
export const FIRST = 'foundry';
export const systemOf = (platform) => (platform === 'win32' ? 'windows' : 'unix');

function fields(value, at, names, optional = []) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${at}: expected an object`);
  const wrong = [...Object.keys(value).filter((k) => !names.includes(k) && !optional.includes(k)), ...names.filter((k) => !(k in value))];
  if (wrong.length > 0) throw new Error(`${at}: unknown or missing ${wrong.join(', ')}`);
  return value;
}
function plain(value, at) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${at}: expected text`);
  if (UNSEEN.test(value)) throw new Error(`${at}: has a character that is not seen`);
  return value;
}
function words(value, at) {
  fields(value, at, LANGUAGES);
  return { en: plain(value.en, `${at}.en`), it: plain(value.it, `${at}.it`) };
}
function list(value, at, read) {
  if (!Array.isArray(value)) throw new Error(`${at}: expected a list`);
  return value.map((item, i) => read(item, `${at}[${i}]`));
}

function command(value, at) {
  fields(value, at, ['run', 'where'], ['os']);
  if (!WHERE.includes(value.where)) throw new Error(`${at}.where: unknown place ${value.where}`);
  if ('os' in value && !SYSTEMS.includes(value.os)) throw new Error(`${at}.os: unknown system ${value.os}`);
  return { run: plain(value.run, `${at}.run`), where: value.where, os: value.os ?? null };
}
const commands = (value, at) => list(value ?? [], `${at}.commands`, command);
/** The ids beside a sentence. Whether each is a source of the file is seen when all of it was read. */
const sources = (value, at) => list(value ?? [], `${at}.sources`, plain);

const item = (texts, { code = [], commands: runs = [], label = null, links = [] } = {}) => ({ texts, label, code, commands: runs, links });
const sentence = (value, at) => item([words(value, at)]);

/** One reader for each kind of item that has more than a sentence. */
const READ = {
  step(value, at) {
    fields(value, at, ['text'], ['commands', 'sources']);
    return item([words(value.text, `${at}.text`)], { commands: commands(value.commands, at), links: sources(value.sources, at) });
  },
  permission(value, at) {
    fields(value, at, ['name', 'why'], ['sources']);
    return item([words(value.why, `${at}.why`)], { code: [plain(value.name, `${at}.name`)], links: sources(value.sources, at) });
  },
  connection(value, at) {
    fields(value, at, ['kind', 'text'], ['commands']);
    return item([words(value.text, `${at}.text`)], { commands: commands(value.commands, at), label: plain(value.kind, `${at}.kind`) });
  },
  /** What is said about somebody else's plans needs the page that says it. */
  paid(value, at) {
    fields(value, at, ['text', 'unprotected', 'sources']);
    const links = sources(value.sources, at);
    if (links.length === 0) throw new Error(`${at}.sources: a paid plan needs its page`);
    return item([words(value.text, `${at}.text`), words(value.unprotected, `${at}.unprotected`)], { links });
  },
  problem(value, at) {
    fields(value, at, ['symptom', 'fix'], ['sources']);
    return item([words(value.symptom, `${at}.symptom`), words(value.fix, `${at}.fix`)], { links: sources(value.sources, at) });
  },
  /** The name of a tool, and the class that the gate gives it. */
  example(value, at) {
    fields(value, at, ['tool', 'class']);
    return item([], { code: [plain(value.tool, `${at}.tool`)], label: plain(value.class, `${at}.class`) });
  },
};

const section = (part, items) => ({ part, items });

/** The step marked `check` is where the commands that check the connection are typed. */
const stepWith = (checks) => (value, at) => {
  if (!('check' in value)) return READ.step(value, at);
  const { check, ...step } = value;
  if (check !== true || 'commands' in step) throw new Error(`${at}.check: expected true, and no commands beside it`);
  return { ...READ.step(step, at), commands: checks };
};

/** The plugins a platform needs, with the text all platforms share. A command that several need is shown once, last. */
function pluginItems(raw, at, common) {
  const all = list(raw, at, (value, here) => { fields(value, here, ['name', 'commands']); plain(value.name, `${here}.name`); return commands(value.commands, here); }).flat();
  const once = all.filter((one, i) => all.findLastIndex((other) => other.run === one.run) === i);
  return [item([common.intro], { commands: once }), item([common.see], { commands: [{ run: common.check, where: 'terminal', os: null }] })];
}

const readPlatform = (plugins) => (raw, at) => {
  fields(raw, at, ['id', 'name', 'summary', 'assets', 'plugins', 'connects', 'can', 'cannot', 'prerequisites', 'permissions', 'steps', 'verify', 'disconnect', 'paid', 'errors', 'sources', 'unverified']);
  fields(raw.verify, `${at}.verify`, ['commands', 'expect'], ['sources']);
  if (!ID.test(raw.id) || raw.id === FIRST) throw new Error(`${at}: "${raw.id}" is not an identifier`);
  const name = plain(raw.name, `${at}.name`);
  const read = (part, how) => list(raw[part], `${at}.${part}`, how);
  const checks = commands(raw.verify.commands, `${at}.verify`);
  return {
    id: raw.id, name: { en: name, it: name }, summary: words(raw.summary, `${at}.summary`), links: raw.sources,
    sections: [
      section('can', read('can', sentence)), section('missing', read('cannot', sentence)), section('connects', read('connects', READ.connection)),
      section('plugins', pluginItems(raw.plugins, `${at}.plugins`, plugins)), section('prerequisites', read('prerequisites', sentence)), section('permissions', read('permissions', READ.permission)), section('steps', read('steps', stepWith(checks))),
      section('check', [item([words(raw.verify.expect, `${at}.verify.expect`)], { commands: checks, links: sources(raw.verify.sources, `${at}.verify`) })]),
      section('disconnect', read('disconnect', READ.step)), section('paid', read('paid', READ.paid)), section('problems', read('errors', READ.problem)), section('unverified', read('unverified', sentence)),
    ],
  };
};

function readExistingProject(raw) {
  const at = 'existingProject';
  fields(raw, at, ['title', 'intro', 'prerequisites', 'steps', 'verify', 'remove', 'unverified', 'sources']);
  fields(raw.verify, `${at}.verify`, ['prompt', 'expect']);
  return {
    id: FIRST, name: words(raw.title, `${at}.title`), summary: words(raw.intro, `${at}.intro`), links: raw.sources,
    sections: [
      section('prerequisites', list(raw.prerequisites, `${at}.prerequisites`, sentence)), section('steps', list(raw.steps, `${at}.steps`, READ.step)),
      section('check', [item([words(raw.verify.prompt, `${at}.verify.prompt`), words(raw.verify.expect, `${at}.verify.expect`)])]),
      section('disconnect', list(raw.remove, `${at}.remove`, READ.step)), section('unverified', list(raw.unverified, `${at}.unverified`, sentence)),
    ],
  };
}

function readCommon(raw) {
  fields(raw, 'common', ['costs', 'leaves', 'secrets', 'secretSources', 'gate', 'plugins', 'glossary']);
  fields(raw.plugins, 'common.plugins', ['intro', 'see', 'check']);
  fields(raw.gate, 'common.gate', ['intro', 'limits', 'examples']);
  return {
    id: 'common', costs: words(raw.costs, 'common.costs'), links: raw.secretSources,
    plugins: { intro: words(raw.plugins.intro, 'common.plugins.intro'), see: words(raw.plugins.see, 'common.plugins.see'), check: plain(raw.plugins.check, 'common.plugins.check') },
    sections: [
      section('leaves', list(raw.leaves, 'common.leaves', sentence)), section('secrets', list(raw.secrets, 'common.secrets', sentence)),
      section('gate', [sentence(raw.gate.intro, 'common.gate.intro'), ...list(raw.gate.limits, 'common.gate.limits', sentence)]),
      section('examples', list(raw.gate.examples, 'common.gate.examples', READ.example)),
      section('glossary', list(raw.glossary, 'common.glossary', sentence)),
    ],
  };
}

function readSources(raw) {
  return new Map(Object.entries(raw).map(([id, source]) => {
    fields(source, `sources.${id}`, ['url', 'title', 'read']);
    const url = URL.canParse(source.url) ? new URL(source.url) : null;
    if (!ID.test(id) || url?.protocol !== 'https:' || url.username || url.password) throw new Error(`sources.${id}: not an https address`);
    return [id, { id, title: plain(source.title, `sources.${id}.title`), read: plain(source.read, `sources.${id}.read`), url: url.href }];
  }));
}

/** The ids of a guide and of its sentences become its links, each once. An id that the file does not explain stops here. */
const linksFrom = (known) => (guide) => {
  const beside = guide.sections.flatMap(({ items }) => items).flatMap(({ links }) => links);
  const ids = [...new Set([...list(guide.links, `${guide.id}.sources`, plain), ...beside])];
  const missing = ids.find((id) => !known.has(id));
  if (missing !== undefined) throw new Error(`${guide.id}: unknown source ${missing}`);
  return { ...guide, links: ids.map((id) => known.get(id)) };
};

export function readGuides(raw) {
  if (raw?.schema !== SCHEMA && OTHER_VERSION.test(raw?.schema)) return { newer: true, fixture: false, guides: [] };
  if (raw?.schema !== SCHEMA) throw new Error(`guides: ${raw?.schema} is not ${SCHEMA}`);
  fields(raw, 'guides', ['schema', 'languages', 'checkedOn', 'sources', 'common', 'existingProject', 'platforms', 'unavailable', 'placeholders'], ['_README', 'fixture']);
  const known = readSources(raw.sources);
  const { plugins, ...common } = linksFrom(known)(readCommon(raw.common));
  const guides = [readExistingProject(raw.existingProject), ...list(raw.platforms, 'platforms', readPlatform(plugins))].map(linksFrom(known));
  if (new Set(guides.map((g) => g.id)).size !== guides.length) throw new Error('platforms: two have the same identifier');
  const unavailable = list(raw.unavailable, 'unavailable', (value, at) => {
    fields(value, at, ['id', 'name', 'reason']);
    return { id: plain(value.id, `${at}.id`), name: words(value.name, `${at}.name`), reason: words(value.reason, `${at}.reason`) };
  });
  const placeholders = list(raw.placeholders, 'placeholders', plain);
  return { newer: false, fixture: 'fixture' in raw, checkedOn: plain(raw.checkedOn, 'checkedOn'), common, guides, unavailable, placeholders };
}

/** Only what can be typed on one kind of system. A step whose commands are all for the other is left out. */
export function guidesFor(read, system) {
  const mine = ({ os }) => os === null || os === system;
  const keep = (sections) => sections.map(({ part, items }) => section(part, items.filter((i) => i.commands.length === 0 || i.commands.some(mine)).map((i) => ({ ...i, commands: i.commands.filter(mine) }))));
  const toReplace = (sections) => {
    const typed = sections.flatMap(({ items }) => items.flatMap((i) => i.commands.map((c) => c.run)));
    const code = read.placeholders.filter((word) => typed.some((run) => run.includes(word)));
    return code.length === 0 ? sections : sections.flatMap((s) => (s.part === 'steps' ? [section('placeholders', [item([], { code })]), s] : [s]));
  };
  if (read.newer) return read;
  return { ...read, guides: read.guides.map((guide) => ({ ...guide, sections: toReplace(keep(guide.sections)) })) };
}

/** The address of a link in the file, or null. The window gives an id, never an address. */
export const linkOf = ({ guides, common }, id) => [...guides, ...(common ? [common] : [])].flatMap(({ links }) => links).find((link) => link.id === id)?.url ?? null;

/**
 * What needs a paid plan of a platform, what is not protected without it, and the pages that say so. The app has no
 * other list: what it says about plans is what the shared file says.
 */
export function plansOf(read) {
  return (read?.guides ?? []).flatMap(({ id: guide, name, sections, links }) => sections.filter(({ part }) => part === 'paid').flatMap(({ items }) => items)
    .map(({ texts: [text, without], links: ids }, i) => ({ id: `${guide}-${i}`, guide, name, text, without, links: links.filter(({ id }) => ids.includes(id)) })));
}
