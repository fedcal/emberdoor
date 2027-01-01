# To prove on a real Windows

The Windows app is not published. Before the first Windows version, each line below needs an answer written here, from a
real computer unless it says otherwise.

## Measured in the Store package (2027-01-01 and 02)

`scripts/windows/store/trial.ps1`, on GitHub's Windows Server 2025 (build 26100, not Windows 11), with the identity of
Partner Center and a certificate made for the run:

- The package installs in WindowsApps, starts by activation as from the Start menu, and uninstalls; the folder with the
  app's data goes with it, and the project stays.
- A folder chosen in the system's dialog, with spaces and an accented letter in its name, opens.
- Without Claude Code it says so. With Claude Code 2.1.358 from npm it finds it through `claude.cmd`, finds the plugin
  and node, and **Run the checks** gives a result. `claude-cli://` reaches the program registered for it, with the path whole.
- About says that the store keeps it up to date.
- The Configuration page changes one name of a delivery file in the project, after the yes in the system's box.
- Programs that the app starts have no package identity, but a file they newly create under AppData, or a key under
  HKCU, goes to the package's private copy: nothing outside sees it, and uninstalling removes it. Files under Documents
  are the real ones.
- Claude Code 2.1.358 started by the app (the commands of the Plugins page: add and update a marketplace, install,
  enable, disable, update and uninstall a plugin, without a login) writes under `.claude` in the person's folder: the real
  one. The plugins are there outside the package and stay after the app is uninstalled. `git config --global` is real too.
- **The limit:** npm started from inside the app installs global packages in the private copy of `%APPDATA%\npm` and keeps
  its cache in the private copy of `%LOCALAPPDATA%\npm-cache`: a terminal does not see them, and uninstalling removes
  them. The app starts no npm; a program that it starts could. Not measured: a logged-in Claude Code, its own update,
  hooks, MCP servers that npx fetches.
- Junctions: the app does not read or write through one that leaves the project (`test/unit/junctions.test.mjs`, also run
  on that Windows). File by file it refuses a link as on the other systems.
- Windows App Certification Kit: overall PASS; the optional test "Blocked executables" fails on Electron's own files
  (it concerns Windows in S mode).

Not measured there: SmartScreen, the antivirus, reading from GitHub, a person using it, Windows 11.

## It starts, and stays as closed as on the other systems

- [ ] The packaged app starts, shows its page and leaves: `node scripts/check-package.mjs`, with every fuse and the
      refused arguments.
- [ ] Chromium's sandbox holds the window (`chrome://sandbox` cannot be opened here: read the processes' integrity level).
- [ ] A changed `app.asar` does not start.
- [ ] A folder dropped on the icon opens the box that says why the app did not open, and leaves with 3. While the box
      waits, no port is open.
- [ ] What SmartScreen and the antivirus of the system say about the package, word for word.

## Files

- [ ] Saving while an antivirus or a search index holds the file: `src/computer/replace.mjs` tries for less than two
      seconds. Is that enough, and does the text for a file in use appear when it is not?
- [ ] Twenty saves at once leave one whole document (`data-store.test.mjs`); under Wine the system refused some.
- [ ] Who else may read the data folder. File modes do nothing on Windows: the folder of the person has to protect it.
- [ ] Links, junctions and a name with another case, for the delivery file and for the folder of the plugins.
- [ ] A project deeper than 260 characters, on a network drive, and in WSL.
- [ ] `projectPath` of `claude plugin list` against the folder that the dialog gives: same letters, same slashes?

## What the window tests do not measure there

They run on GitHub's Windows machine (`npm run test:e2e`), with no window shown. Each one left out says why in the log.

- The stand-ins for `claude` and `gh` are shell scripts, so nothing that needs their answer is measured: the list of
  plugins, the checks, reading from the platform. A stand-in that is an `.exe` would close this gap. (The trial of the
  Store package runs the checks with the real Claude Code.)
- A call that leaves the page over WebRTC, where not even a window without the protections is heard at 127.0.0.1.
- Jira: it does not work there yet, and the app says so ([why](tasks/jira.md#not-done-here)).
- What the app does when Windows refuses to replace a file: the unit tests pretend the refusal.

The app is started through a shell there, by the test tool. A word that ends with a backslash takes in the words after
it, so `test/e2e/start.mjs` refuses such a word.

## Where things are kept

- [ ] Data and downloaded packages are under the roaming folder, which a company may copy between computers. Packages
      at least belong in the local one.
- [ ] The organisation's file is under `ProgramData`: who may create it there, and does the app have to look at its owner?

## Programs

- [ ] `claude.exe` is looked for in the whole PATH before `claude.cmd`: is the one found the one the terminal starts?
- [ ] Claude Code installed with pnpm or yarn has no package beside its `.cmd`, so its version stays unknown.
- [ ] Whether `claude plugin list` and the checks need `CLAUDE_CODE_GIT_BASH_PATH` or the variables of a proxy, which
      are not passed on.
- [ ] `claude-cli://` opens the person's own Claude Code in the right folder.

## Look and packing

- [ ] The window is given one picture of 256 pixels and not the icon with every size: how it looks in the taskbar.
- [x] The MSIX is packed, installed and removed (Windows Server 2025, above). `scripts/release/msix.mjs` still writes
      two names by hand.
