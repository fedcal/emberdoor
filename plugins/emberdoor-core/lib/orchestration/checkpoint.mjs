/**
 * The checkpoint a run writes when its context is nearly full (ROADMAP M101, D69): how to write it, and which calls are
 * part of writing it. Two ways count, because an agent whose tool list leaves out `blackboard_write` has only `Write`
 * (13 of the agents Emberdoor ships, 2026-12-31): the tool, and a file on the blackboard that holds a `handoff.v2`.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { blackboardName } from '../blackboard-name.mjs';
import { STATE_DIRS } from '../names.mjs';

const SLUG = '[A-Za-z0-9][A-Za-z0-9._-]{0,63}';
const NAMES = STATE_DIRS.map((d) => d.replace('.', '\\.')).join('|');
const ON_THE_BOARD = new RegExp(`(?:^|/)(?:${NAMES})/blackboard/(${SLUG})/(${SLUG})\\.json$`);

/** The last eight digits of an id made of digits, which differ even when ids begin with the time; else eight of its hash. */
const pieceOf = (id) => (/^[0-9a-f-]{12,}$/i.test(id) ? id.replaceAll('-', '') : createHash('sha256').update(id).digest('hex')).slice(-8).toLowerCase();

/**
 * The name of the checkpoint of the run that sent this hook input. Two runs of one agent in one wave have the same
 * name, so a piece of the id of the run keeps the second handoff from replacing the first.
 */
export function checkpointName({ agent_id: agentId, agent_type: agentType, session_id: sessionId }) {
  const kind = agentId ? String(agentType ?? '').split(':').at(-1) : 'main';
  const name = blackboardName(kind).replace(/^[^A-Za-z0-9]+/, '').slice(0, 40) || 'agent';
  return `${name}-${pieceOf(String(agentId ?? sessionId ?? ''))}-checkpoint`;
}

export const howToCheckpoint = (name) => `Call \`blackboard_write\` with schema \`handoff.v2\`, status \`partial\` and \`${name}\` as \`agent\`, so that it replaces nothing that you or another run wrote: what is done, the paths and commits that hold it, and what is left, `
  + `so that another run can take up only the rest. Without that tool, use \`Write\` for the same handoff, as \`blackboard/<wave>/${name}.json\` in the state folder of the project: `
  + '`schema`, `producedBy`, `to` (a list), `wave`, `status`, `artifacts` (a list of `{ "path": … }`) and `summary`.';

/** `{ wave, agent, data }` of a `Write` that puts a `handoff.v2` on a blackboard, or null. */
export function handoffFile(input) {
  const [, wave, agent] = ON_THE_BOARD.exec(path.posix.normalize(String(input?.file_path ?? '').replaceAll('\\', '/'))) ?? [];
  if (!wave) return null;
  try {
    const data = JSON.parse(input.content);
    return data?.schema === 'handoff.v2' ? { wave, agent, data } : null;
  } catch { return null; }
}

/**
 * Calls that are not a step of the work: they end the run (`StructuredOutput` is how one with a schema answers), stop something, ask or tell someone, or load the tool that
 * writes the handoff. A dispatch is judged by hooks/dispatch-gate.mjs, so that it is refused once.
 */
const NOT_A_STEP = new Set(['SubagentHandback', 'StructuredOutput', 'TaskStop', 'KillShell', 'AskUserQuestion', 'ExitPlanMode', 'SendMessage', 'ToolSearch', 'Agent', 'Task']);

/** Is there something at `file` that this run may not replace? It may only write its own checkpoint, `own`, again. */
function holdsOther(file, own) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (err) { return err.code !== 'ENOENT'; }
  if (path.basename(file) !== `${own}.json`) return true;
  try { return JSON.parse(text)?.schema !== 'handoff.v2'; } catch { return true; }
}

/**
 * May this call go before the checkpoint is written? `own`: the name of this run's checkpoint. `boards`: the blackboard folders of the project. `problems(data)`
 * lists what is wrong with a handoff. `{ go: true }`, or `{ go: false, wrong }` with what to correct in a handoff file.
 */
export function beforeCheckpoint(tool, input, { cwd, own, boards, problems }) {
  const replaced = `it would replace what is already there under that name: use \`${own}\``;
  const name = String(tool ?? '');
  if (NOT_A_STEP.has(name) || /(?:^|__)contract_validate$/.test(name)) return { go: true };
  if (/(?:^|__)blackboard_write$/.test(name)) {
    if (input?.schema !== 'handoff.v2') return { go: false };
    const replaces = boards.some((b) => holdsOther(path.join(b, blackboardName(input.wave), `${blackboardName(input.agent)}.json`), own));
    return replaces ? { go: false, wrong: [replaced] } : { go: true };
  }
  if (name === 'Skill') return { go: /(?:^|:)handoff$/.test(String(input?.skill ?? '')) };
  if (name !== 'Write' && name !== 'Read') return { go: false };
  const file = path.resolve(cwd, String(input?.file_path ?? ''));
  if (!boards.some((b) => file.startsWith(b + path.sep))) return { go: false };
  if (name === 'Read') return { go: true };
  const handoff = handoffFile({ file_path: file, content: input.content });
  if (!handoff) return { go: false, wrong: [`the file is not \`<wave>/${own}.json\` with one JSON object whose \`schema\` is \`handoff.v2\``] };
  const wrong = [...(holdsOther(file, own) ? [replaced] : []), ...problems(handoff.data)];
  return wrong.length ? { go: false, wrong } : { go: true };
}
