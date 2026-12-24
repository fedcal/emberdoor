// Reads the folder collect-host.sh made. Every text file ends with "exit: <code>": without it the
// output was cut, and with another code the command failed. Neither is ever read as an empty answer.
import fs from 'node:fs';
import path from 'node:path';

const END = /^exit: (\d+)$/;
const SSH_ROOT = '/etc/ssh';
const posix = (p) => p.replace(/\\/g, '/');

export class NotMeasured extends Error {}

// The export comes from another machine, maybe the one under suspicion. Real outputs are far smaller
// than these limits; past one of them nothing is parsed, so no line can keep a pattern busy for long.
export const LIMITS = Object.freeze({ line: 2000, file: 256 * 1024, total: 1024 * 1024 });
const NEWLINE = 10;

// Every output collect-host.sh saves, and what it puts in each folder. compose/ is the person's.
export const SAVED = Object.freeze(['date.txt', 'host.txt', 'os-release.txt', 'sshd-effective.txt', 'etc-ssh.txt', 'ufw-status.txt', 'ufw-added.txt', 'docker-ports.txt', 'apt-config.txt', 'unattended-upgrades.txt', 'reboot.txt']);
const MADE = {
  '': (name) => SAVED.includes(name) || name === 'etc-ssh' || name === 'compose',
  'etc-ssh': (name) => name === 'sshd_config' || name === 'sshd_config.d',
  'etc-ssh/sshd_config.d': (name) => name.endsWith('.conf') && !name.startsWith('.'),
};

/** Why the file system refused, without the local path its own message carries. */
const refusal = (name, e) => new NotMeasured(e.code === 'ENOENT' ? `${name} is not in the export` : `${name} cannot be read (${e.code ?? 'unknown error'})`);

function longestLine(bytes) {
  let longest = 0;
  for (let from = 0; from < bytes.length;) {
    const found = bytes.indexOf(NEWLINE, from);
    const to = found < 0 ? bytes.length : found;
    longest = Math.max(longest, to - from);
    from = to + 1;
  }
  return longest;
}

/** Reads regular files that are inside the export once links are resolved, within LIMITS. */
function reader(dir) {
  const sizes = new Map();
  let total = 0;
  return (file, name) => {
    let bytes;
    try {
      const stat = fs.lstatSync(file);
      if (!stat.isFile()) throw new NotMeasured(`${name} is not a plain file`);
      // A linked folder on the way would lead out of the export as surely as a linked file.
      if (!fs.realpathSync(file).startsWith(fs.realpathSync(dir) + path.sep)) throw new NotMeasured(`${name} leads outside the export`);
      if (stat.size > LIMITS.file) throw new NotMeasured(`${name} is larger than ${LIMITS.file} bytes`);
      bytes = fs.readFileSync(file);
    } catch (e) {
      throw e instanceof NotMeasured ? e : refusal(name, e);
    }
    if (!sizes.has(file)) total += bytes.length;
    sizes.set(file, bytes.length);
    if (total > LIMITS.total) throw new NotMeasured(`${name}: the export is larger than ${LIMITS.total} bytes`);
    if (longestLine(bytes) > LIMITS.line) throw new NotMeasured(`${name} has a line longer than ${LIMITS.line} bytes`);
    return bytes;
  };
}

export function openExport(dir, kernel) {
  const at = (...p) => path.join(dir, ...p);
  const bytesOf = reader(dir);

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
    const copied = lines('etc-ssh.txt');
    if (copied === null) return [];
    if (copied.length) throw new NotMeasured('etc-ssh.txt holds text, so the copy of the SSH files may not be whole');
    const io = {
      readFile: (p) => bytesOf(at('etc-ssh', ...posix(p).slice(SSH_ROOT.length + 1).split('/')), posix(p)),
      // Only sshd_config.d/*.conf is collected. Any other Include would look empty here, so it is said.
      glob: (pattern) => {
        if (posix(pattern) !== `${SSH_ROOT}/sshd_config.d/*.conf`) throw new Error('this Include was not collected');
        let names;
        try { names = fs.readdirSync(at('etc-ssh', 'sshd_config.d')); } catch (e) { throw refusal('etc-ssh/sshd_config.d', e); }
        return names.filter((n) => n.endsWith('.conf') && !n.startsWith('.'))
          .map((n) => `${SSH_ROOT}/sshd_config.d/${n}`);
      },
    };
    const loaded = kernel.loadSshdConfig(`${SSH_ROOT}/sshd_config`, { io, baseDir: SSH_ROOT });
    if (!loaded.ok) throw new NotMeasured(`the SSH settings cannot be read: ${loaded.detail ?? loaded.reason}`);
    return loaded.value;
  };

  /**
   * The compose files a person added: [{ name, value }], or [{ name, problem }] for an entry that was
   * not read. No compose folder at all is the one case that means there are none.
   */
  const composeFiles = () => {
    let names;
    try {
      if (!fs.lstatSync(at('compose')).isDirectory()) return [{ name: 'compose', problem: 'compose is not a folder' }];
      names = fs.readdirSync(at('compose')).filter((n) => n !== '.DS_Store').sort();
    } catch (e) {
      return e.code === 'ENOENT' ? [] : [{ name: 'compose', problem: refusal('compose', e).message }];
    }
    return names.map((n) => {
      const name = `compose/${n}`;
      try {
        if (!/\.ya?ml$/i.test(n)) throw new NotMeasured(`${name} is not a .yml or .yaml file, so it was not read`);
        const parsed = kernel.parseYaml(bytesOf(at('compose', n), name));
        if (!parsed.ok) throw new NotMeasured(`${name}${parsed.line ? ` line ${parsed.line}` : ''}: ${parsed.detail ?? parsed.reason}`);
        return { name, value: parsed.value };
      } catch (e) {
        if (!(e instanceof NotMeasured)) throw e;
        return { name, problem: e.message };
      }
    });
  };

  /** What the export holds and collect-host.sh does not make: one sentence for each entry. */
  const strays = () => Object.entries(MADE).flatMap(([folder, made]) => {
    let entries;
    try { entries = fs.readdirSync(at(folder), { withFileTypes: true }); } catch (e) {
      return e.code === 'ENOENT' || e.code === 'ENOTDIR' ? [] : [refusal(folder || 'the export folder', e).message];
    }
    return entries.filter((x) => x.name !== '.DS_Store' && !made(x.name)).map((x) => x.name).sort()
      .map((name) => `${folder ? `${folder}/` : ''}${name} is not made by collect-host.sh, so it was not read`);
  });

  return { lines, sshEntries, composeFiles, strays };
}
