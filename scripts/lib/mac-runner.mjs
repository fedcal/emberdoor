/** Pure parts of scripts/mac-runner.mjs: what the runner may see, and what the hook will accept. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const NAME_PREFIX = 'mac-runner-';

/**
 * The whole environment of the runner and of every job: built from nothing, so no token, cloud or
 * GH variable of the user is carried over. It is hygiene, not a sandbox: see the maintainers' page.
 */
export function cleanEnv(jobDir, user) {
  return {
    PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
    HOME: path.join(jobDir, 'home'),
    TMPDIR: path.join(jobDir, 'tmp'),
    USER: user,
    LOGNAME: user,
    SHELL: '/bin/bash',
    LANG: 'en_US.UTF-8',
  };
}

export function sha256Of(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

const quote = (s) => `'${String(s).replaceAll("'", `'\\''`)}'`;

/**
 * The job-started hook. A non-zero hook does not stop later `always()` steps, so on any failure the
 * shell kills its parent, the runner's worker process, before a single step of the job has run.
 */
export function hookScript({ node, verifier, expected, marker }) {
  const args = [node, verifier, JSON.stringify(expected), marker].map(quote).join(' ');
  return `#!/bin/bash\n${args} || { kill -KILL "$PPID"; exit 1; }\n`;
}

/** Why the job handed to the runner is not the expected one, or null when it is. */
export function jobMismatch(expected, env, payload) {
  const isPr = env.GITHUB_EVENT_NAME === 'pull_request';
  const seen = {
    repo: env.GITHUB_REPOSITORY,
    runId: env.GITHUB_RUN_ID,
    attempt: env.GITHUB_RUN_ATTEMPT,
    event: env.GITHUB_EVENT_NAME,
    sha: isPr ? payload?.pull_request?.head?.sha : env.GITHUB_SHA,
  };
  for (const [key, value] of Object.entries(seen)) {
    if (value !== String(expected[key])) return `${key} is ${value}, expected ${expected[key]}`;
  }
  if (isPr && payload.pull_request.head.repo?.full_name !== expected.repo) return 'the pull request comes from a fork';
  return null;
}
