# Fixes, for a person to run

Every command here changes a host. Show it, explain it, and let the person run it. Never run it, and never
ask for access to run it.

None of these commands was run on a real host while this page was written. They follow the manuals named in
`data/host-rules.json` and systemd-run(1). Try them on a machine you can lose first.

## Before the first command

1. Find the way in that does not use SSH: the console of the provider, or a keyboard and a screen. Open it and
   log in now. If there is none, stop: a mistake below cannot be undone.
2. Keep the SSH session you have open until the end. A new login is the test, not this session.
3. Change one thing at a time, and collect the host again after each.

**The timed undo.** For SSH and the firewall, start the undo before the change. If the change locks you out, the host
undoes it after ten minutes: it removes the file the change added, or turns ufw off, even if ufw was on before. If the new
login works, cancel the undo. The commands are in the sections that have one: `ssh-empty-passwords` and
`firewall-lets-ssh-in` cut nothing and have none. In each block the change runs only if the undo started (`&&`). If
`systemd-run` says the unit exists already, stop it or wait for it, then start again.

## ssh-password-login

First prove that a key opens the door. From your own computer, in a second terminal:

```bash
ssh -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no <user>@<host>
```

If this does not log in, stop: install your key first. Then, on the host:

```bash
sudo systemd-run --on-active=10m --unit=ssh-undo sh -c 'rm -f /etc/ssh/sshd_config.d/00-local.conf; systemctl restart ssh' &&
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' | sudo tee /etc/ssh/sshd_config.d/00-local.conf &&
sudo sshd -t && sudo systemctl restart ssh
sudo sshd -T | grep -iE '^(passwordauthentication|kbdinteractiveauthentication) '
```

The name starts with `00` because the first value sshd reads wins, and cloud images ship a
`50-cloud-init.conf` that may say yes. If the finding names a Match block, edit the line it names instead: a file read
earlier does not change a Match block. If logins use a second factor asked by keyboard, do not turn off
`KbdInteractiveAuthentication`: ask for `AuthenticationMethods publickey,keyboard-interactive` and try it with care.

Log in from a second terminal. When it works, cancel the undo: `sudo systemctl stop ssh-undo.timer`.

**Way back:** wait for the undo, or open the provider's console, delete `/etc/ssh/sshd_config.d/00-local.conf` and run
`sudo systemctl restart ssh`.

## ssh-root-login

First log in as another user and run `sudo -v`. If there is no such user, create one, give it a key and `sudo`, and
log in with it. Then, on the host:

```bash
sudo systemd-run --on-active=10m --unit=ssh-undo sh -c 'rm -f /etc/ssh/sshd_config.d/00-root.conf; systemctl restart ssh' &&
  echo 'PermitRootLogin prohibit-password' | sudo tee /etc/ssh/sshd_config.d/00-root.conf &&
sudo sshd -t && sudo systemctl restart ssh
```

`prohibit-password` keeps root with a key. `no` is stricter: use it once nothing logs in as root, backups included.
When a new login works, cancel the undo: `sudo systemctl stop ssh-undo.timer`.

**Way back:** wait for the undo, or delete `00-root.conf` from the provider's console and restart ssh.

## ssh-empty-passwords

Find who relies on it: `sudo awk -F: '($2 == "") {print $1}' /etc/shadow`. Give each account a key or lock it, then:

```bash
echo 'PermitEmptyPasswords no' | sudo tee /etc/ssh/sshd_config.d/00-empty.conf
sudo sshd -t && sudo systemctl restart ssh
```

**Way back:** delete `00-empty.conf` from the session you kept open, or from the provider's console, and restart ssh.

## firewall-lets-ssh-in

Do this before anything else about the firewall. Read the port SSH really uses, then let it in:

```bash
sudo sshd -T | grep -iE '^(port|listenaddress) '
sudo ufw allow <port>/tcp
sudo ufw show added
```

If a rule that denies the port comes first, it wins: remove it with `sudo ufw status numbered` and
`sudo ufw delete <number>`. If the provider has a firewall of its own, the port must be open there too.

**Way back:** nothing is cut while your session stays open. From the provider's console: `sudo ufw disable`.

## firewall-closed-by-default

Only after `firewall-lets-ssh-in` is kept. List what else must stay open with `sudo ss -tulpn` and allow each. Then:

```bash
sudo systemd-run --on-active=10m --unit=ufw-undo ufw disable &&
  sudo ufw default deny incoming &&
  sudo ufw default allow outgoing
```

Continue with the next section, which turns it on.

**Way back:** wait for the undo, or run `sudo ufw disable` from the provider's console.

## firewall-on

Only after the two sections above, in this order: let SSH in, start the undo, close the default, turn it on.

```bash
sudo ufw enable
sudo ufw status verbose
```

`ufw enable` asks before it goes on, because it may cut SSH connections. Log in from a second terminal. When it works,
cancel the undo: `sudo systemctl stop ufw-undo.timer`.

**Way back:** wait for the undo, or run `sudo ufw disable` from the provider's console.

## docker-behind-the-firewall

ufw cannot close this port. In the compose file, bind it to the host itself and reach it through a proxy or an SSH
tunnel:

```yaml
ports:
  - "127.0.0.1:5432:5432"
```

Then `docker compose up -d`, which recreates the container: expect a short stop. A database that only other containers
use needs no `ports` at all. If the port is meant to be public, such as 443 of a web server, a person can accept
it in the register `public-ports`, with their name, the reason and the last day it counts.

**Way back:** put the old line back and run `docker compose up -d` again. SSH is not touched.

## security-updates-automatic

```bash
sudo apt-get update && sudo apt-get install unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
sudo unattended-upgrade --dry-run --debug
```

If the finding is about the origins, look in `/etc/apt/apt.conf.d/50unattended-upgrades` for the line that ends in
`-security` (Ubuntu) or names `Debian-Security` (Debian), and remove the `//` before it.

**Way back:** `sudo dpkg-reconfigure -plow unattended-upgrades` and answer no. SSH is not cut by this, but an update may
restart a service: choose the hour.

## reboot-pending

Read which packages ask, choose an hour, warn the people who use the host, and check that a backup was restored
recently (`/emberdoor-infra:prove-backups`). Then:

```bash
cat /run/reboot-required.pkgs
sudo reboot
```

**Way back:** if the host does not answer after some minutes, open the provider's console: it shows where the start stopped,
and the boot menu offers the kernel used before.
