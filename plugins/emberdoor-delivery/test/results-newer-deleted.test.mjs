// M153 · a result of the first release was deleted: one part of a generated table (fixtures/newer-release.mjs).
import { playRows } from './fixtures/newer-release-table.mjs';

playRows('a result was deleted', 16 * 2, (title) => title.startsWith('a result was deleted'));
