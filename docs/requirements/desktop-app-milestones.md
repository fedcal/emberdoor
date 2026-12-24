# Milestone proposal: the desktop app (2026-12-24)

A proposal in the format of [`ROADMAP.md`](../../ROADMAP.md). `DA-1` to `DA-6` are placeholders: the
roadmap's owner assigns numbers and order. Requirements: [`desktop-app.md`](desktop-app.md), cited as
`-001` for `REQ-DESK-001`. Architecture: [ADR-0010](../adr/0010-write-the-desktop-interface-in-react-native.md),
**proposed**. No effort was estimated.

| Slice | What a person can see | Depends on | Accounts the maintainer must open |
|---|---|---|---|
| DA-1 | a project, its checks and configuration, and a demo of approvals | ADR-0010 accepted | none |
| DA-2 | how to connect each platform, and what is connected | DA-1, the integration guides' file | none |
| DA-3 | the project's real file, the same as the command line's | DA-1, DC-1 | none |
| DA-4 | the real cycle, and the way to the page where an approval counts | DA-3, DC-2, DC-11 | none |
| DA-5 | a download that opens without a warning, and updates | DA-1, legal answers | **Apple; a Windows route** |
| DA-6 | which agents are working | M66 | none |

DC-11, in the proposal of the delivery cycle (branch `work/delivery-cycle`), is the contract
between the cycle and this app; DA-4 is the app's side of it.

#### DA-1 · A walking skeleton · target: unassigned

**Outcome.** By DA-1, one app opens a project and shows what is there, measured by the systems on
which the real window passes its test, moving from **0** to **3**. Today: 1, macOS arm64.

**Exit criteria:**

- [x] The end-to-end test passes on macOS arm64, and the package passes its checks there (-003, -006, -014, -016).
- [ ] `.github/workflows/desktop.yml` passes on Windows, macOS and Linux (-019).
- [x] `npm run prove` exits 0 on macOS arm64, with eleven pictures (-038).
- [x] The maintainer allows npm packages under `desktop/` (2026-12-24), and `CLAUDE.md` says so.
- [ ] ADR-0010 is accepted. React Native already is; the shell is not.
- [ ] The palette and the design of the screens are the ones the maintainer chose, taken in the theme file and the shared components only.
- [ ] A person does the three tasks with a screen reader, and the result is written down (-012).

**Carries:** -001 to -012, -014 to -020, -038 to -043.

#### DA-2 · Connect · target: unassigned

**Outcome.** By DA-2, a person connects a platform without leaving the app's guide, measured by the
platforms with a complete guide from the shared file, moving from **0** to **all those in the file**.

**Exit criteria:**

- [x] The reader takes the real shape of the shared file and refuses what it would not show (-023).
- [ ] The shared file is on the same branch, the app is built from it, and the fixture is no longer in the package (-023).
- [ ] The guides' text is reviewed by its owners.
- [ ] A test opens each guide in both languages with no network (-021, -022).
- [ ] The list of paid plans in the configuration comes from the same file, and `platform-limits.mjs` is deleted (-009).
- [ ] No platform is "connected" without a check that a test can make fail (-021).

**Carries:** -021 to -025.

#### DA-3 · The project's own file · target: unassigned

**Outcome.** By DA-3, app and command line share one configuration, measured by copies of it, moving
from **2** to **1**.

**Exit criteria:**

- [ ] `foundry doctor --json` exists, and the reader of prose is deleted (-013).
- [ ] A change made in the app shows its difference and passes `foundry delivery check` (-027).
- [ ] A program can be chosen by hand (-026).
- [ ] A person creates a project from the app without a terminal (-044).

**Carries:** -013, -026, -027, -044.

#### DA-4 · The real cycle · target: unassigned

**Outcome.** By DA-4, no invented data is left, measured by the words "Demo" shown on a real project,
moving from **every card** to **0**.

**Exit criteria:**

- [ ] The screens read recorded `--json` output of the cycle, and the words match it (-028).
- [ ] On a repository whose platform holds the release, the decision is taken on the platform and read back (-029).
- [ ] Two projects are opened one after the other, and nothing of the first is shown (-037).

**Carries:** -028, -029, -037.

#### DA-5 · Signed distribution · target: unassigned

**Outcome.** By DA-5, a person installs it without a workaround, measured by systems with a verified
installation on a computer that never had it, moving from **0** to **3**.

**The maintainer first:** the statement that Electron stays, or a trial of the same window in Tauri (ADR-0010); the legal answers (-036); an Apple Developer account; the Windows route. An
individual in Italy cannot use Azure Artifact Signing: what remains is a registered organisation, the
Store, a certificate, or SignPath Foundation.

**Exit criteria:**

- [ ] The three installations are written down, with system versions (-031, -032, -033).
- [ ] An update with a wrong signature is refused in a test (-034).
- [ ] The scheduled check fails on an unsupported Electron (-035).
- [ ] A runbook covers release, withdrawal and a lost signing key.

**If not met:** no public download. An unsigned one teaches people to skip warnings.

**Carries:** -031 to -036.

#### DA-6 · Agents at work · target: unassigned

**Outcome.** By DA-6, the app shows the activity M66 records, measured by event streams in Foundry,
staying at **1**.

**Exit criteria:**

- [ ] The same recorded session gives the same state in the app and in M66's page (-030).

**Carries:** -030.

## Not scheduled

A native app for Windows or macOS, and an app for a phone. The screens and the logic are ready to be tried
there, and nobody has tried. Until one is dated, React Native gives only the possibility.

## Upkeep, for as long as the app is distributed

A new major of Electron every 8 weeks, three supported: at least one update every 24 weeks, and one
for each security fix that concerns the app. If nobody can do this, withdraw the download.
