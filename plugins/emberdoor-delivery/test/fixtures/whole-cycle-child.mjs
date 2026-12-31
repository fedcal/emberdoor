/** One task and its release from the cut to production, in a process of its own. It prints the states: { release: [...], task }. */
import { cycle } from './cycle.mjs';
import { cleanTemps } from './project.mjs';

const c = await cycle();
try {
  const release = [];
  for (const minutes of [95, 110, 125, 145, 600]) {
    c.upTo(minutes);
    const r = await c.reconcile({ release: 'r-7' });
    release.push(r.subjects.find((s) => s.kind === 'release').state);
  }
  const task = (await c.reconcile({ task: 'ORD-142' })).subjects.find((s) => s.id === 'ORD-142').state;
  console.log(JSON.stringify({ release, task }));
} finally {
  await c.close();
  cleanTemps();
}
