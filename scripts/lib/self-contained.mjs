/**
 * validate-assets gate: an installed plugin holds everything its files point to (issues #383, #386).
 *
 * Claude Code installs only the folder of a plugin. A file at the root of this repository, or in another
 * plugin, is not there. So, in every plugin folder:
 *
 *   1. LICENSE is there and is the same text as the one at the root.
 *   2. A link in a Markdown file does not leave the folder; to point outside, it is a full address.
 *   3. `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SKILL_DIR}` paths stay in the folder and exist.
 *   4. A Markdown file does not give a path through `plugins/emberdoor-…/`, and does not run a script the
 *      plugin ships as `node scripts/…`, which is looked for in the project of the person.
 *   5. A file that names AUTHORING.md gives its full address, once.
 *
 * HTML comments are not read for rules 2 to 4: nobody follows them. Tests (`test/`) are not checked.
 * Returns the drift-gate shape of scripts/validate-assets.mjs: { status, errors, unmeasured }.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';

export const AUTHORING_URL = 'https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md';

const TEXT = /\.(md|mjs|js|json|ya?ml|sh|txt)$/;
const LINK = /\]\(<?([^)\s>]+)|^\s*\[[^\]^]+\]:\s+<?(\S+?)>?(?:\s|$)/g;
const FULL = /^(?:[a-z][a-z0-9+.-]*:|#)/i;
const BUNDLED = /\$\{?CLAUDE_(PLUGIN_ROOT|SKILL_DIR)\}?\/([A-Za-z0-9._/-]*)/g;
const THROUGH_REPO = /(?<![\w./-])(?:\.\/)?(plugins\/emberdoor-[a-z]+\/[A-Za-z0-9._/-]*)/g;
const RUNS_RELATIVE = /\bnode\s+(?:\.\/)?((?:scripts|bin)\/[A-Za-z0-9._/-]+\.mjs)/g;

const slashes = (p) => p.split(path.sep).join('/');
const lf = (text) => text.replace(/\r\n/g, '\n');
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
const leaves = (base, target) => { const r = path.relative(base, target); return r === '..' || r.startsWith(`..${path.sep}`) || path.isAbsolute(r); };
const noComments = (text) => text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));

function walk(dir, top = true) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || (top && e.name === 'test') ? [] : walk(p, false);
    return TEXT.test(e.name) ? [p] : [];
  });
}

/** The folder of the skill a file belongs to, or null. */
function skillOf(plugin, file) {
  const [area, name] = slashes(path.relative(plugin, file)).split('/');
  return area === 'skills' && name ? path.join(plugin, 'skills', name) : null;
}

function markdownProblems(line, file, plugin) {
  const out = [];
  for (const m of line.matchAll(LINK)) {
    const to = m[1] ?? m[2];
    if (FULL.test(to)) continue;
    if (to.startsWith('/') || leaves(plugin, path.resolve(path.dirname(file), to.replace(/[#?].*/, '')))) out.push(`the link "${to}" leaves the plugin folder, so it is dead in an installed plugin. Use the full address (https://…)`);
  }
  for (const [, to] of line.matchAll(THROUGH_REPO)) {
    const own = to.startsWith(`plugins/${path.basename(plugin)}/`);
    out.push(`"${to}" exists only in this repository. ${own ? `Write \${CLAUDE_PLUGIN_ROOT}/${to.split('/').slice(2).join('/')}` : `Name the file and the plugin that has it, for example: \`${to.split('/').slice(2).join('/')}\` of the \`${to.split('/')[1]}\` plugin`}`);
  }
  const skill = skillOf(plugin, file);
  for (const [, script] of line.matchAll(RUNS_RELATIVE)) {
    const at = [['CLAUDE_SKILL_DIR', skill], ['CLAUDE_PLUGIN_ROOT', plugin]].find(([, dir]) => dir && fs.existsSync(path.join(dir, script)));
    if (at) out.push(`"node ${script}" is looked for in the person's project, not in the plugin. Write node "\${${at[0]}}/${script}"`);
  }
  return out;
}

function bundledProblems(line, file, plugin) {
  return [...line.matchAll(BUNDLED)].flatMap(([whole, variable, rest]) => {
    const base = variable === 'PLUGIN_ROOT' ? plugin : skillOf(plugin, file);
    if (!base) return [];
    const target = path.resolve(base, rest.replace(/\.+$/, ''));
    if (leaves(plugin, target)) return [`"${whole}" leaves the plugin folder: \${CLAUDE_PLUGIN_ROOT} is already the folder of the plugin. Remove the "../"`];
    return fs.existsSync(target) ? [] : [`"${whole}" does not exist in the plugin`];
  });
}

export function checkSelfContained({ root }) {
  const errors = [];
  const unmeasured = [];
  const licence = read(path.join(root, 'LICENSE'));
  if (licence === null) unmeasured.push('LICENSE at the root cannot be read, so the copies in the plugins were not compared');
  const plugins = fs.existsSync(path.join(root, 'plugins')) ? pluginFolders(path.join(root, 'plugins')) : [];
  if (plugins.length === 0) unmeasured.push('no plugin folder found under plugins/');
  let filesScanned = 0;
  for (const folder of plugins) {
    const plugin = path.join(root, 'plugins', folder);
    const where = slashes(path.relative(root, plugin));
    const copy = read(path.join(plugin, 'LICENSE'));
    const fix = `Run: cp LICENSE ${where}/LICENSE`;
    if (copy === null) errors.push(`${where}: the licence file is missing, and an installed plugin has only its own folder. ${fix}`);
    else if (licence !== null && lf(copy) !== lf(licence)) errors.push(`${where}/LICENSE: differs from the LICENSE file at the root. ${fix}`);
    for (const file of walk(plugin)) {
      filesScanned += 1;
      const rel = slashes(path.relative(root, file));
      const text = fs.readFileSync(file, 'utf8');
      if (/\bAUTHORING\b/.test(text) && !text.includes(AUTHORING_URL)) {
        const line = text.split('\n').findIndex((l) => /\bAUTHORING\b/.test(l)) + 1;
        errors.push(`${rel}:${line}: names AUTHORING.md, which an installed plugin does not have. State the rule and drop the name, or give the full address once: ${AUTHORING_URL}`);
      }
      const markdown = file.endsWith('.md');
      if (!markdown && !file.endsWith('.json')) continue;
      (markdown ? noComments(text) : text).split('\n').forEach((line, i) => {
        const problems = [...bundledProblems(line, file, plugin), ...(markdown ? markdownProblems(line, file, plugin) : [])];
        for (const p of problems) errors.push(`${rel}:${i + 1}: ${p}`);
      });
    }
  }
  return { status: unmeasured.length ? 'unmeasured' : errors.length ? 'drift' : 'clean', errors, unmeasured, pluginsCompared: plugins.length, filesScanned };
}
