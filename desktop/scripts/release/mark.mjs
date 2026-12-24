#!/usr/bin/env node
/**
 * Writes src/data/build.json, which lets the packaged app look for updates. Only the release workflow
 * runs it, for a tag; a build without the file says it is unsigned and leaves itself alone.
 */
import { writeFileSync } from 'node:fs';

writeFileSync(new URL('../../src/data/build.json', import.meta.url), '{ "release": true }\n');
console.log('this build is marked as a release');
