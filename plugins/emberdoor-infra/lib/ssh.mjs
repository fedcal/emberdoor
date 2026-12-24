// What SSH really does on the host. The saved output of `sshd -T` wins; without it the settings are
// computed from the files, where the first value counts. `sshd -T` does not show what a Match block
// changes for some connections, so the files are read for those in both cases.
import { NotMeasured } from './export.mjs';

// What OpenSSH does when a keyword is absent: man.openbsd.org/sshd_config, read on 2026-12-24.
const DEFAULTS = {
  passwordauthentication: ['yes'], kbdinteractiveauthentication: ['yes'], permitrootlogin: ['prohibit-password'],
  permitemptypasswords: ['no'], port: ['22'],
};
// The values each keyword may take. Another one is not read as "not yes".
const YES_NO = ['yes', 'no'];
const VALUES = {
  passwordauthentication: YES_NO, kbdinteractiveauthentication: YES_NO, permitemptypasswords: YES_NO,
  permitrootlogin: ['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'],
};
const ALIAS = { challengeresponseauthentication: 'kbdinteractiveauthentication' };
const MANY = new Set(['port', 'listenaddress']);
const keyword = (k) => ALIAS[k] ?? k;

function fromOutput(lines) {
  const out = new Map();
  for (const line of lines) {
    const [name, ...args] = line.trim().split(/\s+/);
    const k = keyword(name.toLowerCase());
    if (!out.has(k)) out.set(k, args);
    else if (MANY.has(k)) out.set(k, [...out.get(k), ...args]);
  }
  // `sshd -T` prints every setting. An output without one of those read here is not whole.
  const missing = Object.keys(DEFAULTS).filter((k) => !out.get(k)?.length);
  if (missing.length) throw new NotMeasured(`sshd-effective.txt does not look like the whole output of sshd -T: it has no ${missing.join(', no ')}`);
  return out;
}

/** The ports sshd listens on: an address may carry its own, and then Port does not count for it. */
function portsOf(values) {
  const general = values.get('port');
  const addresses = values.get('listenaddress') ?? [];
  if (!addresses.length) return general;
  return [...new Set(addresses.filter((a, i) => a !== 'rdomain' && addresses[i - 1] !== 'rdomain').flatMap((a) => {
    const own = /^(?:\[[^\]]*\]|[^:]+):(\d+)$/.exec(a);
    return own ? [own[1]] : general;
  }))];
}

/** Every method list asks for a key, so a password alone never opens the door. */
const asksForKey = (args = []) => args.length > 0 && args.every((list) => list.split(',').some((m) => m === 'publickey'));

/** The value of a keyword the rules read, only when it is one OpenSSH has. */
function known(keywordName, raw) {
  const value = String(raw ?? '').toLowerCase();
  if (VALUES[keywordName] && !VALUES[keywordName].includes(value)) throw new NotMeasured(`${keywordName} has a value this check does not know`);
  return value;
}

/** A thing that was not read, kept to be said beside whatever the rest shows. */
function attemptRead(fn) {
  try { return { value: fn() }; } catch (e) {
    if (!(e instanceof NotMeasured)) throw e;
    return { problem: e.message };
  }
}

export function readSsh(exported, kernel) {
  const effectiveRead = attemptRead(() => exported.lines('sshd-effective.txt'));
  const filesRead = attemptRead(() => exported.sshEntries().map((e) => ({ ...e, keyword: keyword(e.keyword) })));
  const output = effectiveRead.value;
  if (output === null) {
    if (filesRead.problem) throw new NotMeasured(filesRead.problem);
    if (filesRead.value.length) throw new NotMeasured('sshd-effective.txt says there is no SSH server and the files of etc-ssh say there is one');
    return { installed: false, doubt: null };
  }
  const outputRead = output ? attemptRead(() => fromOutput(output)) : effectiveRead;
  const basis = outputRead.value ? 'sshd -T' : 'the files, because there is no usable output of sshd -T';
  const entries = filesRead.value ?? [];
  // What was not read in whole. With any of it, no SSH rule is answered "kept".
  const doubt = [outputRead.problem, filesRead.problem, output && !filesRead.problem && !entries.length ? 'etc-ssh.txt says there is no SSH server and sshd -T answered' : null]
    .filter(Boolean).join('; ') || null;

  let values = outputRead.value;
  let places = null;
  if (!values) {
    if (filesRead.problem || !entries.length) throw new NotMeasured(doubt ?? 'the SSH settings were not read');
    const effective = kernel.effectiveSshd(entries.filter((e) => e.match === null));
    if (!effective.ok) throw new NotMeasured(`the SSH settings cannot be computed: ${effective.detail ?? effective.reason}`);
    values = new Map(Object.entries({ ...DEFAULTS, ...Object.fromEntries(Object.entries(effective.value).map(([k, v]) => [k, v.args])) }));
    places = new Map(Object.entries(effective.value).map(([k, v]) => [k, `${v.file}, line ${v.line}`]));
  }
  const scoped = entries.filter((e) => e.match !== null && e.keyword !== 'match');
  const ports = portsOf(values);
  if (!ports.every((p) => /^\d{1,5}$/.test(p))) throw new NotMeasured('the port SSH listens on cannot be read');
  return {
    installed: true,
    doubt,
    /** What makes the ports themselves unsure: a Match block cannot set one, so only sshd -T can. */
    portDoubt: outputRead.problem ?? null,
    /** Where a value comes from: the command, or the file and line, or the default nobody changed. */
    from: (k) => (places ? `${basis} (${places.get(k) ?? 'no file sets it, so the default of OpenSSH counts'})` : basis),
    ports,
    is: (k) => known(k, values.get(k)?.[0]),
    keyAlways: !doubt && asksForKey(values.get('authenticationmethods')) && !scoped.some((e) => e.keyword === 'authenticationmethods'),
    /** The places where a Match block gives a keyword the value yes. */
    yesInMatch: (k) => scoped.filter((e) => e.keyword === k && known(k, e.args[0]) === 'yes').map((e) => `${e.file} line ${e.line}`),
  };
}
