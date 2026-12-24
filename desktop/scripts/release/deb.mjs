#!/usr/bin/env node
/**
 * A Debian package of the built app, with dpkg-deb and nothing else. Chromium's sandbox helper gets the
 * owner and mode it needs, so the sandbox stays on where unprivileged user namespaces are restricted
 * (Ubuntu 24.04): the app is never started with --no-sandbox.
 * The maintainer's public name and address come from DEB_MAINTAINER (`Name <address>`): they are
 * published in the package, so they are the maintainer's to choose.
 * Exit 0: built. 2: there is no built app, no maintainer or no dpkg-deb.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP as IDENTITY } from '../../src/core/identity.mjs';
import { outputDirectory } from '../package.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
export const INSTALL_DIRECTORY = `/opt/${IDENTITY.slug}`;
/** What Electron's Linux binary links to, by Debian's names. Checked by installing it in the workflow. */
const DEPENDS = 'libgtk-3-0, libnss3, libasound2, libgbm1, libxss1, libxtst6, libatk-bridge2.0-0, xdg-utils';

/** Debian puts a beta before its release with `~`, as the app does. */
export const debVersion = (version) => version.replace('-', '~');

export const control = (version, installedKib, maintainer) => `Package: ${IDENTITY.slug}
Version: ${debVersion(version)}
Architecture: amd64
Maintainer: ${maintainer}
Installed-Size: ${installedKib}
Depends: ${DEPENDS}
Section: devel
Priority: optional
Homepage: https://github.com/fedcal/foundry
Description: Configure a Foundry project and see its delivery cycle
 A desktop window on a project that uses Foundry.
`;

export const DESKTOP_ENTRY = `[Desktop Entry]
Type=Application
Name=${IDENTITY.name}
Exec="${INSTALL_DIRECTORY}/${IDENTITY.name}"
Terminal=false
Categories=Development;
`;

export const POSTINST = `#!/bin/sh
set -e
chown root:root ${INSTALL_DIRECTORY}/chrome-sandbox
chmod 4755 ${INSTALL_DIRECTORY}/chrome-sandbox
`;

async function build() {
  const built = outputDirectory();
  if (!existsSync(built)) throw new Error('there is no built app: run `npm run package`');
  const maintainer = process.env.DEB_MAINTAINER ?? '';
  if (!/^[^<>\n]+ <[^<>\s@]+@[^<>\s@]+>$/.test(maintainer)) throw new Error('DEB_MAINTAINER is not `Name <address>`');
  const { version } = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
  const root = await mkdtemp(path.join(os.tmpdir(), 'foundry-deb-'));
  try {
    await chmod(root, 0o755);
    await cp(built, path.join(root, INSTALL_DIRECTORY), { recursive: true, verbatimSymlinks: true });
    await mkdir(path.join(root, 'DEBIAN'), { recursive: true });
    await mkdir(path.join(root, 'usr/share/applications'), { recursive: true });
    await mkdir(path.join(root, 'usr/bin'), { recursive: true });
    await symlink(`${INSTALL_DIRECTORY}/${IDENTITY.name}`, path.join(root, 'usr/bin', IDENTITY.slug));
    await writeFile(path.join(root, `usr/share/applications/${IDENTITY.slug}.desktop`), DESKTOP_ENTRY);
    const kib = execFileSync('du', ['-sk', path.join(root, 'opt')], { encoding: 'utf8' }).split('\t')[0];
    await writeFile(path.join(root, 'DEBIAN/control'), control(version, kib, maintainer));
    await writeFile(path.join(root, 'DEBIAN/postinst'), POSTINST, { mode: 0o755 });
    const out = path.join(APP, 'out', `${IDENTITY.slug}_${version}_amd64.deb`);
    execFileSync('dpkg-deb', ['--build', '--root-owner-group', root, out], { stdio: 'inherit' });
    console.log(path.relative(APP, out));
  } finally { await rm(root, { recursive: true, force: true }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
