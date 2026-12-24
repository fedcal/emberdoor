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

const isObject = (value) => typeof value === 'object' && value !== null;
/** Whether `stored` has something that `read` has no place for. */
const losesFrom = (stored, read) => isObject(stored) && Object.entries(stored).some(([key, value]) => !isObject(read) || !Object.hasOwn(read, key) || losesFrom(value, read[key]));

/** Whether this version understands all of a saved configuration. */
function isWhole(stored) {
  const { value } = validateConfig(stored);
  return value !== null && !losesFrom(stored, value);
}

export function createProjects(store) {
  const records = createRecords(store, {
    collection: 'projects', format: 2, isWhole,
    // Format 1 was `{ project, config }`, with fixed environments and a credential written as one text.
    migrations: { 1: ({ project, config }) => ({ id: project, value: migrateConfig(config) }) },
  });

  /**
   * `{ state: 'new' | 'saved' | 'more' | 'migrated' | 'unreadable' | 'newer' | 'aside', config }`. Nothing is hidden and nothing is
   * written. `more` has something this version does not know; `aside` is the last one that was set aside, when there
   * is no other.
   */
  async function load(project) {
    const { state, value, migrated, aside } = await records.load(project);
    if (state !== 'found') return { state: STATES[state], config: emptyConfig() };
    if (aside) return { state: 'aside', config: withoutWrong(value) };
    if (migrated) return { state: 'migrated', config: withoutWrong(value) };
    const { value: config } = validateConfig(value);
    return config ? { state: isWhole(value) ? 'saved' : 'more', config } : { state: 'unreadable', config: withoutWrong(value) };
  }

  /** `{ errors, kept }`: no errors when saved, `kept` when the old one stays beside it. It throws `NewerFormat` when the file is from a newer app: then nothing was touched. */
  async function save(project, input) {
    const { value, errors } = validateConfig(input);
    if (!value) return { errors };
    const { kept } = await records.save(project, value);
    return { errors: [], kept };
  }

  return { load, save };
}
