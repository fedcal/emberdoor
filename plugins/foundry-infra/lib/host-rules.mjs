// One evaluator for each rule of data/host-rules.json. Each returns a list of { status, message }:
// kept, finding or not-measured. Anything that could not be read is thrown as NotMeasured and becomes
// a not-measured result of that rule alone, so one missing file does not hide the findings of another.
import { NotMeasured } from './export.mjs';
import { composePorts, runningPorts } from './docker.mjs';
import { portAnswer, readAdded, readStatus } from './firewall.mjs';
import { readSsh } from './ssh.mjs';

const kept = (message) => [{ status: 'kept', message }];
const finding = (message) => [{ status: 'finding', message }];
const NO_SSH = 'there is no SSH server on this host';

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
  const lines = exported.lines('ufw-status.txt');
  if (lines === null) throw new NotMeasured('ufw is not installed, and this check reads no other firewall');
  const status = readStatus(lines);
  if (!status) throw new NotMeasured('ufw-status.txt does not look like the output of ufw status verbose');
  return status;
}

function yesNo(ssh, keywords, label) {
  if (!ssh.installed) return kept(NO_SSH);
  const everywhere = keywords.filter((k) => ssh.is(k) === 'yes');
  if (everywhere.length) return finding(`${label}: ${everywhere.join(' and ')} is yes, from ${ssh.from(everywhere[0])}`);
  const some = keywords.flatMap((k) => ssh.yesInMatch(k));
  return some.length ? finding(`${label} for some connections: a Match block says yes in ${some.join(', ')}`) : null;
}

/** An accepted port is still shown, with who accepted it. A refused exception says why it does not count. */
function openPort({ where, port }, { accepted, refused }) {
  if (accepted) return kept(`${where} publishes ${port}, accepted by ${accepted.decidedBy} until ${accepted.expiresOn}: ${accepted.reason}`);
  const why = refused.map(({ row, problems }) => `. The exception ${row.id ?? 'without an id'} does not count: ${problems.join('; ')}`);
  return finding(`${where} publishes ${port} to every network the host is on${why.join('')}`);
}

const EVALUATORS = {
  'ssh-password-login': ({ ssh }) => {
    const s = ssh();
    if (s.installed && s.keyAlways) return kept('every login needs a key');
    // Without PAM the keyboard-interactive method has nothing that asks for a password.
    const keywords = s.installed && s.is('usepam') === 'no' ? ['passwordauthentication'] : ['passwordauthentication', 'kbdinteractiveauthentication'];
    return yesNo(s, keywords, 'a password opens SSH') ?? kept(`passwords are refused, from ${s.from('passwordauthentication')}`);
  },
  'ssh-root-login': ({ ssh }) => yesNo(ssh(), ['permitrootlogin'], 'root may log in with anything SSH accepts')
    ?? kept(`permitrootlogin is ${ssh().is('permitrootlogin')}, from ${ssh().from('permitrootlogin')}`),
  'ssh-empty-passwords': ({ ssh }) => yesNo(ssh(), ['permitemptypasswords'], 'an account without a password may log in')
    ?? kept('empty passwords are refused'),

  'firewall-on': ({ ufw }) => (ufw().active ? kept('ufw is active') : finding('ufw is installed and inactive')),
  'firewall-closed-by-default': ({ ufw }) => {
    const f = ufw();
    if (!f.active) return finding('ufw is inactive, so nothing is closed');
    return ['deny', 'reject'].includes(f.incoming) ? kept(`incoming is ${f.incoming} by default`) : finding(`incoming is ${f.incoming} by default`);
  },
  'firewall-lets-ssh-in': ({ ssh, ufw, exported }) => {
    const [s, f] = [ssh(), ufw()];
    if (!s.installed) return kept(NO_SSH);
    const rules = f.active ? f.rules : readAdded(exported.lines('ufw-added.txt') ?? []);
    if (!rules) throw new NotMeasured('ufw-added.txt does not look like the output of ufw show added');
    // A firewall that is off closes everything else the moment it is turned on.
    const answers = s.ports.map((port) => ({ port, ...portAnswer(rules, port, f.active ? f.incoming : 'deny') }));
    const open = answers.find((a) => a.open);
    if (open) return kept(`port ${open.port} is let in${open.from ? ` from ${open.from}` : ' by default'}`);
    const ports = s.ports.join(', ');
    if (answers.some((a) => a.open === null)) throw new NotMeasured(`a ufw rule could not be read, so it is not known whether SSH on port ${ports} is let in`);
    return finding(f.active
      ? `SSH listens on port ${ports} and no rule lets it in: the next login will fail. Keep the session you have open`
      : `SSH listens on port ${ports} and no waiting rule lets it in: turning ufw on now would lock you out`);
  },

  'docker-behind-the-firewall': ({ exported, exception }) => {
    const running = exported.lines('docker-ports.txt');
    const files = exported.composeFiles();
    const open = [...(running === null ? [] : runningPorts(running)), ...files.flatMap(composePorts)];
    if (open.length) return open.flatMap((p) => openPort(p, exception(p)));
    if (running === null && !files.length) return kept('Docker is not installed');
    return kept('no container port is published beyond the host itself');
  },

  'security-updates-automatic': ({ exported }) => {
    const [state] = exported.lines('unattended-upgrades.txt') ?? [];
    if (state !== 'installed') return finding(`the package unattended-upgrades is ${state === 'not-installed' ? 'not installed' : `in the state ${state}`}`);
    const entries = (exported.lines('apt-config.txt') ?? []).map((l) => /^(\S+) "(.*)";$/.exec(l)).filter(Boolean).map(([, k, v]) => [k.toLowerCase(), v]);
    if (!entries.length) throw new NotMeasured('apt-config.txt does not look like the output of apt-config dump');
    const value = (key) => entries.findLast(([k]) => k === key)?.[1];
    const off = (v) => v === undefined || /^(0[smhd]?|)$/.test(v);
    const missing = [
      ...(value('apt::periodic::enable') === '0' ? ['APT::Periodic::Enable is 0'] : []),
      ...['Update-Package-Lists', 'Unattended-Upgrade'].filter((k) => off(value(`apt::periodic::${k.toLowerCase()}`))).map((k) => `APT::Periodic::${k} is off`),
      ...(entries.some(([k, v]) => /^unattended-upgrade::(allowed-origins|origins-pattern)::/.test(k) && /security/i.test(v)) ? [] : ['no security archive is among the allowed origins']),
    ];
    return missing.length ? missing.flatMap(finding) : kept('unattended-upgrades is installed, on and reads the security archive');
  },
  'reboot-pending': ({ exported }) => {
    const [state] = exported.lines('reboot.txt') ?? ['absent'];
    if (state === 'present') return finding('an update asked for a restart that has not happened');
    if (state !== 'absent') throw new NotMeasured('reboot.txt says neither present nor absent');
    return kept('no package asked for a restart. Packages may ask, and are not obliged to, so this is not proof');
  },
};
export const EVALUATED = Object.freeze(Object.keys(EVALUATORS));

function attempt(fn) {
  try { return fn(); } catch (e) {
    if (e instanceof NotMeasured) return [{ status: 'not-measured', message: e.message }];
    throw e;
  }
}

/** Every rule judged: [{ rule, status, message }]. `exception` says what is recorded about one open port. */
export function judge(rules, exported, kernel, exception) {
  const facts = { exported, exception, ssh: once(() => readSsh(exported, kernel)), ufw: once(() => firewall(exported)) };
  return rules.flatMap((rule) => attempt(() => EVALUATORS[rule.id](facts)).map((r) => ({ rule: rule.id, ...r })));
}
