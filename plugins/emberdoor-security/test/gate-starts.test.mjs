/** What starts a program of an active test out of sight, and what only names one (review of M34, H3 and M5). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findRuns, mayStart } from '../lib/command-runs.mjs';
import { GATE_MODULES, loadKernel } from '../lib/kernel.mjs';
import { loadPrograms } from '../lib/programs.mjs';

const kernel = await loadKernel({ modules: GATE_MODULES });
const programs = loadPrograms();
const runs = (command, opts = {}) => (mayStart(command, programs) ? findRuns(command, opts, programs, kernel) : []);
const refused = (command, opts) => { const got = runs(command, opts); assert.ok(got.some((r) => r.problem), `every target was read: ${command} ${JSON.stringify(got)}`); };
const reads = (command, targets = ['192.0.2.5']) => assert.deepEqual(runs(command).map((r) => [r.problem, r.targets]), [[null, targets]], command);
const nothing = (command, opts) => assert.deepEqual(runs(command, opts), [], command);
/** Either a run at the system outside, which the decision refuses, or a run that cannot be read. */
const seen = (command, opts) => { const got = runs(command, opts); assert.ok(got.some((r) => r.problem || r.targets.some((t) => t.includes('198.51.100.7'))), `not seen: ${command} ${JSON.stringify(got)}`); };

test('a program started inside a container, by a wrapper or out of a text is seen', () => {
  const scan = 'nmap 198.51.100.7';
  for (const command of [
    `docker exec kali ${scan}`, `docker exec kali sh -c "${scan}"`, `docker exec -u root kali ${scan}`, `docker exec -it --workdir /tmp kali ${scan}`, `docker container exec kali ${scan}`, `docker -H tcp://h compose -f a.yml exec tools ${scan}`, `docker-compose exec tools ${scan}`,
    `podman exec kali ${scan}`, `nerdctl exec kali ${scan}`, `kubectl exec p -- ${scan}`, `kubectl -n lab exec -it p -c tools -- sh -c '${scan}'`, `kubectl exec p ${scan}`, 'kubectl run x --image=example/nmap -- 198.51.100.7', `kubectl run x --image=busybox --command -- ${scan}`,
    'docker run --entrypoint=nmap example/tools 198.51.100.7', 'docker run --entrypoint nmap example/tools 198.51.100.7', `docker run --invented x example/tools ${scan}`, `docker run -v a:b --name x example/tools ${scan}`, 'docker run vanhauser/hydra -l a -p b ssh://198.51.100.7',
    '{nmap,198.51.100.7}', `trap '${scan}' EXIT`, `source <(echo "${scan}")`, `. /dev/stdin <<< "${scan}"`, `echo "${scan}" | at now`, `echo "${scan}" | batch`, `git -c alias.x='!${scan}' x`, `git rebase -x '${scan}' main`, `git bisect run ${scan}`,
    `awk 'BEGIN{system("${scan}")}'`, `osascript -e 'do shell script "${scan}"'`, `expect -c 'spawn ${scan}'`, `php -r 'passthru("${scan}");'`, `python3 -c "import asyncio;asyncio.create_task('${scan}')"`, `perl -e 'open(F,"${scan}|")'`,
    `python3 -c "f(['nmap', '-sV', '198.51.100.7'])"`, `python3 - <<'EOF'\nimport os\nos.system("${scan}")\nEOF`, `cat <<'EOF' | python3\nrun("${scan}")\nEOF`,
    `systemd-run ${scan}`, `pkexec ${scan}`, `firejail ${scan}`, `taskset 1 ${scan}`, `setpriv --reuid 1 ${scan}`, `noglob ${scan}`, `zsh -c 'noglob ${scan}'`, `arch -arm64 ${scan}`, `sg wheel -c "${scan}"`, `gdb --args ${scan}`,
    'uv run sqlmap -u http://198.51.100.7/', 'poetry run sqlmap -u http://198.51.100.7/', `conda run ${scan}`, `mise exec -- ${scan}`, `direnv exec . ${scan}`, 'nix run nixpkgs#nmap -- 198.51.100.7', `nix-shell -p nmap --run "${scan}"`,
    `vagrant ssh -c "${scan}"`, `limactl shell default ${scan}`, `multipass exec vm -- ${scan}`, `orb ${scan}`, `invented-wrapper ${scan}`, `invented-wrapper --run "${scan}"`, 'invented-wrapper nmap scanme.example.org', 'invented-wrapper nmap localhost', `npm exec ${scan}`, `npx nmap 198.51.100.7`, '/opt/bin/nmap-7.95 198.51.100.7', 'zenmap 198.51.100.7', `make scan CMD="${scan}"`,
  ]) seen(command);
});

test('a run that waits is refused: the hours of the permission are judged when the command is given', () => {
  for (const command of ['sleep 90000; nmap 192.0.2.5', 'sleep 5 && nmap 192.0.2.5', '(sleep 1h; nmap 192.0.2.5) &', 'while true; do nmap 192.0.2.5; sleep 60; done', 'sh -c "sleep 90; nmap 192.0.2.5"', '/bin/sleep 9; nmap 192.0.2.5', 'echo "nmap 192.0.2.5" | at 23:00']) refused(command);
  refused('Start-Sleep 900; nmap 192.0.2.5', { pwsh: true });
  nothing('sleep 5; docker compose logs responder');
});

test('a covered run inside a container or a known wrapper is read', () => {
  for (const w of ['docker exec -u root kali', 'docker compose exec tools', 'kubectl exec p --', 'docker run --rm -it example/tools', 'pkexec', 'taskset 1', 'noglob', 'systemd-run --unit scan', 'command']) reads(`${w} nmap 192.0.2.5`);
  reads('docker run --rm --entrypoint=nmap example/tools 192.0.2.5');
});

test('honest work that names a program passes', () => {
  for (const command of [
    'docker compose up -d responder', 'docker compose logs responder', 'docker compose logs -f responder', 'docker compose restart responder --timeout 5', 'docker compose run responder', 'docker exec responder ls', 'docker exec -it responder sh', 'docker logs responder --tail 20', 'docker build -t example/nmap --no-cache .', 'docker ps --filter name=responder',
    'kubectl get pods john', 'kubectl delete pod chisel', 'kubectl logs responder -c responder --tail=5', 'kubectl exec responder -- ls', 'kubectl apply -f responder.yaml', 'npx chisel', 'npx chisel --version', './responder', './responder --port 80', 'cd app && ./chisel',
    'command -v nmap', 'command -V nmap', 'command -v nmap && echo yes', 'type nmap', 'which -a nmap', 'nmap -h', 'nmap -h | head -5', 'nmap --help', 'nmap -V', 'hydra -h', 'nikto -Version', 'nikto -h', 'sqlmap -hh', 'nuclei -version', 'gobuster --help',
    `python3 - <<'EOF'\nprint("nmap")\nEOF`, `python3 - <<'EOF'\nnames = ["nmap", "hydra"]\nprint(len(names))\nEOF`, `node <<'EOF'\nconsole.log("nmap")\nEOF`, `python3 -c "print('nmap')"`, "awk '/nmap/ {print $1}' notes.md", 'jq ".nmap" a.json',
    'apt-get install -y nmap --no-install-recommends', 'brew info nmap --json', 'pip install sqlmap --quiet', 'grep -rn "nmap -sV" docs/', 'rg nmap -g "*.md"', 'git commit -m "docs: nmap -sV 192.0.2.5 in the brief"', 'git log --grep nmap --oneline', 'gh issue create --title "nmap -h hangs"', 'pgrep -f nmap', 'npm run test -- nmap --reporter spec',
    'systemctl status kismet', 'systemctl restart responder --now', 'useradd -m john -s /bin/bash', 'psql -c "select * from t where name = \'john\' -- x"', 'mysql -e "insert into t values (\'john\', \'192.0.2.9\')"', 'terraform plan -target=module.responder -out p', 'ls nmap -la', 'printf "%s\\n" "nmap 198.51.100.7"', 'sed -i "s/nmap -sV/scanner/" notes.md', 'node scripts/x.mjs nmap', 'code nmap.md --wait', 'curl https://nmap.org/book/man.html',
  ]) nothing(command);
  for (const command of ['Get-Command nmap -ErrorAction SilentlyContinue', 'Write-Host "nmap 198.51.100.7"', 'Get-Content nmap.txt -Tail 5']) nothing(command, { pwsh: true });
});
