# 0010. Write the desktop interface once in React Native, and show it in one Electron window

<!-- adr.v1: number + title -->

- **Status:** accepted on 2026-12-24 by the maintainer, who chose React Native in Electron (D133, D149)
- **Date:** 2026-12-24
- **Deciders:** maintainer. The weights below are the architect's assumption
- **Decision class:** the screens and the shell can be changed until installers are distributed. After the first signed release it is a one-way door: the app's identifier, its signing identity and its update channel stay with every installed copy
- **Supersedes:** — (this text replaces an earlier proposal with the same number, which was never accepted: plain HTML in Electron)
- **Superseded by:** — (three points of the outcome change later, if ADR-0013 and ADR-0014 are accepted: see "What later records change")
- **Review by:** the first signed release

Written on 2026-12-24 and brought up to date on 2026-12-25, before it entered `main`. Numbers 0008 and 0011 were used by drafts on
branches and are not in this directory; the subject of 0011 is now in ADR-0014. ADR-0013 and ADR-0014 are on the branch
`work/app-tasks`, not merged. Measurements are of 2026-12-24, when no other date is given.

## Context

<!-- adr.v1: context -->

On 2026-12-24 the maintainer asked for a desktop application, distributed on Windows, macOS and
Linux, that takes a project from its analysis to production. The reason for an app, and not only the
command line that exists, is the **people who do not use a terminal**: they configure a project, see
its delivery cycle, and learn what waits for them.

The same day the maintainer chose React Native, **"to be more open to any change"**: a native build
for Windows or macOS, or an app for a phone, has to be possible later without writing the screens again.

**What React Native offers for desktops today** (S13, documentation of version 0.89, updated 2026-12-09).
macOS and Windows are listed as partner platforms. For Linux the page lists only a community platform,
React Native Skia, which "currently supports Linux and macOS". The web is a community platform too. The
versions move at different speeds (npm, 2026-12-24): React Native 0.89.1, Windows 0.85.4, macOS 0.83.2,
web 0.22.0. So there is no single native way to all three desktops, and something has to show the
screens on Linux.

Constraints treated as fixed (not decided here):

- **Integration only** (maintainer, 2026-12-24). The person connects their own accounts, plans and
  Claude access, and pays their providers. The app sells, hosts, meters and intermediates nothing.
  It holds the names of credentials, never their values. It says which protections need a paid plan
  of a platform, with a link to the provider's page and no price. It never shows an approval as
  enforcing when the platform does not enforce it.
- **The app is not the engine** (REQ-DELIV-055). A closed laptop stops no release.
- **Claude access** (S1, S2). The app offers no claude.ai login, and never collects, stores or
  passes on credentials. It opens the person's own, unmodified Claude Code.
- Everything under `plugins/` keeps zero runtime dependencies (fact-0002) and works without the app. **npm packages
  are allowed inside `desktop/`: decided by the maintainer on 2026-12-24 (D137).** Each one still needs its reason, its
  licence and a look at its health.
- Approving a production promotion is an act of a person that no model, page or link can trigger.
- No telemetry. WCAG 2.2 AA, English and Italian, from the first screen.

One part-time maintainer, 6 to 10 hours a week, keeps all of this.

**Robustness of the choice.** Both perturbations were run (below), and both change the winner. React
Native is a choice of **values**, made by the person who can make it. Electron does **not** win on points:
it was chosen because it is built and tested, and because leaving it is cheap until the
first signed release. The maintainer then confirmed it (D149).

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A person who does not use a terminal installs the app on any of the three systems and opens a project → commands typed in a terminal = 0, versions of the app to choose from = 1 per system | Interaction capability | 25 |
| D2 | The maintainer keeps the app alive in 6 to 10 hours a week → languages added to the repository = 0, forced runtime updates a year ≤ 3 | Maintainability | 20 |
| D3 | A native Windows or macOS build, or a phone app, is wanted → screens written again = 0, adapters to add = 1 per platform | Flexibility | 20 |
| D4 | A change is pushed → systems on which the real window is driven by a test = 3 | Maintainability | 10 |
| D5 | A person uses only the keyboard or a screen reader → WCAG 2.2 AA violations a program can find = 0 | Interaction capability | 10 |
| D6 | A person downloads it → download ≤ 40 MiB | Performance efficiency | 10 |
| D7 | A page, a model or a link asks for an approval → decisions noted without a person's answer = 0 | Security | 5 |
| | | **Total** | **100** |

D7 weighs little on purpose. An approval that counts is given on the platform's page, by a signed-in
account, and every option can open that page. What the app itself notes is only a note. In the earlier
proposal this driver had a quarter of the weight and decided the result; it should not have.

Functional suitability, compatibility, reliability and safety are at weight 0: every option can do the
same tasks, the app keeps no state that another system reads, and by constraint no release depends on it.

## Considered options

<!-- adr.v1: options[] -->

### Option A — React Native screens, shown by react-native-web in one Electron window (chosen)

- **Pros:** one set of screens; one window to test on three systems; the main process is the language and the test runner already used here; the system's own dialog is out of reach of the page.
- **Cons:** the largest download; react-native-web is a community platform, so the desktop depends on it; Chromium's fixes reach people only if we ship them.
- **Cost:** build: done for the first slice · run: nothing hosted; signing below · reverse: to another shell, the screens, the logic and the texts stay, and `src/main`, `src/preload` and `src/computer` are written again.

### Option B — React Native for Windows and for macOS, and something else for Linux

- **Pros:** native controls, menus and accessibility on two systems; no browser engine to update there.
- **Cons:** three builds, with Visual Studio and Xcode; the two platforms follow React Native 0.85 and 0.83 while the core is at 0.89; Linux still needs A, C or a community platform, so this is A **plus** two builds.
- **Cost:** build: not tried, not estimated · run: signing, as A · reverse: remove the adapters; the screens stay.

### Option C — The same screens in Tauri 2

The app uses the system's web view. The main process is Rust.

- **Pros:** much smaller; the system updates the web view on Windows and macOS; updates must be signed (S6).
- **Cons:** a second language in the repository; three rendering engines to check; on Linux it needs the system's webkit2gtk 4.1.
- **Cost:** build: not tried · run: signing, as A · reverse: the screens stay; the Rust side is written again.

### Option D — Keep what exists: plain HTML in Electron (commit `2773a43`)

- **Pros:** built, tested and reviewed; no package inside the window.
- **Cons:** a native build or a phone app would need every screen written again.
- **Cost:** build: none · run: signing, as A · reverse: write the screens again.

### Option E — Keep what exists: the command line and the platforms' own pages

- **Pros:** exists, tested on three systems, nothing to download. The approval that counts is already on the platform's page.
- **Cons:** the people this app is for are left out.
- **Cost:** build: none · run: none · reverse: nothing to undo.

### Option F — The same screens as a local page, served by the command line

- **Pros:** nothing to package, sign or update; Chrome, Edge and Safari can install the page (S8).
- **Cons:** a terminal is needed to start it, and Node.js has to be installed first; a port is open to every program of the computer.
- **Cost:** build: smaller than A · run: none · reverse: delete one command.

An **extension for an editor** was considered and not scored: it needs an editor for programmers, and the
people of D1 have none.

## Scoring

0 cannot meet the measure, 1 only with something else, 3 plausible and not measured, 4 shown by a
test or a primary source, 5 with headroom.

| Driver | Weight | A | B | C | D | E | F |
|---|---|---|---|---|---|---|---|
| D1 no terminal | 25 | 3 | 3 | 3 | 3 | 0 | 1 |
| D2 upkeep | 20 | 3 | 1 | 3 | 3 | 5 | 4 |
| D3 open to other platforms | 20 | 3 | 4 | 3 | 0 | 0 | 3 |
| D4 the real window is tested | 10 | 3 | 1 | 3 | 3 | 5 | 4 |
| D5 accessibility | 10 | 4 | 3 | 3 | 4 | 1 | 3 |
| D6 size | 10 | 0 | 3 | 3 | 0 | 5 | 5 |
| D7 only a person decides | 5 | 4 | 3 | 3 | 4 | 3 | 3 |
| **Weighted total** | **100** | **285** | **260** | **300** | **225** | **225** | **300** |

Evidence for each 4 and 5. A and D: D5 axe-core, 0 violations in 24 combinations of page, language and
theme; D7 `desktop/test/unit/wiring.test.mjs`. B: D3, S13. E: D2, D4 and D6, `plugins/*/test`, run on
three systems by `.github/workflows/validate.yml`. F: D2, D4 and D6, no runtime is shipped, and Playwright
drives browsers. C has 3 on D4 because Tauri's page documents a way to drive the window on each system,
on macOS through a third party's embedded server (S7); it was not tried. A has 3 on D3 because the screens
are drawn in a test with no browser, on a stand-in with React Native's names, but no native build was made.

**How to read it.**

- *A, C and F are within 10%: a tie.* F fails D1, the reason for having an app. Between A and C the cost to
  undo decides: A is built and tested, and going from A to C keeps the screens. C was not beaten; it was not tried.
- *Without D3* (that weight at zero) A has 225 and D has 225: **React Native adds nothing** if no other
  platform ever comes. That is exactly what the maintainer decided to pay for.

**Sensitivity.**

- *All the weight of D1 moved to D2:* F 375, E 350, C 300, A 285, D 225, B 210. **The winner changes.** If
  everybody used a terminal, no app would be needed.
- *One point less for every 3:* F 265, E 220, A 210, B 210, C 200, D 170. **The winner changes**: the scores of
  the three real candidates rest on things nobody has measured. The maintainer confirmed A without that trial (D149).

## Decision outcome

<!-- adr.v1: decision -->

We will write the interface once, in React Native components that know no browser, no Electron and no
Node.js, and show it on Windows, macOS and Linux through react-native-web in one Electron window, because
the maintainer wants other platforms to stay possible without writing the screens again, and because one
window is the only way to all three desktops that is built and tested today.

1. **Layers with one direction, and one adapter for each platform.** `src/core` and `src/locales` are logic and texts
   without any platform, and import nothing outside themselves. `src/services` is what the app remembers, behind a port. `src/ui` is the screens, in React Native only. `src/web` is the adapter for this window.
   A new platform adds an adapter with the parts listed in `src/ui/platform.mjs`. `src/computer` (files and
   programs, in Node.js) and `src/main` (Electron) are the desktop's own side.
2. **No second adapter is scheduled.** Only the one in the tests exists. Until a real one is dated, the
   layers cost something and return nothing but the option.
3. **Boundary.** Plugins never import from `desktop/`, and `desktop/` never imports from them. It
   runs the installed plugin's command line, with the person's own Node.js, and reads its output.
4. **What the content policy had to allow.** react-native-web puts its rules in a style block. The policy
   allows the hash of a block **with nothing in it**, and the rules are added through the CSSOM. Blocks with text
   and `style` attributes are still refused, and nothing changed for scripts.
5. **Approval.** The page sends an id and a word. The dialog of the system shows the cycle's own data, its
   default is Cancel, and a change while it is open cancels it. The commands of the window are not given the
   function that decides.
6. **Enforced or only noted.** The cycle names the platform that was seen to hold the release. Then the
   app takes no decision: it opens that platform's page. With no name the app says "Not enforced", and the
   result is "Approval noted". The app does not compare the person with who asked or who may approve: it knows
   an account of this computer, not an account of the platform.
7. **Fields that cannot hold a secret.** A credential is a place chosen from a list and a name in a strict
   form; an address has no user, query or fragment; a channel is a name. A detector of known shapes is a
   second barrier, and the page says that it is no guarantee.
8. **Data behind one port, in files.** See "Where data is kept".
9. **Platforms, places for credentials, languages, themes and environments are data.** A new platform is one entry
   and its texts. An environment has any name, and there can be any number of them.
10. **One configuration.** The app writes the project's own delivery file, `.emberdoor/delivery.json`, after showing the difference and
    asking in a dialog of the system. It keeps no copy (REQ-DESK-027). At first it kept the configuration itself.
11. **The cycle's data** is what the project's file says and, when the person asks, what GitHub says, read through that person's own
    `gh`. The output of the delivery cycle is not read yet (M169). Invented data is shown only in an example that a person opens, marked as
    such on every page and in the dialog.
12. **Claude Code** is opened by its documented link with the folder and no prompt (S9). Nothing is
    read from its files, and it is asked two questions: its version and its list of plugins.
13. **Agent activity**, when it comes, is read from the event stream of M66. There is no second one.

## Where data is kept

The app keeps the person's settings, the size and place of its window and a list of the last 200 operations. They are
JSON files, readable by the person only, written whole or not at all. The rest of the app knows only the port in
`src/services/records.mjs`: read, write, remove, list and subscribe. The files and a store in memory pass the same tests.
A document has a format number. An older one is brought forward when it is read; one from a newer app is left untouched.
`list` and `subscribe` have no user in the app yet: they are there because a cache needs them.

**No database now**, because nothing is searched and nothing is large. SQLite would come in as a second store when one of
these is measured: a collection the app has to search or sort holds more than 1,000 documents, or showing one takes
more than 200 ms. The history of the delivery cycle is the likely first. It would be a **cache that can be deleted and built again**
from the cycle, and it would never hold a credential. No package would be needed: Electron 45.8.2 contains Node.js
24.24.0, whose `node:sqlite` opened a database with SQLite 3.54.1 here. Node.js calls that module a
release candidate (S15), so its interface may still change.

## Electron stays: what was asked, and answered

The first text of this record asked for one of two things before the first signed release: a small trial of the same window in Tauri, or the
maintainer's statement that Electron stays, knowing that no trial compared them. The maintainer confirmed Electron on 2026-12-24 (D149). **No trial
of Tauri was made.** After the first signed release the identifier and the update channel stay for good.

## What later records change

Both are proposed, on the branch `work/app-tasks`. Nothing of them is in the first preview, and until they are accepted this record holds as it is.

| Here | What takes its place | Where |
|---|---|---|
| Outcome, 5 and 6: where the platform holds the release the app takes no decision, and opens its page | the person approves in the app, which sends the answer with that person's account and reads it back. The dialog of the system, its default and the words "Not enforced" stay | ADR-0013, from D163 |
| Outcome, 12: Claude Code is only opened by its link | the app also starts the person's own Claude Code, unmodified, and shows its work in the window. The link stays as the second way. Off in every published version until Anthropic has answered (Q203) | ADR-0014, from D159 |
| Outcome, 13: agent activity comes from the event stream of M66 | true for sessions started outside the app. Those that the app starts are read from their own output | ADR-0014, from D158 |

## Consequences

<!-- adr.v1: consequences -->

**Positive**

- D1: a person opens a project, connects a platform, configures and sees what waits with 0 commands typed. Shown on macOS arm64 and, since, on Ubuntu 24.04.
- D3: 0 of the screens name a browser, Electron or Node.js, and a test draws all of them without a browser.
- D5: axe-core finds 0 problems in 24 combinations; nothing covers the focused control at 100% and 200%.
- D7: every command of the window was called in a test with all that a decision needs, and 0 promotions were decided.

**Negative**

- We accept Performance efficiency at 114.8 MiB to download and 258 MiB on disk (macOS arm64, measured; 114.4 MiB before React Native) in exchange for Flexibility at 0 screens to write again for another platform.
- **The strongest argument against the app:** where an approval counts, it is given on the platform's page. For people who use a terminal, the command line does the same with nothing to download or update, and it scores better as soon as D1 loses its weight.
- **The strongest argument against React Native:** its value is an option that nobody has dated. Until a second platform is built, it adds seven packages to the window and a layer to learn, and the desktop depends on a community platform.
- We accept an obligation. Electron supports the latest three majors, a new one every 8 weeks, so a version lives about 24 weeks. That is the end of support, not the pace of work: line 45 alone had eight stable releases between 24 November and 18 December 2026 (S4), and only the newest of a line is supported. How many of them fix a security defect was not checked. The window shows only its own pages, which lowers the risk and does not remove it.
- The person noted for a decision is the name of the computer's account. The app cannot verify it.
- `emberdoor doctor` has no `--json`, so its text is parsed. A new format shows as "could not be read", never as passed.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| No second platform ever comes, and the layers were paid for nothing | the first signed release ships with no dated second adapter | say so in the review of this record; the screens stay useful as they are | maintainer |
| react-native-web stops following React or React Native | no release in 6 months, or its accepted React versions exclude the current one | the screens use a small, tested set of parts; another web renderer needs only `src/web` | maintainer |
| Electron leaves support while installed copies stay on it | the major in `desktop/package.json` is not among the latest three | REQ-DESK-035: a scheduled check that fails | maintainer |
| A program running as the same person moves the mouse or replaces the app | a decision in the record with no matching approval on the platform | the platform's approval is the one that counts; the app says "Not enforced" | maintainer |
| Unsigned builds teach people to skip system warnings | anyone asks how to open an unsigned build | no unsigned download for macOS or Windows. The first preview is for Linux only (D150) | maintainer |
| Starting the person's Claude Code needs an agreement with Anthropic | the answer to the questions below | ask before distribution; the app works without it | maintainer |

## What would make us change

- **The technology:** the first native build shows that a screen has to be written again, or react-native-web has no release for 6 months.
- **The shell:** an Electron major is missed once; or somebody shows the same window in Tauri passing the same end-to-end test on three systems at a third of the size or less, before the first signed release.
- **The app itself:** the people who try it use the platforms' pages and the command line instead.

## What signed distribution needs

Read on 2026-12-24. Prices are here for the maintainer's decision, not in the app. The enrolment with Apple comes later (D150).

| System | What is needed | Who opens it, and the cost |
|---|---|---|
| macOS | Developer ID signature and notarisation. Without them a person must allow the app in System Settings (S10) | an Apple Developer account in a legal name, 99 USD a year (S11) |
| Windows, Store | an MSIX package, signed by Microsoft (S12) | a developer account, free. An individual account is only for people who do not act for a business |
| Windows, direct | Azure Artifact Signing, about 9.99 USD a month. **As an individual, only in the United States and Canada** | an individual elsewhere cannot use it; a registered organisation in the EU can (S12) |
| Windows, direct | an OV certificate, 150 to 300 USD a year, on a hardware key or HSM (S12) | a certificate authority. An EV certificate no longer skips SmartScreen; reputation grows with downloads |
| Windows, direct | SignPath Foundation, free for open source that qualifies (S12) | an application; whether Emberdoor qualifies was not checked |
| Linux | no paid account. Ubuntu 24.04 needs a package that installs the sandbox helper or an AppArmor profile | nobody; the package format is open |
| Updates | update.electronjs.org serves macOS and Windows from public GitHub releases, signed on macOS; not Linux (S5) | nothing |

Electron's page and Microsoft's page disagree on whether an EV certificate is needed. Microsoft's is
the newer one (2026-11-10) and describes its own system.

## What is still to be confirmed before a public download

Questions for Anthropic or for a legal opinion (REQ-DESK-036, Q196). They were answered on 2026-12-31, below.

1. Does opening the person's own installed Claude Code count as "running Claude Code in your products
   or services", which requires the Commercial Terms (S1)?
2. Is a sentence such as "opens your Claude Code" acceptable in the app and on its page?
3. Is the existing name "Emberdoor for Claude Code" acceptable? The app does not use it, and no product
   name may carry Anthropic's names or logos.
4. What must the page say about the app not being made or endorsed by Anthropic?

### Answers

Given by a lawyer on 2026-12-31, as reported by the maintainer.

1. Approved as it is: there is no need to accept the Commercial Terms.
2. Approved as it is: the sentence "opens your Claude Code" stays.
3. Approved as it is: the name "Emberdoor for Claude Code" stays.
4. Approved as it is: the text about the app not being made or endorsed by Anthropic stays.

The facts put to the lawyer were these. A button opens the person's own Claude Code. The app starts `claude` only for `--version` and
`plugin list --json`. It sends no message to Claude and receives none.

**The answer does not cover the newer parts of the app (the engine, the tasks and the agents), which go beyond those facts.** They stay
switched off in the preview. A second question to the lawyer must describe at least:

- that the app starts a session of the person's own Claude Code on a task, and gives it what to do;
- that it receives what the session reports and shows it, including the conversation and the agents at work;
- that the person writes to the session, stops it, resumes it and answers its requests for leave from the app;
- that the program signs in by itself with the person's account, what the app sees of that, and the spending limit;
- what the app writes on the task platforms and in the repository for a task;
- the sentences and names the app and its page use for all of this.

## Fitness function

```bash
npm --prefix desktop test
```

It fails when a screen names a browser, Electron or Node.js or uses a package other than React and React
Native; when a screen cannot be drawn without a browser; when a plugin and the app import each other; when a
runtime dependency appears; when a screen names a platform, or a layer imports another it may not; when the commands are given the function that decides, or one of them decides; when a
message from another window is answered; when a child program gets a variable that is not on the list; when a
shell or an HTML parser is used.

Two protections exist only in the running app, and `npm --prefix desktop run test:e2e` fails without them: the
session that stops every request and permission, and the sender check in the main process. Each was removed
alone to see its test fail. `npm --prefix desktop run package && node desktop/scripts/check-package.mjs` fails
when a built package loses its fuses, accepts a switch, or holds a file that is not on the list. What else can go wrong
is in the threat model of the app, `desktop/docs/threat-model.md`.

## Validation

- **We were right if:** the workflow `desktop.yml` passes on three systems; two consecutive Electron majors
  are adopted within 8 weeks of their release, in the maintainer's normal hours; and the first native build
  changes no file of `src/ui`.
- **We were wrong if:** a supported major is missed, testers do not install it because of its size, or no
  second platform is dated a year after the first signed release.
- **Exit path if we are wrong:** before distribution, delete `desktop/` and its workflow. After it, publish a
  last version that says so. For another shell, keep `src/core`, `src/locales`, `src/ui`, `src/web` and the
  end-to-end cases, and write `src/main`, `src/preload` and `src/computer` again.

## Sources

All read on 2026-12-24.

| Id | What it supports | Where |
|---|---|---|
| S1 | login, credentials, unmodified binary, Commercial Terms, names | <https://code.claude.com/docs/en/legal-and-compliance> |
| S2 | no claude.ai login in third-party products unless approved | <https://code.claude.com/docs/en/agent-sdk/overview> |
| S3 | 8-week majors, the latest three supported | <https://www.electronjs.org/docs/latest/tutorial/electron-timelines> |
| S4 | version 45.8.2, its archives (115.6 to 151.3 MiB per system), and the releases of line 45 | <https://github.com/electron/electron/releases/tag/v45.8.2> |
| S5 | the free update service and its limits | <https://www.electronjs.org/docs/latest/tutorial/updates> |
| S6 | the updater's signature cannot be disabled | <https://v2.tauri.app/plugin/updater/> |
| S7 | WebDriver by system | <https://v2.tauri.app/develop/tests/webdriver/> |
| S8 | installing a page, by browser | <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable> |
| S9 | the `claude-cli://` link | <https://code.claude.com/docs/en/deep-links> |
| S10 | opening an app that is not notarised | <https://support.apple.com/en-us/102445> |
| S11 | the Apple Developer Program | <https://developer.apple.com/programs/enroll/> |
| S12 | code signing choices on Windows | <https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options> |
| S13 | React Native's platforms for macOS, Windows, Linux and the web | <https://reactnative.dev/docs/out-of-tree-platforms> |
| S14 | versions of the packages, read from the registry | <https://www.npmjs.com/package/react-native>, and the same for react-native-windows, react-native-macos, react-native-web |
| S15 | the state of `node:sqlite` in Node.js 24.24.0 | <https://nodejs.org/docs/latest-v24.x/api/sqlite.html> |

Tauri's documentation gives no figure for size; its score of 3 on D6 is not measured. Download sizes
of Windows and Linux packages of this app were not measured either.
