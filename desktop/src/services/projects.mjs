/**
 * The configuration of each project, kept by the app and not in the project.
 *
 * It is deliberately not `.foundry/config.json`: that file switches Foundry's gates, and `foundry
 * doctor` reports keys no plugin declares. When the delivery cycle defines its own project file
 * (branch work/delivery-cycle), this module is the one that changes.
 */
import { emptyConfig, migrateConfig, validateConfig, withoutWrong } from '../core/config.mjs';
import { createRecords } from './records.mjs';

const STATES = { absent: 'new', damaged: 'unreadable', newer: 'newer' };

export function createProjects(store) {
  const records = createRecords(store, {
    collection: 'projects', format: 2,
    // Format 1 was `{ project, config }`, with fixed environments and a credential written as one text.
    migrations: { 1: ({ project, config }) => ({ id: project, value: migrateConfig(config) }) },
  });

  /** `{ state: 'new' | 'saved' | 'migrated' | 'unreadable' | 'newer', config }`. Nothing is hidden and nothing is written. */
  async function load(project) {
    const { state, value, migrated } = await records.load(project);
    if (state !== 'found') return { state: STATES[state], config: emptyConfig() };
    if (migrated) return { state: 'migrated', config: withoutWrong(value) };
    const { value: config } = validateConfig(value);
    return config ? { state: 'saved', config } : { state: 'unreadable', config: withoutWrong(value) };
  }

  /** `{ errors }`, empty when saved. It throws `NewerFormat` when the file is from a newer app: then nothing was touched. */
  async function save(project, input) {
    const { value, errors } = validateConfig(input);
    if (!value) return { errors };
    await records.save(project, value);
    return { errors: [] };
  }

  return { load, save };
}
