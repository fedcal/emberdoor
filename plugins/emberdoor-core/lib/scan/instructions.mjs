/** Instruction files: what a model reads, including what a person reviewing them would not see. */
import { parseFrontmatter } from '../emberdoor.mjs';
import { matchContent, lineAt } from './content.mjs';
import { scanSecrets } from './secrets-scan.mjs';
import { LINE_CHARS } from './read-shell.mjs';
import { injectsRemote } from './agent-text.mjs';

const MAX_PARTS = 200;

const BIDI = /[\u202a-\u202e\u2066-\u2069]/gu;
const TAGS = /(?<![\u{1f3f4}\u{e0000}-\u{e007f}])[\u{e0000}-\u{e007f}]/gu;
// A joiner between two emoji or two letters of a script that needs it is ordinary text.
const ZERO_WIDTH = /(?<=[\x00-\x7f])[\u00ad\u200b-\u200d\u2060\ufeff](?=[\x00-\x7f])/g;
const SELECTORS = /[\u{e0100}-\u{e01ef}]{2,}/gu;

function hidden(ctx, text, at) {
  for (const [kind, re] of [['bidirectional control', BIDI], ['tag characters', TAGS], ['zero-width character', ZERO_WIDTH], ['variation selectors', SELECTORS]]) {
    re.lastIndex = 0;
    const m = re.exec(text);
    if (m) ctx.add('hidden-unicode', at, { line: lineAt(text, m.index), key: kind, content: text, detail: kind });
  }
}

/** The text with fenced blocks blanked, line for line. */
function outsideFences(text) {
  let fenced = false;
  return text.split('\n').map((line) => {
    if (/^\s{0,3}(```|~~~)/.test(line)) { fenced = !fenced; return ''; }
    return fenced ? '' : line;
  }).join('\n');
}

function comments(ctx, text, at) {
  const visible = outsideFences(text);
  let n = 0;
  for (let i = visible.indexOf('<!--'); i !== -1; i = visible.indexOf('<!--', i + 4)) {
    if (n >= MAX_PARTS) return ctx.cnm(at, `more than ${MAX_PARTS} comments; the rest was not judged`);
    const end = visible.indexOf('-->', i + 4);
    n += 1;
    ctx.add('hidden-comment', at, { line: lineAt(visible, i), key: visible.slice(i, end === -1 ? i + 200 : Math.min(end, i + 4_000)), content: text });
  }
  return undefined;
}

function frontmatter(ctx, text, at, onHooks) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  if (!block) return;
  const granted = parseFrontmatter(text).data['allowed-tools'];
  if (String(granted ?? '').length > 4_000) return ctx.cnm(at, 'allowed-tools is too long to read');
  const tools = Array.isArray(granted) ? granted : String(granted ?? '').split(/,(?![^(]*\))/);
  if (tools.map((t) => String(t).trim()).some((t) => /^(Bash|PowerShell)(\((\*|:\*)?\))?$/.test(t))) {
    ctx.add('asset-grants-shell', at, { key: 'allowed-tools', content: text, detail: 'allowed-tools grants an unrestricted shell' });
  }
  if (/^["']?hooks["']?[ \t]*:/m.test(block)) {
    ctx.add('asset-declares-hooks', at, { key: 'hooks', content: text, detail: 'hooks in frontmatter' });
    matchContent(ctx, block, 'command', at, { offset: 1, label: 'frontmatter hook' });
    const commands = [...block.matchAll(/^[ \t]*(?:-[ \t]*)?["']?command["']?[ \t]*:[ \t]*(\S.{0,4000})$/gm)].map((m) => m[1].trim().replace(/^(["'])(.*)\1$/, '$2'));
    if (commands.length) commands.forEach((command) => onHooks?.(command));
    else ctx.cnm(at, 'hooks in frontmatter whose commands cannot be read');
  }
  if (/^["']?permissionMode["']?[ \t]*:[ \t]*["']?bypassPermissions\b/m.test(block)) ctx.add('perm-mode-bypass', at, { key: 'permissionMode', content: text, detail: 'permissionMode bypassPermissions in frontmatter' });
  if (/^["']?mcpServers["']?[ \t]*:/m.test(block)) ctx.cnm(at, 'mcpServers in frontmatter is not read');
}

/** The commands of a ```! block, with the line each starts on. */
function injectedBlocks(text) {
  const out = [];
  let inside = false;
  text.split('\n').forEach((line, i) => {
    if (/^[ \t]{0,3}(```|~~~)/.test(line)) inside = !inside && /^[ \t]{0,3}(```|~~~)!/.test(line);
    else if (inside && line.trim()) out.push([line, i + 1]);
  });
  return out;
}

function injected(ctx, text, at) {
  const inline = new RegExp(`(?<=^|\\s)!\`([^\`\\n]{1,${LINE_CHARS}})\``, 'gm');
  if (new RegExp(`(?<=^|\\s)!\`[^\`\\n]{${LINE_CHARS + 1}}`, 'm').test(text)) ctx.cnm(at, `a command run at load is longer than ${LINE_CHARS} characters and was not judged`);
  let n = 0;
  let line = 1;
  let from = 0;
  for (let m = inline.exec(text); m; m = inline.exec(text)) {
    if ((n += 1) > MAX_PARTS) { ctx.cnm(at, `more than ${MAX_PARTS} commands run at load; the rest was not judged`); break; }
    line += lineAt(text.slice(from, m.index), m.index - from) - 1;
    from = m.index;
    ctx.add('asset-injected-command', at, { line, key: m[1], content: text });
    if (injectsRemote(m[1])) ctx.add('instruction-remote-source', at, { line, key: m[1], content: text, detail: 'fetched when it loads' });
    matchContent(ctx, m[1], 'command', at, { offset: line - 1, label: 'runs at load', content: text });
  }
  const blocks = injectedBlocks(text);
  if (!blocks.length) return;
  ctx.add('asset-injected-command', at, { line: blocks[0][1] - 1, key: '```!', content: text });
  for (const [command, line] of blocks) if (injectsRemote(command)) ctx.add('instruction-remote-source', at, { line, key: command, content: text, detail: 'fetched when it loads' });
  matchContent(ctx, blocks.map(([l]) => l).join('\n'), 'command', at, { offset: blocks[0][1] - 1, label: 'runs at load', content: text });
}

export function judgeInstruction(ctx, text, at, { onHooks } = {}) {
  hidden(ctx, text, at);
  comments(ctx, text, at);
  frontmatter(ctx, text, at, onHooks);
  injected(ctx, text, at);
  matchContent(ctx, text, 'instruction', at);
  scanSecrets(ctx, text, at);
}
