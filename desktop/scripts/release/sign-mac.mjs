#!/usr/bin/env node
/**
 * Signs the packaged macOS app with a Developer ID certificate, has Apple notarise it, staples the
 * ticket, asks the system what it thinks and writes the archive of the release. Runs only in the
 * protected job of desktop-release.yml.
 *
 *   sign-mac.mjs <version>
 *
 * The credentials come from the environment by the names in SECRETS; they are written to a folder of
 * their own and to a keychain of their own, both removed afterwards. No value is ever printed: a
 * failed command is reported without its arguments. Exit 0: done. 1: refused. 2: could not measure.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP as IDENTITY } from '../../src/core/identity.mjs';
import { isVersion } from '../../src/core/update/version.mjs';
import { Broken } from './version.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
export const SECRETS = Object.freeze(['MACOS_CERTIFICATE_P12_BASE64', 'MACOS_CERTIFICATE_PASSWORD', 'APPLE_API_KEY_P8_BASE64', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER_ID']);

export function readSecrets(env) {
  const missing = SECRETS.filter((name) => !env[name]);
  if (missing.length > 0) throw new Broken(`not set: ${missing.join(', ')}. Nothing was signed.`);
  return Object.fromEntries(SECRETS.map((name) => [name, env[name]]));
}

/**
 * One entitlement, to compile code while running. The signing tool's own list for the app also asks
 * for camera, microphone and location, which this app never uses. The renderer, graphics and plugin
 * helpers keep the tool's own, narrower lists.
 */
export function entitlementsFor(file) {
  if (/\((?:Plugin|GPU|Renderer)\)\.app/.test(file)) return {};
  return { entitlements: ['com.apple.security.cs.allow-jit'] };
}

/** Says which command failed, and nothing of what it was given. */
const quietly = (run) => (program, args) => {
  try {
    return String(run(program, args) ?? '');
  } catch (error) {
    throw new Error(`${path.basename(program)} ${args[0]} failed (exit ${error.status ?? 'unknown'})`);
  }
};

async function openKeychain(run, folder, secrets) {
  const keychain = path.join(folder, 'release.keychain-db');
  const certificate = path.join(folder, 'certificate.p12');
  const password = randomBytes(24).toString('hex');
  await writeFile(certificate, Buffer.from(secrets.MACOS_CERTIFICATE_P12_BASE64, 'base64'), { mode: 0o600 });
  run('security', ['create-keychain', '-p', password, keychain]);
  run('security', ['set-keychain-settings', '-lut', '3600', keychain]);
  run('security', ['unlock-keychain', '-p', password, keychain]);
  run('security', ['import', certificate, '-k', keychain, '-P', secrets.MACOS_CERTIFICATE_PASSWORD, '-T', '/usr/bin/codesign']);
  run('security', ['set-key-partition-list', '-S', 'apple-tool:,apple:', '-s', '-k', password, keychain]);
  run('security', ['list-keychains', '-d', 'user', '-s', keychain, 'login.keychain-db']);
  const found = run('security', ['find-identity', '-v', '-p', 'codesigning', keychain]).match(/([0-9A-F]{40}) "Developer ID Application:/);
  if (!found) throw new Broken('the certificate is not a Developer ID Application certificate, or is not valid');
  return { keychain, identity: found[1] };
}

async function notarise(run, { folder, app, secrets }) {
  const key = path.join(folder, 'key.p8');
  const upload = path.join(folder, 'to-notarise.zip');
  await writeFile(key, Buffer.from(secrets.APPLE_API_KEY_P8_BASE64, 'base64'), { mode: 0o600 });
  run('ditto', ['-c', '-k', '--keepParent', app, upload]);
  const answer = JSON.parse(run('xcrun', ['notarytool', 'submit', upload, '--key', key, '--key-id', secrets.APPLE_API_KEY_ID, '--issuer', secrets.APPLE_API_ISSUER_ID, '--wait', '--output-format', 'json']));
  // The tool can leave with 0 when Apple refused: the status decides.
  if (answer.status !== 'Accepted') throw new Broken(`notarisation: ${answer.status}. Read it with: xcrun notarytool log ${answer.id}`);
}

const defaultRun = (program, args) => execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const defaultSign = async (options) => (await import('@electron/osx-sign')).sign(options);

export async function signMac({ version, env = process.env, run = defaultRun, sign = defaultSign }) {
  if (!isVersion(version)) throw new Broken(`'${version}' is not a version`);
  const secrets = readSecrets(env);
  const command = quietly(run);
  const out = path.join(APP, 'out');
  const app = path.join(out, `${IDENTITY.name}-darwin-arm64`, `${IDENTITY.name}.app`);
  const folder = await mkdtemp(path.join(os.tmpdir(), `${IDENTITY.slug}-signing-`));
  let keychain;
  try {
    const opened = await openKeychain(command, folder, secrets);
    ({ keychain } = opened);
    await sign({ app, identity: opened.identity, keychain, platform: 'darwin', optionsForFile: entitlementsFor });
    await notarise(command, { folder, app, secrets });
    command('xcrun', ['stapler', 'staple', app]);
    command('spctl', ['--assess', '--type', 'execute', app]);
    command('ditto', ['-c', '-k', '--keepParent', app, path.join(out, `${IDENTITY.file}-${version}-mac-arm64.zip`)]);
  } finally {
    if (keychain) command('security', ['delete-keychain', keychain]);
    await rm(folder, { recursive: true, force: true });
  }
}

async function main(version) {
  try {
    await signMac({ version });
    console.log('signed, notarised, stapled and accepted by this system');
    return 0;
  } catch (error) {
    console.error(error.message);
    return error instanceof Broken ? 1 : 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv[2]);
