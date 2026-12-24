# Threat model: Emberdoor Desktop, walking skeleton (2026-12-24)

What is protected: the person's decision on a promotion, their credentials, their files, and their
access to Claude. Out of scope: an attacker who already has administrator rights.

## Boundaries

```mermaid
flowchart LR
  person((Person)) -->|answers| dialog[System dialog]
  page[Window: sandboxed page] -->|one function, a fixed list| main[Main process]
  main --> dialog
  main -->|fixed arguments, no shell| tools[node and claude of the person]
  tools --> project[(Project folder)]
  main --> data[(App data)]
  main -->|https address from our own list| browser[System browser]
```

The project folder is untrusted: it can come from anyone. The page is treated as untrusted too.

## Threats

| Id | Threat | What stops it | Test |
|---|---|---|---|
| T1 | **A program running as the same person** moves the mouse, or replaces the app, and approves | **Nothing in the app can.** The app says "Not enforced" and notes the decision; for production the forge's own approval, by a signed-in account, is the one that counts | the e2e test finds "not enforced" on each card |
| T2 | A script in the page approves | the page can only ask; the answer comes from a system dialog whose default is Cancel | `commands.test.mjs` "no command decides"; e2e "neither a script in the page…" |
| T3 | A link, an argument or a second start opens a project or an approval | no link is registered, no port is open, arguments of a second start are ignored | `boundaries.test.mjs` "listens on no port" |
| T4 | Another program drives the window through a debugger port | the packaged app leaves with code 3 when it sees such a switch; the inspector fuse is off. **Left over:** Chromium may open the port for the moment before the app leaves | `check-package.mjs` |
| T5 | What the person reads changes while the dialog is open | the revision is compared after the answer | `approvals.test.mjs` |
| T6 | Text from a project or the doctor becomes code in the page | text is inserted as text; Trusted Types and the content security policy refuse the rest | `boundaries.test.mjs`; e2e "html: blocked" |
| T7 | An opened project gets its own code run | the doctor comes only from Claude Code's plugin directory, compared after links are resolved. **Left over:** `claude plugin list` runs in the project folder, and what the person's own Claude Code reads there is its own behaviour | `locate.test.mjs` |
| T8 | Input becomes a shell command | programs start with a fixed argument list and no shell; the only shell line is a constant that prints PATH; `claude.cmd` is never started | `boundaries.test.mjs`, `locate.test.mjs` |
| T9 | A secret typed by mistake is saved, shown or logged | known shapes are refused, the value is not repeated in the error, only references are accepted. **Left over:** a secret with no known shape, typed in a free text field such as a name | e2e "a password in a credential field…" |
| T10 | The app's own environment leaks keys to child programs | an allow-list of variables | `environment.test.mjs` |
| T11 | The page sends data out | every request that is not the app's own page is cancelled; `default-src 'none'` | e2e "cannot reach the network" |
| T12 | A look-alike address is opened in the browser | the page gives an id, never an address; addresses are https, and come from the guides' file or from the cycle. **Left over:** the host of a release's page is not yet compared with the project's repository | `commands.test.mjs` "a page is opened by its id" |
| T13 | The app is changed after it is built | the archive's hash is checked at start (macOS and Windows). **Left over:** builds are unsigned, so nothing proves who made them. No public download until they are signed | `check-package.mjs` reads the fuse, not a tampered archive |
| T14 | A dependency carries hostile code | none is shipped; those that build are pinned with checksums and installed without their scripts. **Left over:** Electron itself is trusted | `licences.mjs --check` |

## Not done

No person outside the project has reviewed this. Windows and Linux were not run. The integrity check
was not tried against a changed archive. Storing secrets in the system's credential store is not
built, because the app holds none.
