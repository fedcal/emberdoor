#!/usr/bin/env node
/**
 * Emberdoor MCP server — stdio, JSON-RPC 2.0, zero dependencies.
 *
 * Exists for one reason: reading project memory through a tool costs a fraction
 * of the tokens of loading memory files into the context window. Every tool here
 * returns the smallest useful payload, never a file dump.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { factProblem } from '../lib/fact-guard.mjs';
import { readEvents, summarizeUsage } from '../lib/usage.mjs';
import { checkoutInfo, highestFactNumber } from '../lib/worktrees.mjs';
import {
  resolveProjectRoot, projectRoot, paths, config,
  searchFacts, writeFact, buildIndex, activeFacts,
  listRunbooks, recordMetric, validate, loadSchema, estimateTokens, indexText, refuseSecret, scansSecrets,
} from '../lib/emberdoor.mjs';
import { artifactProblems } from '../lib/contract-rules.mjs';
import { signalWriteProblems } from '../lib/signals.mjs';
import { keepHandoff, noteRefusal, order } from '../lib/task-order.mjs';
import { safeWrite, readInside, realInside, REFUSED } from '../lib/safe-write.mjs';
import { shown } from '../lib/write-rules.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');
// The same resolver as the CLI (issue #159): EMBERDOOR_PROJECT_DIR pins, CLAUDE_PROJECT_DIR and the
// working directory are walked up from. .mcp.json passes CLAUDE_PROJECT_DIR.
const ROOT = resolveProjectRoot();
const P = paths(ROOT);
/** insideDir() returns real paths, so the path we print must be relative to a real root. */
const ROOT_REAL = realpath(ROOT);
const SERVER = { name: 'emberdoor', version: '0.1.0' };
const PROTOCOL = '2025-06-18';
/** Longest caller-supplied string echoed back into a reply or a metrics line. */
const ECHO_MAX = 120;

/* ------------------------------------------------------------------ tools */

/**
 * MCP tool annotations are not decoration. Claude Code derives BOTH `isReadOnly()` and
 * `isConcurrencySafe()` for an MCP tool solely from `annotations.readOnlyHint`, defaulting
 * to false, and then groups only consecutive concurrency-safe tool calls into a parallel
 * run. Without these, every read here is serialised and breaks up an otherwise parallel
 * batch of Read/Grep/Glob calls — which a fan-out stack pays on every wave.
 */
const READ_ONLY = { readOnlyHint: true, openWorldHint: false };
const WRITES = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: 'memory_search',
    description:
      'Search Emberdoor project memory (decisions, constraints, conventions, domain facts, risks, metrics, glossary) and return only the matching facts. Use this instead of reading files under .emberdoor/memory/ — it is the token-cheap path. Call it before planning, before proposing an architecture, and whenever the user refers to a past decision.',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', maxLength: 500, description: 'Keywords describing what you need to know.' },
        type: { type: 'string', enum: ['decision', 'constraint', 'convention', 'domain', 'risk', 'metric', 'glossary'], description: 'Restrict to one fact type.' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Maximum facts to return (default 8).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'memory_write',
    description:
      'Store one atomic durable fact in project memory. Deduplicates against existing facts, assigns the id and maintains supersedes chains — never write memory files by hand. Use for decisions taken, constraints discovered, conventions agreed, risks identified. Do not use for transient session state. The server writes to the one checkout it governs and cannot see your working directory: when you work in a git worktree, pass `cwd`, and read the path the reply names.',
    annotations: WRITES,
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'States the fact itself, not the topic. Max 80 chars.' },
        body: { type: 'string', description: 'Max 120 words. For decision/risk include "Why:" and "How to apply:" lines.' },
        type: { type: 'string', enum: ['decision', 'constraint', 'convention', 'domain', 'risk', 'metric', 'glossary'] },
        scope: { type: 'string', description: 'project | module:<name> | vertical:<name>' },
        tags: { type: 'array', items: { type: 'string' } },
        confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        source: { type: 'string', description: 'adr-0007 | conversation | code | external:<url>' },
        expires: { type: 'string', description: 'YYYY-MM-DD after which the fact stops being loaded.' },
        cwd: { type: 'string', maxLength: 4096, description: 'Absolute path of the directory you are working in. The write is refused when it belongs to another checkout than the one this server governs (a git worktree, another clone).' },
      },
      required: ['title', 'body', 'type'],
    },
  },
  {
    name: 'memory_index',
    description: 'Rebuild .emberdoor/memory/INDEX.md and report how much of the token budget it uses. Run after writing facts.',
    annotations: WRITES,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'runbook_list',
    description: 'List available operational runbooks with their trigger conditions. Consult this BEFORE starting any recurring or error-prone task — a runbook that exists must be followed rather than improvised.',
    annotations: READ_ONLY,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'runbook_get',
    description: 'Return the full text of one runbook by slug.',
    annotations: READ_ONLY,
    inputSchema: { type: 'object', properties: { slug: { type: 'string', maxLength: 120 } }, required: ['slug'] },
  },
  {
    name: 'contract_validate',
    description:
      'Validate a JSON artifact against an Emberdoor contract schema (finding.v1, adr.v1, plan.v1, requirement.v1, risk.v1, estimate.v1, compliance-check.v1, review.v1, handoff.v2 (supersedes handoff.v1, which stays valid), handoff.v1, fact.v1, tracker-item.v1, check-result.v1, pack.v2, strike.v1, design.v1, plan.v2, debug.v1, review.v2, signal.v1, change-impact.v1). Returns the list of violations. To dry-run the artifact you are about to hand to blackboard_write, pass `agent` as well: the envelope fields blackboard_write injects for you (`schema`, `producedBy`) are then injected here too, so the dry run and the real write agree.',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        schema: { type: 'string', description: 'Contract id, e.g. "finding.v1".' },
        data: { type: ['object', 'array'], description: 'The artifact to validate. An array is a list artifact (see blackboard_write) and is validated one item at a time.' },
        agent: { type: 'string', maxLength: 120, description: 'Producing agent name. Supply it to validate `data` exactly as blackboard_write would, envelope included.' },
        path: { type: 'string', description: 'Alternatively, a path to a JSON file to validate. Validated verbatim: no envelope is injected, because the file on disk already carries one.' },
      },
      required: ['schema'],
    },
  },
  {
    name: 'blackboard_write',
    description:
      'Write a wave artifact to the shared blackboard and validate it against its contract in one step. This is how an agent hands work to the next wave. `data` may be one object, or an array when your output contract is a list of artifacts (e.g. "a JSON array of finding.v1 objects") — each item is validated separately and the file stays a top-level JSON array. Returns the artifact path plus a token-cost report so you can keep the handoff summary inside budget.',
    annotations: WRITES,
    inputSchema: {
      type: 'object',
      properties: {
        // Both are non-empty: an empty agent wrote a nameless ".json" whose `producedBy`
        // was the empty string, and an empty wave dropped the artifact above every wave.
        wave: { type: 'string', minLength: 1, maxLength: 120, description: 'Wave id, e.g. "analysis".' },
        agent: { type: 'string', minLength: 1, maxLength: 120, description: 'Producing agent name.' },
        schema: { type: 'string', description: 'Contract id every item conforms to.' },
        data: { type: ['object', 'array'], description: 'The artifact, or an array of artifacts when the output contract is a list.' },
      },
      required: ['wave', 'agent', 'schema', 'data'],
    },
  },
  {
    name: 'blackboard_read',
    description: 'Read blackboard artifacts for a wave. Returns metadata and summaries by default; pass full=true only when you genuinely need the whole artifact.',
    annotations: READ_ONLY,
    inputSchema: {
      type: 'object',
      properties: {
        wave: { type: 'string', maxLength: 120 },
        agent: { type: 'string', maxLength: 120 },
        full: { type: 'boolean' },
      },
      required: ['wave'],
    },
  },
  {
    name: 'token_report',
    description: 'Report Emberdoor token accounting for this project: index cost, memory size, blackboard size and recorded gate events. Use it to answer "what is this costing" and to prove the memory system is paying for itself.',
    annotations: READ_ONLY,
    inputSchema: { type: 'object', properties: {} },
  },
];

/* -------------------------------------------------------------- handlers */

const handlers = {
  memory_search({ query, type, limit }) {
    const cfg = config(ROOT);
    const hits = searchFacts(ROOT, query, {
      limit: limit || cfg.memoryRetrieval.maxFacts,
      type: type || null,
      minScore: cfg.memoryRetrieval.minScore,
    });
    recordMetric(ROOT, { kind: 'memory_search', query: brief(query), hits: hits.length });
    if (!hits.length) return text(`No stored fact matches "${brief(query)}". Memory holds ${activeFacts(ROOT).length} active facts.`);
    const rendered = hits
      .map((f) => `### ${f.id} · ${f.type} · confidence ${f.confidence}\n**${f.title}**\n${f.body}\n_source: ${f.source} · scope: ${f.scope}_`)
      .join('\n\n');
    return text(rendered);
  },

  memory_write(args) {
    // Issue #160. This server governs ONE checkout, chosen when it started; no call carries the
    // caller's working directory unless the caller passes `cwd`. What can be known is checked:
    // a stated `cwd` in another checkout refuses the write, and the id is allocated above every
    // fact id found in the other checkouts of this repository, so it cannot reuse one of theirs.
    if (args.cwd !== undefined) {
      if (typeof args.cwd !== 'string' || !path.isAbsolute(args.cwd)) {
        return text(`Refused: "cwd" must be the absolute path of the directory you are working in, got "${brief(args.cwd)}". Nothing was written.`, true);
      }
      const callerRoot = realpath(projectRoot(args.cwd));
      if (callerRoot !== ROOT_REAL) {
        return text(
          `Refused: you are working in ${brief(callerRoot, 400)}, but this server governs ${ROOT_REAL}. ` +
            'Writing here would put the fact in a checkout you are not working in, with an id taken from that checkout. Nothing was written.\n' +
            'The server\'s root is fixed when it starts (EMBERDOOR_PROJECT_DIR, else CLAUDE_PROJECT_DIR walked up). ' +
            'Start the session in the checkout you mean, or start this server with EMBERDOOR_PROJECT_DIR set to it.',
          true,
        );
      }
    }
    refuseSecret(ROOT, 'memory_write', 'this fact', args); // over the whole text, before a sentence of it is read or quoted
    const problem = factProblem(args, { secrets: scansSecrets(ROOT) }); // off with secretScan, as the write gate
    if (problem) return text(`Refused: ${problem}. Nothing was written.`, true);
    const checkout = checkoutInfo(ROOT);
    const seen = checkout.others.map((w) => ({ ...w, highest: highestFactNumber(w.path) }));
    const idFloor = seen.reduce((max, w) => Math.max(max, w.highest), 0);
    const res = writeFact(ROOT, {
      title: args.title,
      body: args.body,
      type: args.type,
      scope: args.scope || 'project',
      tags: args.tags || [],
      confidence: args.confidence || 'medium',
      source: args.source || 'conversation',
      expires: args.expires ?? null,
    }, null, null, { idFloor });
    // The fact is stored by now: a refused index must not read as a refused fact.
    let idx;
    let notIndexed = '';
    try { idx = buildIndex(ROOT); } catch (err) {
      if (err.code !== REFUSED) throw err;
      idx = buildIndex(ROOT, { write: false });
      notIndexed = `INDEX.md was not written: ${err.message}\n`;
    }
    recordMetric(ROOT, { kind: 'memory_write', action: res.action, id: res.id });
    const fmt = (n) => `fact-${String(n).padStart(4, '0')}`;
    const where = [
      `${res.action === 'unchanged' ? 'File' : 'Wrote'}: ${realpath(res.file)}`,
      `Project root: ${ROOT_REAL}${checkout.branch ? ` (branch ${checkout.branch})` : checkout.git ? '' : ' (git could not be asked: other checkouts were not looked for)'}`,
    ];
    if (seen.length) {
      where.push(
        `This repository has ${seen.length} other checkout(s) on this machine, and this server cannot see which checkout you are working in:`,
        ...seen.map((w) => `  - ${w.path} (branch ${w.branch}; ${w.highest ? `facts up to ${fmt(w.highest)}` : 'no facts'})`),
        'If you meant one of them, this fact is in the wrong checkout: pass "cwd" (the absolute directory you are working in) and the write is refused instead.',
        idFloor
          ? `New ids are allocated above the highest id found there (${fmt(idFloor)}), so this id does not collide with those checkouts. A branch that is checked out nowhere was not looked at.`
          : 'A branch that is checked out nowhere was not looked at.',
      );
    }
    return text(
      `${res.action}: ${res.id}${res.supersedes ? ` (supersedes ${res.supersedes})` : ''}\n` +
        `Index: ${idx.listed}/${idx.facts} facts listed, ~${idx.tokens} tokens${idx.dropped ? `, ${idx.dropped} omitted over budget` : ''}.\n${notIndexed}` +
        where.join('\n'),
    );
  },

  memory_index() {
    const idx = buildIndex(ROOT);
    return text(`Rebuilt ${idx.path}\n${idx.listed}/${idx.facts} facts listed, ~${idx.tokens} tokens, ${idx.dropped} omitted.`);
  },

  runbook_list() {
    const books = runbooks();
    if (!books.length) return text('No runbooks yet. Create one with the `runbook-author` skill after any task worth repeating.');
    // A runbook with no `trigger:` still lists, so it used to look healthy while being
    // unmatchable to any task — the failure the whole "follow the runbook" flow rests on
    // was silent. Say so instead of printing an empty trigger.
    return text(
      books
        .map((b) => {
          const flaw = b.trigger ? `\n  trigger: ${b.trigger}` : '\n  INCOMPLETE: no `trigger:` in its frontmatter, so nothing can match it to a task. Fix the runbook before relying on it.';
          return `- **${b.slug}** — ${b.title}${flaw}`;
        })
        .join('\n'),
    );
  },

  runbook_get({ slug }) {
    const file = insideDir(P.runbooks, `${sanitize(slug)}.md`);
    if (!file) return text(`Invalid runbook slug "${brief(slug)}", or it leads outside the project.`, true);
    const book = readInside(ROOT, file);
    return book === null
      ? text(`No runbook "${brief(slug)}". Available: ${runbooks().map((b) => b.slug).join(', ') || 'none'}`, true)
      : text(book);
  },

  contract_validate({ schema, data, agent, path: filePath }) {
    const loaded = loadSchema(schema, SCHEMA_DIR);
    if (!loaded) return text(`Unknown contract "${brief(schema)}". Available: ${availableSchemas().join(', ')}`, true);
    let payload = data;
    let enveloped = false;
    if (!payload && filePath) {
      const abs = insideDir(ROOT, filePath);
      if (!abs) return text('Refused: `path` must stay inside the project.', true);
      if (!fs.existsSync(abs)) return text(`File not found: ${brief(filePath)}`, true);
      try {
        payload = JSON.parse(readInside(ROOT, abs) ?? '');
      } catch {
        // Never echo the parse error: Node embeds a slice of the file in it.
        return text(`File is not valid JSON: ${brief(filePath)}`, true);
      }
    } else if (payload && agent !== undefined) {
      // A dry run of blackboard_write must validate what blackboard_write will validate.
      // Without this the same payload was INVALID here (missing `schema`, `producedBy`)
      // and accepted there, because the write injects the envelope itself. Only in `data`
      // mode: a file loaded by `path` already carries its envelope and is checked as it is.
      payload = envelope(payload, schema, agent);
      enveloped = true;
    }
    if (!payload) return text('Provide either `data` or `path`.', true);
    const errors = [...(enveloped ? nameProblems(schema, agent, payload, null) : []), ...artifactProblems(schema, loaded, payload)];
    const note = enveloped ? ` (with the envelope blackboard_write would inject for agent "${brief(agent)}")` : '';
    if (!errors.length) return text(`VALID against ${schema}${note}.`);
    const envelopeOnly = !enveloped && !filePath && errors.every((e) => /missing required property "(schema|producedBy)"$/.test(e));
    const hint = envelopeOnly
      ? '\nThese two fields are the envelope: blackboard_write injects them itself, so the artifact is fine as it stands. Pass `agent` here to validate exactly what the write would.'
      : '';
    return text(`INVALID against ${schema}${note}:\n${bullets(errors)}${hint}`);
  },

  blackboard_write({ wave, agent, schema, data }) {
    const loaded = loadSchema(schema, SCHEMA_DIR);
    if (!loaded) return text(`Unknown contract "${brief(schema)}". Available: ${availableSchemas().join(', ')}`, true);
    // Several agents' output contracts are a top-level JSON array ("a JSON array of
    // finding.v1 objects"). Rejecting those forced the raw Write tool, which bypasses the
    // contract check, the token report and the metric this tool exists to guarantee.
    if (Array.isArray(data)) {
      const bad = data.findIndex((item) => item === null || typeof item !== 'object' || Array.isArray(item));
      if (bad !== -1) return text(`Rejected: data[${bad}] is not an object. A list artifact must be an array of ${schema} objects.`, true);
    }
    if (order.state === 'read' && schema === TASK_HANDOFF) return taskHandoff(wave, agent, schema, data);
    return writeArtifact(wave, agent, schema, data, loaded);
  },

  blackboard_read({ wave, agent, full }) {
    const dir = insideDir(P.blackboard, sanitize(wave));
    if (!dir) return text(`Invalid wave "${brief(wave)}", or its folder leads outside the project.`, true);
    if (!fs.existsSync(dir)) return text(`No artifacts for wave "${brief(wave)}".`, true);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!agent || f === `${sanitize(agent)}.json`));
    if (!files.length) return text(`No artifacts for wave "${brief(wave)}"${agent ? ` and agent "${brief(agent)}"` : ''}.`, true);
    const out = files.map((f) => {
      // Containing the wave directory is not enough: a symlink planted inside it pointed
      // at a file outside the project, and full=true then printed that file in its entirety.
      const target = insideDir(dir, f);
      if (!target) return `- **${f}** · skipped: it resolves outside the blackboard directory.`;
      let raw;
      try {
        raw = readInside(ROOT, target);
      } catch {
        // Guarding only JSON.parse left the same fail-hard open one step earlier: a
        // directory named "*.json", or a file the session cannot read, threw EISDIR/EACCES
        // out of the map and lost every other artifact in the wave with it. The error text
        // is not echoed — it carries the absolute path.
        return `- **${f}** · unreadable (not a readable file)`;
      }
      if (raw === null) return `- **${f}** · unreadable (not a readable file)`;
      if (full) return `## ${f}\n\`\`\`json\n${raw}\`\`\``;
      return summarizeArtifact(f, raw);
    });
    return text(out.join('\n\n'));
  },

  token_report() {
    const idx = readInside(ROOT, P.index) ?? '';
    const facts = activeFacts(ROOT);
    const factBytes = facts.reduce((n, f) => n + estimateTokens(`${f.title}${f.body}`), 0);
    const bbBytes = dirTokens(P.blackboard);
    const events = countEvents();
    const cfg = config(ROOT);
    return text(
      [
        '# Emberdoor token report',
        '',
        `- Memory index: ~${estimateTokens(idx)} tokens of a ${cfg.indexTokenBudget} budget (always in context) "basis": "estimated"`,
        `- Facts stored: ${facts.length}, ~${factBytes} tokens total (retrieved on demand only) "basis": "estimated"`,
        `- Blackboard artifacts: ~${bbBytes} tokens (never enter context wholesale) "basis": "estimated"`,
        `- Recorded events: ${Object.entries(events).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`,
        '',
        `Loading all memory eagerly would cost ~${factBytes + bbBytes} tokens per session; the index-first path costs ~${estimateTokens(idx)}. "basis": "estimated"`,
        '',
        ...measuredLines(),
      ].join('\n'),
    );
  },
};

/* ------------------------------------------------------------- artifacts */

/** The contract of a handoff that is kept with its task, when the app ordered the run (lib/task-order.mjs). */
const TASK_HANDOFF = 'handoff.v3';

function saveArtifact(wave, agent, payload) {
  // sanitize() keeps the name in the blackboard; safeWrite refuses any link on the way.
  const file = path.join(P.blackboard, sanitize(wave), `${sanitize(agent)}.json`);
  const body = JSON.stringify(payload, null, 2);
  safeWrite(ROOT, file, body + '\n');
  return { file, body };
}
function wroteText({ file, body }, payload, schema) {
  const count = Array.isArray(payload) ? `${payload.length} ${schema} items, ` : '';
  return `Wrote ${shown(path.relative(ROOT, file).split(path.sep).join('/'))} (${count}${body.length} bytes, ~${estimateTokens(body)} tokens).\n` +
    `Return to your caller ONLY this path and a summary of at most ${config(ROOT).handoffSummaryTokenBudget} tokens.`;
}
/** What a written artifact says about the order of this run; empty without one. */
function orderNote(schema) {
  if (order.state === 'unreadable') return '\nNot kept with a task: the order cannot be read.';
  if (order.state === 'read' && /^handoff\.v[12]$/.test(schema)) return `\nNot kept with the task: only a ${TASK_HANDOFF} is.`;
  return '';
}

function writeArtifact(wave, agent, schema, data, loaded, note = orderNote(schema)) {
  // Authoritative fields last: a data.schema in the caller's payload otherwise
  // overwrote the id the artifact was actually validated against.
  const payload = envelope(data, schema, agent);
  refuseSecret(ROOT, 'blackboard_write', 'this artifact', { wave, payload }); // before anything is said about it; the wave names a folder
  const file = path.join(P.blackboard, sanitize(wave), `${sanitize(agent)}.json`);
  const errors = [...nameProblems(schema, agent, payload, file), ...artifactProblems(schema, loaded, payload)];
  if (errors.length) {
    return text(`Rejected: artifact does not satisfy ${schema}.\n${bullets(errors)}\nFix and call again.`, true);
  }
  const saved = saveArtifact(wave, agent, payload);
  const items = Array.isArray(payload) ? payload.length : 1;
  recordMetric(ROOT, { kind: 'blackboard_write', wave: brief(wave), agent: brief(agent), schema, items, bytes: saved.body.length });
  return text(`${wroteText(saved, payload, schema)}${note}`);
}

/**
 * A handoff of a run that the app ordered: first the numbered file of its task, in the main checkout, then the copy in the
 * wave, with the same task, run and round. The library checks it, and puts a refused one on record itself. Its error, when
 * the disk refuses, goes to the caller, and then there is no copy.
 */
function taskHandoff(wave, agent, schema, data) {
  if (Array.isArray(data)) return text(`Rejected: this run was ordered for a task, and there one call is one handoff. Nothing was written. Call blackboard_write once for each ${schema}.`, true);
  refuseSecret(ROOT, 'blackboard_write', 'this artifact', { wave }); // the wave names a folder; the handoff itself is read where it is kept
  const kept = keepHandoff(envelope(data, schema, agent));
  if (kept.state === 'not-known') {
    return writeArtifact(wave, agent, schema, data, loadSchema(schema, SCHEMA_DIR), `\nNot kept with a task: ${kept.say} ${kept.next}`);
  }
  if (kept.state === 'rejected') {
    return text(`Rejected: the handoff was not delivered, by \`${kept.gate}\`.\n${bullets(kept.why)}\n${kept.next}${kept.recorded ? '' : '\nThis could not be put on the record of the task.'}`, true);
  }
  const where = [`Kept with task ${kept.task} as ${kept.file} of the main checkout, ${kept.round === null ? 'round not known' : `round ${kept.round}`}.`, ...kept.notes].join('\n');
  let saved;
  try { saved = saveArtifact(wave, agent, kept.handoff); } catch (err) {
    return text(`${where}\nThe copy in the wave was not written: ${err.message}\nThe handoff is delivered. Do not send it again; blackboard_read does not find it.`);
  }
  return text(`${wroteText(saved, kept.handoff, schema)}\n${where}`);
}

/* ------------------------------------------------------------- resources */

function resourceList() {
  const res = [
    { uri: 'emberdoor://memory/index', name: 'Memory index', description: 'Compact index of every active project fact.', mimeType: 'text/markdown' },
    { uri: 'emberdoor://contracts', name: 'I/O contracts', description: 'Available Emberdoor contract schemas.', mimeType: 'text/markdown' },
  ];
  for (const b of runbooks()) {
    res.push({ uri: `emberdoor://runbooks/${b.slug}`, name: `Runbook: ${b.title}`, description: b.trigger || '', mimeType: 'text/markdown' });
  }
  return res;
}

function resourceRead(uri) {
  if (uri === 'emberdoor://memory/index') {
    return indexText(ROOT);
  }
  if (uri === 'emberdoor://contracts') {
    return `# Emberdoor contracts\n\n${availableSchemas().map((s) => `- ${s}`).join('\n')}\n`;
  }
  const m = /^emberdoor:\/\/runbooks\/(.+)$/.exec(uri);
  if (m) {
    const file = insideDir(P.runbooks, `${sanitize(m[1])}.md`);
    const book = file && readInside(ROOT, file);
    if (typeof book === 'string') return book;
  }
  throw new Error(`Unknown resource: ${brief(uri)}`);
}

/* ---------------------------------------------------------------- helpers */

function text(value, isError = false) {
  return { content: [{ type: 'text', text: value }], ...(isError ? { isError: true } : {}) };
}
/**
 * Echo a caller-supplied string back into a message without letting it dominate the reply
 * — or the metrics file. Every tool here promises "the smallest useful payload"; reflecting
 * an unbounded argument verbatim broke that promise in the cheapest possible way. A text that
 * looks like a credential is not repeated at all, judged whole and before it is cut.
 */
function brief(value, max = ECHO_MAX) {
  const s = shown(value ?? '');
  return s.length > max ? `${s.slice(0, max)}... (${s.length} chars)` : s;
}
function bullets(errors, max = 20) {
  const shown = errors.slice(0, max).map((e) => `- ${e}`);
  if (errors.length > max) shown.push(`- ... and ${errors.length - max} more violations.`);
  return shown.join('\n');
}
/** The envelope blackboard_write owns. Applied per item when the artifact is a list. */
function envelope(data, schema, agent) {
  return Array.isArray(data)
    ? data.map((item) => ({ ...item, schema, producedBy: agent }))
    : { ...data, schema, producedBy: agent };
}
/** Signals have a name of their own, and a write may not lose one that is already in `file` (lib/signals.mjs). */
function nameProblems(schema, agent, payload, file) {
  if (schema !== 'signal.v1') return [];
  return signalWriteProblems(agent, payload, file && fs.existsSync(file) ? readInside(ROOT, file) : null);
}
/** One summary line for a blackboard file. Never throws, never echoes file bytes. */
function summarizeArtifact(file, raw) {
  const cost = `~${estimateTokens(raw)} tokens`;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Never echo the parse error: Node embeds a slice of the file in it. And one hand-written
    // artifact must not make the whole wave unreadable — skip it, report the rest.
    return `- **${file}** · unreadable (not valid JSON) · ${cost}`;
  }
  if (Array.isArray(parsed)) {
    const first = parsed.find((i) => i && typeof i === 'object') || {};
    const head = `- **${file}** · schema ${first.schema ?? 'unknown'} · by ${first.producedBy ?? 'unknown'} · ${parsed.length} items · ${cost}`;
    if (!parsed.length) return `${head}\n  (empty list)`;
    const titles = parsed
      .slice(0, 3)
      .map((i) => (i && typeof i === 'object' ? i.summary || i.title || i.id || '(untitled)' : String(i)))
      .map((s) => String(s).slice(0, 120));
    return `${head}\n  ${titles.join('\n  ')}${parsed.length > 3 ? `\n  ... and ${parsed.length - 3} more` : ''}`;
  }
  if (!parsed || typeof parsed !== 'object') return `- **${file}** · not an Emberdoor artifact (top-level ${parsed === null ? 'null' : typeof parsed}) · ${cost}`;
  const summary = parsed.summary || parsed.title || parsed.goal || '(no summary field)';
  return `- **${file}** · schema ${parsed.schema} · by ${parsed.producedBy} · ${cost}\n  ${String(summary).slice(0, 400)}`;
}
/**
 * The runbooks this server will actually serve. A listing that advertises an entry
 * `runbook_get` then refuses is worse than a shorter listing, so both sides agree here.
 */
function runbooks() {
  return listRunbooks(ROOT).filter((b) => insideDir(P.runbooks, `${b.slug}.md`));
}
/**
 * Real path of `p`, resolving every symlink it actually has. A path whose leaf (or whose
 * parent chain) does not exist yet resolves as far as the filesystem allows and keeps the
 * rest lexically, so this is safe to call before mkdir.
 */
function realpath(p) {
  let dir = path.resolve(p);
  const rest = [];
  for (;;) {
    try {
      return rest.length ? path.join(fs.realpathSync.native(dir), ...rest.reverse()) : fs.realpathSync.native(dir);
    } catch {
      const parent = path.dirname(dir);
      if (parent === dir) return path.resolve(p);
      rest.push(path.basename(dir));
      dir = parent;
    }
  }
}
/**
 * Resolve `candidate` under `base` and return it only if it stays inside.
 * Returns null on escape, so every caller must handle refusal explicitly —
 * path.join alone lets "../" walk out of the project.
 *
 * Both sides are resolved through the filesystem, not just lexically: a purely lexical
 * check said yes to any in-project symlink pointing out of the project, so `path` could
 * name a file outside the root and contract_validate would read it while claiming
 * "must stay inside the project". Resolving the base too keeps a project that itself
 * lives behind a symlink (macOS /var → /private/var) from refusing everything; the base itself
 * must be inside the project, because `.emberdoor/runbooks` can be a link as well.
 */
function insideDir(base, candidate) {
  const baseResolved = realpath(base);
  if (baseResolved !== ROOT_REAL && !baseResolved.startsWith(ROOT_REAL + path.sep)) return null;
  const target = realpath(path.resolve(path.resolve(base), String(candidate ?? '')));
  return target === baseResolved || target.startsWith(baseResolved + path.sep) ? target : null;
}
function sanitize(s) {
  const clean = String(s).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80);
  // "." is allowed in the class above, so ".." survived and walked one level up.
  return /^\.+$/.test(clean) ? '_' : clean;
}
function availableSchemas() {
  if (!fs.existsSync(SCHEMA_DIR)) return [];
  return fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).map((f) => f.replace('.schema.json', ''));
}
function dirTokens(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    // Symlinks are not followed (a link to a directory read as a file threw EISDIR and
    // took the whole report down), and one unreadable entry costs its own line, not the call.
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) total += dirTokens(full);
    else if (entry.isFile()) {
      try {
        total += estimateTokens(fs.readFileSync(full, 'utf8'));
      } catch { /* an unreadable artifact is worth 0 tokens, not a failed report */ }
    }
  }
  return total;
}
function measuredLines() {
  const s = summarizeUsage(readEvents(ROOT));
  if (!s.events) return ['Measured usage: none recorded, so every figure above is estimated. See `emberdoor usage ingest`.'];
  const t = s.total;
  return [`Measured usage: input ${t.input}, output ${t.output}, cache-read ${t.cacheRead}, cache-write ${t.cacheCreation}, cache-read ratio ${t.cacheReadRatio} "basis": "measured"`];
}

function countEvents() {
  const counts = {};
  for (const line of (readInside(ROOT, path.join(P.metrics, 'events.jsonl')) ?? '').split('\n')) {
    if (!line.trim()) continue;
    try {
      const { kind } = JSON.parse(line);
      counts[kind] = (counts[kind] || 0) + 1;
    } catch { /* skip malformed line */ }
  }
  return counts;
}

/* -------------------------------------------------------------- JSON-RPC */

function respond(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}
function respondError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

function dispatch(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return respond(id, {
      // Answer with the one revision this server actually implements. Echoing the client's
      // proposal back unchecked declared support for whatever it asked for — Claude Code
      // proposes its newest ("2025-11-25") first, so the server was claiming a spec it has
      // never been written against, and would have echoed a non-string just as happily.
      // The client accepts any version on its own supported list, and 2025-06-18 is on it.
      protocolVersion: PROTOCOL,
      capabilities: { tools: {}, resources: {} },
      serverInfo: SERVER,
      instructions:
        'Emberdoor memory and contracts. Prefer memory_search over reading .emberdoor files. Consult runbook_list before recurring tasks. Hand work between agents with blackboard_write, returning only the artifact path and a short summary.',
    });
  }
  if (method === 'ping') return respond(id, {});
  if (method === 'tools/list') return respond(id, { tools: TOOLS });
  if (method === 'resources/list') return respond(id, { resources: resourceList() });
  if (method === 'resources/read') {
    try {
      return respond(id, { contents: [{ uri: params.uri, mimeType: 'text/markdown', text: resourceRead(params.uri) }] });
    } catch (err) {
      return respondError(id, -32602, err.message);
    }
  }
  if (method === 'tools/call') {
    // handlers[name] walks the prototype chain: "constructor" resolved to Object
    // (truthy and callable, returning {}), "__proto__" to Object.prototype.
    const name = params?.name;
    const handler = typeof name === 'string' && Object.hasOwn(handlers, name) ? handlers[name] : null;
    if (!handler) return respondError(id, -32601, `Unknown tool: ${brief(name)}`);
    try {
      // The declared inputSchema was advertised and never enforced: a missing required
      // field surfaced as the literal "undefined" inside a result message, or as an
      // internal TypeError, instead of an invalid-params error.
      const tool = TOOLS.find((t) => t.name === name);
      const args = params.arguments || {};
      if (tool?.inputSchema) {
        const problems = validate(tool.inputSchema, args);
        if (problems.length) {
          return respond(id, text(`Invalid arguments for ${name}:\n${problems.map((e) => `- ${e}`).join('\n')}`, true));
        }
      }
      return respond(id, handler(args));
    } catch (err) {
      if (err.gate) noteRefusal(err.gate, name);
      return respond(id, text(`${params.name} failed: ${err.message}`, true));
    }
  }
  if (typeof id === 'undefined') return; // notification
  return respondError(id, -32601, `Unknown method: ${brief(method)}`);
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      respondError(null, -32700, 'Parse error');
      continue;
    }
    // Valid JSON that is not a Request object is -32600, not a parse error, and must
    // not be silently dropped: destructuring a number or string yields id undefined,
    // which dispatch treated as a notification and answered with nothing at all.
    if (typeof msg !== 'object' || msg === null || Array.isArray(msg)) {
      respondError(null, -32600, 'Invalid Request');
      continue;
    }
    try {
      dispatch(msg);
    } catch (err) {
      respondError(msg.id ?? null, -32603, `Internal error: ${err.message}`);
    }
  }
});
process.stdin.on('end', () => process.exit(0));
