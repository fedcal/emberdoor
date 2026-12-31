/**
 * A place to deploy to that is a folder, reached only by shell scripts of the project: <target>/<environment>/<component>/<n> holds the
 * digest that runs on target n. What the scripts are told to do wrong stands in files beside it, written by the test.
 */
import fs from 'node:fs';
import path from 'node:path';
import { tempDir, tenant as example } from './project.mjs';

const SCRIPTS = {
  'ci/deploy.sh': `set -eu
at="$TARGET/$EMBERDOOR_ENVIRONMENT/$EMBERDOOR_COMPONENT"
echo "$EMBERDOOR_COMPONENT \${EMBERDOOR_ARTIFACT##*@}" >> "$TARGET/calls"
mkdir -p "$at"
[ ! -e "$TARGET/refuse-$EMBERDOOR_COMPONENT" ] || exit 7
[ ! -e "$TARGET/hang-before-$EMBERDOOR_COMPONENT" ] || exec sleep 60
echo "\${EMBERDOOR_ARTIFACT##*@}" > "$at/1"
[ ! -e "$TARGET/hang-between-$EMBERDOOR_COMPONENT" ] || exec sleep 60
echo "\${EMBERDOOR_ARTIFACT##*@}" > "$at/2"
[ ! -e "$TARGET/hang-after-$EMBERDOOR_COMPONENT" ] || exec sleep 60
[ ! -e "$TARGET/blind-after-$EMBERDOOR_COMPONENT" ] || : > "$TARGET/blind"
`,
  'ci/observe.sh': `set -eu
[ ! -e "$TARGET/blind" ] || exit 2
at="$TARGET/$EMBERDOOR_ENVIRONMENT/$EMBERDOOR_COMPONENT"
[ -d "$at" ] || exit 0
cat "$at"/*
`,
  'ci/smoke.sh': `[ ! -e "$TARGET/sick" ]
`,
};

/** The example tenant with every command of an environment as a shell script. */
export const shellTenant = (edit = () => {}) => example((t) => {
  // The scripts find their target by this name, so each environment has to name it.
  for (const e of t.environments) e.credentials = [...(e.credentials ?? []), 'TARGET'];
  for (const e of t.environments) e.commands = { deploy: ['sh', 'ci/deploy.sh'], observe: ['sh', 'ci/observe.sh'], verify: ['sh', 'ci/smoke.sh'] };
  edit(t);
});

export function shellTarget(root) {
  const target = tempDir('emberdoor-target-');
  for (const [file, text] of Object.entries(SCRIPTS)) {
    const at = path.join(root, ...file.split('/'));
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, text);
  }
  const place = (environment, component) => path.join(target, environment, component);
  return {
    env: { TARGET: target },
    say: (what) => fs.writeFileSync(path.join(target, what), ''),
    unsay: (what) => fs.rmSync(path.join(target, what), { force: true }),
    calls: () => { try { return fs.readFileSync(path.join(target, 'calls'), 'utf8').trim().split('\n'); } catch { return []; } },
    runs(environment, component, digest) { for (const n of ['1', '2']) { fs.mkdirSync(place(environment, component), { recursive: true }); fs.writeFileSync(path.join(place(environment, component), n), `${digest}\n`); } },
    seen: (environment, component) => ['1', '2'].map((n) => { try { return fs.readFileSync(path.join(place(environment, component), n), 'utf8').trim(); } catch { return null; } }),
  };
}
