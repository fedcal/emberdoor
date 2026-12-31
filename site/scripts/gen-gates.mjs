#!/usr/bin/env node
// Generates reference/gates/<id>.md and the rule table of start/limits.md (EN and IT) from hooks.json, guard-bash.mjs RULES and
// lib/secrets.mjs, plus the hand-written parts in gates-prose.mjs and the captured examples
// below. A gate two hooks apply lists both scripts and every registration. `--check` exits 1 when a committed page differs. Node standard library only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GATES, BASH_HEREDOC } from './gates-prose.mjs';
import { HEREDOC_SAFE_COMMANDS, HEREDOC_MESSAGE_COMMANDS, HEREDOC_MESSAGE_TOOLS } from '../../plugins/emberdoor-core/lib/heredoc-data.mjs';
import { SECRETS } from '../../plugins/emberdoor-core/lib/secrets.mjs';
import { secondFolderReason } from '../../plugins/emberdoor-core/lib/state-folder-rules.mjs';
import { COMMIT_WHY, DISCARD_WHY, REMOVAL_WHY, UNWATCHED } from '../../plugins/emberdoor-core/lib/shell-questions.mjs';
import { HOOKS_OFF_WHY } from '../../plugins/emberdoor-core/lib/hooks-off.mjs';
import { reviewDate, yamlString } from './lib/gen-util.mjs';
import { codeCell } from './lib/table-cell.mjs';
import { DECISION, SWITCH, limitsRegion, fillRegion } from './lib/gates-table.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CORE = path.join(ROOT, 'plugins', 'emberdoor-core');
const REVIEWED = reviewDate(['plugins/emberdoor-core/hooks', 'plugins/emberdoor-core/lib']);
const DOCS = path.join(ROOT, 'site', 'src', 'content', 'docs');
const check = process.argv.includes('--check');

const hooks = JSON.parse(fs.readFileSync(path.join(CORE, 'hooks', 'hooks.json'), 'utf8')).hooks;
const bashSrc = fs.readFileSync(path.join(CORE, 'hooks', 'guard-bash.mjs'), 'utf8');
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
const secrets = SECRETS.map((s) => ({ id: s.id, re: String(s.shape), label: s.label }));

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
  ? `Emberdoor gate \`${id}\` blocked this command.\n${bashRules[id]}\n${NO_OVERRIDE}`
  : `Emberdoor gate \`${id}\` blocked this command.\n${bashRules[id]}\n\nIf it is genuinely required, add an override to \`.emberdoor/overrides.json\`:\n${ovJson(id)}`);
const askedOut = (id, why) => ({ exit: 0, ch: 'stdout', text: JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `Emberdoor gate \`${id}\`: ${why}\n${UNWATCHED}` } }) });
const OUT = {
  'git-discard-work': askedOut('git-discard-work', DISCARD_WHY.branch),
  'git-commit-default-branch': askedOut('git-commit-default-branch', COMMIT_WHY('main')),
  'hooks-off': askedOut('hooks-off', HOOKS_OFF_WHY.all('.claude/settings.local.json')),
  'project-folder-removal': askedOut('project-folder-removal', REMOVAL_WHY),
  'emberdoor-config-write': { exit: 2, ch: 'stderr', text: bashOut('emberdoor-config-write') },
  'skill-shell-command': { exit: 2, ch: 'stderr', text: `Emberdoor gate \`rm-recursive-force\` blocked a shell command that skill \`cleanup\` injected while loading.\n${bashRules['rm-recursive-force']}\n\nIf it is genuinely required, add an override to \`.emberdoor/overrides.json\`:\n${ovJson('rm-recursive-force')}` },
  'command-too-long': { exit: 2, ch: 'stderr', text: 'Emberdoor gate `guard-bash` denied this command without checking it: it is 100006 characters long, above the 100000-character limit a gate can check inside its timeout.\nWrite the commands to a script file, read it, and run the script instead.\nThis limit has no override: an override would let through a command no rule has read.' },
  'unreadable-input': { exit: 2, ch: 'stderr', text: 'Emberdoor gate `guard-bash` denied this tool call because its hook input was unreadable: tool_input.command is missing or not a string.\nA gate that cannot see what it is gating fails closed instead of letting the call through.\nTop-level fields received: tool_name, tool_input.\nClaude Code sends a JSON object carrying every field this gate reads. If this session runs in another tool that imports .claude/ hooks (its payload is not the Claude Code shape), Emberdoor\'s gates do not support that tool yet. Tell the person running this session; what they can do is described at https://emberdoor.federicocalo.dev/en/reference/hooks/.' },
  secrets: { exit: 2, ch: 'stderr', text: 'Emberdoor blocked this write: it contains what looks like an AWS access key id.\nMove the value to an environment variable or a secret manager and reference it by name.\nIf this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.' },
  'protected-path': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.\\nChanges here affect CI, dependency integrity, applied migrations or the checks that judge the code (lint, format, coverage thresholds). Confirm this is intended."}}' },
  'person-decision': { exit: 0, ch: 'stdout', text: JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Emberdoor gate `person-decision`: `emberdoor decide` records the decision of a person, and here a program would answer in their place.\nquestion: May we publish these terms?\nabout: docs/terms.md\nprepared by: compliance-engine\nanswer: sign\nSay no, and run the command yourself in a terminal of your own if this is your decision.' } }) },
  'physical-actuation': { exit: 0, ch: 'stdout', text: JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Emberdoor gate `physical-actuation`: `esptool.py` writes or erases the flash of an ESP board. It can move, heat, switch or restart something in the physical world.\nEmberdoor sees the command, not the machine: it cannot tell a simulator from hardware, or whether somebody is near it. Say yes only if you are ready to stop it.\nIf nothing here can move, a person writes "product.physical-actuation": false with their name, the day and the reason in .emberdoor/compliance/profile.json ("provenance": decidedBy, decidedOn, reason), and this question ends.' } }) },
  'protected-data-path': { exit: 2, ch: 'stderr', text: 'Emberdoor gate `protected-data-path` kept what this shell command reads out of the conversation: `data/patients` is declared as real personal data in `industry.protectedDataPaths`.\nWork on synthetic or de-identified records instead: a fixture with the same fields and made-up values, or the structure only (column names, counts), which the person can paste.\nTo search the rest of the project, leave the folder out, for example `rg --glob \'!<folder>/**\'`. Only a person changes the list; this rule has no override.' },
  'open-decision': { exit: 0, ch: 'stdout', text: JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Emberdoor gate `open-decision`: This command prepares a release, and a question that holds releases is open:\n- healthcare d1: What is this software intended for? Is it a medical purpose: diagnosis, prevention, monitoring, prediction, prognosis, treatment or alleviation of disease; the same, or compensation, for an injury or a disability; the study or change of the body or of a process in it; information from samples of the body? For the product owner. Nobody has recorded an answer.\nThe person named there writes the answer in .emberdoor/industry/decisions/ (`emberdoor industry decisions new <pack> <decision>` makes the empty form). Emberdoor never answers it.' } }) },
  'read-before-write': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`src/app.js` already exists and has not been read in this session, so this write would replace content that was never seen.\\nRead the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate `read-before-write` in .emberdoor/overrides.json."}}' },
  'second-state-folder': { exit: 2, ch: 'stderr', text: secondFolderReason({ own: '<its folder>', other: '<the other name>' }) },
  'emberdoor-config': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.emberdoor/config.json` is part of Emberdoor\'s own configuration, which decides whether every Emberdoor gate is on and what it lets through, so a change to it is always confirmed by a person.\\nConfirm only if you asked for this change."}}' },
  'verify-before-claiming': { exit: 0, ch: 'stdout', text: '{"decision":"block","reason":"Emberdoor gate `verify-before-claiming`: the message says \\"Fixed the bug\\", and no test, build or lint command this gate knows ended without an error in this turn.\\nRun the project verification command and report its real output, including failures. If a check did run, name it and what it printed; if none did, write \\"Not verified:\\" followed by what was not run and why."}' },
  'subagent-firewall': { exit: 0, ch: 'stdout', text: '{"decision":"block","reason":"Emberdoor context firewall: this subagent returned ~925 tokens, over the 900-token hard limit (target: 300).\\n\\nWrite the full output to the blackboard with the `blackboard_write` tool of the `emberdoor` MCP server, then reply with only:\\n- the artifact path\\n- a summary of at most 300 tokens\\n- any blocking question\\n\\nDo not paste file contents, diffs or long listings into your reply."}' },
  connector: { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor connector gate (Tier 2): mcp__acme__send_invoice is classified outward — its operation \\"send_invoice\\" carries a write or send verb. A third party can observe this call. Confirm it only if you meant it; when it runs, emberdoor-business writes one action-ledger row (tool name and outcome, never its arguments).\\nIn headless mode (claude -p) this confirmation cannot be shown, so the call is denied: run it in an interactive session, or, if this tool only reads, classify it under connectors.toolClasses.read in .emberdoor/config.json, a change reviewed in git."}}' },
  'strike-check': { exit: 0, ch: 'stdout', text: '{"hookSpecificOutput":{"hookEventName":"SubagentStop","additionalContext":"Emberdoor lateral protocol: this reply has no `STRIKE:` line. End it with `STRIKE: skip (clear) - <why, 15 words or fewer>` if the task was clear, or `STRIKE: scan - <path>` after writing the strike.v1 record with blackboard_write under the agent name \\"solution-architect.strike\\". See emberdoor-core references/lateral-strike.md."}}' },
};
for (const [id, g] of Object.entries(GATES)) if (g.kind === 'bash') OUT[id] = { exit: 2, ch: 'stderr', text: bashOut(id) };

const L = {
  en: { summary: 'At a glance', script: 'Hook script', reg: 'Registered on', decision: 'Decision', override: 'Override id', sw: 'Config switch', fires: 'When it fires', example: 'Example', input: 'Input', output: 'Result', miss: 'Does not catch', none: 'none', det: 'Detectors', id: 'Id', pat: 'Pattern', what: 'Matches', exit: 'exit', stderr: 'stderr', stdout: 'stdout', lead: 'Gate', all: 'All gates', desc: (s) => s, ovNote: (o) => `\`${o}\` in \`.emberdoor/overrides.json\`, with a reason and an expiry date`, evt: 'Event', matcher: 'matcher', timeout: 'Timeout', idx: 'Gate reference', idxDesc: 'One page per Emberdoor gate: when it fires, what it decides, how to configure or override it, and what it does not catch.', idxIntro: 'Each page below is generated from `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` and `gates-prose.mjs` by `site/scripts/gen-gates.mjs`; the example output is captured from the real hook. The concept page [Gates](/en/concepts/gates/) explains how they fit together.', gate: 'Gate', kind: 'Hook' },
  it: { summary: 'In breve', script: 'Script dell\'hook', reg: 'Registrato su', decision: 'Decisione', override: 'Id di override', sw: 'Chiave di configurazione', fires: 'Quando scatta', example: 'Esempio', input: 'Input', output: 'Risultato', miss: 'Cosa non intercetta', none: 'nessuno', det: 'Rilevatori', id: 'Id', pat: 'Pattern', what: 'Riconosce', exit: 'exit', stderr: 'stderr', stdout: 'stdout', lead: 'Gate', all: 'Tutti i gate', desc: (s) => s, ovNote: (o) => `\`${o}\` in \`.emberdoor/overrides.json\`, con motivo e data di scadenza`, evt: 'Evento', matcher: 'matcher', timeout: 'Timeout', idx: 'Riferimento dei gate', idxDesc: 'Una pagina per ogni gate di Emberdoor: quando scatta, cosa decide, come configurarlo o aggirarlo e cosa non intercetta.', idxIntro: 'Ogni pagina qui sotto è generata da `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` e `gates-prose.mjs` con `site/scripts/gen-gates.mjs`; l\'output dell\'esempio è catturato dall\'hook reale. La pagina concettuale [Gate](/it/concepts/gates/) spiega come si compongono.', gate: 'Gate', kind: 'Hook' },
};
const HEREDOC_SAFE = HEREDOC_SAFE_COMMANDS.map((c) => `\`${c}\``).join(', ');
const HEREDOC_MESSAGE = HEREDOC_MESSAGE_COMMANDS.map((c) => `\`${c}\``).join(', ');
const HEREDOC_TOOLS = Object.entries(HEREDOC_MESSAGE_TOOLS).map(([tool, subs]) => `\`${tool} ${subs.join('|')}\``);
const scriptsOf = (g) => g.script.split(',').map((x) => x.trim().replace(/ \(.*/, ''));
const firstSentence = (s) => s.split(/(?<=\.)\s/)[0];

function page(id, g, loc) {
  const t = L[loc]; const p = g[loc];
  // Every script of the gate, each registration once: a gate two hooks apply is registered on both.
  const regs = scriptsOf(g).flatMap(registered)
    .filter((r, i, all) => all.findIndex((o) => o.event === r.event && o.matcher === r.matcher) === i);
  const regLine = regs.length ? regs.map((r) => `\`${r.event}\` (${t.matcher} ${codeCell(r.matcher)}, ${r.timeout} s)`).join('; ') : '-';
  const ov = g.override ? (g.override.includes(' ') ? g.override : t.ovNote(g.override)) : t.none;
  const o = OUT[id];
  const rows = [
    [t.script, g.script.split(',').map((s) => `\`${s.trim()}\``).join(', ')],
    [t.reg, regLine],
    [t.decision, DECISION[g.kind][loc]],
    [t.override, ov],
    ...(SWITCH[id] ? [[t.sw, SWITCH[id]]] : []),
  ];
  let body = `---\ntitle: ${id}\ndescription: ${yamlString(firstSentence(p.summary).replace(/`/g, ''))}\nsidebar:\n  order: ${Object.keys(GATES).indexOf(id) + 2}\nlast_reviewed: "${REVIEWED}"\n---\n\n${p.summary}\n\n`;
  body += `## ${t.summary}\n\n| | |\n|---|---|\n${rows.map(([a, b]) => `| ${a} | ${b} |`).join('\n')}\n\n`;
  body += `## ${t.fires}\n\n${p.fires}\n\n`;
  if (g.kind === 'secrets') {
    body += `### ${t.det}\n\n| ${t.id} | ${t.pat} |\n|---|---|\n${secrets.map((s) => `| \`${s.id}\` (${s.label}) | ${codeCell(s.re)} |`).join('\n')}\n\n`;
  }
  body += `## ${t.example}\n\n${t.input}:\n\n\`\`\`text\n${g.input}\n\`\`\`\n\n${t.output} (${t.exit} ${o.exit}, ${o.ch}):\n\n\`\`\`text\n${o.text}\n\`\`\`\n\n`;
  body += `## ${t.miss}\n\n${p.miss}\n`;
  // Every rule that reads Bash command text shares one account of heredoc bodies (issue #166).
  if (g.kind === 'bash' || g.kind === 'skill') body += `\n${BASH_HEREDOC[loc](HEREDOC_SAFE, HEREDOC_MESSAGE, HEREDOC_TOOLS)}\n`;
  return body;
}

function index(loc) {
  const t = L[loc];
  const rows = Object.entries(GATES).map(([id, g]) => `| [\`${id}\`](/${loc}/reference/gates/${id}/) | ${scriptsOf(g).map((x) => `\`${x}\``).join(', ')} | ${DECISION[g.kind][loc]} |`);
  return `---\ntitle: ${t.idx}\ndescription: ${yamlString(t.idxDesc)}\nsidebar:\n  order: 1\nlast_reviewed: "${REVIEWED}"\n---\n\n${t.idxIntro}\n\n| ${t.gate} | ${t.kind} | ${t.decision} |\n|---|---|---|\n${rows.join('\n')}\n`;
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
  const limits = path.join(DOCS, loc, 'start', 'limits.md');
  emit(limits, fillRegion(fs.readFileSync(limits, 'utf8'), limitsRegion(loc, GATES)));
}
if (check && stale) { console.error('run: node site/scripts/gen-gates.mjs'); process.exit(1); }
console.log(check ? 'gates pages are current' : `wrote ${stale} gates page(s)`);
