/**
 * The integration guides: the only place that knows the format of their file.
 *
 * The content is written once, in the bilingual file that also generates the documentation site
 * (branch work/integration-guides), and is copied into the app when it is built. Until that file
 * exists, src/data/guides.json is a fixture, says so, and the window says so too. Reading is strict:
 * a missing language, an unknown field or an address that is not https stops the build.
 */
export const PARTS = Object.freeze(['steps', 'permissions', 'check', 'disconnect', 'paid', 'missing']);
const LANGUAGES = ['en', 'it'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function fields(value, where, names) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${where}: expected an object`);
  const wrong = [...Object.keys(value).filter((k) => !names.includes(k)), ...names.filter((k) => !(k in value))];
  if (wrong.length > 0) throw new Error(`${where}: unknown or missing ${wrong.join(', ')}`);
  return value;
}
function list(value, where) {
  if (!Array.isArray(value)) throw new Error(`${where}: expected a list`);
  return value;
}
function words(value, where) {
  fields(value, where, LANGUAGES);
  for (const language of LANGUAGES) if (typeof value[language] !== 'string' || !value[language].trim()) throw new Error(`${where}: no text in ${language}`);
  return Object.freeze({ en: value.en, it: value.it });
}
function identifier(value, where, seen) {
  if (typeof value !== 'string' || !ID.test(value) || seen.has(value)) throw new Error(`${where}: "${value}" is not a new identifier`);
  seen.add(value);
  return value;
}
function address(value, where) {
  const url = typeof value === 'string' && URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol !== 'https:' || url.username || url.password) throw new Error(`${where}: not an https address`);
  return url.href;
}

function readGuide(raw, where, ids, linkIds) {
  fields(raw, where, ['id', 'name', ...PARTS, 'links']);
  const parts = PARTS.map((part) => [part, list(raw[part], `${where}.${part}`).map((text, i) => words(text, `${where}.${part}[${i}]`))]);
  const links = list(raw.links, `${where}.links`).map((link, i) => {
    const at = `${where}.links[${i}]`;
    fields(link, at, ['id', 'name', 'url']);
    return { id: identifier(link.id, at, linkIds), name: words(link.name, at), url: address(link.url, at) };
  });
  return { id: identifier(raw.id, where, ids), name: words(raw.name, `${where}.name`), ...Object.fromEntries(parts), links };
}

export function readGuides(raw) {
  fields(raw, 'guides', ['fixture', 'guides']);
  const [ids, linkIds] = [new Set(), new Set()];
  const guides = list(raw.guides, 'guides').map((guide, i) => readGuide(guide, `guides[${i}]`, ids, linkIds));
  if (guides[0]?.id !== 'foundry') throw new Error('the first guide must be "foundry", how to add it to an existing project');
  return Object.freeze({ fixture: raw.fixture !== false, guides });
}

/** The address of a link in the file, or null. The window gives an id, never an address. */
export const linkOf = ({ guides }, id) => guides.flatMap((guide) => guide.links).find((link) => link.id === id)?.url ?? null;
