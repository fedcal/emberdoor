// One evaluator for each rule of data/host-rules.json. Each returns a list of { status, message }:
// kept, finding or not-measured. Anything that could not be read is thrown as NotMeasured and becomes
// a not-measured result of that rule alone, so one missing file does not hide the findings of another.
import { NotMeasured } from './export.mjs';
import { composePorts, runningPorts } from './docker.mjs';
import { openness, portAnswer, readAdded, readStatus } from './firewall.mjs';
import { readSsh } from './ssh.mjs';

const kept = (message) => [{ status: 'kept', message }];
const finding = (message) => [{ status: 'finding', message }];
// The security archive of this release: "<codename>-security" or Debian-Security. Not the archive of
// another release or vendor, and not the extra ones of Ubuntu Pro such as "noble-apps-security".
function securityArchive(exported) {
  const lines = exported.lines('os-release.txt') ?? [];
  const value = (key) => lines.map((l) => new RegExp(`^${key}="?([a-z0-9.]+)"?$`).exec(l)?.[1]).find(Boolean);
  const names = ['\\$\\{distro_codename\\}', value('VERSION_CODENAME')?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')].filter(Boolean);
  const debian = value('ID') === 'debian' ? '|label=Debian-Security\\b' : '';
  return new RegExp(`(?<![-\\w])(${names.join('|')})-security\\b${debian}`);
}
/** A period as apt writes one. Any other word is not read as "on". */
const PERIOD = /^(always|\d+[smhd]?|)$/;
const notMeasured = (message) => ({ status: 'not-measured', message });
const NO_SSH = 'no OpenSSH server was found on this host';

/** Runs once and gives every caller the same answer, or the same refusal. */
function once(fn) {
  let result;
  return () => {
    if (!result) {
      try { result = { value: fn() }; } catch (error) { result = { error }; }
    }
    if (result.error) throw result.error;
    return result.value;
  };
}

function firewall(exported) {
  // lib/first-boot.mjs works it out from the steps of a file: there is no output of ufw to read yet.
  if (exported.firewall) return exported.firewall();
  const lines = exported.lines('ufw-status.txt');
  if (lines === null) throw new NotMeasured('ufw is not installed, and this check reads no other firewall');
  const status = readStatus(lines);
  if (!status) throw new NotMeasured('ufw-status.txt does not look like the output of ufw status verbose');
  return status;
}

function yesNo(ssh, keywords, label) {
  if (!ssh.installed) return kept(NO_SSH);
  // Every value is read first: one that is not known is not passed over.
  const values = keywords.map((k) => [k, ssh.is(k)]);
  const everywhere = values.filter(([, v]) => v === 'yes').map(([k]) => k);
  if (everywhere.length) return finding(`${label}: ${everywhere.join(' and ')} is yes, from ${ssh.from(everywhere[0])}`);
  const some = keywords.flatMap((k) => ssh.yesInMatch(k));
  return some.length ? finding(`${label} for some connections: a Match block says yes in ${some.join(', ')}`) : null;
}

/** An SSH answer built on something not read whole keeps its findings and is never "kept". */
function withDoubt(ssh, results) {
  if (!ssh.doubt) return results;
  return [...results.filter((r) => r.status !== 'kept'), notMeasured(ssh.doubt)];
}

const limitsOf = ({ port, only, except }) => [
  ...(only.length ? [`port ${port} is let in only ${only.join(', or ')}, and it is not known whether that is where you connect from`] : []),
  ...(except.length ? [`a rule turns away connections to port ${port} ${except.join(', and ')}`] : []),
].join('; ');

function letsSshIn(s, f, exported) {
  if (!s.installed) return kept(NO_SSH);
  const rows = f.active ? f.rows : readAdded(exported.lines('ufw-added.txt') ?? []);
  if (!rows) throw new NotMeasured('ufw-added.txt does not look like the output of ufw show added');
  // A firewall that is off closes everything else the moment it is turned on.
  const incoming = f.active ? f.incoming : 'deny';
  const ask = (family) => s.ports.map((port) => ({ port, ...portAnswer(rows, Number(port), incoming, family) }));
  // The verdict is about IPv4, the way a person comes back in. IPv6 is answered apart, and said.
  const answers = ask('v4');
  const open = answers.find((a) => a.open);
  const six = ask('v6');
  const over6 = six.some((a) => a.open) ? 'let in over IPv6 too' : six.some((a) => a.open === null) ? 'over IPv6 it is not known' : 'no rule lets it in over IPv6';
  if (open) return kept(`port ${open.port} is let in from anywhere over IPv4; ${over6}`);
  const ports = s.ports.join(', ');
  if (answers.some((a) => a.open === null)) {
    throw new NotMeasured(answers.map(limitsOf).find(Boolean) ?? `a ufw rule could not be read, so it is not known whether SSH on port ${ports} is let in`);
  }
  return finding(f.active
    ? `SSH listens on port ${ports} and no rule lets it in: the next login will fail. Keep the session you have open`
    : `SSH listens on port ${ports} and no waiting rule lets it in: turning ufw on now would lock you out`);
}

/** An accepted port is still shown, with who accepted it. A refused exception says why it does not count. */
function openPort({ where, port, address }, { accepted, refused }) {
  if (accepted) return kept(`${where} publishes ${port}, accepted by ${accepted.decidedBy} until ${accepted.expiresOn}: ${accepted.reason}`);
  const why = refused.map(({ row, problems }) => `. The exception ${row.id ?? 'without an id'} does not count: ${problems.join('; ')}`);
  const reach = address ? `on ${address}, open to whatever reaches that address` : 'to every network the host is on';
  return finding(`${where} publishes ${port} ${reach}${why.join('')}`);
}

function passwordLogin(s) {
  if (s.installed && s.keyAlways) return kept('every login needs a key');
  // Without PAM the keyboard-interactive method has nothing that asks for a password.
  const keywords = s.installed && s.is('usepam') === 'no' ? ['passwordauthentication'] : ['passwordauthentication', 'kbdinteractiveauthentication'];
  return yesNo(s, keywords, 'a password opens SSH') ?? kept(`passwords are refused, from ${s.from('passwordauthentication')}`);
}

function closedByDefault({ incoming, rows }) {
  if (!['deny', 'reject'].includes(incoming)) return finding(`incoming is ${incoming} by default`);
  const { open, unread, limited } = openness(rows);
  const doubts = [
    ...(unread ? ['a ufw rule could not be read, so it may open every port'] : []),
    ...(limited.length ? [`rules limited ${limited.join(', and ')} open every port there, and it is not known how much that is`] : []),
  ].map(notMeasured);
  if (open) return [...finding('rules let in every port from everybody, so what no other rule names is open'), ...doubts];
  return doubts.length ? doubts : kept(`incoming is ${incoming} by default`);
}

const EVALUATORS = {
  'ssh-password-login': ({ ssh }) => {
    const s = ssh();
    return withDoubt(s, passwordLogin(s));
  },
  'ssh-root-login': ({ ssh }) => {
    const s = ssh();
    return withDoubt(s, yesNo(s, ['permitrootlogin'], 'root may log in with anything SSH accepts')
      ?? kept(`permitrootlogin is ${s.is('permitrootlogin')}, from ${s.from('permitrootlogin')}`));
  },
  'ssh-empty-passwords': ({ ssh }) => {
    const s = ssh();
    return withDoubt(s, yesNo(s, ['permitemptypasswords'], 'an account without a password may log in') ?? kept('empty passwords are refused'));
  },
  'firewall-on': ({ ufw }) => (ufw().active ? kept('ufw is active') : finding('ufw is installed and inactive')),
  'firewall-closed-by-default': ({ ufw }) => {
    const f = ufw();
    if (!f.active) return finding('ufw is inactive, so nothing is closed');
    return closedByDefault(f);
  },
  'firewall-lets-ssh-in': ({ ssh, ufw, exported }) => {
    const [s, f] = [ssh(), ufw()];
    return withDoubt({ doubt: s.portDoubt }, letsSshIn(s, f, exported));
  },

  'docker-behind-the-firewall': ({ exported, exception }) => {
    const unread = [];
    const read = (fn) => {
      try { return fn(); } catch (e) {
        if (!(e instanceof NotMeasured)) throw e;
        unread.push(notMeasured(e.message));
        return [];
      }
    };
    const running = read(() => {
      const lines = exported.lines('docker-ports.txt');
      return lines === null ? null : runningPorts(lines);
    });
    const files = exported.composeFiles();
    // A compose file left beside compose/ was not read, so nothing here may say there is none.
    unread.push(...[...exported.strays(), ...files.filter((f) => f.problem).map((f) => f.problem)].map(notMeasured));
    const whole = files.filter((f) => !f.problem);
    const open = [...(running ?? []), ...whole.flatMap((f) => read(() => composePorts(f)))];
    const results = [...open.flatMap((p) => openPort(p, exception(p))), ...unread];
    if (unread.length || open.length) return results;
    const counted = `${whole.length} compose ${whole.length === 1 ? 'file' : 'files'} read`;
    if (running === null && !whole.length) return kept('Docker is not installed, and no compose file is in the export');
    return kept(`no container port is published beyond the host itself (${counted}; a stopped container is seen only through its compose file)`);
  },

  'security-updates-automatic': ({ exported }) => {
    const lines = exported.lines('unattended-upgrades.txt');
    const [state] = lines ?? [];
    if (lines?.length !== 1 || !/^[a-z-]+$/.test(state)) throw new NotMeasured('unattended-upgrades.txt does not hold the state of the package');
    if (state !== 'installed') return finding(`the package unattended-upgrades is ${state === 'not-installed' ? 'not installed' : `in the state ${state}`}`);
    const entries = (exported.lines('apt-config.txt') ?? []).map((l) => /^(\S+) "(.*)";$/.exec(l)).filter(Boolean).map(([, k, v]) => [k.toLowerCase(), v]);
    if (!entries.length) throw new NotMeasured('apt-config.txt does not look like the output of apt-config dump');
    const value = (key) => entries.findLast(([k]) => k === key)?.[1];
    const odd = ['enable', 'update-package-lists', 'unattended-upgrade'].filter((k) => !PERIOD.test(value(`apt::periodic::${k}`) ?? ''));
    if (odd.length) throw new NotMeasured(`apt-config.txt gives APT::Periodic a value this check does not know (${odd.join(', ')})`);
    const archive = securityArchive(exported);
    const off = (v) => v === undefined || /^(0[smhd]?|)$/.test(v);
    const missing = [
      ...(value('apt::periodic::enable') === '0' ? ['APT::Periodic::Enable is 0'] : []),
      ...['Update-Package-Lists', 'Unattended-Upgrade'].filter((k) => off(value(`apt::periodic::${k.toLowerCase()}`))).map((k) => `APT::Periodic::${k} is off`),
      ...(entries.some(([k, v]) => /^unattended-upgrade::(allowed-origins|origins-pattern)::/.test(k) && archive.test(v)) ? [] : ['the security archive of the distribution is not among the allowed origins']),
    ];
    return missing.length ? missing.flatMap(finding) : kept('unattended-upgrades is installed, on and reads the security archive');
  },
  'reboot-pending': ({ exported }) => {
    const lines = exported.lines('reboot.txt');
    const [state] = lines ?? ['absent'];
    if (lines && lines.length !== 1) throw new NotMeasured('reboot.txt says neither present nor absent');
    if (state === 'present') return finding('an update asked for a restart that has not happened');
    if (state !== 'absent') throw new NotMeasured('reboot.txt says neither present nor absent');
    return kept('no package asked for a restart. Packages may ask, and are not obliged to, so this is not proof');
  },
};
export const EVALUATED = Object.freeze(Object.keys(EVALUATORS));

/** A rule whose evidence cannot be read is not measured, whatever the reason, and hides no other rule. */
function attempt(fn) {
  try { return fn(); } catch (e) {
    return [notMeasured(e instanceof NotMeasured ? e.message : `this rule could not be judged (${e.code ?? e.name})`)];
  }
}

/** Every rule judged: [{ rule, status, message }]. `exception` says what is recorded about one open port. */
export function judge(rules, exported, kernel, exception) {
  const facts = { exported, exception, ssh: once(() => readSsh(exported, kernel)), ufw: once(() => firewall(exported)) };
  return rules.flatMap((rule) => attempt(() => EVALUATORS[rule.id](facts)).map((r) => ({ rule: rule.id, ...r })));
}
