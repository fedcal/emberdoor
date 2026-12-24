# Threat model: the desktop app, walking skeleton (2026-12-24)

What is protected: the person's decision on a promotion, their credentials, their files, and their
access to Claude. Out of scope: an attacker who already has administrator rights.

## Boundaries

```mermaid
flowchart LR
  person((Person)) -->|answers| dialog[System dialog]
  page[Window: sandboxed page] -->|asks: one function, a fixed list| main[Main process]
  main -->|says that something changed: a name and a number| page
  main --> dialog
  main -->|fixed arguments, no shell| tools[node and claude of the person]
  main -->|GET only, in the home folder, when a person asks| gh[gh of the person, with its own sign-in]
  gh --> github[github.com]
  tools --> project[(Project folder)]
  main --> data[(App data)]
  main -->|https address from our own list| browser[System browser]
  main -->|updater: three hosts, its own session| releases[This repository's site and releases]
```

The project folder is untrusted: it can come from anyone. The page is treated as untrusted too.

## Threats

| Id | Threat | What stops it | Test |
|---|---|---|---|
| T1 | **A program running as the same person** moves the mouse, or replaces the app, and approves | **Nothing in the app can.** The app says "Not enforced" and notes the decision; for production the forge's own approval, by a signed-in account, is the one that counts | the e2e test finds "not enforced" on each card |
| T2 | A script in the page approves | the page can only ask; the answer comes from a system dialog whose default is Cancel. The commands are not given the function that decides, and refuse to be made with it | `wiring.test.mjs` "no command decides"; `commands.test.mjs` "cannot be made with a cycle that can decide"; e2e "neither a script in the page…" |
| T3 | A link, an argument or a second start opens a project or an approval | no link is registered, no port is open, arguments of a second start are ignored | `boundaries.test.mjs` "listens on no port" |
| T4 | Another program drives the window through a debugger port | the packaged app accepts no argument at all but its own check, compared letter by letter, and leaves with code 3 for any other; the inspector fuse is off. **Left over:** Chromium may open the port for the moment before the app leaves | `shell.test.mjs`; `check-package.mjs` |
| T5 | What the person reads changes while the dialog is open | the revision is compared after the answer | `approvals.test.mjs` |
| T6 | Text from a project or the doctor becomes code in the page | text is inserted as text; Trusted Types and the content security policy refuse the rest. What is not seen, or turns the text around, is shown as a mark, and our own guides cannot hold it | `boundaries.test.mjs`; `doctor-output.test.mjs`; `guides.test.mjs`; e2e "html: blocked" |
| T7 | An opened project gets its own code run | the doctor comes only from Claude Code's plugin directory, compared after links are resolved, and only from a plugin that is turned on and comes from our marketplace. **Left over:** another marketplace can take the same name; `claude plugin list` runs in the project folder, and what the person's own Claude Code reads there is its own behaviour | `locate.test.mjs` |
| T8 | Input becomes a shell command, or a program is found in the wrong place | programs start by their full path, with a fixed argument list and no shell; only absolute folders of PATH are searched and passed on; the only shell line is a constant that asks for two variables; `claude.cmd` is never started. **Left over:** not tried on Windows | `boundaries.test.mjs`, `locate.test.mjs`, `environment.test.mjs` |
| T9 | A secret typed by mistake is saved, shown or logged | no field can hold one: a credential is a place from a list and a name in a strict form, an address has no user, query or fragment, a channel is no address. A detector of known shapes is the second barrier. The value is not repeated in the error, and the log has codes only. **Left over:** a secret made of plain words with separators | `secrets.test.mjs` "no real credential fits in any field"; `wiring.test.mjs` "nothing of what was typed"; `form.test.mjs` "no credential reaches the window, and none reaches the disk" |
| T10 | The app's own environment leaks keys to child programs | an allow-list of variables | `environment.test.mjs`; e2e "are given no token of the app" |
| T11 | The page sends data out | the session cancels every request that is not the app's own page, and every permission; `default-src 'none'`. Under that, its proxy is one that is never there, WebRTC may use only that proxy, and no name is looked up but the three of the updater (T20) | e2e "cannot reach the network"; `network.test.mjs`, with a window that is not protected beside it; `npm run prove` plants a request and has to see it stopped |
| T12 | A look-alike address is opened in the browser | the page gives an id, never an address; addresses are https, and come from the app's own lists, from the cycle or from the project's delivery file. An address of that file is opened as it was when it was shown, for that project only, and it may also be on this computer (`http://localhost`). The host of a release's page is shown beside its button, with a warning when it is not the host of the project's repository. An address of the delivery file is shown as the one that really opens, and a site whose name has letters that can look like others is marked | `commands.test.mjs` "a page is opened by its id"; `about.test.mjs`; `delivery-file.test.mjs` |
| T13 | The app is changed after it is built | the archive's hash is checked at start on macOS and Windows; **Linux does not check it**. **Left over:** builds are unsigned, so nothing proves who made them. The preview for Linux is a public download all the same, and the release page says so. For macOS and Windows there is no public download until they are signed. Only files that git has, and those that the build makes, go inside | `check-package.mjs` reads the fuse, not a tampered archive, and looks for files that nobody committed |
| T14 | A dependency carries hostile code | seven packages are inside the window, all MIT, pinned with checksums, built in and never installed at run time. The rest only build. Install scripts do not run, and a known vulnerability of high severity stops the workflow. **Left over:** Electron itself is trusted | `licences.mjs --check`, `npm run vulnerabilities` |
| T15 | Another window with the same page and bridge gives commands | the main process answers its own window only | `wiring.test.mjs` "a message from anywhere else"; e2e "a message from another window is refused" |
| T16 | The files of the app are read or damaged | on macOS and Linux only the person can read them; on Windows they have the protection of the person's own folder. What cannot be read whole is kept beside the new one, one from a newer app is not touched. **Left over:** a program running as the same person can read and change them | `data-store.test.mjs` |
| T17 | The app asks the system for more than it needs | on macOS the texts that ask for camera, microphone and Bluetooth are taken out of the package | `check-package.mjs` |
| T18 | A script in the page uses the size of the window to deceive: full screen, or a zoom that hides something | it can ask only for the eight zooms and for full screen on or off; anything else is refused in the main process. A copy of a system dialog drawn in full screen decides nothing, as in T2. **Left over:** it can look like one | `window.test.mjs` "anything else is refused"; e2e "a value outside the list is refused" |
| T19 | A project's file makes the app read something else, or pretends to be the app | one file is read, by a fixed name, only when it is a plain file inside the project and not over 256 KiB. A file that is wrong in part shows nothing. Its texts are cleaned, and the page says that the app has not checked them. What may be a credential in it is taken out before it is sent to the window. Longer lists than a page can draw are counted and not sent; a page that ends all the same is opened again, up to three times in a minute. **Left over:** a password that looks like a word, in a place that no field shows and under a name that says nothing, is shown when it is near a change | `delivery-file.test.mjs`, `covered.test.mjs`, `too-many.test.mjs`; e2e `hostile.test.mjs` |
| T20 | A newer version is offered that is not ours, or an older one is put back | the list of versions is read only when it carries a signature of a key built into the app; the package must match its size and SHA-256; an older list, a future one and another host are refused. A build without a key or a release mark looks for nothing, and one that cannot be signed yet only says that there is a newer version. **Left over:** the hosts see an internet address and the time. The step of the system that installs was never tried | `update-*.test.mjs`, `updater.test.mjs`, `scripts/rehearse-update.mjs`; e2e "only the names of the updater can be looked up" |
| T21 | The page asks without end: pages in the browser, dialogs, or a request that is long to read | five of each kind in ten seconds, for all parts together: pages, starts of Claude Code, folder dialogs, questions about an approval, questions before a file is written; a request is small and of plain things, and is measured before it is read; the page cannot open a box of its own | `limit.test.mjs`; e2e "the page can show no box" |
| T22 | The app writes something in a project that the person did not see, or in another project | the window sends what was typed, never a text to write; the difference is made on the computer's side and written once, after a system dialog whose default is Cancel. Each request names the project on the page, and is refused when another one is open, also after the dialog. The file is compared byte for byte just before it is replaced; a link is refused. **Left over:** an editor that saves in the instant between that comparison and the replacement loses its change | `form.test.mjs`; `delivery-writer.test.mjs`; `state-folder.test.mjs` |
| T23 | Checking a connection gives a credential away, or runs what a project brings | two fixed commands, `gh auth status` and `glab auth status`, only when a person asks, in the home folder. Only the exit code is used; what they print is not read. **Left over:** the program itself contacts its platform, and may renew its own token | `connection.test.mjs` |
| T24 | A file of a project is made to stop the app: many comments, keys or lines | a file has 256 KiB at most, and every walk over it reads each character a fixed number of times | `long-files.test.mjs`; `secrets.test.mjs` "no text can keep the detector busy" |
| T25 | Reading a project from GitHub changes something there, gives a credential away, or says of a release what is not so | one list of questions, all `gh api --method GET`, whose only variable parts are a repository, an environment name, a number and a commit, each checked; only when a person asks, in the home folder, without the variables that hold a token; what `gh` says of its errors is not used. Answers are checked field by field and cleaned before the window has them; what is in doubt is "not known". 150 calls and 90 seconds at most; it stops when the project changes or the window closes. **Left over:** a `gh` found in a folder of the project, when the person's own PATH names that folder in full, is started like in their terminal, and so are `node` and `claude`; the person's settings of `gh` can send its requests elsewhere | `remote.test.mjs`; `remote-last.test.mjs`; `remote-part.test.mjs` |
| T26 | The page of the plugins changes one, shows a secret of a plugin, or gives a person a command to paste that somebody else wrote | one fixed question, `claude plugin list --json`; the window sends no name. Only the name, the version, the state and the place go on: no folder, no server, no text of an error. Commands are made only for names of ours in a strict form. What is not known is said, never shown as an empty list. **Left over:** anybody can give a marketplace our name, so "ours" is a hint; Claude Code itself decides what its command reads and writes | `plugin-list.test.mjs`; `plugins-part.test.mjs`; `plugins-page.test.mjs`; e2e "none of them is run" |

## Shown to matter

These were taken out one at a time, to see a test fail for that reason alone: the commands without the function
that decides, their refusal to be made with it, the sender check, the session that stops requests, and the list of variables for
child programs. So were the protections of the delivery file and its form (T22).

## Not done

No person outside the project has reviewed this. The report of `foundry doctor` is trusted as the plugin prints it. Windows and Linux were not run. The integrity check
was not tried against a changed archive. Storing secrets in the system's credential store is not
built, because the app holds none.
