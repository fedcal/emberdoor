/**
 * A `git` for the app of a test, first on its PATH. It is the real one, but for where the platform is: the address of the project on
 * GitHub becomes a bare folder of the test. No other place can be reached: git is told that it may use a folder, or nothing at all.
 *
 * In the home of the test, `git.txt` has a line for each command that would have gone out, with `file` when it went to that
 * folder and `none` when it went nowhere. While `setPlatform(s, false)` holds, the platform does not answer.
 */
import { execFileSync } from 'node:child_process';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const addressOf = (place) => `https://github.com/${place}.git`;
const offIn = (s) => path.join(s.home, 'git.off');
const quoted = (text) => `'${text.replaceAll("'", "'\\''")}'`;

/** The sign-in is in the address of a push and not in that of a fetch, which comes as the first setting of the environment. */
const program = ({ real, bare, place, log, off }) => `#!/bin/sh
out=
may=none
for one do
  shift
  case $one in
    push|fetch|ls-remote) out=$one ;;
    https://*@github.com/${place}.git) one=${quoted(bare)}; may=file ;;
  esac
  set -- "$@" "$one"
done
if [ "$GIT_CONFIG_VALUE_0" = ${quoted(addressOf(place))} ]; then GIT_CONFIG_VALUE_0=${quoted(bare)}; may=file; fi
GIT_ALLOW_PROTOCOL=$may
export GIT_ALLOW_PROTOCOL
if [ -n "$out" ]; then
  echo "$out $may" >> ${quoted(log)}
  if [ -e ${quoted(off)} ]; then echo 'fatal: unable to access the platform' >&2; exit 128; fi
fi
exec ${quoted(real)} "$@"
`;

/** `place` is `owner/name`, and `bare` the folder that stands for it. */
export async function folderAsPlatform(s, { place, bare }) {
  const real = path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git');
  await writeFile(path.join(s.home, 'bin', 'git'), program({ real, bare, place, log: path.join(s.home, 'git.txt'), off: offIn(s) }), { mode: 0o755 });
}

export const setPlatform = (s, answers) => (answers ? rm(offIn(s), { force: true }) : writeFile(offIn(s), ''));
