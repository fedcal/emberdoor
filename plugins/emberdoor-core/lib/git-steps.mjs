/**
 * Would a git command of a command line put back, change or remove a configuration file of Emberdoor (security review
 * of 2026-12-17, the working-tree payloads of F3)? A command whose paths cannot cover one passes without asking git.
 * For the others git says what the files are now (lib/git-layer-facts.mjs), and the commands before it on the same
 * line are followed one by one (lib/git-worlds.mjs): with a committed configuration that nobody edited,
 * `git stash && git switch side` and `git add a && git stash` pass like `git stash` alone.
 *
 * The answer is a question for a person, never a refusal: git keeps what it puts away, and the everyday forms would
 * teach people to switch the gate off. It is asked when a file would change, and when that cannot be told: a git
 * command not known here, a loop, a name of another repository.
 *
 * A program that is not git and comes before (`npm test && git stash`) is not followed, and is no reason to ask: it
 * could write the files itself, and no rule on a command line sees that. The record of the session does
 * (lib/layer-session.mjs).
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repositoryOf } from './config-layers.mjs';
import { NoAnswer, layerFacts } from './git-layer-facts.mjs';
import { coveredBy, treeWrite } from './git-tree-writes.mjs';
import { after, firstWorld } from './git-worlds.mjs';
import { STATE_DIRS } from './names.mjs';
import { isAbsolute, toPosix } from './shell-tokens.mjs';

// Variables and options that point git at another repository, index or work tree.
const ELSEWHERE_ENV = /^(?:GIT_(?:DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE|GRAFT_FILE|REPLACE_REF_BASE|CONFIG\w*)|HOME|XDG_CONFIG_HOME)$/;
const ELSEWHERE_OPTION = /^(?:--git-dir|--work-tree|--namespace|--super-prefix|--exec-path|--config-env|--bare)(?:=|$)/;
/** States kept for one point of the command line. Past it nothing is known. */
const MOST_WORLDS = 16;
const MOST_STEPS = 40;

/** The layer files of every project around: `.emberdoor/NAME` in each state folder that exists. */
function layerFiles(ctx) {
  const out = new Set();
  for (const root of new Set([...ctx.roots, ...ctx.governing.map(toPosix)])) {
    if (!isAbsolute(root)) continue;
    for (const state of STATE_DIRS) {
      let real;
      try { real = toPosix(fs.realpathSync.native(path.join(root, state))); } catch { continue; }
      for (const name of ctx.files) out.add(path.posix.join(real, name));
    }
  }
  return [...out];
}

function realDir(d) {
  try { return toPosix(fs.realpathSync.native(d)); } catch { return null; }
}

const different = (worlds) => [...new Map(worlds.map((w) => [JSON.stringify(w), w])).values()];

/**
 * @param {({ git: {cwd: string|null, sub: string, rest: string[]}, args: string[], prefix: string[], unknown?: boolean } | 'other' | 'unknown')[]} steps
 *   the commands of the text in order, each read from its directory: a git command, a program that is not followed, or
 *   one after which nothing is known
 * @param {string[]} joins what stands after each: `&&`, `||`, `;`, …
 * @param {{ followed: boolean, assigned: string[], ctx: object }} how `followed` false when the order of the commands
 *   is not the order of the text; `assigned` the variables the text sets
 * @returns {(i: number) => boolean} does step `i` need a person's answer?
 */
export function gitSteps(steps, joins, { followed, assigned, ctx }) {
  let files = null;
  const repositories = new Map();
  /** What is known of the repository a step runs in; null when that is not known. */
  function repository({ git, args, prefix }) {
    const names = [...Object.keys(process.env), ...assigned, ...prefix.map((p) => p.split(/\+?=/)[0])];
    const asIs = (name) => !assigned.includes(name) && !prefix.some((p) => p.startsWith(name));
    if (names.some((n) => ELSEWHERE_ENV.test(n) && !(/^(?:HOME|XDG_CONFIG_HOME|GIT_CONFIG\w*)$/.test(n) && asIs(n)))) return null;
    if (args.slice(0, args.length - git.rest.length - 1).some((a) => ELSEWHERE_OPTION.test(a))) return null;
    const cwd = git.cwd !== null && isAbsolute(git.cwd) ? realDir(toPosix(git.cwd)) : null;
    if (!cwd) return null;
    if (!repositories.has(cwd)) repositories.set(cwd, { cwd, facts: layerFacts(cwd, files), none: !repositoryOf(cwd) });
    return repositories.get(cwd);
  }

  /** The states the files can be in when step `last` starts, in the repository `here`; null when that is not known. */
  function before(last, here) {
    if (!followed || last > MOST_STEPS) return null;
    let now = [firstWorld(here.facts)];
    let failed = []; // what a later `||` or `;` goes on from
    let done = []; // what a later `&&` or `;` goes on from
    for (let i = 0; i < last; i += 1) {
      const step = steps[i];
      let ok = now;
      let fail = now;
      if (step === 'unknown' || step.unknown) return null;
      if (step !== 'other') {
        const there = repository(step);
        if (!there) return null;
        const same = !there.none && there.facts.top() === here.facts.top();
        // Another repository changes nothing here. Another worktree of this one shares its branches and stashes.
        if (there.none ? ['init', 'clone'].includes(step.git.sub) : !same && there.facts.common() === here.facts.common()) return null;
        if (same) {
          const results = now.map((w) => after(w, step, here.facts, there.cwd));
          if (results.some((r) => r === null || r.changes)) return null;
          ok = results.flatMap((r) => r.ok);
          fail = results.flatMap((r) => r.fail);
        }
      }
      if (joins[i] === '&&') { failed.push(...fail); now = [...ok, ...done]; done = []; } else if (joins[i] === '||') { done.push(...ok); now = [...fail, ...failed]; failed = []; } else { now = [...ok, ...fail, ...done, ...failed]; done = []; failed = []; }
      now = different(now);
      if (now.length > MOST_WORLDS || joins[i] === '&') return null;
    }
    return now;
  }

  function changes(i) {
    const step = steps[i];
    const plan = treeWrite(step.git.sub, step.git.rest);
    if (!plan) return false;
    files ??= layerFiles(ctx);
    if (!files.length) return false;
    const here = repository(step);
    if (!here) return true;
    // No repository around: git fails and writes nothing, unless a command before this one makes one.
    if (here.none) return steps.slice(0, i).some((s) => s === 'unknown' || s.unknown || (s !== 'other' && ['init', 'clone', 'worktree'].includes(s.git.sub)));
    const covered = coveredBy(plan.specs, files, here.cwd, here.facts.top);
    if (covered && !covered.length && !(plan.source === 'branch-or-path' && plan.force)) return false;
    if (!covered || !here.facts.top() || here.facts.unpredictable()) return true;
    if (!here.facts.mine().length) return false;
    const worlds = before(i, here);
    return worlds === null || worlds.map((w) => after(w, step, here.facts, here.cwd)).some((r) => r === null || r.changes);
  }
  return (i) => {
    try { return changes(i); } catch (err) { if (err instanceof NoAnswer) return true; throw err; }
  };
}
