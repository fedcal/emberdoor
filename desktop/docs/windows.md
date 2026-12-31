# To prove on a real Windows

The Windows app is not published. Its package was looked at without running it, and the unit tests ran with Node.js for
Windows under Wine (`scripts/windows/container.sh`). Wine is not Windows: the packaged app never started there. Before
the first Windows version, each line below needs a real computer, and an answer written here.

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
  plugins, the checks, reading from the platform. A stand-in that is an `.exe` would close this gap.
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
- [ ] The MSIX is packed, installed and removed. `scripts/release/msix.mjs` still writes two names by hand.
