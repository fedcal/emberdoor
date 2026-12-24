// Reads the folder collect-host.sh made. Every text file ends with "exit: <code>": without it the
// output was cut, and with another code the command failed. Neither is ever read as an empty answer.
import fs from 'node:fs';
import path from 'node:path';

const END = /^exit: (\d+)$/;
const SSH_ROOT = '/etc/ssh';
const posix = (p) => p.replace(/\\/g, '/');

export class NotMeasured extends Error {}

/** The bytes of a regular file. A link is refused: it could lead out of the export. */
function bytesOf(file, name) {
  let stat;
  try { stat = fs.lstatSync(file); } catch { throw new NotMeasured(`${name} is not in the export`); }
  if (!stat.isFile()) throw new NotMeasured(`${name} is not a plain file`);
  return fs.readFileSync(file);
}

export function openExport(dir, kernel) {
  const at = (...p) => path.join(dir, ...p);

  /** The output of one command as lines, or null when its program is not installed on the host. */
  const lines = (name) => {
    const read = kernel.readLines(bytesOf(at(name), name));
    if (!read.ok) throw new NotMeasured(`${name}: ${read.detail ?? read.reason}`);
    const kept = read.value.map((l) => l.trimEnd()).filter((l) => l !== '');
    const code = END.exec(kept.at(-1) ?? '')?.[1];
    if (code === undefined) throw new NotMeasured(`${name} does not end with the exit code of its command, so it may be cut`);
    if (code !== '0') throw new NotMeasured(`${name}: the command failed on the host (exit ${code})`);
    const body = kept.slice(0, -1);
    return body.length === 1 && body[0] === 'absent' ? null : body;
  };

  /** The entries of sshd_config with its Include files, read as if from /etc/ssh. */
  const sshEntries = () => {
    if (lines('etc-ssh.txt') === null) return [];
    const io = {
      readFile: (p) => bytesOf(at('etc-ssh', ...posix(p).slice(SSH_ROOT.length + 1).split('/')), posix(p)),
      // Only sshd_config.d/*.conf is collected. Any other Include would look empty here, so it is said.
      glob: (pattern) => {
        if (posix(pattern) !== `${SSH_ROOT}/sshd_config.d/*.conf`) throw new Error('this Include was not collected');
        return fs.readdirSync(at('etc-ssh', 'sshd_config.d')).filter((n) => n.endsWith('.conf') && !n.startsWith('.'))
          .map((n) => `${SSH_ROOT}/sshd_config.d/${n}`);
      },
    };
    const loaded = kernel.loadSshdConfig(`${SSH_ROOT}/sshd_config`, { io, baseDir: SSH_ROOT });
    if (!loaded.ok) throw new NotMeasured(`the SSH settings cannot be read: ${loaded.detail ?? loaded.reason}`);
    return loaded.value;
  };

  /** The compose files a person added, as [{ name, value }]. */
  const composeFiles = () => {
    let names;
    try { names = fs.readdirSync(at('compose')).sort(); } catch { return []; }
    return names.filter((n) => /\.ya?ml$/i.test(n)).map((n) => {
      const name = `compose/${n}`;
      const parsed = kernel.parseYaml(bytesOf(at('compose', n), name));
      if (!parsed.ok) throw new NotMeasured(`${name}${parsed.line ? ` line ${parsed.line}` : ''}: ${parsed.detail ?? parsed.reason}`);
      return { name, value: parsed.value };
    });
  };

  return { lines, sshEntries, composeFiles };
}
