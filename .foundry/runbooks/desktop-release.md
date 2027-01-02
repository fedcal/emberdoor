---
title: Release, withdraw and repair Emberdoor, the desktop app
trigger: desktop release, release the app, desktop-v tag, app update, withdraw a desktop version, rollback desktop, signing key, code signing, notarisation, MSIX, Microsoft Store, SignPath, false positive
owner: maintainer
lastVerified: null
risk: high
---

# Release, withdraw and repair Emberdoor, the desktop app

**Never run.** No release step below has been executed against GitHub, Apple or Microsoft (the Store package alone
was tried on 2027-01-01): it is written from
the workflow files and from the vendors' documentation read on 2026-12-24. Set `lastVerified` only
after a real release has followed it.

The plugins have their own runbook, `publish-release`. The two share a repository and nothing else:

| | Plugins | Desktop app |
|---|---|---|
| Tag | `vX.Y.Z` | `desktop-vX.Y.Z`, or `desktop-vX.Y.Z-beta.N` |
| Workflow | `release.yml` | `desktop-release.yml`, `desktop-manifest.yml` |
| Notes | `CHANGELOG.md` | `desktop/release-notes/X.Y.Z.en.md` and `.it.md` |
| GitHub "latest release" | yes | never (`--latest=false`) |
| Who reads it | Claude Code, from `marketplace.json` on `main` | the installed app, from `site/public/desktop/` |

## Who approves

Only the maintainer. He creates the accounts and keys, approves each job of the environment
`desktop-release` (twice for a release: signing, then drafting), publishes the draft and merges the
manifest. An agent may prepare branches, notes and checks. No agent creates, reads or handles a release
certificate, key or password.

## Once, before the first release

1. **Protect the environment.** Settings, Environments, New: `desktop-release`. Add yourself as
   required reviewer. Leave "Prevent self-review" off (with one maintainer nothing could ever be
   approved). Clear "Allow administrators to bypass configured protection rules". Under deployment
   branches and tags allow the tags `desktop-v*` and the branch `main`. A release, and a change to a
   manifest, refuse to go on without a required reviewer and exactly these two rules; a dry run skips
   the job that needs the environment.
2. **Tags.** The ruleset `release-tags` is active since 2026-12-24 and blocks updating and deleting
   `v*`, `*--v*` and `desktop-v*`. Creating a tag stays open to anyone with write access: before
   approving a run, check that its commit is on `main`.
3. **Make three update keys**, on your own computer, in one sitting (the temporary folder can be
   emptied by a restart, and new keys would not match the pins). The app believes a list of versions
   only with the signatures of **two different** pinned keys: `release` signs in the workflow, `person`
   signs on your computer and **never goes to GitHub**, not even as a secret, and `spare` replaces one
   that is lost. Who takes over the account, or steals one key, can then offer nothing:

   ```bash
   cd "$(mktemp -d)"
   node -e 'const {generateKeyPairSync:g}=require("node:crypto"),{writeFileSync:w}=require("node:fs");
   for (const n of ["release","person","spare"]) { const k=g("ed25519");
     w(n+".pem", k.privateKey.export({format:"pem",type:"pkcs8"}), {mode:0o600});
     console.log(n, k.publicKey.export({format:"der",type:"spki"}).toString("base64")) }'
   gh secret set DESKTOP_UPDATE_SIGNING_KEY --env desktop-release --repo fedcal/emberdoor < release.pem
   cp person.pem /Volumes/<encrypted disk>/person.pem
   cp spare.pem /Volumes/<another encrypted disk>/spare.pem
   # before deleting, for each of the two: this must print the same text as its line above
   node -e 'const c=require("node:crypto"),f=require("node:fs");console.log(c.createPublicKey(f.readFileSync(process.argv[1])).export({format:"der",type:"spki"}).toString("base64"))' /Volumes/<encrypted disk>/person.pem
   ```

   Put the three public keys, the base64 part only, in `keys` of `desktop/src/data/update.json` (pull
   request). Then `rm release.pem person.pem spare.pem`. Never use the clipboard for a private key. With fewer
   than two keys pinned a release still goes out, without an update manifest: its notes say that this version does
   not tell about newer ones, and the copies already installed never will.
4. **Secrets of the environment** `desktop-release` (names only; never write a value anywhere else):
   `DESKTOP_UPDATE_SIGNING_KEY`, and for macOS `MACOS_CERTIFICATE_P12_BASE64`,
   `MACOS_CERTIFICATE_PASSWORD`, `APPLE_API_KEY_P8_BASE64`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID`.
5. **Repository variables** (not secrets): `DESKTOP_DEB_MAINTAINER` (`Name <public address>`, published
   in the package), `DESKTOP_RELEASE_MACOS` (`true` once the Apple secrets exist), `DESKTOP_ROLLOUT`
   (empty means 100), and for the Store `MSIX_IDENTITY_NAME`, `MSIX_PUBLISHER`,
   `MSIX_PUBLISHER_NAME` (copied from Partner Center).
6. **Privacy and security pages** for the app, linked from the download page.

## Apple and Windows facts that decide the steps

- A Developer ID certificate from Apple's current authority lasts one year. Choose the G2 Sub-CA; renew
  before it expires and try the new one first (up to five can exist).
  <https://developer.apple.com/help/account/certificates/create-developer-id-certificates/>
- Notarisation needs a **Team** key of the App Store Connect API: individual keys cannot use `notarytool`.
  <https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api>
- The app asks for one entitlement, `com.apple.security.cs.allow-jit`
  (`desktop/scripts/release/sign-mac.mjs`). Tried with an ad-hoc signature and the hardened runtime on
  macOS arm64, with library validation off only for that trial. Never tried with a real certificate.
- The Store number cannot start with 0 and has no pre-releases: `msix.mjs` turns `X.Y.Z-beta.N` into
  `(X+1).Y.(Z*100+N).0` and `X.Y.Z` into `(X+1).Y.(Z*100+99).0`.
- The icons and the Store's logos come from `brand/kit/app-icons/`, which `site/scripts/make-brand.mjs` makes. They
  are never drawn or changed in `desktop/`.

## Name, platforms, dry run

- The app's name is in `desktop/src/core/identity.mjs` (and repeated in `desktop/package.json`, held
  together by a test). The id `dev.federicocalo.emberdoor` names the bundle and the data folder and never
  changes after the first release. A new name also means updating the site page and release notes text.
- The first preview is for Linux and Windows (the Store), published together (maintainer, 2027-01-01).
  macOS comes later, after the Apple enrolment, and its signing is reviewed before the first signed build.
- A dry run (Actions, "Desktop app release", "Run workflow") makes the tag checks on a local tag it never
  pushes, and, once the environment has a reviewer, goes through the draft job up to the point where a
  release would be drafted. It signs only with a throwaway key and publishes nothing.

## Preconditions of each release

- The switches in `desktop/src/data/switches.json` are those meant for this release. With `engine` on, the maintainer
  has committed Anthropic's answer in `desktop/docs/anthropic-answer.json` (format in `desktop/README.md`): without it
  the job `guard` fails, in a dry run too. No agent writes that file. A developer's `desktop/out/switches.json` never
  counts, and packaging refuses to run while it is there.
- `main` is green (`Validate`, `Desktop app`).
- The Electron major in `desktop/package.json` is one of the latest three
  (<https://www.electronjs.org/docs/latest/tutorial/electron-timelines>). No script checks this yet.
- `FIRST_GOOD` in `desktop/src/core/emberdoor-version.mjs` is a plugin version that people can already install: the app
  asks for it by number.
- `node desktop/scripts/rehearse-update.mjs` exits 0. Exit 2 means nothing was measured: do not go on.
- The real integration guides and contributors file are on `main` (`npm run package -- --distribute`
  refuses the examples). A dry run does not need them.

## Steps

1. **Version and notes**, in a pull request: `version` in `desktop/package.json`, and
   `desktop/release-notes/X.Y.Z.en.md` and `.it.md` (plain text). A beta is `X.Y.Z-beta.N`. Merge when
   green.
2. **Tag the merged commit** (point of no return for the number):

   ```bash
   git fetch origin
   git tag -a desktop-vX.Y.Z -m "Emberdoor X.Y.Z" origin/main
   git push origin desktop-vX.Y.Z
   gh run list --repo fedcal/emberdoor --workflow desktop-release.yml --limit 3
   ```
3. **Approve** `sign-macos` (when macOS is in), then `draft`, in the run's page. Read the `guard` and
   `build` results before approving.
4. **Check the draft** on a computer that never had the app:

   ```bash
   gh release download desktop-vX.Y.Z --repo fedcal/emberdoor --dir check && cd check
   shasum -a 256 -c SHA256SUMS                  # Linux: sha256sum -c SHA256SUMS
   gh attestation verify <package> --repo fedcal/emberdoor \
     --signer-workflow fedcal/emberdoor/.github/workflows/desktop-release.yml
   ```

   Install and start each package. macOS: it opens with no warning beyond "downloaded from the
   internet", and `spctl --assess --type execute -vv "/Applications/Emberdoor.app"` says
   `Notarized Developer ID`. Linux: `sudo apt install ./emberdoor_X.Y.Z_amd64.deb`, and
   `ps aux | grep -- --no-sandbox` finds nothing of ours.
5. **Publish, by command.** The web form can mark a release as the latest of the repository:

   ```bash
   gh release edit desktop-vX.Y.Z --repo fedcal/emberdoor --draft=false --latest=false
   gh api repos/fedcal/emberdoor/releases/latest --jq .tag_name     # must still be a plugin tag, vA.B.C
   ```
6. **Offer it to installed apps.** Nothing happens until this is merged and Pages has deployed:

   ```bash
   gh release download desktop-vX.Y.Z --repo fedcal/emberdoor --pattern 'stable.json*' --dir site/public/desktop --clobber
   less site/public/desktop/stable.json          # read it: version, share, names, dates
   DESKTOP_UPDATE_SIGNING_KEY="$(cat /Volumes/<encrypted disk>/person.pem)" \
     node desktop/scripts/release/sign.mjs site/public/desktop/stable.json
   node desktop/scripts/release/sign.mjs --check site/public/desktop/stable.json   # exit 0
   ```

   The second signature is yours, and it is the one that counts: sign only what you have read and
   expected. With one signature the workflow `Desktop app` fails on the pull request: do
   not merge it. Installed apps would refuse the list too.

   **First list only: release notes `0.1.0-beta.1`, line 27.** The line "The Linux package does not tell you
   about newer versions yet: look at the releases page. The Microsoft Store updates the Store copy." stays
   until this step is done for the first time and the list is served. Only then, in a pull request, replace
   it with the wording the maintainer approved on 2027-01-02, and change the same line in the notes of the
   published GitHub release. It names the Linux package because the Store copy never looks; `version.mjs`
   refuses a sentence that says it of every copy:
   - EN: "The Linux package tells you when a newer version is listed, and downloads nothing: you get it from the releases page. The Microsoft Store updates the Store copy."
   - IT: "Il pacchetto per Linux ti avvisa quando nell’elenco c’è una versione nuova, e non scarica nulla: la prendi dalla pagina dei rilasci. La copia del Microsoft Store la aggiorna lo Store."

   Use `beta.json*` for a beta. Commit both files on a branch, open a pull request, check that only they
   changed, merge. Then `curl -s https://emberdoor.federicocalo.dev/desktop/stable.json | head -5`.
7. **See it arrive.** On a computer with the previous version: About, "Check now". The new version is
   found, downloaded and, on macOS, installed only after "Restart to update".
8. **The Store.** Do this before step 5, days ahead: the review is Microsoft's. Download the
   `store-windows` artefact of the run of the tag, add it to a new submission in Partner Center and choose
   **Don't publish this submission until I select Publish now**. At the moment of step 5, press
   **Publish now**. The Store signs it, reviews it and updates installed copies; the app's own updater is
   off there. The `draft` job does not wait for `windows-store`: look at it before approving.
   Microsoft says certification takes up to three business days (read 2027-01-01,
   <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process>):
   tag at least a week before a date.

   The description in the Store begins with this sentence (approved 2027-01-02): what the app needs is said first.
   - EN: "Checks and plugins need Claude Code, Node.js 22 or later and the Emberdoor plugins, none included; without them the app opens a project and fills in its delivery file."
   - IT: "Controlli e plugin richiedono Claude Code, Node.js 22 o successivo e i plugin di Emberdoor, non inclusi; senza, l’app apre il progetto e compila il file di consegna."

## Before Windows is in a release

- The repository variable `MSIX_IDENTITY_NAME` (`FedericoCal.Emberdoor`) is what switches Windows on in
  `desktop-release.yml`. Set it only before the tag that has to carry Windows: a Windows job that fails
  stops the whole release, Linux too.
- The release notes and the privacy page name Windows.
- Try the package: `git push origin <branch>:refs/heads/trial/store-package` (or "Run workflow" once the
  file is on `main`) runs `desktop-store-trial.yml`: MSIX with the real identity, installed with a
  certificate made and removed in the run, used, Windows App Certification Kit, uninstalled. Read
  `report.txt` in the artifact. The runner is a Windows Server, not Windows 11. Delete the trial branch after.

## Staged release

Set `DESKTOP_ROLLOUT` (for example `10`) before the tag. To widen it: run `desktop-manifest.yml` with
the channel and the new share, approve, download the artefact `manifest-<channel>` into
`site/public/desktop/`, add your signature as in step 6, pull request, merge. "Check now" reaches any share above 0.

## Keep the list of versions valid

Each manifest says until when it holds: 60 days from its signature. After that the app says that it cannot tell whether
there is a newer version. A release, a wider share and a withdrawal all start the 60 days again. **When 45 days pass
with none of them**, run `desktop-manifest.yml` with the share and the version empty, approve, add your signature and
merge as above. Do it for each channel that has a manifest: who follows the beta reads both, and one past its date is enough to
stop the check. Put the date in a calendar at every release: nothing reminds you.

## Rollback: a bad version

1. **Stop offering it** (minutes, the time of a pull request and a Pages deploy): run
   `desktop-manifest.yml` with `withdraw: X.Y.Z`, approve, add your signature as in step 6, merge. Apps that have not
   installed it delete the download. Apps that have it say that it was withdrawn.
2. **Mark the release**, never delete it or its tag:
   `gh release edit desktop-vX.Y.Z --repo fedcal/emberdoor --prerelease --latest=false` and add a first
   line to its notes saying that it is withdrawn and why. Do not describe an unfixed security defect.
3. **Publish the correction** as the next number. The updater never goes back to an earlier version.
4. **If the app no longer starts**, tell people, in the release notes and on the site: quit it, download
   the latest good package from the release page, and install it over the old one. By hand an earlier
   version can be installed too. Settings and projects stay: they are outside the app. A file written by
   a newer version is left untouched and not read by an older one.
5. Store: submit a higher version number; a submission cannot be replaced by a lower one.

## A key or certificate is lost or stolen

| What | Do |
|---|---|
| One update key lost | The other two still sign: use `spare` in its place, on your computer, with `sign.mjs` as in step 6. In the next release pin a new third key, and drop the lost one. |
| One update key stolen | Alone it signs nothing. If it is `release`, delete the secret at once. Check the account and the repository for access you did not give. Sign the next release with the other two, and pin a new key in the place of the stolen one. |
| Two update keys lost, or stolen | Lost: installed apps can never be updated by themselves. Stolen: until every installed app has the new keys, what protects it is only that the list is read from this repository's site. In both cases release with new pins and tell people to download it by hand. |
| Apple Developer ID stolen or misused | Ask Apple to revoke it (developer account, or <product-security@apple.com> if it was used for malware), make a new one, sign a new release. Revoking stops already distributed copies signed with it from being installed or, if Apple decides, from running: read Apple's page before asking. |
| App Store Connect API key stolen | Revoke it in App Store Connect and create a new one. |
| GitHub account or repository compromised | Treat every key in the environment as stolen. |

## Not being taken for malware

| What must be true | How it is checked, or the step |
|---|---|
| Every executable in a signed package is signed | macOS: `codesign --verify --deep --strict` and `spctl` in the workflow. Store: the Store signs the package. No other Windows package is published. |
| No packer, no obfuscation | The window is minified by the bundler and nothing else; the source is public. No step compresses or encrypts an executable. |
| Nothing starts with the computer, no hidden window, no service | `desktop/test/unit/boundaries.test.mjs` (no port, no link); no code calls `setLoginItemSettings`. |
| Writes only in its own folders and in the project the person chose | `desktop/scripts/prove.mjs` looks at what it left. |
| Product name, version, publisher and copyright are right | **Not automated.** Look at the file's properties in step 4. |
| Reproducible origin | Built by the workflow from the tag, with attestation, checksums and SBOM. |
| Scanned before publishing | Optional and by hand. A public multi-scanner makes the file visible to others: only ever upload a file that is about to be public. |
| A false positive is reported | Microsoft: <https://www.microsoft.com/en-us/wdsi/filesubmission> as software developer. Other vendors: each has its own form; answer the person who reports it with the checksum and the attestation command. |
| Nobody is told to switch a protection off | Review of the pages and release notes. |

## Known traps

- **GitHub's asset host.** Downloads are redirected to `release-assets.githubusercontent.com`
  (measured 2026-12-24). The app refuses any other host: if GitHub changes it, updates stop with
  "a place this app does not trust", and only a new release with the new host in `update.json` or a
  manual download fixes it.
- **Immutable releases**, if enabled, lock assets and tag at publication: attach everything to the draft.
- **A draft is invisible** to the app and to users; the manifest must not be merged before step 5.
- **The manifest's date** must move forward: an app refuses one older than it has seen. Do not restore an
  old file with `git revert`; use `desktop-manifest.yml`.
- **A first release** has no earlier installed copy: step 7 starts with the second.

## Definition of done

- [ ] Workflow green, both approvals given by the maintainer.
- [ ] Each package installed and started on a computer that never had it.
- [ ] Checksums and attestation verified from the downloaded files.
- [ ] Published with `--latest=false`; the repository's latest release is still a plugin one.
- [ ] The day on which the manifest has to be made again is in a calendar (45 days).
- [ ] Manifest merged and served; an earlier version found the update (from the second release).
- [ ] Release report: version, share, what is signed and what is not.
- [ ] First signed list only: line 27 of the notes of `0.1.0-beta.1` replaced as in step 6, after the list is served.
- [ ] This runbook updated, `lastVerified` set.

## Changelog

- 2026-12-24 - Written with the workflow and the updater. Nothing executed against GitHub or a vendor.
- 2026-12-24 - Dry run through the tag checks and the draft job; tag ruleset active; Linux only preview.
- 2026-12-24 - Added the signing facts, the keyless release and the version of the Store package.
- 2026-12-25 - Added the two switches and the file with Anthropic's answer. Not tried in a workflow run.
- 2027-01-01 - Linux and Windows together: step 8 sends to the Store ahead and holds the publication.
- 2027-01-01 - The Store package trial on GitHub's Windows; step 8 and what has to be true before Windows.
- 2027-01-02 - Step 6: the sentence by way of installing; the Store trial measures junctions and what programs the app starts leave behind.
- 2027-01-01 - Step 6 and the definition of done: line 27 of the first notes changes only after the first signed list is served.
- 2027-01-02 - Step 6: the sentences about newer versions are approved. Step 8: the first sentence of the description in the Store.
