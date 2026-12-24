# 0010. Build the desktop app with Electron, in its own directory, and decide only in a system dialog

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** maintainer (not yet decided; the weights below are the architect's assumption)
- **Decision class:** one-way door once installers are distributed (the app's identifier, its signing identity and its update channel stay with every installed copy). Until then, two-way.
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** before the first signed release, and whenever a release of Electron cannot be shipped within its support window

Numbers 0008 and 0009 are taken by records on branches not merged when this was written.

## Context

<!-- adr.v1: context -->

On 2026-12-24 the maintainer asked for a desktop application, distributed on Windows, macOS and
Linux, in which a person configures a project and its platforms, then sees the delivery cycle and
decides. Emberdoor today is a set of plugins and a Node command line. The cycle is specified
separately (ADR-0009, proposed).

Constraints treated as fixed (not decided here):

- **Integration only** (maintainer, 2026-12-24). The person connects their own accounts, plans and
  Claude access, and pays their providers. The app sells, hosts, meters and intermediates nothing.
  It holds the names of credentials, never their values. It says which protections need a paid plan
  of a platform, with a link to the provider's page and no price. It never shows an approval as
  enforcing when the platform does not enforce it.
- **The app is not the engine** (REQ-DELIV-055). A closed laptop stops no release.
- **Claude access** (S1, S2). The app offers no claude.ai login, and never collects, stores or
  passes on credentials. It opens the person's own, unmodified Claude Code.
- Everything under `plugins/` keeps zero runtime dependencies (fact-0002) and works without the app.
- Approving a production promotion is an act of a person that no model, page or link can trigger.
- No telemetry. WCAG 2.2 AA, English and Italian, from the first screen.

One part-time maintainer, 6 to 10 hours a week, keeps all of this.

**Robustness of the choice.** Both perturbations were run (below). The choice is a choice of values:
it holds only while "no program can approve" outweighs "little to maintain". That is why the status
is `proposed`.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A page, a model or a link asks for a production approval → decisions recorded without a person's answer in a system dialog = 0 | Security | 25 |
| D2 | The maintainer keeps the app alive in 6 to 10 hours a week → languages added to the repository = 0, forced runtime updates a year ≤ 3 | Maintainability | 20 |
| D3 | A person on any of the three systems installs it → sources needed = 1, other programs or terminal commands needed to start it = 0 | Flexibility | 15 |
| D4 | A change is pushed → systems on which the real window is driven by a test = 3 | Maintainability | 10 |
| D5 | A person uses only the keyboard or a screen reader → WCAG 2.2 AA violations a program can find = 0, rendering engines to check = 1 | Interaction capability | 10 |
| D6 | A person downloads it → download ≤ 40 MiB | Performance efficiency | 10 |
| D7 | Claude Code is not installed → parts of the app that stop working, beyond the checks that need it = 0 | Functional suitability | 10 |
| | | **Total** | **100** |

Compatibility, reliability and safety are at weight 0: the app keeps no state that another system
reads, and by constraint no release depends on it.

## Considered options

<!-- adr.v1: options[] -->

### Option A — Electron (proposed)

The app ships Chromium and Node.js. The main process is JavaScript; the window is sandboxed.

- **Pros:** the main process is the language, the test runner and the style already used here; one rendering engine on three systems; Playwright drives it; the system's own dialog is out of reach of the page.
- **Cons:** the largest download; a new major version every 8 weeks, with only the latest three supported (S3); Chromium's security updates reach people only if we ship them.
- **Cost:** build: the skeleton exists · run: nothing hosted; signing below · reverse: the window's HTML, CSS and JavaScript move unchanged; about 900 lines of the main side are rewritten.

### Option B — Tauri 2

The app uses the system's web view. The main process is Rust.

- **Pros:** much smaller; the web view is updated by the system on Windows and macOS; commands and permissions are declared in files; updates must be signed (S6).
- **Cons:** a second language in the repository; three rendering engines to check; on macOS no official WebDriver, only a third party's embedded server (S7); on Linux it needs the system's webkit2gtk 4.1.
- **Cost:** build: not estimated, and Rust is not on this machine · run: as A · reverse: the window moves unchanged; the Rust side is rewritten.

### Option C — A local page served by the command line, installable from the browser

`emberdoor desktop` starts a server on 127.0.0.1; Chrome, Edge and Safari can install the page (S8).

- **Pros:** nothing to package, sign or update; no dependency; close to the browser renderer planned in M66.
- **Cons:** the window is a web page, so an approval needs a second, non-web way to ask; a port is open to every program of the computer; Node.js and a terminal are needed to start it; Firefox installs it only with an extension.
- **Cost:** build: smaller than A · run: none · reverse: delete one command.

### Option D — Keep what exists: the command line and the platforms' own pages

- **Pros:** exists, tested on three systems, nothing to download. The real approval is already on the forge's page.
- **Cons:** a person who does not use a terminal is left out, and that person is why the app was asked for. A model with a shell can answer a question asked in a terminal.
- **Cost:** build: none · run: none · reverse: nothing to undo.

## Scoring

0 cannot meet the measure, 1 only with something else, 3 plausible and not measured, 4 shown by a
test or a primary source, 5 with headroom.

| Driver | Weight | A | B | C | D |
|---|---|---|---|---|---|
| D1 only a person decides | 25 | 4 | 3 | 1 | 1 |
| D2 upkeep | 20 | 3 | 3 | 4 | 5 |
| D3 one source, starts alone | 15 | 3 | 3 | 1 | 1 |
| D4 the real window is tested | 10 | 3 | 1 | 4 | 5 |
| D5 accessibility | 10 | 4 | 3 | 3 | 1 |
| D6 size | 10 | 0 | 3 | 5 | 5 |
| D7 without Claude Code | 10 | 4 | 3 | 1 | 1 |
| **Weighted total** | **100** | **315** | **280** | **250** | **260** |

Evidence for each 4 and 5. A: D1 `desktop/test/e2e/app.test.mjs`, "neither a script in the page nor
a cancelled dialog approves"; D5 axe-core, 0 violations in 16 combinations; D7 the end-to-end test without
Claude Code and Node.js. C: D2, D4, D6 no runtime is shipped, and Playwright drives browsers. D: D2,
D4, D6 `plugins/*/test`, run on three systems by `.github/workflows/validate.yml`. A has 3 on D3 and D4: the package and
the tests ran on macOS arm64 only. Three systems passing would make both a 4, and the total 340.

**Sensitivity.**

- *All the weight of D1 moved to D2:* D 360, C 325, A 290, B 280. **The winner changes.** If
  approvals need no protection from programs, the command line is the better product.
- *One point less for every 3:* A 270, D 260, C 240, B 190. A stays first, by less than 10%.
  Between those two the maintainer's request decides: D leaves out the people the app is for.
- *A fair handicap for B.* A was built and B was not, so A collects the 4s. If a Tauri prototype
  reached 4 on D1, D3, D6 and D7, B would score 340: more than A today, and a **tie** with A once
  three systems pass. A tie is decided by the cost to undo.
  Leaving A keeps the window and moves tested JavaScript; leaving B means first having written Rust.

## Decision outcome

<!-- adr.v1: decision -->

We will build the desktop app with Electron in a top-level `desktop/` directory with its own
lockfile and no runtime dependency, let the window only ask for a decision, and take the answer in a
dialog of the operating system that says whether any platform enforces it, because it is the only
option that keeps programs away from the decision without adding a language to the repository.

1. **Boundary.** Plugins never import from `desktop/`, and `desktop/` never imports from them. It
   runs the installed plugin's command line, with the person's own Node.js, and reads its output.
2. **Three layers.** `src/core` is plain Node, tested without Electron. `src/main` wires it to the
   system. `src/renderer` has no Node, no network and no HTML parsing; it reaches the app through one
   function and a fixed list of commands. The integration guides are data of `emberdoor-core`, copied in
   when the app is built, so the app and the site show the same text and the view works offline.
3. **Approval.** The page sends an id and a word. The dialog's text comes from the cycle, its default
   is Cancel, and a change while it is open cancels it. No port, link or argument can open a project
   or a dialog; the packaged app refuses debugger switches.
4. **Enforced or only noted.** The cycle names the platform that was seen to hold the release. Then the
   app takes no decision: it opens that platform's page, where a signed-in account decides. With no
   name the app says "Not enforced", its dialog offers "Note my approval", and the result is "Approval
   noted".
5. **A gap left open.** Until the delivery cycle's tenant file exists, the configuration is kept by
   the app, so REQ-DELIV-055 ("the same files as the command line") is not met yet. REQ-DESK-027 closes it.
6. **The cycle's data** comes through two functions, `read` and `decide`
   (`desktop/src/core/demo-cycle.mjs`). Today they return invented data, marked as a demo on the page,
   on each card and in the dialog.
7. **Repository rule to change.** `CLAUDE.md` allows `npm` only under `site/`. This decision needs
   `desktop/` added there; that edit is the maintainer's and was not made with this record.
8. **Claude Code** is opened by its documented link with the folder and no prompt (S9). Nothing is
   read from its files, and it is asked two questions: its version and its list of plugins.
9. **Agent activity**, when it comes, is read from the event stream of M66. There is no second one.

## Consequences

<!-- adr.v1: consequences -->

**Positive**

- D1: no command of the window decides; a test calls every one of them and finds the promotions still waiting.
- D2: no new language, and 0 runtime dependencies; 56 development packages, all from the npm registry.
- D4 and D5: the real window is driven by a test in 3 seconds on this machine, with the real `emberdoor doctor`.
- D7: configuration and approvals work with Claude Code and Node.js absent, and the page says what is missing.

**Negative**

- We accept Performance efficiency at 114 MiB to download and 258 MB on disk (macOS arm64, measured) in exchange for Security at zero decisions a program can take through the app, with no second language.
- We accept an obligation: ship an Electron update at least every 24 weeks, and sooner for a security fix. **This is the strongest argument against the choice.** A maintainer who stops for six months leaves people with an unsupported browser engine; with Tauri, Windows and macOS would keep updating theirs.
- The person recorded for a decision is the name of the computer's account. The app cannot verify it.
- `emberdoor doctor` has no `--json`, so its text is parsed. A new format shows as "could not be read", never as passed.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| Electron leaves support while installed copies stay on it | the major in `desktop/package.json` is not among the latest three | REQ-DESK-035: a scheduled check that fails | maintainer |
| A program running as the same person moves the mouse or replaces the app | a decision in the record with no matching approval on the forge | the forge's approval is the one that counts; the app says "Not enforced" | maintainer |
| Unsigned builds teach people to skip system warnings | anyone asks how to open an unsigned build | no public download before signing works | maintainer |
| Starting the person's Claude Code needs an agreement with Anthropic | the answer to the questions below | ask before distribution; the app works without it | maintainer, lawyer |

## What signed distribution needs

Read on 2026-12-24. Prices are here for the maintainer's decision, not in the app.

| System | What is needed | Who opens it, and the cost |
|---|---|---|
| macOS | Developer ID signature and notarisation. Without them a person must allow the app in System Settings (S10) | an Apple Developer account in a legal name, 99 USD a year (S11) |
| Windows, Store | an MSIX package, signed by Microsoft (S12) | a developer account, free. An individual account is only for people who do not act for a business |
| Windows, direct | Azure Artifact Signing, about 9.99 USD a month. **As an individual, only in the United States and Canada** | an individual in Italy cannot use it; a registered organisation in the EU can (S12) |
| Windows, direct | an OV certificate, 150 to 300 USD a year, on a hardware key or HSM (S12) | a certificate authority. An EV certificate no longer skips SmartScreen; reputation grows with downloads |
| Windows, direct | SignPath Foundation, free for open source that qualifies (S12) | an application; whether Emberdoor qualifies was not checked |
| Linux | no paid account. Ubuntu 24.04 needs a package that installs the sandbox helper or an AppArmor profile | nobody; the package format is open |
| Updates | update.electronjs.org serves macOS and Windows from public GitHub releases, signed on macOS; not Linux (S5) | nothing |

Electron's page and Microsoft's page disagree on whether an EV certificate is needed. Microsoft's is
the newer one (2026-11-10) and describes its own system.

## What a lawyer or Anthropic has to confirm

1. Does opening the person's own installed Claude Code count as "running Claude Code in your products
   or services", which requires the Commercial Terms (S1)?
2. Is a sentence such as "opens your Claude Code" acceptable in the app and on its page?
3. Is the existing name "Emberdoor for Claude Code" acceptable? The app does not use it, and no product
   name may carry Anthropic's names or logos.
4. What must the page say about the app not being made or endorsed by Anthropic?

## Fitness function

```bash
npm --prefix desktop test
```

It fails when a plugin and the app import each other, a runtime dependency appears, a second module
can decide, a shell or an HTML parser is used, the app opens a port or answers a link, or the dialog
stops saying "Not enforced". `npm --prefix desktop run package && node desktop/scripts/check-package.mjs`
fails when a built package loses its hardening.

## Validation

- **We were right if:** the workflow `desktop.yml` passes on three systems, and two consecutive
  Electron majors are adopted within 8 weeks of their release, in the maintainer's normal hours.
- **We were wrong if:** a supported major is missed, or testers do not install it because of its size.
- **Exit path if we are wrong:** before distribution, delete `desktop/` and its workflow. After it, publish a last version that says so. For Tauri, keep `src/renderer`,
  `src/locales` and the end-to-end cases, and rewrite `src/main` and `src/core`.

## Sources

All read on 2026-12-24.

| Id | What it supports | Where |
|---|---|---|
| S1 | login, credentials, unmodified binary, Commercial Terms, names | <https://code.claude.com/docs/en/legal-and-compliance> |
| S2 | no claude.ai login in third-party products unless approved | <https://code.claude.com/docs/en/agent-sdk/overview> |
| S3 | 8-week majors, the latest three supported | <https://www.electronjs.org/docs/latest/tutorial/electron-timelines> |
| S4 | version 45.8.2 and its archives: 115.6 to 151.3 MiB per system | <https://github.com/electron/electron/releases/tag/v45.8.2> |
| S5 | the free update service and its limits | <https://www.electronjs.org/docs/latest/tutorial/updates> |
| S6 | the updater's signature cannot be disabled | <https://v2.tauri.app/plugin/updater/> |
| S7 | WebDriver by system | <https://v2.tauri.app/develop/tests/webdriver/> |
| S8 | installing a page, by browser | <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable> |
| S9 | the `claude-cli://` link | <https://code.claude.com/docs/en/deep-links> |
| S10 | opening an app that is not notarised | <https://support.apple.com/en-us/102445> |
| S11 | the Apple Developer Program | <https://developer.apple.com/programs/enroll/> |
| S12 | code signing choices on Windows | <https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options> |

Tauri's documentation gives no figure for size; its score of 3 on D6 is not measured. Download sizes
of Windows and Linux packages of this app were not measured either.
