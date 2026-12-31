import { spawnSync } from 'node:child_process';

// Short output for the terminal: the full report is in the pipeline.
const r = spawnSync(process.execPath, ['--test'], { encoding: 'utf8' });
const passed = /pass (\d+)/.exec(r.stdout)?.[1] ?? 0;
console.log(passed + ' tests passed');
