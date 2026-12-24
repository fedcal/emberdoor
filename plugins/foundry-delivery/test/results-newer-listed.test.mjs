// M153 · the newer release lists the task as well: one part of a generated table (fixtures/newer-release.mjs).
import { playRows } from './fixtures/newer-release-table.mjs';

playRows('and the newer one lists the task', 15, (title) => title.includes('lists the task'));
