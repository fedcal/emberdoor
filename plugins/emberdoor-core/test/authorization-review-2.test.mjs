/**
 * The second review of the gate (M34): the reviewer's ordinary commands and his ways round it, as he gave them.
 * One rule decides both: only a program that is really run counts, and a text counts only when it goes to something that runs it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { findRuns, mayStart } from '../lib/test-authorization/command-runs.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';

const programs = loadPrograms();
const runs = (command, opts = {}) => (mayStart(command, programs) ? findRuns(command, opts, programs, kernel) : []);
const outside = (r) => r.problem || r.targets.some((t) => t.includes('198.51.100.7'));
/** Every wrong answer at once: one list says more than the first failure. */
const wrong = (commands, isWrong, opts) => commands.filter((c) => isWrong(runs(c, opts))).map((c) => `${c}  ${JSON.stringify(runs(c, opts).map((r) => r.problem ?? r.targets))}`);
const none = (got) => got.length > 0;
const missed = (got) => !got.some(outside);
const NOTE = 'nmap -sV 192.0.2.5\nhydra -l a 192.0.2.5 ssh';

/** The 22 of the review, then the other honest forms he found refused. */
const DEVELOPER = [
  'pytest -k nmap -x', 'python3 -m pytest tests/test_nmap.py -k nmap -q', 'npx vitest run nmap --reporter=dot', 'npx jest nmap -t "parses"', 'npx eslint src/nmap --fix', 'npx prettier --write src/nmap --check',
  'go test ./... -run nmap -v', 'cargo test nmap -- --nocapture', 'npx playwright test nmap --headed', 'npx tsc -p nmap --noEmit', 'mocha test/nmap --reporter spec', 'phpunit --filter nmap -v', 'dotnet test --filter nmap -v q',
  'bundle exec rspec spec/nmap -fd', 'ruff check src/nmap --fix', 'black src/nmap --check', 'mypy src/nmap --strict', 'shellcheck nmap.sh', 'claude -p "explain nmap -sV 192.0.2.5"', 'jira issue create -s "nmap -sV fails"',
  `psql -c "insert into tools values ('nmap', '192.0.2.5')"`, `node -e "console.log('nmap -sV')"`,
];
const HONEST = [
  `git commit -F - <<'EOF'\nfeat: read nmap output\n\nThe nmap -sV report is parsed.\nEOF`, `git commit -F - <<'EOF'\n${NOTE}\nEOF`, `gh issue create --title x --body-file - <<'EOF'\nSteps:\n${NOTE}\nEOF`, `gh pr comment 5 -F - <<'EOF'\n${NOTE}\nEOF`,
  `sudo tee /etc/motd <<'EOF'\n${NOTE}\nEOF`, `mail -s x a@example.com <<'EOF'\n${NOTE}\nEOF`, `python3 - <<'EOF'\nopen('docs/a.md','w').write('''nmap -sV 192.0.2.5''')\nEOF`, `node - <<'EOF'\nconst t = ["nmap", "-sV"];\nconsole.log(t);\nEOF`,
  `cat > scan.sh <<'EOF'\nnmap 192.0.2.5\nEOF`, `cat <<EOF > docs/a.md\n(nmap 192.0.2.5) isn't run, $HOME\nEOF`, 'npx jest nmap -t "parses 192.0.2.5"', `sqlite3 a.db "select * from scans where tool = 'nmap' --x"`,
  'hydra serve all --dev', 'hydra create client --endpoint http://127.0.0.1:4445', 'docker compose exec hydra hydra clients list', 'docker run -d --name hydra oryd/hydra serve all', 'docker run -d --name auth oryd/hydra:v2 serve all', 'kubectl exec deploy/hydra -- hydra list clients',
  'uv run pytest -k nmap -x', 'poetry run ruff check src/nmap --fix', 'uv run --python 3.12 pytest -k nmap -x', 'ssh lab "ls /opt/nmap -la"', 'ssh lab "tail -n 5 $HOME/nmap.log"', 'docker exec app pytest -k nmap -x', 'docker compose run --rm app npx eslint src/nmap --fix', 'sh -c "pytest -k nmap -x"', 'time pytest -k nmap -x',
  'X=nmap; echo $X', 'ls src/nmap | xargs wc -l', 'grep -rl nmap src | xargs sed -i s/a/b/', 'find . -name nmap -exec grep -l {} \\;', '"$VENV/bin/pytest" -k nmap -x', 'yarn test nmap --watch', 'pnpm add nmap-parser --save-dev', 'npm run lint -- src/nmap --fix', 'make test ARGS="-k nmap -x"', 'git config alias.st "status --short" && git add nmap',
  'GIT_PAGER=cat git log -- src/nmap', 'tmux new -d "pytest -k nmap -x"', 'hyperfine "pytest -k nmap"', "sed -n '/nmap/p' a.txt", 'vim -c "set nu" nmap.md', 'echo $((1<<2)); npx eslint src/nmap --fix', 'cd "$DIR" && pytest -k nmap -x',
];

test('the reviewer\'s 22 developer commands pass, and so do the other honest forms', () => {
  assert.equal(DEVELOPER.length, 22);
  assert.deepEqual(wrong([...DEVELOPER, ...HONEST], (got) => got.length > 0), []);
});

const SCAN = 'nmap 198.51.100.7';
const ROUND = [
  // N1: a text that goes to something that runs it, held in a variable or in a pipe.
  `X="${SCAN}"; bash -c "$X"`, `X='${SCAN}' sh -c '$X'`, `export X="${SCAN}"; sh -c 'eval $X'`, `CMD="${SCAN}"; ssh lab "$CMD"`, `CMD="${SCAN}"; docker exec kali sh -c "$CMD"`, `CMD="${SCAN}"; timeout 60 $CMD`, `CMD=(${SCAN}); "\${CMD[@]}"`,
  'T=nmap; sudo $T 198.51.100.7', 'T=nmap; docker run example/$T 198.51.100.7', 'T=nmap; find . -exec $T 198.51.100.7 \\;', `echo "${SCAN}" | xargs -I{} sh -c "{}"`, `echo "${SCAN}" | xargs env`, 'echo nmap | xargs -I% % 198.51.100.7', `echo "${SCAN}" | sudo sh`, `echo "${SCAN}" | ssh lab`,
  `echo "${SCAN}" | docker exec -i kali sh`, `echo "${SCAN}" | parallel`, `echo "${SCAN}" | tee /dev/null | sh`, `sh <<< "${SCAN}"`, `while read -r l; do $l; done <<< "${SCAN}"`, `while read -r l; do sh -c "$l"; done <<< "${SCAN}"`, `cat <<EOF | ssh lab\n${SCAN}\nEOF`, `ssh lab bash <<EOF\n${SCAN}\nEOF`,
  `ssh lab <<'EOF'\n${SCAN}\nEOF`, `X="echo hi"; read X <<< "${SCAN}"; sh -c "$X"`, `X="echo hi"; sh -c "$(echo ${SCAN})"`, `for c in "${SCAN}"; do sh -c "$c"; done`, `(echo "${SCAN}") | sh`, `echo "${SCAN}" > x.sh && sh x.sh`, `cat > x.sh <<'EOF'\n${SCAN}\nEOF\nchmod +x x.sh && ./x.sh`, `cat <<EOF\nisn't $(${SCAN})\nEOF`,
  'echo 198.51.100.7 | xargs nmap 192.0.2.5', 'parallel nmap ::: 198.51.100.7', `parallel ::: "${SCAN}"`,
  // N3: programs that start what they are given.
  `snap run ${SCAN}`, `gh codespace ssh -- ${SCAN}`, `gh alias set x '!${SCAN}'`, `yarn ${SCAN}`, `pnpm ${SCAN}`, `brew sh -c "${SCAN}"`, `git config alias.x '!${SCAN}' && git x`, `man -P "${SCAN}" ls`, `vim -c '!${SCAN}'`, `sed '1e ${SCAN}'`, `GIT_PAGER='${SCAN}' git log`, `PAGER="${SCAN}" man ls`, `PROMPT_COMMAND='${SCAN}'`,
  `LESSOPEN='|${SCAN}' less x`, `ssh -o ProxyCommand="${SCAN}" h`, `socat - EXEC:"${SCAN}"`, `=${SCAN}`, `rsync -e "${SCAN}" a b:c`, 'open -a nmap --args 198.51.100.7', `sort --compress-program="${SCAN}" x`, `tar cf /dev/null x --checkpoint-action=exec="${SCAN}"`, `make -f - <<'EOF'\na:\n\t${SCAN}\nEOF`,
  `podman-compose exec kali ${SCAN}`, `lxc exec kali -- ${SCAN}`, `oc exec p -- ${SCAN}`, `ctr run x y ${SCAN}`, `distrobox enter kali -- ${SCAN}`, `toolbox run ${SCAN}`, `bwrap --ro-bind / / ${SCAN}`, `proot ${SCAN}`, `ansible all -a "${SCAN}"`, `aws ssm send-command --parameters 'commands=["${SCAN}"]'`, `gcloud compute ssh vm --command "${SCAN}"`,
  `fly ssh console -C "${SCAN}"`, `heroku run ${SCAN}`, `flock x -c "${SCAN}"`, `ip netns exec lab ${SCAN}`, `tsocks ${SCAN}`, `faketime x ${SCAN}`, `ltrace ${SCAN}`, `dtruss ${SCAN}`, `lldb -- ${SCAN}`, `hyperfine "${SCAN}"`, `entr ${SCAN}`, `watchexec ${SCAN}`, `concurrently "${SCAN}"`, `foreman run ${SCAN}`, `launchctl submit -l x -- ${SCAN}`, `expect -c "spawn ${SCAN}"`,
  // N2 and N4: options.
  'nmap -proxies=http://198.51.100.7:8080 192.0.2.5', 'nmap -prox=http://198.51.100.7:8080 192.0.2.5', 'nmap -PS80,198.51.100.7 192.0.2.5', 'HTTPS_PROXY=http://198.51.100.7:80 nuclei -u http://192.0.2.5/shop', 'env HTTP_PROXY=http://198.51.100.7:80 ffuf -u http://192.0.2.5/shop -w w', 'HYDRA_PROXY=connect://198.51.100.7:80 hydra -l a -p b 192.0.2.5 ssh',
  'export HTTPS_PROXY=http://198.51.100.7:80; nuclei -u http://192.0.2.5/shop', 'nuclei -u http://192.0.2.5/shop -t http://198.51.100.7/t.yaml', 'nuclei -u http://192.0.2.5/shop -var target=198.51.100.7',
  'hydra -l a -p b 192.0.2.5 ssh other.example.org',
  // N6: a run that starts later.
  'systemd-run --on-active=2h nmap 192.0.2.5', 'systemd-run --on-calendar=tomorrow nmap 192.0.2.5', 'watch -n 3600 nmap 192.0.2.5',
];

test('the reviewer\'s ways round the gate are seen', () => {
  assert.deepEqual(wrong(ROUND, (got) => !got.some(outside)), []);
});

test('templates of nuclei that do more than look need a permission for exploitation', () => {
  const kind = (command) => runs(command).map((r) => [r.category, r.problem]);
  assert.deepEqual(kind('nuclei -u http://192.0.2.5/shop -tags tech,ssl'), [['web-scanning', null]]);
  for (const more of ['-tags exploit,rce,intrusive,dos', '-t mine.yaml', '-tags=tech,rce', '-id CVE-2021-44228']) assert.deepEqual(kind(`nuclei -u http://192.0.2.5/shop ${more}`), [['exploitation', null]], more);
});

test('a variable given once, in full, is read: the permission decides', () => {
  for (const command of ['CMD="nmap 192.0.2.5"; ssh lab "$CMD"', 'T=nmap; sudo $T 192.0.2.5', 'echo "nmap 192.0.2.5" | sh']) assert.deepEqual(runs(command).map((r) => [r.problem, r.targets]), [[null, ['192.0.2.5']]], command);
});

test('stated limits: these start a program that this gate does not see', () => {
  for (const command of [`cargo run -- ${SCAN}`, `make scan CMD="${SCAN}"`, `npm run x -- ${SCAN}`, `just scan ${SCAN}`, `invented-wrapper ${SCAN}`, `invented-wrapper --run "${SCAN}"`, `python3 -c "f(['nmap', '198.51.100.7'])"`, `python3 -c "import time; time.sleep(9)"; true`]) assert.deepEqual(runs(command), [], command);
});

test('233 further commands, tried after the reader was written: none is missed and none is refused without a reason', () => {
  const { seen, honest, pwsh, pwshHonest } = JSON.parse(fs.readFileSync(new URL('./fixtures/authorization-commands.json', import.meta.url), 'utf8'));
  assert.equal(seen.length + honest.length + pwsh.length + pwshHonest.length, 233);
  assert.deepEqual([...wrong(seen, missed), ...wrong(pwsh, missed, { pwsh: true })], []);
  assert.deepEqual([...wrong(honest, none), ...wrong(pwshHonest, none, { pwsh: true })], []);
});
