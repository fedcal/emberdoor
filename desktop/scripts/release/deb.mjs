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
import { chmod, cp, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP as IDENTITY, PRODUCT } from '../../src/core/identity.mjs';
import { LINUX_ICONS } from '../icons.mjs';
import { outputDirectory, TARGET } from '../package.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
export const INSTALL_DIRECTORY = `/opt/${IDENTITY.slug}`;
/** What Electron's Linux binary links to, by Debian's names. Checked by installing it in the workflow. */
const DEPENDS = 'libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libgbm1, libxss1, libxtst6, libatk-bridge2.0-0t64 | libatk-bridge2.0-0, xdg-utils';

/** People get the x64 one, from the release workflow. The other is for a check on a computer with an ARM processor. */
export const debArchitecture = (arch = TARGET.arch) => ({ x64: 'amd64', arm64: 'arm64' })[arch] ?? arch;

/** Debian puts a beta before its release with `~`, as the app does. */
export const debVersion = (version) => version.replace('-', '~');

export const control = (version, installedKib, maintainer) => `Package: ${IDENTITY.slug}
Version: ${debVersion(version)}
Architecture: ${debArchitecture()}
Maintainer: ${maintainer}
Installed-Size: ${installedKib}
Depends: ${DEPENDS}
Section: devel
Priority: optional
Homepage: ${PRODUCT.source}
Description: Configure a ${PRODUCT.name} project and see its delivery cycle
 A desktop window on a project that uses ${PRODUCT.name}.
`;

/** Its file has the app's id as its name, and so has the icon: this is how the system knows whose a window is. */
export const DESKTOP_ENTRY = `[Desktop Entry]
Type=Application
Name=${IDENTITY.name}
Exec="${INSTALL_DIRECTORY}/${IDENTITY.name}"
Icon=${IDENTITY.id}
StartupWMClass=${IDENTITY.id}
Terminal=false
Categories=Development;
`;

export const POSTINST = `#!/bin/sh
set -e
chown root:root ${INSTALL_DIRECTORY}/chrome-sandbox
chmod 4755 ${INSTALL_DIRECTORY}/chrome-sandbox
`;

/** What can be started, and the helper, which works only when it is root's. Everything else is only read. */
const PROGRAMS = { [IDENTITY.name]: 0o755, 'chrome_crashpad_handler': 0o755, 'chrome-sandbox': 0o4755 };

/**
 * Every mode is set here and none is taken from this computer: a folder that only its builder may read would be
 * installed like that, and nobody else could start the app.
 */
async function setModes(root) {
  await chmod(root, 0o755);
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.isDirectory()) await chmod(file, 0o755);
    else if (entry.isFile()) await chmod(file, entry.parentPath === path.join(root, INSTALL_DIRECTORY) ? PROGRAMS[entry.name] ?? 0o644 : 0o644);
  }
  await chmod(path.join(root, 'DEBIAN/postinst'), 0o755);
}

/** Everything the package puts on a computer, in `root`, with the files that dpkg-deb reads. */
export async function layOut({ built, root, version, maintainer }) {
  const entry = path.join(root, 'usr/share/applications', `${IDENTITY.id}.desktop`);
  const papers = path.join(root, 'usr/share/doc', IDENTITY.slug);
  for (const directory of [path.join(root, 'DEBIAN'), path.dirname(entry), papers, path.join(root, 'usr/bin'), path.join(root, 'usr/share/icons')]) await mkdir(directory, { recursive: true });
  await cp(built, path.join(root, INSTALL_DIRECTORY), { recursive: true, verbatimSymlinks: true });
  await cp(LINUX_ICONS, path.join(root, 'usr/share/icons/hicolor'), { recursive: true });
  // Debian looks for who made a package, and under which licence, in this file.
  await cp(path.join(APP, 'NOTICE'), path.join(papers, 'copyright'));
  await symlink(`${INSTALL_DIRECTORY}/${IDENTITY.name}`, path.join(root, 'usr/bin', IDENTITY.slug));
  await writeFile(entry, DESKTOP_ENTRY);
  const kib = execFileSync('du', ['-sk', path.join(root, 'opt')], { encoding: 'utf8' }).split('\t')[0];
  await writeFile(path.join(root, 'DEBIAN/control'), control(version, kib, maintainer));
  await writeFile(path.join(root, 'DEBIAN/postinst'), POSTINST);
  await setModes(root);
}

async function build() {
  const built = outputDirectory();
  if (!existsSync(built)) throw new Error('there is no built app: run `npm run package`');
  const maintainer = process.env.DEB_MAINTAINER ?? '';
  if (!/^[^<>\n]+ <[^<>\s@]+@[^<>\s@]+>$/.test(maintainer)) throw new Error('DEB_MAINTAINER is not `Name <address>`');
  const { version } = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
  const root = await mkdtemp(path.join(os.tmpdir(), 'foundry-deb-'));
  try {
    await layOut({ built, root, version, maintainer });
    const out = path.join(APP, 'out', `${IDENTITY.slug}_${version}_${debArchitecture()}.deb`);
    execFileSync('dpkg-deb', ['--build', '--root-owner-group', root, out], { stdio: 'inherit' });
    console.log(path.relative(APP, out));
  } finally { await rm(root, { recursive: true, force: true }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
