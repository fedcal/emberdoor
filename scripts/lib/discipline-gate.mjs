/**
 * validate-assets gate for Emberdoor's independence from other plugins (ROADMAP M92, D28, D33).
 *
 *   1. No asset under plugins/ names the superpowers plugin, in any spelling or case. An asset
 *      that lists a skill id such as `superpowers:test-driven-development` fails with its file
 *      and line. Sites listed in ALLOWED_SITES are exempt while a replacement is still being
 *      built; that list may only get shorter (a test pins its length).
 *   2. Every `emberdoor-<plugin>:<name>` id named in an asset resolves to a skill, agent, command, hook or workflow
 *      shipped by that plugin, so a handoff never dangles.
 *
 * Returns the drift-gate shape of scripts/validate-assets.mjs: { status, errors, unmeasured }.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Sites still allowed to name the plugin, as `plugins/...` relative paths. Shrinks only. */
export const ALLOWED_SITES = [];

const TEXT = /\.(md|mjs|js|json|ya?ml|sh|txt)$/;
const NAME = /super\s?powers/i;
const ID = /(?<![\w-])(emberdoor-[a-z]+):([a-z][a-z0-9-]*)/g;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (TEXT.test(e.name)) out.push(p);
  }
  return out;
}

function resolves(pluginsDir, plugin, name) {
  const base = path.join(pluginsDir, plugin);
  return fs.existsSync(path.join(base, 'skills', name, 'SKILL.md'))
    || fs.existsSync(path.join(base, 'agents', `${name}.md`))
    || fs.existsSync(path.join(base, 'commands', `${name}.md`))
    || ['.mjs', '.js', '.sh'].some((x) => fs.existsSync(path.join(base, 'hooks', `${name}${x}`)))
    || fs.existsSync(path.join(base, 'workflows', `${name}.js`))
    || (plugin === 'emberdoor-core' && name === 'emberdoor'); // the MCP server
}

export function checkDisciplines({ root, allowed = ALLOWED_SITES }) {
  const errors = [];
  const pluginsDir = path.join(root, 'plugins');
  if (!fs.existsSync(pluginsDir)) return { status: 'unmeasured', errors, unmeasured: ['plugins/ not found'], sitesAllowed: allowed.length };
  const files = walk(pluginsDir);
  let named = 0;
  for (const file of files) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    const exempt = allowed.includes(rel);
    lines.forEach((line, i) => {
      if (NAME.test(line) && !exempt) { named += 1; errors.push(`${rel}:${i + 1}: names another plugin; Emberdoor owns this discipline (AUTHORING.md §0 rule 3, §7)`); }
      if (!/^---\s*$/.test(line)) for (const m of line.matchAll(ID)) {
        if (fs.existsSync(path.join(pluginsDir, m[1])) && !resolves(pluginsDir, m[1], m[2])) {
          errors.push(`${rel}:${i + 1}: \`${m[1]}:${m[2]}\` does not resolve to a skill, agent, command, hook or workflow`);
        }
      }
    });
  }
  return { status: errors.length ? 'drift' : 'clean', errors, unmeasured: [], sitesAllowed: allowed.length, sitesNamed: named, filesScanned: files.length };
}
