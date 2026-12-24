#!/bin/sh
# Saves what check-host.mjs reads. A person copies this file to an Ubuntu or Debian host, reads it, and runs
#
#   sudo sh collect-host.sh host-export
#
# It changes no setting: it only reads, and writes into one new folder. Nothing leaves the host.
# Every file ends with the exit code of its command, so an output that failed or was cut is never
# taken for a clean one. ETC_DIR and RUN_DIR exist for the tests.
set -u
umask 077
LC_ALL=C
export LC_ALL
PATH="$PATH:/usr/sbin:/sbin"
etc=${ETC_DIR:-/etc}
run=${RUN_DIR:-/run}
out=${1:-}

if [ -z "$out" ]; then
  echo "usage: sudo sh collect-host.sh <new folder>" >&2
  exit 2
fi
mkdir "$out" || exit 2
mkdir "$out/etc-ssh" "$out/etc-ssh/sshd_config.d" "$out/compose" || exit 2

have() { command -v "$1" >/dev/null 2>&1; }

save() {
  name=$1
  shift
  {
    "$@"
    printf '\nexit: %s\n' "$?"
  } > "$out/$name"
}

copy_ssh() {
  cp "$etc/ssh/sshd_config" "$out/etc-ssh/sshd_config" || return 1
  for f in "$etc"/ssh/sshd_config.d/*.conf; do
    [ -e "$f" ] || continue
    cp "$f" "$out/etc-ssh/sshd_config.d/" || return 1
  done
}

package_state() {
  dpkg-query -W -f='${db:Status-Status}\n' unattended-upgrades 2>/dev/null || echo not-installed
}

reboot_state() {
  if [ -e "$run/reboot-required" ]; then echo present; else echo absent; fi
}

save date.txt date -u +%Y-%m-%dT%H:%M:%SZ
save host.txt uname -n
save os-release.txt cat "$etc/os-release"

if have sshd; then
  save sshd-effective.txt sshd -T
  save etc-ssh.txt copy_ssh
else
  save sshd-effective.txt echo absent
  save etc-ssh.txt echo absent
fi

if have ufw; then
  save ufw-status.txt ufw status verbose
  save ufw-added.txt ufw show added
else
  save ufw-status.txt echo absent
  save ufw-added.txt echo absent
fi

if have docker; then
  save docker-ports.txt docker ps --format '{{.Names}}|{{.Ports}}'
else
  save docker-ports.txt echo absent
fi

save apt-config.txt apt-config dump
save unattended-upgrades.txt package_state
save reboot.txt reboot_state

# Under sudo the files belong to root. Give them to the person who has to read and copy them.
if [ -n "${SUDO_UID:-}" ]; then chown -R "$SUDO_UID:${SUDO_GID:-$SUDO_UID}" "$out"; fi

echo "Saved in $out. Copy your compose files, if you have any, into $out/compose."
echo "Read the files before you share them: they hold user names, addresses and container names."
