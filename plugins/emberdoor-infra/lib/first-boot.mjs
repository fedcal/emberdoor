// What a cloud-init file would leave on a new server, read before the server exists. The file is turned into the same
// facts a saved export gives, and the rules of data/host-rules.json judge them. One question is added: does any step
// close the firewall before the SSH port is let in?
//
// Nothing the image may already hold is counted on, except that sshd reads /etc/ssh/sshd_config.d/*.conf.
import { NotMeasured } from './export.mjs';
import { portAnswer } from './firewall.mjs';
import { addedRow } from './ufw-rows.mjs';
import { plainForms } from './yaml-forms.mjs';

const ARGV = 'argv:';
const SSH_MAIN = '/etc/ssh/sshd_config';
const SSH_DROP = /^\/etc\/ssh\/sshd_config\.d\/[^/]+\.conf$/;
const APT = /^\/etc\/apt\/apt\.conf\.d\/[^/]+$/;
const COMPOSE = /\/(docker-)?compose[^/]*\.ya?ml$/;
/** A command line that speaks of one of these and is not understood may undo what was read. */
const TOUCHES = /\b(ufw|iptables|ip6tables|nft|firewall-cmd|sshd_config|apt\.conf\.d)\b|\bdocker\b.*\s(-p|--publish|-P|--network[= ]host)\b/;
/** Programs that change none of these, whatever words they are given. */
const HARMLESS = new Set(['mkdir', 'touch', 'chown', 'chmod', 'echo', 'printf', 'true', 'sleep', 'adduser', 'useradd', 'usermod', 'groupadd', 'addgroup', 'hostnamectl', 'timedatectl', 'localectl', 'locale-gen', 'update-locale', 'fallocate', 'mkswap', 'swapon', 'date', 'id', 'ls', 'cat']);
const PACKAGES = new Set(['apt', 'apt-get']);
const KEPT_SERVICES = /^(ufw|ssh|sshd|unattended-upgrades|apt-daily.*|nftables|iptables|netfilter-persistent)(\.\w+)?$/;
/** Is this step one whose effect on the firewall, SSH and the updates is known to be none? A script or a download is not. */
function changesNothingHere({ argv }) {
  const [program, ...rest] = argv ?? [];
  const name = String(program ?? '').replace(/^\/(?:usr\/)?s?bin\//, '');
  if (/^(useradd|usermod|adduser)$/.test(name) && rest.some((a) => /^(-p|--password)/.test(a))) return false;
  if (HARMLESS.has(name)) return true;
  const words = rest.filter((a) => !a.startsWith('-'));
  if (PACKAGES.has(name)) return /^(update|upgrade|install|dist-upgrade|full-upgrade|autoremove|clean)$/.test(words[0] ?? '') && !words.some((w) => /\.deb$/.test(w));
  if (name !== 'systemctl') return false;
  const [verb, ...units] = words;
  return /^(daemon-reload|enable|start|restart|reload|try-restart|status)$/.test(verb ?? '') || !units.some((u) => KEPT_SERVICES.test(u) || NETWORK.test(u));
}
/** Without one of these nobody reaches the server, whatever the firewall says. */
const NETWORK = /^(networking|network|systemd-networkd|systemd-resolved|NetworkManager)(\.\w+)?$/;
const UNIT_FILE = /^\/(?:etc|run|usr\/lib|usr\/local\/lib|lib)\/systemd\/|^\/etc\/init\.d\//;
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v, name) => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new NotMeasured(`${name} is not a list`);
  return v;
};

export function readUserData(bytes, parsers) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!/^#cloud-config\s*$/.test(text.split(/\r?\n/, 1)[0])) throw new NotMeasured('the first line is not #cloud-config: another kind of user data is not read');
  const got = parsers.parseYaml(plainForms(text, { item: (words) => ARGV + JSON.stringify(words) }));
  if (!got.ok) throw new NotMeasured(`the file cannot be read${got.line ? ` near line ${got.line}` : ''}: ${got.detail ?? got.reason}`);
  if (!isMap(got.value)) throw new NotMeasured('the file holds no settings');
  return got.value;
}

/** One entry of runcmd as commands: [{ argv }] or [{ text }] for a line this file does not take apart. */
function commandsOf(entry) {
  const text = String(entry);
  if (text.startsWith(ARGV)) return [{ argv: JSON.parse(text.slice(ARGV.length)), text: JSON.parse(text.slice(ARGV.length)).join(' ') }];
  return text.split(/&&|;|\n/).map((t) => t.trim()).filter((t) => t && !t.startsWith('#'))
    .map((t) => (/^[\w@%+=:,./ -]+$/.test(t) ? { argv: t.split(/ +/), text: t } : { text: t }));
}

function steps(config) {
  if (config.bootcmd !== undefined) throw new NotMeasured('bootcmd runs at every start, before the rest: this check does not follow it');
  return list(config.runcmd, 'runcmd').flatMap(commandsOf).map((c) => (c.argv?.[0] === 'sudo' ? { ...c, argv: c.argv.slice(1) } : c));
}

const isUfw = ({ argv }) => /^(\/usr\/sbin\/)?ufw$/.test(argv?.[0] ?? '');

/**
 * The firewall after every step, and the steps that would lock the owner out: { active, incoming, rows, added, locked }.
 * `ports` are the ports SSH listens on. ufw turns away what no rule names, also before anybody says "default deny".
 */
export function followFirewall(commands, ports) {
  const state = { active: false, incoming: 'deny', rows: [], added: [], locked: [] };
  const letIn = () => ports.some((p) => portAnswer(state.rows, Number(p), 'deny', 'v4').open === true);
  const ask = (n, what) => { if (!letIn()) state.locked.push(`step ${n + 1} (${what}) comes before a rule that lets in SSH on port ${ports.join(', ')} from anywhere`); };
  commands.forEach((c, n) => {
    if (!isUfw(c)) {
      if (TOUCHES.test(c.text)) throw new NotMeasured(`runcmd step ${n + 1} may change the firewall, SSH or the updates, and cannot be read: ${c.text}`);
      if (!changesNothingHere(c)) throw new NotMeasured(`runcmd step ${n + 1} runs something this check does not read, and it may change the firewall, SSH or the updates: ${c.text}`);
      return;
    }
    const args = c.argv.slice(1).filter((a) => a !== '--force');
    const [verb, policy, direction = 'incoming'] = args;
    if (verb === 'enable') { ask(n, c.text); state.active = true; }
    else if (verb === 'disable') state.active = false;
    else if (verb === 'default' && /^(allow|deny|reject)$/.test(policy) && /^(incoming|outgoing|routed)$/.test(direction)) {
      if (direction !== 'incoming') return;
      if (policy !== 'allow') ask(n, c.text);
      state.incoming = policy;
    } else if (/^(status|version|reload|logging)$/.test(verb)) return;
    else {
      const row = addedRow(`ufw ${args.join(' ')}`);
      if (!row) throw new NotMeasured(`runcmd step ${n + 1} is a ufw command this check does not read: ${c.text}`);
      state.rows.push(row);
      state.added.push(`ufw ${args.join(' ')}`);
    }
  });
  return state;
}

function files(config) {
  return list(config.write_files, 'write_files').map((f) => {
    if (!isMap(f) || typeof f.path !== 'string') throw new NotMeasured('an entry of write_files has no path');
    const matters = f.path === SSH_MAIN || SSH_DROP.test(f.path) || APT.test(f.path) || COMPOSE.test(f.path);
    if (matters && (f.source !== undefined || f.append === true || !['text/plain', undefined, null].includes(f.encoding))) {
      throw new NotMeasured(`${f.path} is downloaded, appended to or encoded, so what it says cannot be read here`);
    }
    return { path: f.path, content: String(f.content ?? '') };
  });
}

function sshFiles(config, written) {
  const drops = new Map([[SSH_MAIN, `Include ${SSH_MAIN}.d/*.conf\n`]]);
  // cloud-init writes this file itself when ssh_pwauth is true or false.
  if (config.ssh_pwauth !== undefined && config.ssh_pwauth !== null) {
    const said = { true: 'yes', false: 'no' }[String(config.ssh_pwauth)];
    if (!said) throw new NotMeasured('ssh_pwauth is neither true nor false');
    drops.set(`${SSH_MAIN}.d/50-cloud-init.conf`, `PasswordAuthentication ${said}\n`);
  }
  for (const f of written) if (f.path === SSH_MAIN || SSH_DROP.test(f.path)) drops.set(f.path, f.content);
  return drops;
}

function sshEntries(drops, parsers) {
  const loaded = parsers.loadSshdConfig(SSH_MAIN, {
    baseDir: '/etc/ssh',
    io: {
      readFile: (p) => drops.get(p.replace(/\\/g, '/')) ?? '',
      glob: (pattern) => {
        if (pattern.replace(/\\/g, '/') !== `${SSH_MAIN}.d/*.conf`) throw new Error('this Include is not in the file');
        return [...drops.keys()].filter((p) => p !== SSH_MAIN).sort();
      },
    },
  });
  if (!loaded.ok) throw new NotMeasured(`the SSH settings cannot be read: ${loaded.detail ?? loaded.reason}`);
  return loaded.value;
}

/** apt settings written one on a line. The form with braces is refused, not half read. */
function aptLines(written) {
  return written.filter((f) => APT.test(f.path)).flatMap((f) => f.content.split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l && !/^(\/\/|#)/.test(l)).map((l) => {
      if (!/^\S+ ".*";$/.test(l)) throw new NotMeasured(`${f.path} holds a line this check does not read, write one setting on a line: ${l}`);
      return l;
    }));
}

const packagesOf = (config) => list(config.packages, 'packages').map((p) => {
  if (isMap(p)) return null;
  const text = String(p);
  return text.startsWith(ARGV) ? JSON.parse(text.slice(ARGV.length))[0] : text;
}).filter(Boolean);

/** The facts of a saved export, computed from the file. Each part fails alone, as a missing file of an export does. */
export function asExport(config, parsers) {
  const written = files(config);
  const commands = steps(config);
  const packages = packagesOf(config);
  const unit = written.find((f) => UNIT_FILE.test(f.path));
  if (unit) throw new NotMeasured(`${unit.path} is a service of its own, and what it starts may change the firewall, SSH or the updates: this check does not follow it`);
  const open = [config, ...(Array.isArray(config.users) ? config.users.filter(isMap) : [])].find((u) => ['passwd', 'hashed_passwd', 'plain_text_passwd', 'password'].some((k) => u[k] === ''));
  if (open) throw new NotMeasured(`the account ${open.name ?? 'of the first login'} gets an empty password: write no password at all, or lock it with lock_passwd: true`);
  const entries = () => sshEntries(sshFiles(config, written), parsers);
  const saved = {
    // An empty text, not null: there is an SSH server, and no output of `sshd -T` to prefer to the files.
    'sshd-effective.txt': () => '',
    'os-release.txt': () => [],
    'docker-ports.txt': () => null,
    'unattended-upgrades.txt': () => [packages.includes('unattended-upgrades') ? 'installed' : 'not-installed'],
    'apt-config.txt': () => aptLines(written),
    'ufw-added.txt': null,
  };
  const lines = (name) => {
    if (!saved[name]) throw new NotMeasured(`${name} is not known before the first boot`);
    return saved[name]();
  };
  const composeFiles = () => written.filter((f) => COMPOSE.test(f.path)).map((f) => {
    const got = parsers.parseYaml(plainForms(f.content));
    return got.ok ? { name: f.path, value: got.value } : { name: f.path, problem: `${f.path}: ${got.detail ?? got.reason}` };
  });
  return {
    commands, packages, lines, sshEntries: entries, composeFiles, strays: () => [],
    /** The waiting rules, when the file never turns ufw on. */
    waiting: (added) => { saved['ufw-added.txt'] = () => ['Added user rules', ...(added.length ? added : ['(None)'])]; },
  };
}

/** Does the file see to a restart when an update asks for one? */
export function restartProblem(config) {
  if (config.package_upgrade !== true && config.apt_upgrade !== true) return null;
  if (config.package_reboot_if_required === true || config.apt_reboot_if_required === true) return null;
  const { mode, condition = true } = isMap(config.power_state) ? config.power_state : {};
  if (mode === 'reboot' && (condition === true || /\/reboot-required\b/.test(String(condition)))) return null;
  return 'packages are upgraded and nothing restarts the server when an update asks for it';
}

/** Where the key of the first login comes from. A person has to know, a file cannot. */
export function keyNote(config) {
  const users = Array.isArray(config.users) ? config.users.filter(isMap) : [];
  const keys = [config, ...users].flatMap((u) => [].concat(u.ssh_authorized_keys ?? [], u.ssh_import_id ?? []));
  return keys.length ? null : 'The file holds no key. Passwords are refused, so the only way in is the key the provider installs: choose it when you create the server.';
}
