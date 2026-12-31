/**
 * What the enabled plugins put in the context of every session: the name, `description` and
 * `when_to_use` of each agent and skill. This is the definition Claude Code gives for the
 * "Always-on" figure of `claude plugin details`
 * (https://code.claude.com/docs/en/plugins/measure, read 2026-12-24).
 *
 * Tokens are an estimate at ~4 characters each, and no bound in either direction. A session may carry
 * less, because Claude Code drops skill descriptions once the skill listing passes 1% of the model's
 * context window (https://code.claude.com/docs/en/skills, read 2026-12-24). The same text may be more
 * tokens than this: Claude Code's own estimate is higher (`CLAUDE_CODE_COUNTS`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { estimateTokens } from './emberdoor.mjs';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';

/** How far the "Always-on" figure of `claude plugin details` is above ours. `plugin-cost.test.mjs` holds it to `scripts/data/plugin-cost.json`. */
export const CLAUDE_CODE_COUNTS = Object.freeze({ total: 27, low: 16, high: 36, plugins: 35, version: '2.1.358', day: '2026-12-31' });
/** The two lines every command prints beside our estimate. */
export function gapLines({ total, low, high, plugins, version, day } = CLAUDE_CODE_COUNTS) {
  return [`Claude Code's own estimate of the same text is ${total}% higher over all ${plugins} plugins, ${low}% to ${high}% by plugin`,
    `(${version}, ${day}). Neither is the tokens billed.`];
}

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
