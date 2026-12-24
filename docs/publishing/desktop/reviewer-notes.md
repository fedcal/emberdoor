# Notes for the reviewer

> **DRAFT, not sent.** For the "notes for certification" or "review notes" field. It assumes the
> demonstration mode of [app-changes](app-changes.md) exists. Remove that part if it does not.

Foundry Desktop is free and open source (Apache-2.0): https://github.com/fedcal/foundry
It has no account, login, payment, advertising or analytics. No credentials are needed.

**Try it with nothing installed**

1. Start the app and choose [the demonstration project button].
2. "Approvals" shows invented promotions, marked as a demo. Choose one and "note" a decision: a system
   dialog asks you, with Cancel as the default. Nothing is released anywhere.
3. "Configuration": change a value and save. An invalid value is refused with the reason.
4. "About": version, licence, third-party notices, privacy policy and links.
5. Language and theme can be changed in the app.

**With a real project** (optional): install Node.js 22 or later and Claude Code, add the Foundry
plugin, choose a folder and run the checks.

**Programs the app starts, and why** (for `runFullTrust` or classic confinement)

The app is a window on a developer's project. It starts, with fixed arguments and without a shell
command built from input: the person's login shell (macOS and Linux, to read `PATH`), `node`,
`claude` (version and plugin list) and the installed Foundry checker. It downloads no code and never
runs code belonging to the opened project. It does not contain or modify Claude Code and is not made
by Anthropic.
