// What SSH really does on the host. The saved output of `sshd -T` wins; without it the settings are
// computed from the files, where the first value counts. `sshd -T` does not show what a Match block
// changes for some connections, so the files are read for those in both cases.
import { NotMeasured } from './export.mjs';

// What OpenSSH does when a keyword is absent: man.openbsd.org/sshd_config, read on 2026-12-24.
const DEFAULTS = {
  passwordauthentication: ['yes'], kbdinteractiveauthentication: ['yes'], permitrootlogin: ['prohibit-password'],
  permitemptypasswords: ['no'], port: ['22'],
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
  // `sshd -T` prints every setting. An output without this one is not that output.
  if (!out.has('passwordauthentication')) throw new NotMeasured('sshd-effective.txt does not look like the output of sshd -T');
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

export function readSsh(exported, kernel) {
  let output;
  let basis = 'sshd -T';
  try { output = exported.lines('sshd-effective.txt'); } catch (e) {
    if (!(e instanceof NotMeasured)) throw e;
    basis = 'the files, because there is no usable output of sshd -T';
  }
  let entries = [];
  let unread = null;
  try { entries = exported.sshEntries().map((e) => ({ ...e, keyword: keyword(e.keyword) })); } catch (e) {
    // With `sshd -T` in hand the general settings are known: only the Match blocks are not.
    if (!(e instanceof NotMeasured) || output === undefined) throw e;
    unread = e;
  }
  if (output === null) return { installed: false };

  let values;
  let places = null;
  if (output) values = fromOutput(output);
  else {
    const effective = kernel.effectiveSshd(entries.filter((e) => e.match === null));
    if (!effective.ok) throw new NotMeasured(`the SSH settings cannot be computed: ${effective.detail ?? effective.reason}`);
    values = new Map(Object.entries({ ...DEFAULTS, ...Object.fromEntries(Object.entries(effective.value).map(([k, v]) => [k, v.args])) }));
    places = new Map(Object.entries(effective.value).map(([k, v]) => [k, `${v.file}, line ${v.line}`]));
  }
  const scoped = entries.filter((e) => e.match !== null && e.keyword !== 'match');
  return {
    installed: true,
    /** Where a value comes from: the command, or the file and line, or the default nobody changed. */
    from: (k) => (places ? `${basis} (${places.get(k) ?? 'no file sets it, so the default of OpenSSH counts'})` : basis),
    ports: portsOf(values),
    is: (k) => (values.get(k)?.[0] ?? '').toLowerCase(),
    keyAlways: !unread && asksForKey(values.get('authenticationmethods')) && !scoped.some((e) => e.keyword === 'authenticationmethods'),
    /** The places where a Match block gives a keyword the value yes. */
    yesInMatch: (k) => {
      if (unread) throw unread;
      return scoped.filter((e) => e.keyword === k && e.args[0].toLowerCase() === 'yes').map((e) => `${e.file} line ${e.line}`);
    },
  };
}
