/**
 * The `commit-message` gate (ROADMAP M98, decision D75): does the subject of a commit follow Conventional Commits 1.0.0
 * (https://www.conventionalcommits.org/en/v1.0.0/): a type, a scope if there is one, a colon and a description?
 *
 * Only the form is read. The specification lets a project use types of its own, so no list of types is applied. The
 * subjects that git writes by itself (a merge, a revert, a fixup) are left alone.
 *
 * On by default as a note: the commit runs, and the agent is told. `commitMessage` in the configuration makes it a
 * refusal (`deny`) or switches it off. A message that the command does not tell is not judged. Node standard library only.
 */
import path from 'node:path';
import { step } from './judge-budget.mjs';
import { readPlain } from './safe-write.mjs';

export const MESSAGE = 'commit-message';
export const MESSAGE_WHY = 'The subject of this commit does not follow Conventional Commits: `<type>(<scope>): <description>`, where the scope can be left out, for example `fix(api): close the file`. '
  + '`feat` is a new function, `fix` a repair; other types are the project\'s choice. A project with another convention sets `"commitMessage": "off"` in its Emberdoor configuration, which a person edits.';

const FORM = /^[a-z][a-z0-9-]{0,39}(?:\([^()\s][^()]{0,99}\))?!?: +\S/i;
const FROM_GIT = /^(?:Merge |Revert "|(?:fixup|squash|amend)! )/;
export const isConventional = (subject) => FORM.test(subject) || FROM_GIT.test(subject);

const firstLine = (text) => text.split('\n').map((l) => l.trim()).find(Boolean) ?? null;

/** The first line with words of the one here-document of a command, or null: none, several, or a text the shell fills in. */
function hereSubject(command) {
  step(command.length);
  const [found, more] = [...command.matchAll(/<<-?[ \t]*(["']?)([A-Za-z_]\w{0,63})\1[^\n]{0,200}\n\s*([^\n]*)/g)];
  if (!found || more || found[3].trim() === found[2] || (!found[1] && /[$`]/.test(found[3]))) return null;
  return firstLine(found[3]);
}

function fileSubject(name, cwd) {
  if (cwd === null && !path.isAbsolute(name)) return null;
  try { return firstLine(readPlain(path.resolve(cwd ?? '/', name))?.toString('utf8').slice(0, 10_000) ?? ''); } catch { return null; }
}

/**
 * The subject that `git commit` with `args` would write, or null when the command does not tell it: the editor, a
 * commit it takes the message from, a variable. `files: false` when the command writes files, so one it names is not
 * read yet.
 */
export function commitSubject({ args, command, cwd, files = true }) {
  for (let i = 0; i < args.length && args[i] !== '--'; i += 1) {
    const [, kind, glued] = /^-[A-Za-z]*?([mF])(.*)$/s.exec(args[i] ?? '') ?? /^--(message|file)(?:=(.*))?$/s.exec(args[i] ?? '') ?? [];
    if (!kind) continue;
    const value = glued || args[i + 1];
    const inFile = kind === 'F' || kind === 'file';
    if (inFile && value && value !== '-') return files ? fileSubject(value, cwd) : null;
    return !inFile && value ? firstLine(value) : args.length > i + 1 ? hereSubject(command) : null;
  }
  return null;
}
