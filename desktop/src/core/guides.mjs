/**
 * The integration guides: the only place that knows the format of their file, `integrations.v1`.
 *
 * The content is written once, in plugins/emberdoor-core/data/integrations.json, which also generates
 * the documentation site. scripts/bundle-guides.mjs copies it into the app when it is built; where it
 * does not exist yet, the app uses a fixture that says so, and the window says so too.
 *
 * Reading is strict: a missing language, a field this app does not show, an unknown source or an
 * address that is not https stops the build, so that nothing is left out of a guide in silence.
 * The window gets `sections`: lists of `{ texts, code }`, whose titles are `connect.part.<part>`.
 */
const LANGUAGES = ['en', 'it'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const FIRST = 'emberdoor';

function fields(value, at, names, optional = []) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${at}: expected an object`);
  const wrong = [...Object.keys(value).filter((k) => !names.includes(k) && !optional.includes(k)), ...names.filter((k) => !(k in value))];
  if (wrong.length > 0) throw new Error(`${at}: unknown or missing ${wrong.join(', ')}`);
  return value;
}
function plain(value, at) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${at}: expected text`);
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

const item = (texts, code = []) => ({ texts, code });
const sentence = (value, at) => item([words(value, at)]);

/** One reader for each kind of item that has more than a sentence. */
const READ = {
  step(value, at) {
    fields(value, at, ['text'], ['commands', 'sources']);
    return item([words(value.text, `${at}.text`)], list(value.commands ?? [], `${at}.commands`, plain));
  },
  permission(value, at) {
    fields(value, at, ['name', 'why']);
    return item([words(value.why, `${at}.why`)], [plain(value.name, `${at}.name`)]);
  },
  connection(value, at) {
    fields(value, at, ['kind', 'text']);
    return item([words(value.text, `${at}.text`)]);
  },
  paid(value, at) {
    fields(value, at, ['text', 'unprotected'], ['sources']);
    return item([words(value.text, `${at}.text`), words(value.unprotected, `${at}.unprotected`)]);
  },
  problem(value, at) {
    fields(value, at, ['symptom', 'fix'], ['sources']);
    return item([words(value.symptom, `${at}.symptom`), words(value.fix, `${at}.fix`)]);
  },
};

const section = (part, items) => ({ part, items });

function readPlatform(raw, at) {
  fields(raw, at, ['id', 'name', 'summary', 'assets', 'connects', 'can', 'cannot', 'prerequisites', 'permissions', 'steps', 'verify', 'disconnect', 'paid', 'errors', 'sources', 'unverified']);
  fields(raw.verify, `${at}.verify`, ['commands', 'expect'], ['sources']);
  if (!ID.test(raw.id) || raw.id === FIRST) throw new Error(`${at}: "${raw.id}" is not an identifier`);
  const name = plain(raw.name, `${at}.name`);
  const read = (part, how) => list(raw[part], `${at}.${part}`, how);
  return {
    id: raw.id, name: { en: name, it: name }, summary: words(raw.summary, `${at}.summary`), links: raw.sources,
    sections: [
      section('can', read('can', sentence)), section('missing', read('cannot', sentence)), section('connects', read('connects', READ.connection)),
      section('prerequisites', read('prerequisites', sentence)), section('permissions', read('permissions', READ.permission)), section('steps', read('steps', READ.step)),
      section('check', [item([words(raw.verify.expect, `${at}.verify.expect`)], list(raw.verify.commands, `${at}.verify.commands`, plain))]),
      section('disconnect', read('disconnect', READ.step)), section('paid', read('paid', READ.paid)), section('problems', read('errors', READ.problem)), section('unverified', read('unverified', sentence)),
    ],
  };
}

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
  fields(raw, 'common', ['costs', 'leaves', 'secrets', 'secretSources', 'gate']);
  fields(raw.gate, 'common.gate', ['intro', 'limits', 'examples']);
  return {
    costs: words(raw.costs, 'common.costs'),
    sections: [
      section('leaves', list(raw.leaves, 'common.leaves', sentence)), section('secrets', list(raw.secrets, 'common.secrets', sentence)),
      section('gate', [sentence(raw.gate.intro, 'common.gate.intro'), ...list(raw.gate.limits, 'common.gate.limits', sentence)]),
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

export function readGuides(raw) {
  fields(raw, 'guides', ['schema', 'languages', 'checkedOn', 'sources', 'common', 'existingProject', 'platforms', 'unavailable'], ['_README', 'fixture']);
  if (raw.schema !== 'integrations.v1') throw new Error(`guides: ${raw.schema} is not integrations.v1`);
  const sources = readSources(raw.sources);
  const withLinks = (guide) => ({ ...guide, links: list(guide.links, `${guide.id}.sources`, (id, at) => {
    if (!sources.has(id)) throw new Error(`${at}: unknown source ${id}`);
    return sources.get(id);
  }) });
  const guides = [readExistingProject(raw.existingProject), ...list(raw.platforms, 'platforms', readPlatform)].map(withLinks);
  if (new Set(guides.map((g) => g.id)).size !== guides.length) throw new Error('platforms: two have the same identifier');
  const unavailable = list(raw.unavailable, 'unavailable', (value, at) => {
    fields(value, at, ['id', 'name', 'reason']);
    return { id: plain(value.id, `${at}.id`), name: words(value.name, `${at}.name`), reason: words(value.reason, `${at}.reason`) };
  });
  return { fixture: 'fixture' in raw, checkedOn: plain(raw.checkedOn, 'checkedOn'), common: readCommon(raw.common), guides, unavailable };
}

/** The address of a link in the file, or null. The window gives an id, never an address. */
export const linkOf = ({ guides }, id) => guides.flatMap((guide) => guide.links).find((link) => link.id === id)?.url ?? null;
