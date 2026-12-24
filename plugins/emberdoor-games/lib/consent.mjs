// Opening a Godot project runs its code, so a person says yes once for a project and an engine.
// The record is kept in the user's home, not in the project: a downloaded project cannot carry its
// own consent. A change of engine path asks again, because the path may come from the project's config.
// This is a record of a decision, not a sandbox: a process with the user's rights can write the file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { stateBase } from './state-folders.mjs';

export const consentFile = (home = os.homedir()) => path.join(stateBase(home), 'games-consent.json');

const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

function read(home) {
  try {
    const value = JSON.parse(fs.readFileSync(consentFile(home), 'utf8'));
    return Array.isArray(value?.allowed) ? value.allowed : [];
  } catch {
    return [];
  }
}

export const isAllowed = (project, engine, home = os.homedir()) => read(home)
  .some((e) => e.project === real(project) && e.engine === real(engine));

export function record(project, engine, home = os.homedir(), now = new Date().toISOString()) {
  const entry = { project: real(project), engine: real(engine), on: now };
  const kept = read(home).filter((e) => e.project !== entry.project);
  fs.mkdirSync(path.dirname(consentFile(home)), { recursive: true });
  fs.writeFileSync(consentFile(home), `${JSON.stringify({ allowed: [...kept, entry] }, null, 2)}\n`);
}

/** Asks at a terminal. With no terminal there is no person to ask, and the answer is no. */
export async function askAndRecord({ project, engine, interactive, ask, home = os.homedir() }) {
  if (!interactive) return { allowed: false, why: 'no person at a terminal to ask' };
  const answer = await ask(`Running this project runs its code on your machine, editor plugins included.\n  project: ${real(project)}\n  engine:  ${real(engine)}\nType yes to allow it: `);
  if (String(answer).trim().toLowerCase() !== 'yes') return { allowed: false, why: 'not confirmed' };
  record(project, engine, home);
  return { allowed: true };
}
