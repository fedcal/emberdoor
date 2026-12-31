/**
 * Drift gates for scripts/validate-assets.mjs (ROADMAP M02). Node standard library only.
 *
 *   checkCounts       every plugin / agent / skill / hook / schema / workflow / output-style figure and
 *                     every release version stated in prose, compared with the tree's own tally.
 *   checkReviewDates  every site page carries `last_reviewed: YYYY-MM-DD`.
 *
 * Both return `{ status, errors, unmeasured, ... }` where status is exactly one of:
 *   'clean'       everything that exists was measured and agrees.
 *   'drift'       at least one figure disagrees (errors, as `file:line: message`).
 *   'unmeasured'  nothing disagrees, but something could not be measured (a required source is
 *                 missing, a version range is unreadable). That is NOT a pass: the caller must
 *                 fail it, because "I could not look" and "I looked and it is fine" are different claims.
 *
 * WHAT IS SCANNED:   README*.md at the repository root and in plugins/<plugin>/, every .md/.mdx under
 *                    site/src/content/docs (English and Italian), and .claude-plugin/marketplace.json.
 * WHAT IS NEVER READ: CHANGELOG.md, ROADMAP.md, and any docs page named changelog.* — history states
 *                    figures that were true once.
 *
 * NOT SEEN: a figure with no noun in any other wording, "every plugin but X is stable", and any file
 * not listed above, such as SECURITY.md and CONTRIBUTING.md. "clean" says nothing about those.
 *
 * THE EXEMPTION RULE (one rule, explicit, no heuristics about tense):
 *   Only a figure written as <number> <noun> is a claim, and a singular figure (one, un, uno, 1) is
 *   idiom, never a claim. A claim that is deliberately not a repository total ("eight plugins in
 *   this profile", "it was twelve plugins") carries the marker `count-exempt`:
 *     - on the same line as the figure: exempts that line only;
 *     - alone on its own line, as `<!-- count-exempt -->` (Markdown) or the JSX-comment form of the same
 *       word (MDX, where HTML comments are a syntax error): exempts the paragraph below it, up to the
 *       next blank line.
 *
 * WHAT A FIGURE IS COMPARED WITH:
 *   plugins                         the number of directories under plugins/ (always the total).
 *   "the other N verticals"         also "kernel and N verticals": the plugins but the kernel.
 *   "all fifteen.", "N in all"      also "the N departments", Italian alike, from thirteen up: the plugins.
 *   "N stable and M incubating"     the status each plugin's manifest declares.
 *   table rows and commands         a `| `emberdoor-x` | ... | agents | skills |` row is checked against that
 *                                   plugin; the `# N` after `ls plugins... | wc -l` against the total.
 *   agents, skills, hooks, ...      the repository total, or, because prose legitimately says "the kernel
 *                                   registers nine hooks", the count of any single plugin; on a page that
 *                                   belongs to one plugin (docs/<lang>/plugins/<slug>.md, a plugin README)
 *                                   the figure may be that plugin's own count or the total.
 *   a version claim                 "Emberdoor is at 0.2.2", "Emberdoor è alla 0.2.2": the marketplace version.
 */

import fs from 'node:fs';
import path from 'node:path';

export const EXEMPT_MARKER = 'count-exempt';
const DOCS_REL = path.join('site', 'src', 'content', 'docs');
const KINDS = ['plugins', 'agents', 'skills', 'hooks', 'workflows', 'schemas', 'outputStyles'];
const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git']);

/* ----------------------------------------------------------- number words */

const EN_UNITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const IT_UNITS = ['uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici',
  'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
const IT_TENS = ['venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];

/** word -> integer, for English and Italian, 1..99 (compounds included: "eighty-one", "ottantuno"). */
const WORDS = (() => {
  const map = new Map();
  EN_UNITS.forEach((w, i) => map.set(w, i + 1));
  IT_UNITS.forEach((w, i) => map.set(w, i + 1));
  map.set('tré', 3);
  EN_TENS.forEach((t, ti) => {
    map.set(t, (ti + 2) * 10);
    for (let u = 1; u <= 9; u += 1) map.set(`${t}-${EN_UNITS[u - 1]}`, (ti + 2) * 10 + u);
  });
  IT_TENS.forEach((t, ti) => {
    map.set(t, (ti + 2) * 10);
    for (let u = 1; u <= 9; u += 1) {
      const unit = IT_UNITS[u - 1];
      // Italian elides the tens' final vowel before "uno" and "otto": ventuno, trentotto.
      const stem = unit === 'uno' || unit === 'otto' ? t.slice(0, -1) : t;
      map.set(`${stem}${unit}`, (ti + 2) * 10 + u);
      if (unit === 'tre') map.set(`${stem}tré`, (ti + 2) * 10 + u);
    }
  });
  return map;
})();

const NOUNS = [
  ['plugins', 'plugins?'],
  ['agents', 'agents?|agenti|agente'],
  ['skills', 'skills?'],
  ['hooks', 'hooks?'],
  ['workflows', 'workflows?'],
  ['schemas', 'schemas?|schemi'],
  ['outputStyles', 'output styles?'],
];
const WORD_ALT = [...WORDS.keys()].sort((a, b) => b.length - a.length).join('|');
const NOUN_ALT = NOUNS.map(([, alt]) => alt).join('|');
// A figure is not preceded by a word character, dot, comma, slash or hyphen, which keeps
// "0.2.2 plugins", "1,000 agents" and "13-plugin" out. Bold/backtick between figure and noun is allowed.
const FIGURE = new RegExp(`(?<![\\w.,/\\-])(\\d+|${WORD_ALT})[ \\t]+(?:\\*\\*|\`)?(${NOUN_ALT})(?![\\w-])`, 'giu');

const VERSION_CLAIMS = [
  /\bEmberdoor is (?:currently )?at[ \t]+(?:version[ \t]+)?\**`?v?(\d+\.\d+\.\d+)/giu,
  /\b(?:current|latest) (?:release|version) is[ \t]+\**`?v?(\d+\.\d+\.\d+)/giu,
  /\bEmberdoor è (?:attualmente )?alla(?: versione)?[ \t]+\**`?v?(\d+\.\d+\.\d+)/giu,
  /\b(?:la )?(?:versione|release) corrente è[ \t]+\**`?v?(\d+\.\d+\.\d+)/giu,
];

function kindOf(noun) {
  const n = noun.toLowerCase().replace(/\s+/g, ' ');
  if (n.startsWith('output style')) return 'outputStyles';
  if (n.startsWith('plugin')) return 'plugins';
  if (n.startsWith('agent')) return 'agents';
  if (n.startsWith('skill')) return 'skills';
  if (n.startsWith('hook')) return 'hooks';
  if (n.startsWith('workflow')) return 'workflows';
  return 'schemas'; // schema, schemas, schemi
}

/** Lines whose figures are exempt, as a Set of 1-based line numbers. See "THE EXEMPTION RULE". */
function exemptLines(lines) {
  const exempt = new Set();
  const stripComment = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').trim();
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].includes(EXEMPT_MARKER)) continue;
    exempt.add(i + 1);
    if (stripComment(lines[i]) !== '') continue; // marker shares its line with content: that line only
    for (let j = i + 1; j < lines.length && lines[j].trim() !== ''; j += 1) exempt.add(j + 1);
  }
  return exempt;
}

/**
 * Every `<number> <noun>` claim in a text. Singular figures (1) are idiom and are dropped.
 * Returns [{ line, value, kind, text }] with 1-based lines. Exempt lines are NOT filtered here.
 */
export function parseFigures(text) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(FIGURE)) {
      const raw = m[1].toLowerCase();
      const value = /^\d+$/.test(raw) ? Number(raw) : WORDS.get(raw);
      if (value === undefined || value < 2) continue;
      out.push({ line: i + 1, value, kind: kindOf(m[2]), text: m[0].trim() });
    }
  });
  return out;
}

/** [{ line, version, text }] for each "Emberdoor is at X.Y.Z"-style claim. */
function parseVersionClaims(text) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const re of VERSION_CLAIMS) {
      for (const m of line.matchAll(re)) out.push({ line: i + 1, version: m[1], text: m[0].trim() });
    }
  });
  return out;
}

/* ------------------------------------------------------------ file system */

function walk(dir, accept) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, accept));
    else if (accept(entry.name)) out.push(full);
  }
  return out.sort();
}

const isPage = (name) => /\.mdx?$/.test(name);
const isHistory = (name) => /^changelog\.mdx?$/i.test(name);
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

function listPlugins(root) {
  const dir = path.join(root, 'plugins');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

const PLUGIN_ROW = /^\|\s*`(emberdoor-[a-z]+)`\s*\|[^|]*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*$/;
// The same two figures before a description, `| `emberdoor-x` | agents | skills | text |`, in a table
// whose header says so: other tables put other numbers there.
const LEADING_HEADER = /^\|\s*Plugin\s*\|\s*(?:Agents|Agenti)\s*\|\s*Skills?\s*\|/;
const LEADING_ROW = /^\|\s*`(emberdoor-[a-z]+)`\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|[^|]*[^|\d\s][^|]*\|\s*$/;
// "kernel and N verticals", "the other N verticals": every plugin but the kernel. Other sentences about
// verticals count a part of them, or tell history. Here and below N is digits or a number word.
const N = `(\\d+|${WORD_ALT})(?![\\w-])`;
const ALL_VERTICALS = new RegExp(`\\b(?:kernel and|kernel e|other|altri) ${N} vertical`, 'iu');
// "13 stable and 17 incubating", compared with the status each manifest declares.
const STATUS_SPLIT = new RegExp(`(?<![\\w.,/-])${N} (?:stable and ${N} incubating|stabili e ${N} in incubazione)`, 'iu');
// Every plugin, named with no noun or as a department: "all fifteen.", "fifteen in all", "the fifteen
// departments". Below thirteen such words are ordinary prose ("all ten."), so they are not read; with
// no noun only a word is read, because "all 120." and "120 in all" count something else.
const EVERY_PLUGIN = [
  new RegExp(`\\b(?:all|tutti e) (${WORD_ALT})(?=[.,;:)|]|$| departments| dipartimenti| in a release)`, 'giu'),
  new RegExp(`(?<![\\w-])(${WORD_ALT})(?= in all\\b| in tutto\\b)`, 'giu'),
  new RegExp(`\\b(?:the|i) ${N}(?= departments\\b| dipartimenti\\b)`, 'giu'),
];
const numberOf = (raw) => (/^\d+$/.test(raw) ? Number(raw) : WORDS.get(raw.toLowerCase()));
const COUNT_COMMAND = /^\s*ls (?:-d )?plugins(?:\/\*\/(agents|skills)\/\*)? \| wc -l\s+# (\d+)/;

/** Figures that carry no noun: a per-plugin table row, and the comment of a counting command. */
function bareFigureErrors(lines, { rel, exempt, tally, perPlugin, statuses }) {
  let leading = false;
  return lines.flatMap((line, i) => {
    if (!line.startsWith('|')) leading = false;
    else if (LEADING_HEADER.test(line)) leading = true;
    if (exempt.has(i + 1)) return [];
    const all = ALL_VERTICALS.exec(line);
    if (all && numberOf(all[1]) !== tally.plugins - 1) return [`${rel}:${i + 1}: says ${all[1]} verticals, the tree has ${tally.plugins - 1}`];
    const every = EVERY_PLUGIN.flatMap((re) => [...line.matchAll(re)]).find((m) => numberOf(m[1]) >= 13 && numberOf(m[1]) !== tally.plugins);
    if (every) return [`${rel}:${i + 1}: says ${every[1]} for every plugin, the tree has ${tally.plugins} plugins`];
    const row = PLUGIN_ROW.exec(line) ?? (leading ? LEADING_ROW.exec(line) : null);
    if (row) {
      const [, name, agents, skills] = row;
      const own = perPlugin[name];
      if (!own || (own.agents === Number(agents) && own.skills === Number(skills))) return [];
      return [`${rel}:${i + 1}: the row says ${agents} agents and ${skills} skills, ${name} has ${own.agents} agents and ${own.skills} skills`];
    }
    const split = STATUS_SPLIT.exec(line);
    if (split) {
      const [stable, incubating] = [numberOf(split[1]), numberOf(split[2] ?? split[3])];
      if (stable === statuses.stable && incubating === statuses.incubating) return [];
      return [`${rel}:${i + 1}: says ${stable} stable and ${incubating} incubating, the manifests say ${statuses.stable} and ${statuses.incubating}`];
    }
    const command = COUNT_COMMAND.exec(line);
    if (!command) return [];
    const kind = command[1] ?? 'plugins';
    if (Number(command[2]) === tally[kind]) return [];
    return [`${rel}:${i + 1}: the comment says ${command[2]}, the tree has ${tally[kind]} ${kind}`];
  });
}

/** Plugin a page speaks for, or null: docs/<lang>/plugins/<slug>.md -> emberdoor-<slug>; plugins/<p>/README*.md -> <p>. */
function scopeOf(relPath, perPlugin) {
  const norm = relPath.split(path.sep).join('/');
  const page = /^site\/src\/content\/docs\/[^/]+\/plugins\/([^/]+)\.mdx?$/.exec(norm);
  if (page && perPlugin[`emberdoor-${page[1]}`]) return `emberdoor-${page[1]}`;
  const readme = /^plugins\/([^/]+)\/README[^/]*\.md$/i.exec(norm);
  if (readme && perPlugin[readme[1]]) return readme[1];
  return null;
}

/* ------------------------------------------------------------ counts gate */

/** `caret`/`tilde`/exact check of `version` against `range`; null when the range is not one of those. */
export function satisfies(version, range) {
  const v = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  const r = /^([\^~]?)(\d+)\.(\d+)\.(\d+)$/.exec(String(range).trim());
  if (!v || !r) return null;
  const [vMaj, vMin, vPat] = v.slice(1).map(Number);
  const [rMaj, rMin, rPat] = r.slice(2).map(Number);
  const ge = vMaj > rMaj || (vMaj === rMaj && (vMin > rMin || (vMin === rMin && vPat >= rPat)));
  if (r[1] === '') return vMaj === rMaj && vMin === rMin && vPat === rPat;
  if (r[1] === '~') return ge && vMaj === rMaj && vMin === rMin;
  if (rMaj > 0) return ge && vMaj === rMaj;
  if (rMin > 0) return ge && vMaj === 0 && vMin === rMin;
  return vMaj === 0 && vMin === 0 && vPat === rPat;
}

function result(errors, unmeasured, extra) {
  const status = errors.length ? 'drift' : unmeasured.length ? 'unmeasured' : 'clean';
  return { status, errors, unmeasured, ...extra };
}

/**
 * @param {{ root: string, tally: Record<string, number>, perPlugin: Record<string, Record<string, number>> }} input
 *   `tally` and `perPlugin` come from the validator's own count of the tree, so the gate cannot
 *   disagree with the line the validator prints.
 */
export function checkCounts({ root, tally, perPlugin }) {
  const errors = [];
  const unmeasured = [];
  let figuresChecked = 0;
  let filesScanned = 0;
  const relOf = (f) => path.relative(root, f).split(path.sep).join('/');

  // --- sources -----------------------------------------------------------------------------
  const rootReadmes = fs.existsSync(root)
    ? fs.readdirSync(root).filter((n) => /^README.*\.md$/i.test(n)).map((n) => path.join(root, n)) : [];
  if (!rootReadmes.some((f) => path.basename(f) === 'README.md')) unmeasured.push('README.md is missing: its figures could not be measured');
  const pluginReadmes = listPlugins(root).flatMap((p) => {
    const dir = path.join(root, 'plugins', p);
    return fs.readdirSync(dir).filter((n) => /^README.*\.md$/i.test(n)).map((n) => path.join(dir, n));
  });
  const docsDir = path.join(root, DOCS_REL);
  const pages = walk(docsDir, isPage).filter((f) => !isHistory(path.basename(f)));
  if (!pages.length) unmeasured.push(`${relOf(docsDir)} holds no pages: its figures could not be measured`);

  const marketplacePath = path.join(root, '.claude-plugin', 'marketplace.json');
  const marketplace = readJson(marketplacePath);
  if (!marketplace) unmeasured.push('.claude-plugin/marketplace.json is missing or unparseable: its figures could not be measured');

  // --- prose figures -----------------------------------------------------------------------
  const textFiles = [...rootReadmes, ...pluginReadmes, ...pages];
  if (marketplace) textFiles.push(marketplacePath);
  const pluginTallies = Object.values(perPlugin);
  const marketplaceVersion = marketplace?.metadata?.version;
  const statuses = { stable: 0, incubating: 0 };
  for (const name of listPlugins(root)) {
    const status = readJson(path.join(root, 'plugins', name, '.claude-plugin', 'plugin.json'))?.metadata?.emberdoor?.status;
    if (Object.hasOwn(statuses, status)) statuses[status] += 1;
  }

  for (const file of textFiles) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = relOf(file);
    const exempt = exemptLines(text.split(/\r?\n/));
    const own = perPlugin[scopeOf(rel, perPlugin)];
    filesScanned += 1;

    for (const fig of parseFigures(text)) {
      if (exempt.has(fig.line)) continue;
      figuresChecked += 1;
      const total = tally[fig.kind];
      if (fig.kind === 'plugins') {
        if (fig.value !== total) errors.push(`${rel}:${fig.line}: "${fig.text}" says ${fig.value}, the tree has ${total} plugins. Fix the figure, or mark the line <!-- ${EXEMPT_MARKER} --> if it is not a repository total`);
        continue;
      }
      const accepted = new Set([total]);
      // Prose counts hook *scripts*; the tally counts hook *entries*. Either is a true statement.
      const valuesOf = (t) => (fig.kind === 'hooks' ? [t.hooks, t.hookScripts] : [t[fig.kind]]).filter((v) => v !== undefined);
      if (own) valuesOf(own).forEach((v) => accepted.add(v));
      else for (const t of pluginTallies) valuesOf(t).forEach((v) => accepted.add(v));
      if (!accepted.has(fig.value)) {
        const where = own ? `the tree has ${total} in total and this plugin has ${own[fig.kind]}` : `the tree has ${total} in total and no single plugin has ${fig.value}`;
        errors.push(`${rel}:${fig.line}: "${fig.text}" says ${fig.value}, ${where}. Fix the figure, or mark the line <!-- ${EXEMPT_MARKER} --> if it is not a current count`);
      }
    }

    errors.push(...bareFigureErrors(text.split(/\r?\n/), { rel, exempt, tally, perPlugin, statuses }));

    for (const claim of parseVersionClaims(text)) {
      if (exempt.has(claim.line)) continue;
      if (!marketplaceVersion) { unmeasured.push(`${rel}:${claim.line}: states version ${claim.version}, but marketplace metadata.version is absent`); continue; }
      figuresChecked += 1;
      if (claim.version !== marketplaceVersion) errors.push(`${rel}:${claim.line}: "${claim.text}" says ${claim.version}, the release is ${marketplaceVersion}`);
    }
  }

  // --- marketplace and manifests ------------------------------------------------------------
  if (marketplace) {
    const listed = Array.isArray(marketplace.plugins) ? marketplace.plugins : [];
    figuresChecked += 1;
    if (listed.length !== tally.plugins) {
      errors.push(`.claude-plugin/marketplace.json: lists ${listed.length} plugin${listed.length === 1 ? '' : 's'}, the tree has ${tally.plugins}`);
    }
    if (!marketplaceVersion) unmeasured.push('.claude-plugin/marketplace.json: metadata.version is absent, so plugin versions could not be compared');
    for (const entry of listed) {
      if (entry.version && marketplaceVersion && entry.version !== marketplaceVersion) {
        errors.push(`.claude-plugin/marketplace.json: entry "${entry.name}" is at ${entry.version}, metadata.version is ${marketplaceVersion}`);
      }
    }
  }

  const manifests = new Map();
  for (const name of listPlugins(root)) {
    const manifestPath = path.join(root, 'plugins', name, '.claude-plugin', 'plugin.json');
    const manifest = readJson(manifestPath);
    if (manifest) manifests.set(name, { manifest, rel: relOf(manifestPath) });
  }
  const coreVersion = manifests.get('emberdoor-core')?.manifest.version;
  for (const [name, { manifest, rel }] of manifests) {
    if (marketplaceVersion && manifest.version !== marketplaceVersion) {
      errors.push(`${rel}: ${name} is at ${manifest.version}, marketplace metadata.version is ${marketplaceVersion} (versions move in lockstep)`);
    }
    for (const dep of manifest.dependencies || []) {
      if (typeof dep !== 'object' || dep.name !== 'emberdoor-core' || !dep.version) continue;
      if (!coreVersion) { unmeasured.push(`${rel}: emberdoor-core's version is unknown, so "${dep.version}" could not be checked`); continue; }
      const ok = satisfies(coreVersion, dep.version);
      if (ok === null) unmeasured.push(`${rel}: dependency range "${dep.version}" is not ^, ~ or exact; it could not be checked against emberdoor-core ${coreVersion}`);
      else if (!ok) errors.push(`${rel}: dependency range "${dep.version}" does not admit emberdoor-core ${coreVersion}`);
    }
  }

  return result(errors, unmeasured, { figuresChecked, filesScanned });
}

/* ------------------------------------------------------------ review dates */

const REVIEW_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isCalendarDate(value) {
  const m = REVIEW_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** Every page under site/src/content/docs (changelog pages included) needs `last_reviewed: YYYY-MM-DD`. */
export function checkReviewDates({ root }) {
  const errors = [];
  const unmeasured = [];
  const pages = walk(path.join(root, DOCS_REL), isPage);
  if (!pages.length) unmeasured.push(`${path.join(DOCS_REL)} holds no pages: review dates could not be measured`);
  for (const file of pages) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'));
    const line = fm ? fm[1].split(/\r?\n/).find((l) => /^last_reviewed\s*:/.test(l)) : undefined;
    if (line === undefined) { errors.push(`${rel}:1: missing \`last_reviewed: YYYY-MM-DD\` frontmatter`); continue; }
    const value = line.replace(/^last_reviewed\s*:/, '').trim().replace(/^["']|["']$/g, '');
    if (!isCalendarDate(value)) errors.push(`${rel}:1: last_reviewed "${value}" is not a real YYYY-MM-DD date`);
  }
  return result(errors, unmeasured, { pagesChecked: pages.length });
}
