/**
 * What `migrate` reads and never writes: restrictions a person wrote in places of their own that name
 * something of ours under a former name. They stop applying to the present name without a word, so
 * each is shown with its file and line:
 *   - deny and ask rules in the settings of a folder below the project's root;
 *   - hooks whose `matcher` or `if` names one of our tools, in every settings file that is read;
 *   - lists that refuse a server or a skill by name, where we may not write or cannot translate;
 *   - agents whose frontmatter names one in what they may use.
 *
 * Folders with a repository of their own, and node_modules, are not searched: they are other projects.
 */
import fs from 'node:fs';
import path from 'node:path';
import { missingRejections, missingTwins, namesFormer, openRejections, openRules } from './rule-twins.mjs';

const MAX_FOLDERS = 20_000;
const SETTINGS = ['settings.json', 'settings.local.json'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; } };

/** The `.claude` folders below `root`, its own left out: { folders, unread: [folder nobody could read] }. */
export function claudeFoldersBelow(root) {
  const queue = [root];
  const folders = [];
  const unread = [];
  for (let i = 0; i < queue.length; i += 1) {
    const list = entries(queue[i]);
    if (i >= MAX_FOLDERS) return { folders, unread: [...unread, `${queue[i]} and the folders after it: there are too many`] };
    if (!list) unread.push(queue[i]);
    else if (i === 0 || !list.some((e) => e.name === '.git')) {
      for (const e of list.filter((x) => x.isDirectory() && x.name !== '.git' && x.name !== 'node_modules')) {
        if (e.name === '.claude' && i > 0) folders.push(path.join(queue[i], e.name));
        else queue.push(path.join(queue[i], e.name));
      }
    }
  }
  return { folders, unread };
}

export const settingsIn = (folder) => SETTINGS.map((n) => path.join(folder, n)).filter((f) => fs.lstatSync(f, { throwIfNoEntry: false }));

const lineOf = (raw, text) => lineAt(raw, JSON.stringify(text));
const lineAt = (raw, json) => {
  const at = raw.toString('utf8').indexOf(json);
  return at < 0 ? '' : `:${raw.toString('utf8').slice(0, at).split('\n').length}`;
};

/** The deny and ask rules of a file we do not write that have no equal under the present name. */
export function rulesByHand({ file, data, raw }, ctx) {
  return ['deny', 'ask'].flatMap((k) => {
    const list = Array.isArray(data?.permissions?.[k]) ? data.permissions[k].filter((r) => typeof r === 'string') : [];
    const open = openRules(data?.permissions, k, ctx.product, ctx);
    return list.filter((r) => open.includes(r) || missingTwins({ [k]: [r] }, k, ctx.product, ctx).some((t) => !list.includes(t)))
      .map((r) => `${file}${lineOf(raw, r)}: ${k} rule ${r}`);
  });
}

/** The lists of a settings file that refuse something of ours under its former name only. */
export function rejectionsByHand({ file, data, raw, written }, ctx) {
  return [
    ...(written ? [] : missingRejections(data, ctx.product)).map((key) => `${file}${lineAt(raw, `"${key}"`)}: ${key} refuses our server`),
    ...openRejections(data, ctx.product).map(({ key, text }) => `${file}${lineAt(raw, `"${key}"`)}: ${key} names ${text}`),
  ];
}

/** The hooks of a settings file that start only for one of our tools under a former name. */
export function hooksByHand({ file, data, raw }, ctx) {
  if (!isObj(data?.hooks)) return [];
  return Object.entries(data.hooks).flatMap(([event, groups]) => {
    const all = (Array.isArray(groups) ? groups : []).filter(isObj);
    const texts = all.flatMap((g) => [g.matcher, ...(Array.isArray(g.hooks) ? g.hooks : []).map((h) => h?.if)]).filter((t) => typeof t === 'string');
    return [...new Set(texts)].filter((t) => !t.toLowerCase().includes(ctx.product) && namesFormer(t, ctx.product, texts, ctx))
      .map((t) => `${file}${lineOf(raw, t)}: ${event} hook for ${t}`);
  });
}

const USES = /^(?:tools|disallowedTools|skills|hooks|mcpServers)\s*:/;

/** The agent files in `dir` and below it. A linked file counts: it is only read. */
function agentFiles(dir) {
  return (entries(dir) ?? []).flatMap((e) => {
    const at = path.join(dir, e.name);
    if (e.isDirectory()) return agentFiles(at);
    return e.name.endsWith('.md') ? [at] : [];
  });
}

function headOf(file) {
  try {
    if (!fs.statSync(file).isFile()) return null;
    const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
    return lines[0] === '---' ? lines.slice(0, Math.max(lines.indexOf('---', 1), 0)) : [];
  } catch { return null; }
}

/** The lines of the agent files in `folder` that name one of our tools, skills or agents. */
export function agentsByHand(folder, ctx) {
  return agentFiles(path.join(folder, 'agents')).flatMap((file) => {
    const head = headOf(file);
    if (!head) return [`${file}: could not be read, and may limit an agent to our tools`];
    let uses = false;
    return head.flatMap((line, i) => {
      if (/^[^\s-]/.test(line)) uses = USES.test(line);
      return uses && !line.toLowerCase().includes(ctx.product) && namesFormer(line, ctx.product, head, ctx) ? [`${file}:${i + 1}: ${line.trim()}`] : [];
    });
  });
}
