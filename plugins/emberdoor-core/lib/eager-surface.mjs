/**
 * What the enabled plugins put in the context of every session: the name, `description` and
 * `when_to_use` of each agent and skill. This is the definition Claude Code gives for the
 * "Always-on" figure of `claude plugin details`
 * (https://code.claude.com/docs/en/plugins/measure, read 2026-12-24).
 *
 * A skill with `disable-model-invocation: true` is counted as a skill and costs nothing here: "Description not in
 * context, full skill loads when invoked" (https://code.claude.com/docs/en/skills, read 2026-12-31). `claude plugin details` still adds its
 * description to "Always-on" (seen on 2026-12-31), so for such a skill the two figures differ.
 *
 * Tokens are an estimate at ~4 characters each. Claude Code may send less than this: it drops
 * skill descriptions once the skill listing passes 1% of the model's context window
 * (https://code.claude.com/docs/en/skills, read 2026-12-24), so the figure is an upper bound.
 */
import fs from 'node:fs';
import path from 'node:path';
import { estimateTokens } from './emberdoor.mjs';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';

/** One frontmatter value as YAML reads it: plain, quoted, continued on the next lines, or a `>` / `|` block. */
export function frontmatterText(source, key) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  if (!block) return '';
  const lines = block[1].split(/\r?\n/);
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (at < 0) return '';
  const head = lines[at].slice(key.length + 1).trim();
  const after = lines.slice(at + 1);
  const end = after.findIndex((l) => l.trim() !== '' && !/^\s/.test(l));
  const body = (end < 0 ? after : after.slice(0, end)).map((l) => l.trim());
  const blockScalar = /^([>|])[+-]?\d*$/.exec(head);
  if (blockScalar?.[1] === '|') return body.join('\n').trim();
  const joined = [blockScalar ? '' : head, ...body].join(' ').replace(/\s+/g, ' ').trim();
  return joined.replace(/^(['"])([\s\S]*)\1$/, '$2');
}

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const entries = (dir) => { try { return fs.readdirSync(dir).sort(); } catch { return []; } };

const agentFiles = (root) => entries(path.join(root, 'agents')).filter((f) => f.endsWith('.md'))
  .map((f) => ({ kind: 'agent', id: f.slice(0, -'.md'.length), file: path.join(root, 'agents', f) }));
const skillFiles = (root) => entries(path.join(root, 'skills'))
  .map((d) => ({ kind: 'skill', id: d, file: path.join(root, 'skills', d, 'SKILL.md') })).filter((s) => isFile(s.file));

function listingTokens(plugin, { id, file }) {
  const source = fs.readFileSync(file, 'utf8');
  if (/^true\b/.test(frontmatterText(source, 'disable-model-invocation'))) return 0;
  const text = [frontmatterText(source, 'description'), frontmatterText(source, 'when_to_use')].filter(Boolean).join(' ');
  return estimateTokens(`${plugin}:${id}: ${text}`);
}

/**
 * `{ total, agents, skills, plugins, byPlugin: [{ plugin, agents, skills, tokens }] }`, largest first.
 * `enabled` is a Set of plugin names, or null for every plugin found beside the kernel, in the
 * repository layout and in the marketplace cache layout alike.
 */
export function eagerSurface({ pluginsDir = defaultPluginsDir(), enabled = null } = {}) {
  const byPlugin = pluginRoots(pluginsDir)
    .filter((p) => enabled === null || enabled.has(p.name))
    .map(({ name, root }) => {
      const agents = agentFiles(root);
      const skills = skillFiles(root);
      const tokens = [...agents, ...skills].reduce((n, item) => n + listingTokens(name, item), 0);
      return { plugin: name, agents: agents.length, skills: skills.length, tokens };
    })
    .sort((a, b) => b.tokens - a.tokens || a.plugin.localeCompare(b.plugin));
  const sum = (k) => byPlugin.reduce((n, p) => n + p[k], 0);
  return { total: sum('tokens'), agents: sum('agents'), skills: sum('skills'), plugins: byPlugin.length, byPlugin };
}
