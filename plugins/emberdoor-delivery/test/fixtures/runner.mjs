/**
 * A pipeline platform in one function: it runs the steps of lib/deploy-job.mjs as a forge would, one after the other, with
 * their conditions and limits of time. The project's commands are real processes; the ones of Emberdoor run in this process.
 *
 *   await runJob(job, { root, emberdoor, env, limitMs }) -> { ok, steps: [{ id, outcome: good|bad|skipped, exit }], read(file) }
 *     emberdoor   async (args) => { code, out }
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function wanted(when, done) {
  const good = (id) => done.find((s) => s.id === id)?.outcome === 'good';
  if (when === 'good') return done.every((s) => s.outcome !== 'bad' || s.mayFail);
  if (!good(when.after)) return false;
  if (!when.found) return true;
  return done.find((s) => s.id === when.found)?.exit === 1 || Boolean(when.unproven && good(when.found) && !good(when.unproven));
}

export async function runJob(job, { root, emberdoor, env, limitMs = null }) {
  const done = [];
  const at = (file) => path.join(root, file);
  async function run(step) {
    if (step.emberdoor) {
      const { code, out } = await emberdoor(step.emberdoor);
      if (step.into) fs.writeFileSync(at(step.into), out);
      return code;
    }
    const more = { EMBERDOOR_ENVIRONMENT: job.environment.id, ...(job.environment.url ? { EMBERDOOR_URL: job.environment.url } : {}) };
    if (step.component) {
      const a = await emberdoor(['artifact', step.component, '--of', step.artifactFrom]);
      if (a.code !== 0) return a.code;
      Object.assign(more, { EMBERDOOR_COMPONENT: step.component, EMBERDOOR_ARTIFACT: a.out.trim() });
    }
    const [program, ...args] = step.command;
    const r = spawnSync(program, args, { cwd: root, env: { ...env, ...more }, timeout: limitMs ?? step.minutes * 60_000, killSignal: 'SIGKILL', stdio: 'ignore' });
    return r.status ?? (r.signal && !r.error ? 137 : 124);
  }
  for (const step of job.steps) {
    const exit = wanted(step.when, done) ? await run(step) : null;
    done.push({ id: step.id, exit, outcome: exit === null ? 'skipped' : exit === 0 ? 'good' : 'bad', mayFail: step.mayFail });
  }
  return { ok: done.every((s) => s.outcome !== 'bad' || s.mayFail), steps: done, read: (file) => JSON.parse(fs.readFileSync(at(file), 'utf8')) };
}
