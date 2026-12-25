// M153 · the first release has a red test: one part of a generated table (fixtures/newer-release.mjs).
import { playRows } from './fixtures/newer-release-table.mjs';

playRows('a test failed', 16 * 2, (title) => title.startsWith('a test failed') && !title.includes('lists the task'));
