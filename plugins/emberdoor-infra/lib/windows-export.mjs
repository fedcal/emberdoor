// Four files a person saved on a Windows server, read whole or not at all.
//
//   security.inf       secedit /export /cfg security.inf
//   auditpol.csv       auditpol /backup /file:auditpol.csv
//   policies.reg       reg export HKLM\Software\Policies policies.reg
//   gpextensions.reg   reg export "HKLM\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions" gpextensions.reg
//
// The two registry keys exist on every Windows, so a file without one of them is the wrong file, and what the file
// does not hold is really absent.
import fs from 'node:fs';
import path from 'node:path';
import { NotMeasured } from './export.mjs';

export const FILES = Object.freeze(['security.inf', 'auditpol.csv', 'policies.reg', 'gpextensions.reg']);
const MAX_BYTES = 16 * 1024 * 1024;
const AUDIT_COLUMNS = ['Machine Name', 'Policy Target', 'Subcategory GUID', 'Setting Value'];
const REG_HEAD = 'Windows Registry Editor Version 5.00';
const HKLM = 'hkey_local_machine\\software\\';

function bytesOf(dir, name) {
  const file = path.join(dir, name);
  let stat;
  try { stat = fs.lstatSync(file); } catch (e) { throw new NotMeasured(e.code === 'ENOENT' ? `${name} is not in the folder` : `${name} cannot be read (${e.code})`); }
  if (!stat.isFile()) throw new NotMeasured(`${name} is not a plain file`);
  if (stat.size > MAX_BYTES) throw new NotMeasured(`${name} is larger than ${MAX_BYTES} bytes`);
  return fs.readFileSync(file);
}
const value = (got, name) => {
  if (got.ok) return got.value;
  throw new NotMeasured(`${name}${got.line ? ` line ${got.line}` : ''}: ${got.detail ?? got.reason}`);
};

/** { get(section, setting) }: the text of a setting, null when the section has none. */
export function readSecurity(dir, parsers) {
  const name = 'security.inf';
  const got = parsers.parseIni(bytesOf(dir, name));
  const sections = value(got, name);
  // secedit writes [Version] last: without it the file is cut, or it is something else.
  if (!sections.Version || !sections.Unicode) throw new NotMeasured(`${name} has no [Unicode] or no [Version] section, so it is not a whole export of secedit`);
  const twice = new Set(got.duplicates.map((d) => `${d.section}\n${d.key}`));
  return {
    get: (section, setting) => {
      if (!sections[section]) throw new NotMeasured(`${name} has no section ${section}: export every area`);
      if (twice.has(`${section}\n${setting}`)) throw new NotMeasured(`${name} gives ${setting} twice`);
      return Object.hasOwn(sections[section], setting) || setting in sections[section] ? sections[section][setting] : null;
    },
  };
}

/** { host, get(guid) }: the setting of a subcategory for the whole system, never the one of a single user. */
export function readAudit(dir, parsers) {
  const name = 'auditpol.csv';
  const got = parsers.parseCsv(bytesOf(dir, name), { header: true });
  const rows = value(got, name);
  const absent = AUDIT_COLUMNS.filter((c) => !got.header.includes(c));
  if (absent.length || !rows.length) throw new NotMeasured(`${name} is not a backup of auditpol: ${absent.length ? `it has no column ${absent.join(', ')}` : 'it holds no row'}`);
  const hosts = [...new Set(rows.map((r) => r['Machine Name']))];
  if (hosts.length !== 1 || !hosts[0].trim()) throw new NotMeasured(`${name} does not name one server`);
  const system = rows.filter((r) => r['Policy Target'] === 'System');
  if (!system.length) throw new NotMeasured(`${name} holds no setting of the system`);
  return {
    host: hosts[0],
    get: (guid) => {
      const found = system.filter((r) => r['Subcategory GUID'].toLowerCase() === guid.toLowerCase());
      if (found.length !== 1) throw new NotMeasured(`${name} gives ${found.length ? 'more than one line' : 'no line'} for ${guid}`);
      return found[0]['Setting Value'];
    },
  };
}

/** The keys under `root` in a .reg file: Map of the key in small letters to its values as written. */
function registry(dir, name, root, parsers) {
  const lines = value(parsers.readLines(bytesOf(dir, name)), name).map((l) => l.trimEnd());
  if (lines[0] !== REG_HEAD) throw new NotMeasured(`${name} is not a file of reg export`);
  const keys = new Map();
  let current = null;
  for (const line of lines.slice(1)) {
    const head = /^\[(.+)\]$/.exec(line);
    if (head) keys.set(current = head[1].toLowerCase(), new Map());
    else if (current && line.startsWith('"')) {
      const pair = /^"((?:[^"\\]|\\.)*)"=(.*)$/.exec(line);
      if (pair) keys.get(current).set(pair[1].toLowerCase(), pair[2]);
    }
  }
  if (!keys.has(HKLM + root)) throw new NotMeasured(`${name} does not start from the key it should hold (HKLM\\Software\\${root})`);
  return keys;
}

/** Every sign that the old LAPS is in use: [message]. Empty when both files were read and none holds one. */
export function legacyLaps(dir, parsers) {
  const out = [];
  const unread = [];
  const attempt = (fn) => { try { fn(); } catch (e) { if (!(e instanceof NotMeasured)) throw e; unread.push(e.message); } };
  attempt(() => {
    const policy = registry(dir, 'policies.reg', 'policies', parsers).get(`${HKLM}policies\\microsoft services\\admpwd`);
    if (policy) out.push(`a policy of legacy LAPS is set (AdmPwdEnabled is ${policy.get('admpwdenabled') ?? 'not written'})`);
  });
  attempt(() => {
    const root = 'microsoft\\windows nt\\currentversion\\winlogon\\gpextensions';
    if (registry(dir, 'gpextensions.reg', root, parsers).has(`${HKLM}${root}\\{d76b9641-3288-4f75-942d-087de603e3ea}`)) out.push('the Group Policy extension of legacy LAPS is installed');
  });
  return { signs: out, unread };
}
