/** Instruction files: what a model reads, including what a person reviewing them would not see. */
import { parseFrontmatter } from '../foundry.mjs';
import { matchContent, lineAt } from './content.mjs';
import { scanSecrets } from './secrets-scan.mjs';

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
  for (let i = visible.indexOf('<!--'); i !== -1 && n < 20; i = visible.indexOf('<!--', i + 4)) {
    const end = visible.indexOf('-->', i + 4);
    n += 1;
    ctx.add('hidden-comment', at, { line: lineAt(visible, i), key: visible.slice(i, end === -1 ? i + 200 : end), content: text });
  }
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
  if (/^hooks\s*:/m.test(block)) {
    ctx.add('asset-declares-hooks', at, { key: 'hooks', content: text, detail: 'hooks in frontmatter' });
    matchContent(ctx, block, 'command', at, { offset: 1, label: 'frontmatter hook' });
    const commands = [...block.matchAll(/^\s*-?\s*command\s*:\s*(.{1,500})$/gm)].map((m) => m[1].trim().replace(/^(["'])(.*)\1$/, '$2'));
    if (commands.length) commands.forEach((command) => onHooks?.(command));
    else ctx.cnm(at, 'hooks in frontmatter whose commands cannot be read');
  }
  if (/^permissionMode\s*:\s*["']?bypassPermissions\b/m.test(block)) ctx.add('perm-mode-bypass', at, { key: 'permissionMode', content: text, detail: 'permissionMode bypassPermissions in frontmatter' });
  if (/^mcpServers\s*:/m.test(block)) ctx.cnm(at, 'mcpServers in frontmatter is not read');
}

function injected(ctx, text, at) {
  const inline = /(?<=^|\s)!`([^`\n]{1,500})`/gm;
  let n = 0;
  for (let m = inline.exec(text); m && n < 20; m = inline.exec(text)) {
    n += 1;
    const line = lineAt(text, m.index);
    ctx.add('asset-injected-command', at, { line, key: m[1], content: text });
    matchContent(ctx, m[1], 'command', at, { offset: line - 1, label: 'runs at load' });
  }
  const fence = text.indexOf('```!');
  if (fence !== -1) ctx.add('asset-injected-command', at, { line: lineAt(text, fence), key: '```!', content: text });
}

export function judgeInstruction(ctx, text, at, { onHooks } = {}) {
  hidden(ctx, text, at);
  comments(ctx, text, at);
  frontmatter(ctx, text, at, onHooks);
  injected(ctx, text, at);
  matchContent(ctx, text, 'instruction', at);
  scanSecrets(ctx, text, at);
}
