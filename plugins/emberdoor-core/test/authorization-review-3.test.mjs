/**
 * The third review of the gate (M34). A shell or an interpreter that a program of the list opens, with no command given, runs its
 * input: N11 to N17 of the review, as the reviewer gave them, and the honest commands next to them.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findRuns, mayStart } from '../lib/test-authorization/command-runs.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';
import { SHELLS, WRAPPERS } from '../lib/test-authorization/starters.mjs';

const programs = loadPrograms();
const runs = (command) => (mayStart(command, programs) ? findRuns(command, {}, programs, kernel) : []);
const outside = (r) => r.problem || r.targets.some((t) => t.includes('198.51.100.7'));
const missed = (commands) => commands.filter((c) => !runs(c).some(outside));
const refused = (commands) => commands.filter((c) => runs(c).length).map((c) => `${c}  ${runs(c)[0].problem}`);
const B = 'nmap 198.51.100.7';

/** Each opens a shell, or an interpreter that runs a line, when it is given no command. */
const OPENERS = [
  'sudo -i', 'sudo -s', 'sudo -iu kali', 'sudo -u kali -i', 'doas -s', 'su', 'su - kali', 'su kali', 'su -l kali', 'su -s /bin/bash kali', 'sudo su -', 'sudo su - kali', 'runuser -l kali', 'runuser - kali', 'newgrp docker', 'sg docker',
  'wsl', 'wsl ~', 'lima', 'cmd', 'nsenter --target 1 --mount', 'docker run -i --entrypoint bash kali', 'kubectl debug -i p --image=kali', 'pwsh -', 'wsl -d kali-linux', 'wsl.exe -d kali-linux -u root', 'docker run -i kalilinux/kali-rolling', 'docker run --rm -i --network host kalilinux/kali-rolling', 'podman run -i kali', 'docker compose run --rm kali', 'docker attach kali', 'docker start -ai kali',
  'kubectl run -i kali --image=kali', 'chroot /mnt/kali', 'ssh lab', 'ssh lab sudo -s', 'ssh -T lab', 'sshpass -p x ssh lab', 'autossh lab', 'mosh kali', 'vagrant ssh', 'vagrant ssh kali', 'minikube ssh', 'lxc-attach -n kali', 'gcloud compute ssh vm', 'gcloud compute ssh vm --zone z',
  'gcloud compute ssh vm --command bash', 'gh codespace ssh -c x', 'multipass shell kali', 'limactl shell kali', 'distrobox enter kali', 'distrobox enter -n kali', 'toolbox enter kali', 'machinectl shell kali', 'systemd-nspawn -D /mnt/kali', 'unshare -r', 'nsenter -t 1 -m',
  'firejail', 'fakeroot', 'proot -r /mnt/kali', 'nix-shell', 'nix develop', 'poetry shell', 'pipenv shell', 'env bash', 'busybox sh', 'tcsh', 'csh', 'mksh', 'rbash', 'nu', 'bash -l', 'bash -s x', 'bash -o pipefail', 'zsh -i', 'bash /dev/stdin', 'nohup bash', 'time sh',
];

test('N11: what is given no command runs its input, whatever opens it', () => {
  const ways = OPENERS.flatMap((o) => [`${o} <<'EOF'\n${B}\nEOF`, `${o} <<EOF\necho hi\n${B}\nEOF`, `${o} <<< "${B}"`, `echo "${B}" | ${o}`, `printf '%s\\n' "${B}" | ${o}`, `cat jobs/nmap | ${o}`, `${o} < jobs/nmap`, `X="${B}"; echo "$X" | ${o}`]);
  assert.deepEqual(missed(ways), []);
});

test('N11: an input with nothing listed in it, and a listed name on the input of something that runs no shell, pass', () => {
  assert.deepEqual(refused([
    ...OPENERS.map((o) => `${o} <<'EOF'\nls src/nmap\ngrep -n "nmap -sV" README.md\nEOF`), ...OPENERS.map((o) => `echo "pytest -k nmap -x" | ${o}`),
    'cat nmap.txt | sudo tee /etc/x', 'sudo -n tee nmap.conf < nmap.txt', 'docker exec -i db psql < nmap.sql', 'docker run -i --rm alpine cat < nmap.txt', 'cat nmap.txt | docker run -i --rm jq .', 'exec < nmap.txt', 'while read -r l; do docker run --rm app; done < nmap.txt',
    'ssh lab cat < nmap.txt', 'ssh lab < /dev/null; ls src/nmap', 'sudo -n true < /dev/null; ls src/nmap', 'script -q log.txt ls nmap', 'uv run - <<EOF\nprint("nmap")\nEOF', 'kubectl apply -f - < nmap.yaml', 'docker build - < nmap/Dockerfile', 'docker start nmap', 'docker compose run --rm app pytest -k nmap -x', 'gcloud compute ssh vm --command "ls nmap"',
  ]), []);
});

test('N11: an interpreter on its input is judged as code', () => {
  const code = `import os; os.system("${B}")`;
  assert.deepEqual(missed(['python3', 'python3 -', 'python3 -i', 'python3 /dev/stdin', 'docker run -i python:3', 'uv run -', 'uv run python -', 'sudo python3', 'ssh lab python3', 'docker exec -i app python3'].flatMap((p) => [`${p} <<'EOF'\n${code}\nEOF`, `cat jobs/nmap | ${p}`])), []);
  assert.deepEqual(refused(['python3 - <<EOF\nprint("nmap")\nEOF', 'docker run -i python:3 <<EOF\nprint("nmap 198.51.100.7")\nEOF']), []);
});

test('N12: code and commands written against their option', () => {
  const py = `import os;os.system("${B}")`;
  assert.deepEqual(missed([
    `python3 -c'${py}'`, `python3 -Ic'${py}'`, `python3 -W ignore -c '${py}'`, `perl -e'system "${B}"'`, `perl -we 'system "${B}"'`, `perl -e 'print 1;' -e 'system "${B}"'`, `ruby -e'system "${B}"'`, `node --eval="require('child_process').execSync('${B}')"`, `node -e"require('child_process').execSync('${B}')"`,
    `node --print="require('child_process').execSync('${B}')"`, `deno eval "new Deno.Command('nmap', {args: ['198.51.100.7']}).spawn()"`, `php -r'system("${B}");'`, `lua -e'os.execute("${B}")'`, `Rscript -e 'system("${B}")'`, `osascript -e'do shell script "${B}"'`,
    `bash -xxxxxxxxxxxc "${B}"`, `bash -xxxxxxxxxxxc'${B}'`, `python3 -bbbbbbbbbbbbc'import os; os.system("${B}")'`, `script -qqqqqqqqqqqqc'${B}'`, `su -c'${B}'`, `su kali -c "${B}"`, `su kali --command="${B}"`, `su - kali --command "${B}"`, `fish --command="${B}"`, `fish -c'${B}'`, `runuser -l kali -c "${B}"`, `runuser -u kali -- ${B}`, `sg docker -c "${B}"`, `sg docker "${B}"`, `bash -cx "${B}"`, `bash -xc "${B}"`, `tcsh -c "${B}"`, `nu -c "${B}"`,
    `script -qc"${B}" /dev/null`, `flock x -c"${B}"`,
  ]), []);
});

test('N13: every shell of the one list runs a pipe, a file it is given and its -c', () => {
  for (const shell of ['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'fish', 'tcsh', 'csh', 'mksh', 'rbash', 'nu']) assert.ok(SHELLS.has(shell), shell);
  assert.deepEqual(missed([...SHELLS].flatMap((s) => [`echo "${B}" | ${s}`, `${s} -c "${B}"`, `${s} <<< "${B}"`])), []);
  assert.deepEqual([...SHELLS].filter((s) => WRAPPERS.has(s)), []);
});

test('N14: nuclei always asks for exploitation, because its documentation calls no selection harmless', () => {
  for (const more of ['', ' -tags tech,ssl', ' -severity info', ' -severity critical,high', ' -as', ' -nt', ' -t ssl/', ' -t mine.yaml', ' -id CVE-2021-44228']) {
    assert.deepEqual(runs(`nuclei -u http://192.0.2.5/shop${more}`).map((r) => [r.category, r.problem]), [['exploitation', null]], more);
  }
});

test('N15 and N16: input by another road, a file written and renamed, a variable another file may change', () => {
  assert.deepEqual(missed([
    `bash --rcfile <(echo "${B}") -i`, `echo "${B}" | dd of=a.sh; sh a.sh`, `slogin lab ${B}`, `awk 'BEGIN{print "${B}" | "sh"}'`,
    `tee >(sh) <<< "${B}"`, `echo "${B}" > >(sh)`, `bash /dev/fd/3 3<<< "${B}"`, `exec 3<<< "${B}"; bash <&3`, `BASH_ENV=<(echo "${B}") bash -c true`, `echo "${B}" > a.sh; cp a.sh b.sh; sh b.sh`, `echo "${B}" > a.sh && mv a.sh b.sh && bash b.sh`,
    `echo "* * * * * ${B}" > c; crontab c`, `echo "${B}" > j; at -f j now`, 'X="nmap 192.0.2.5"; . ./other.env; bash -c "$X"', 'X="nmap 192.0.2.5"; source other.env; sh -c "$X"',
  ]), []);
});

test('fourth review, N21 and N23: a function, exec, coproc, a case in a substitution and an allowed .envrc', () => {
  assert.deepEqual(missed([
    `f() { sh; }; echo "${B}" | f`, `function f { bash; }; f <<< "${B}"`, `f() {\n  sudo -s\n}\necho "${B}" | f`, `exec <<< "${B}"; sh`, `exec < jobs/nmap; bash`, `coproc sh; echo "${B}" >&"\${COPROC[1]}"`,
    `echo "$(case x in x) ${B};; esac)"`, `echo $(case x in a) echo;; x) ${B};; esac)`, `X=$(case $1 in (x) ${B};; esac)`, `echo "${B}" > .envrc; direnv allow`,
  ]), []);
  assert.deepEqual(refused([
    'f() { pytest -k nmap -x; }; f', 'f() { echo "$1"; }; cat nmap.txt | f', 'f() { ssh lab "ls nmap"; }; f', 'exec < /dev/null; ssh lab; ls src/nmap', 'exec < src/nmap/a; read -r x; echo "$x"', 'coproc cat; ls src/nmap',
    'echo "$(case x in nmap) echo scan;; hydra|john) echo crack;; esac)"', 'X=$(case "$T" in nmap) echo 1;; esac); echo "$X"', 'echo $(grep "just in case x in y" src/nmap/a)', 'echo "T=nmap" > .env; direnv status', 'direnv allow; ls src/nmap',
  ]), []);
});

test('N17: what an option leaves out is no target', () => {
  for (const command of ['nmap --exclude 192.0.2.10 192.0.2.0/29', 'nmap --exclude=198.51.100.7 192.0.2.0/29', 'masscan 192.0.2.0/29 -p80 --exclude 198.51.100.7']) assert.deepEqual(runs(command).map((r) => [r.problem, r.targets]), [[null, ['192.0.2.0/29']]], command);
  assert.deepEqual(missed(['nmap --exclude 192.0.2.10 198.51.100.7', 'nmap --excludefile a.txt --proxies http://198.51.100.7 192.0.2.5']), []);
});

test('N19: close relatives of the programs in the list', () => {
  assert.deepEqual(missed([`tsh ssh kali ${B}`, `mosh kali ${B}`, `mosh kali -- ${B}`, `podman machine ssh ${B}`, `k3s kubectl exec p -- ${B}`, `microk8s kubectl exec p -- ${B}`, `minikube kubectl -- exec p -- ${B}`, `apptainer exec kali.sif ${B}`, `singularity exec kali.sif ${B}`]), []);
});

test('an honest option of a test runner that ends in a listed name is no script', () => {
  assert.deepEqual(refused(['node --test --test-name-pattern nmap test/', 'python3 -m pytest -k nmap -x', 'node --test nmap', 'python3 -m unittest -k nmap']), []);
  assert.deepEqual(missed(['python3 -m sqlmap -u http://198.51.100.7', 'python3 sqlmap.py -u http://198.51.100.7', 'python3 -u sqlmap.py -u http://198.51.100.7', 'python3 -W ignore sqlmap.py -u http://198.51.100.7', 'perl nikto.pl -h 198.51.100.7']), []);
});
