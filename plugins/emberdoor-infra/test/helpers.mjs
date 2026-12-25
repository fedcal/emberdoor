// An invented host export, sound unless a test changes it. No real machine was read for any of this.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const NOW = Date.parse('2026-12-24T12:00:00Z');
export const HOST = 'shop-1';
const made = [];
export const cleanUp = () => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
export function folder(prefix = 'host-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}

/** The text of a saved command that ended well. */
export const saved = (text) => `${text}\n\nexit: 0\n`;

export const sshdOutput = (change = {}) => Object.entries({
  port: '22', usepam: 'yes', permitrootlogin: 'without-password', passwordauthentication: 'no', kbdinteractiveauthentication: 'no',
  permitemptypasswords: 'no', authenticationmethods: 'any', listenaddress: '0.0.0.0:22', ...change,
}).map(([k, v]) => `${k} ${v}`).join('\n');

export const ufwStatus = (rules = ['22/tcp                     ALLOW IN    Anywhere'], incoming = 'deny') => [
  'Status: active', 'Logging: on (low)', `Default: ${incoming} (incoming), allow (outgoing), disabled (routed)`, 'New profiles: skip', '',
  'To                         Action      From', '--                         ------      ----', ...rules,
].join('\n');
export const ufwAdded = (...rules) => ["Added user rules (see 'ufw status' for running firewall):", ...(rules.length ? rules : ['(None)'])].join('\n');

const MAIN = 'Include /etc/ssh/sshd_config.d/*.conf\nKbdInteractiveAuthentication no\nUsePAM yes\n';
export const SOUND = {
  'date.txt': saved('2026-12-24T08:00:00Z'),
  'host.txt': saved(HOST),
  'os-release.txt': saved('PRETTY_NAME="Ubuntu 24.04 LTS"\nID=ubuntu\nVERSION_CODENAME=noble'),
  'sshd-effective.txt': saved(sshdOutput()),
  'etc-ssh.txt': saved(''),
  'etc-ssh/sshd_config': MAIN,
  'etc-ssh/sshd_config.d/50-cloud-init.conf': 'PasswordAuthentication no\n',
  'ufw-status.txt': saved(ufwStatus()),
  'ufw-added.txt': saved(ufwAdded('ufw allow 22/tcp')),
  'docker-ports.txt': saved('absent'),
  'apt-config.txt': saved('APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\nUnattended-Upgrade::Allowed-Origins:: "${distro_id}:${distro_codename}-security";'),
  'unattended-upgrades.txt': saved('installed'),
  'reboot.txt': saved('absent'),
};

/** The folder of a host. `null` leaves a file out. */
export function host(change = {}) {
  const dir = folder();
  for (const [name, text] of Object.entries({ ...SOUND, ...change })) {
    if (text === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
