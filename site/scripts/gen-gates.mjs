#!/usr/bin/env node
// Generates reference/gates/<id>.md (EN and IT) from hooks.json, guard-bash.mjs RULES and
// lib/secrets.mjs, plus the hand-written parts in gates-prose.mjs and the captured examples
// below. A gate two hooks apply lists both scripts and every registration. `--check` exits 1 when a committed page differs. Node standard library only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GATES, BASH_HEREDOC } from './gates-prose.mjs';
import { HEREDOC_SAFE_COMMANDS, HEREDOC_MESSAGE_COMMANDS, HEREDOC_MESSAGE_TOOLS } from '../../plugins/foundry-core/lib/heredoc-data.mjs';
import { reviewDate } from './lib/gen-util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CORE = path.join(ROOT, 'plugins', 'foundry-core');
const REVIEWED = reviewDate(['plugins/foundry-core/hooks', 'plugins/foundry-core/lib']);
const DOCS = path.join(ROOT, 'site', 'src', 'content', 'docs');
const check = process.argv.includes('--check');

const hooks = JSON.parse(fs.readFileSync(path.join(CORE, 'hooks', 'hooks.json'), 'utf8')).hooks;
const bashSrc = fs.readFileSync(path.join(CORE, 'hooks', 'guard-bash.mjs'), 'utf8');
const secretsSrc = fs.readFileSync(path.join(CORE, 'lib', 'secrets.mjs'), 'utf8');
const writeSrc = fs.readFileSync(path.join(CORE, 'hooks', 'guard-write.mjs'), 'utf8');

// Where each script is registered: [{event, matcher, timeout}].
const registered = (script) => Object.entries(hooks).flatMap(([event, groups]) => groups.flatMap((g) => g.hooks
  .filter((h) => (h.args || []).some((a) => a.endsWith(`/${script}`)))
  .map((h) => ({ event, matcher: g.matcher || '-', timeout: h.timeout }))));

// RULES of guard-bash: id and why, read from the source text.
const rulesBlock = bashSrc.slice(bashSrc.indexOf('const RULES = ['), bashSrc.indexOf('/** The longest command'));
const bashRules = {};
for (const m of rulesBlock.matchAll(/id:\s*'([a-z0-9-]+)'/g)) {
  const rest = rulesBlock.slice(m.index);
  const why = rest.match(/why:\s*'((?:\\'|[^'])*)'/);
  bashRules[m[1]] = why ? why[1].replace(/\\'/g, "'") : '';
}
const secrets = [...secretsSrc.matchAll(/\{\s*id:\s*'([a-z-]+)',\s*re:\s*(\/.+\/[a-z]*),\s*label:\s*'([^']+)'/g)]
  .map((m) => ({ id: m[1], re: m[2], label: m[3] }));

const NO_OVERRIDE_TEXT = 'This rule has no override: the files it guards decide which rules can be overridden.';
const problems = [];
for (const id of Object.keys(bashRules)) if (!GATES[id]) problems.push(`guard-bash rule ${id} has no entry in gates-prose.mjs`);
for (const [id, g] of Object.entries(GATES)) if (g.kind === 'bash' && !bashRules[id]) problems.push(`gates-prose.mjs ${id} is not a guard-bash rule`);
if (secrets.length !== 10) problems.push(`expected 10 secret detectors, found ${secrets.length}`);
for (const needle of ["policyOverride(policy, 'protected-path')", "policyOverride(policy, 'read-before-write')"]) {
  if (!writeSrc.includes(needle)) problems.push(`guard-write.mjs no longer contains ${needle}`);
}
// A Bash rule page says "no override" only if the hook says so too, and the other way round.
const neverBlock = bashSrc.match(/const NEVER_OVERRIDABLE = new Set\(\[([^\]]*)\]\)/);
const never = neverBlock ? [...neverBlock[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]) : null;
if (!never || !bashSrc.includes(NO_OVERRIDE_TEXT)) problems.push('guard-bash.mjs: NEVER_OVERRIDABLE or its message was not found');
else for (const [id, g] of Object.entries(GATES)) if (g.kind === 'bash' && (g.override === null) !== never.includes(id)) problems.push(`gates-prose.mjs ${id}: override does not match NEVER_OVERRIDABLE in guard-bash.mjs`);
if (problems.length) { console.error(problems.join('\n')); process.exit(2); }

const ovJson = (id) => `{"overrides":[{"gate":"${id}","reason":"<why>","expires":"<YYYY-MM-DD>"}]}`;
// Mirrors blockReason() of guard-bash.mjs: a rule with no override prints no override recipe.
const NO_OVERRIDE = NO_OVERRIDE_TEXT;
const bashOut = (id) => (GATES[id].override === null
  ? `Foundry gate \`${id}\` blocked this command.\n${bashRules[id]}\n${NO_OVERRIDE}`
  : `Foundry gate \`${id}\` blocked this command.\n${bashRules[id]}\n\nIf it is genuinely required, add an override to \`.foundry/overrides.json\`:\n${ovJson(id)}`);
const OUT = {
  'foundry-config-write': { exit: 2, ch: 'stderr', text: bashOut('foundry-config-write') },
  'skill-shell-command': { exit: 2, ch: 'stderr', text: `Foundry gate \`rm-recursive-force\` blocked a shell command that skill \`cleanup\` injected while loading.\n${bashRules['rm-recursive-force']}\n\nIf it is genuinely required, add an override to \`.foundry/overrides.json\`:\n${ovJson('rm-recursive-force')}` },
  'command-too-long': { exit: 2, ch: 'stderr', text: 'Foundry gate `guard-bash` denied this command without checking it: it is 100006 characters long, above the 100000-character limit a gate can check inside its timeout.\nWrite the commands to a script file, read it, and run the script instead.\nThis limit has no override: an override would let through a command no rule has read.' },
  'unreadable-input': { exit: 2, ch: 'stderr', text: 'Foundry gate `guard-bash` denied this tool call because its hook input was unreadable: tool_input.command is missing or not a string.\nA gate that cannot see what it is gating fails closed instead of letting the call through.\nTop-level fields received: tool_name, tool_input.\nClaude Code sends a JSON object carrying every field this gate reads. If this session runs in another tool that imports .claude/ hooks (its payload is not the Claude Code shape), Foundry\'s gates do not support that tool yet. Tell the person running this session; what they can do is described at https://fedcal.github.io/foundry/en/reference/hooks/.' },
  secrets: { exit: 2, ch: 'stderr', text: 'Foundry blocked this write: it contains what looks like an AWS access key id.\nMove the value to an environment variable or a secret manager and reference it by name.\nIf this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.' },
  'protected-path': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.\\nChanges here affect CI, dependency integrity, applied migrations or the checks that judge the code (lint, format, coverage thresholds). Confirm this is intended."}}' },
  'read-before-write': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`src/app.js` already exists and has not been read in this session, so this write would replace content that was never seen.\\nRead the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate `read-before-write` in .foundry/overrides.json."}}' },
  'foundry-config': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.foundry/config.json` is part of Foundry\'s own configuration, which decides whether every Foundry gate is on and what it lets through, so a change to it is always confirmed by a person.\\nConfirm only if you asked for this change."}}' },
  'verify-before-claiming': { exit: 0, ch: 'stdout', text: '{"decision":"block","reason":"Foundry gate `verify-before-claiming`: this turn states the work is complete or passing, but no verification receipt backs it — claim \\"test\\": no test command ran in this turn; claim \\"done\\": no test command ran in this turn.\\nRun `npm test` now, after your last edit, and report its real output — including failures.\\nIf the work is not verified, say so plainly instead of claiming it: state what was not run and why."}' },
  'subagent-firewall': { exit: 0, ch: 'stdout', text: '{"decision":"block","reason":"Foundry context firewall: this subagent returned ~925 tokens, over the 900-token hard limit (target: 300).\\n\\nWrite the full output to the blackboard with the `blackboard_write` tool of the `foundry` MCP server, then reply with only:\\n- the artifact path\\n- a summary of at most 300 tokens\\n- any blocking question\\n\\nDo not paste file contents, diffs or long listings into your reply."}' },
  connector: { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Foundry connector gate (Tier 2): mcp__acme__send_invoice is classified outward — its operation \\"send_invoice\\" carries a write or send verb. A third party can observe this call. Confirm it only if you meant it; when it runs, foundry-business writes one action-ledger row (tool name and outcome, never its arguments).\\nIn headless mode (claude -p) this confirmation cannot be shown, so the call is denied: run it in an interactive session, or, if this tool only reads, classify it under connectors.toolClasses.read in .foundry/config.json, a change reviewed in git."}}' },
  'strike-check': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"SubagentStop","additionalContext":"Foundry lateral protocol: this reply has no `STRIKE:` line. End it with `STRIKE: skip (clear) - <why, 15 words or fewer>` if the task was clear, or `STRIKE: scan - <path>` after writing the strike.v1 record with blackboard_write under the agent name \\"solution-architect.strike\\". See foundry-core references/lateral-strike.md."}}' },
};
for (const [id, g] of Object.entries(GATES)) if (g.kind === 'bash') OUT[id] = { exit: 2, ch: 'stderr', text: bashOut(id) };

const DECISION = {
  bash: { en: 'deny; at `warn` ask (a skill-injected command: deny)', it: 'deny; con `warn` ask (comando iniettato da una skill: deny)' },
  limit: { en: 'deny', it: 'deny' },
  skill: { en: 'deny at `gate` and at `warn`', it: 'deny con `gate` e con `warn`' },
  failclosed: { en: 'deny at `gate` and at `warn`', it: 'deny con `gate` e con `warn`' },
  secrets: { en: 'deny at `gate` and at `warn`', it: 'deny con `gate` e con `warn`' },
  'ask-write': { en: 'ask at `gate` and at `warn`', it: 'ask con `gate` e con `warn`' },
  'ask-connector': { en: 'ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver', it: 'ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore' },
  stop: { en: 'block (strike-check: add context at `warn`)', it: 'block (strike-check: aggiunge contesto con `warn`)' },
};
const SWITCH = {
  'verify-before-claiming': '`verifyOnStop: false`', 'subagent-firewall': '`enforcement: "off"`', 'strike-check': '`lateralStrike: "off"` (default)',
  secrets: '`secretScan: false`', 'read-before-write': '`readBeforeWrite: false`', 'protected-path': '`protectedPaths: []`', connector: '`connectors.gate: false`',
  'foundry-config': '`enforcement: "off"`', 'unreadable-input': '`enforcement: "off"`', 'command-too-long': '`enforcement: "off"`',
};
const L = {
  en: { summary: 'At a glance', script: 'Hook script', reg: 'Registered on', decision: 'Decision', override: 'Override id', sw: 'Config switch', fires: 'When it fires', example: 'Example', input: 'Input', output: 'Result', miss: 'Does not catch', none: 'none', det: 'Detectors', id: 'Id', pat: 'Pattern', what: 'Matches', exit: 'exit', stderr: 'stderr', stdout: 'stdout', lead: 'Gate', all: 'All gates', desc: (s) => s, ovNote: (o) => `\`${o}\` in \`.foundry/overrides.json\`, with a reason and an expiry date`, evt: 'Event', matcher: 'matcher', timeout: 'Timeout', idx: 'Gate reference', idxDesc: 'One page per Foundry gate: when it fires, what it decides, how to configure or override it, and what it does not catch.', idxIntro: 'Each page below is generated from `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` and `gates-prose.mjs` by `site/scripts/gen-gates.mjs`; the example output is captured from the real hook. The concept page [Gates](/foundry/en/concepts/gates/) explains how they fit together.', gate: 'Gate', kind: 'Hook' },
  it: { summary: 'In breve', script: 'Script dell\'hook', reg: 'Registrato su', decision: 'Decisione', override: 'Id di override', sw: 'Chiave di configurazione', fires: 'Quando scatta', example: 'Esempio', input: 'Input', output: 'Risultato', miss: 'Cosa non intercetta', none: 'nessuno', det: 'Rilevatori', id: 'Id', pat: 'Pattern', what: 'Riconosce', exit: 'exit', stderr: 'stderr', stdout: 'stdout', lead: 'Gate', all: 'Tutti i gate', desc: (s) => s, ovNote: (o) => `\`${o}\` in \`.foundry/overrides.json\`, con motivo e data di scadenza`, evt: 'Evento', matcher: 'matcher', timeout: 'Timeout', idx: 'Riferimento dei gate', idxDesc: 'Una pagina per ogni gate di Foundry: quando scatta, cosa decide, come configurarlo o aggirarlo e cosa non intercetta.', idxIntro: 'Ogni pagina qui sotto è generata da `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` e `gates-prose.mjs` con `site/scripts/gen-gates.mjs`; l\'output dell\'esempio è catturato dall\'hook reale. La pagina concettuale [Gate](/foundry/it/concepts/gates/) spiega come si compongono.', gate: 'Gate', kind: 'Hook' },
};
const HEREDOC_SAFE = HEREDOC_SAFE_COMMANDS.map((c) => `\`${c}\``).join(', ');
const HEREDOC_MESSAGE = HEREDOC_MESSAGE_COMMANDS.map((c) => `\`${c}\``).join(', ');
const HEREDOC_TOOLS = Object.entries(HEREDOC_MESSAGE_TOOLS).map(([tool, subs]) => `\`${tool} ${subs.join('|')}\``);
const scriptsOf = (g) => g.script.split(',').map((x) => x.trim().replace(/ \(.*/, ''));
const q = (s) => `"${s.replace(/"/g, '\\"')}"`;
const firstSentence = (s) => s.split(/(?<=\.)\s/)[0];

function page(id, g, loc) {
  const t = L[loc]; const p = g[loc];
  // Every script of the gate, each registration once: a gate two hooks apply is registered on both.
  const regs = scriptsOf(g).flatMap(registered)
    .filter((r, i, all) => all.findIndex((o) => o.event === r.event && o.matcher === r.matcher) === i);
  const regLine = regs.length ? regs.map((r) => `\`${r.event}\` (${t.matcher} \`${r.matcher.replace(/\|/g, '\\|')}\`, ${r.timeout} s)`).join('; ') : '-';
  const ov = g.override ? (g.override.includes(' ') ? g.override : t.ovNote(g.override)) : t.none;
  const o = OUT[id];
  const rows = [
    [t.script, g.script.split(',').map((s) => `\`${s.trim()}\``).join(', ')],
    [t.reg, regLine],
    [t.decision, DECISION[g.kind][loc]],
    [t.override, ov],
    ...(SWITCH[id] ? [[t.sw, SWITCH[id]]] : []),
  ];
  let body = `---\ntitle: ${id}\ndescription: ${q(firstSentence(p.summary).replace(/`/g, ''))}\nsidebar:\n  order: ${Object.keys(GATES).indexOf(id) + 2}\nlast_reviewed: "${REVIEWED}"\n---\n\n${p.summary}\n\n`;
  body += `## ${t.summary}\n\n| | |\n|---|---|\n${rows.map(([a, b]) => `| ${a} | ${b} |`).join('\n')}\n\n`;
  body += `## ${t.fires}\n\n${p.fires}\n\n`;
  if (g.kind === 'secrets') {
    body += `### ${t.det}\n\n| ${t.id} | ${t.pat} |\n|---|---|\n${secrets.map((s) => `| \`${s.id}\` (${s.label}) | \`${s.re.replace(/\|/g, '\\|')}\` |`).join('\n')}\n\n`;
  }
  body += `## ${t.example}\n\n${t.input}:\n\n\`\`\`text\n${g.input}\n\`\`\`\n\n${t.output} (${t.exit} ${o.exit}, ${o.ch}):\n\n\`\`\`text\n${o.text}\n\`\`\`\n\n`;
  body += `## ${t.miss}\n\n${p.miss}\n`;
  // Every rule that reads Bash command text shares one account of heredoc bodies (issue #166).
  if (g.kind === 'bash' || g.kind === 'skill') body += `\n${BASH_HEREDOC[loc](HEREDOC_SAFE, HEREDOC_MESSAGE, HEREDOC_TOOLS)}\n`;
  return body;
}

function index(loc) {
  const t = L[loc];
  const rows = Object.entries(GATES).map(([id, g]) => `| [\`${id}\`](/foundry/${loc}/reference/gates/${id}/) | ${scriptsOf(g).map((x) => `\`${x}\``).join(', ')} | ${DECISION[g.kind][loc]} |`);
  return `---\ntitle: ${t.idx}\ndescription: ${q(t.idxDesc)}\nsidebar:\n  order: 1\nlast_reviewed: "${REVIEWED}"\n---\n\n${t.idxIntro}\n\n| ${t.gate} | ${t.kind} | ${t.decision} |\n|---|---|---|\n${rows.join('\n')}\n`;
}

let stale = 0;
const emit = (file, content) => {
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (cur === content) return;
  stale += 1;
  if (check) { console.error(`out of date: ${path.relative(ROOT, file)}`); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
for (const loc of ['en', 'it']) {
  const dir = path.join(DOCS, loc, 'reference', 'gates');
  emit(path.join(dir, 'index.md'), index(loc));
  for (const [id, g] of Object.entries(GATES)) emit(path.join(dir, `${id}.md`), page(id, g, loc));
}
if (check && stale) { console.error('run: node site/scripts/gen-gates.mjs'); process.exit(1); }
console.log(check ? 'gates pages are current' : `wrote ${stale} gates page(s)`);
