/**
 * The workflow files of GitHub Actions in a project as neutral jobs, for lib/pipeline-rules.mjs. Node standard library only. It only reads.
 *
 *   readWorkflow(text) -> { starts: ['person' | 'schedule' | 'event'], jobs: [job] }     throws YamlError on what it cannot read
 *     code          'change' or 'default' when the step brings in the code of a commit of the event or of the default branch, else null
 *   concerns(text)     -> whether a file has to be read at all: it names an environment, a queue or a schedule, or tells a command where to deploy
 *   job = { id, environment, asksName, queue, permissions, steps: [{ text, env, uses, code }] }
 *     environment   its name; null when the job has none; '?' when the name is put together at run time
 *     queue         null, or { drops: 'waiting' | 'running' | null }   what a newer run does to an older one
 *     permissions   { [scope]: 'read' | 'write' | 'none' }, or 'write-all', 'read-all', or null when the file does not say
 *
 * A concurrency group keeps one run and lets one wait; a newer one replaces the one that waits, unless `queue: max` is there
 * (https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax, in data/plans.json with the day it was read).
 */
import { YamlError, readYaml } from '../yaml.mjs';

export const FOLDER = '.github/workflows';
export const isWorkflowFile = (name) => /\.ya?ml$/i.test(name);
export const concerns = (text) => text.includes('EMBERDOOR_ENVIRONMENT') || /^\s*["']?(?:environment|concurrency|schedule)["']?\s*:/m.test(text) || /[{,]\s*(?:environment|concurrency|schedule)\s*:/.test(text);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const wrong = (what) => { throw new YamlError(1, what); };

function startsOf(on) {
  const names = typeof on === 'string' ? [on] : Array.isArray(on) ? on : isObject(on) ? Object.keys(on) : wrong('nothing says when it runs');
  const kind = (n) => (n === 'workflow_dispatch' ? 'person' : n === 'schedule' ? 'schedule' : n === 'workflow_call' ? 'call' : 'event');
  return [...new Set(names.map(kind))];
}

function queueOf(value) {
  if (value === undefined || value === null) return null;
  const c = isObject(value) ? value : { group: value };
  const cancel = c['cancel-in-progress'];
  if (cancel !== undefined && cancel !== false) return { drops: 'running' };
  return { drops: c.queue === 'max' ? null : 'waiting' };
}

function environmentOf(value) {
  const name = isObject(value) ? value.name : value;
  if (name === undefined || name === null) return null;
  return typeof name === 'string' && !name.includes('${{') ? name : '?';
}

/** With no `ref` a checkout takes the commit of the event, which for a change is the change. */
function codeOf(step) {
  if (typeof step.uses !== 'string' || !step.uses.startsWith('actions/checkout@')) return null;
  return /default_branch/.test(String(step.with?.ref ?? '')) ? 'default' : 'change';
}

/** Everything a step runs or hands on, as one text for the rules that look for words. */
function stepOf(step) {
  if (!isObject(step)) return wrong('a step that is no step');
  const values = (o) => (isObject(o) ? Object.values(o).filter((v) => ['string', 'number'].includes(typeof v)) : []);
  return { text: [step.run, ...values(step.with)].filter((v) => v !== undefined && v !== null).join('\n'), env: isObject(step.env) ? step.env : {}, uses: typeof step.uses === 'string' ? step.uses : null, code: codeOf(step) };
}

export function readWorkflow(text) {
  const w = readYaml(text);
  if (!isObject(w) || !isObject(w.jobs)) wrong('it has no jobs');
  const jobs = Object.entries(w.jobs).map(([id, j]) => {
    if (!isObject(j)) wrong('a job that is no job');
    const steps = Array.isArray(j.steps) ? j.steps.map(stepOf) : [];
    return {
      id, environment: environmentOf(j.environment), queue: queueOf(j.concurrency) ?? queueOf(w.concurrency), permissions: j.permissions ?? w.permissions ?? null,
      env: { ...(isObject(w.env) ? w.env : {}), ...(isObject(j.env) ? j.env : {}) }, steps: typeof j.uses === 'string' ? [{ text: '', env: {}, uses: j.uses, code: null }] : steps,
    };
  });
  return { starts: startsOf(w.on), jobs };
}
