# Changes the app needs before it is published

For the developer of the app. Ordered by importance. Read from the code on 2026-12-24; nothing under
`desktop/` was changed. The reasons are in [the stores page](../desktop-stores.md).

| # | Change | Why | Where |
|---|---|---|---|
| 1 | No invented content in a distributed build, except a demonstration clearly labelled. `--distribute` refuses the example guides but not `contributors.fixture.json` | stores refuse placeholders | `desktop/scripts/package.mjs`, `desktop/src/main/main.mjs` |
| 2 | A demonstration that works with nothing installed: a sample project, one button | a reviewer has no Claude Code | core and UI |
| 3 | In the About page: privacy policy, documentation and support links beside the site, source and contributors | Apple asks the privacy link inside the app; the maintainer asked for a documentation link | `desktop/src/core/about.mjs` (addresses), `about-screen.jsx` |
| 4 | Say what the app depends on at first start | Microsoft 10.2.4 | UI and listing |
| 5 | Icons: a 1024x1024 source, `.icns`, `.ico`, Windows package assets, PNG 256 and larger | every store | new files |
| 6 | A real version number | `0.0.0` | `desktop/package.json` |
| 7 | One switch per build for the updater: off in Store (MSIX) and Snap builds, never writes in the install folder | store update rules | release work |
| 8 | An MSIX build; test `node`, `claude`, the `claude-cli://` link, the data folder, and that the refusal of unknown command-line switches does not stop a start from the Store | `runFullTrust` | `package.mjs`, `hardening.mjs` |
| 9 | Ship the repository's `NOTICE` with the licences | attribution | `package.mjs` |
| 10 | Screen reader test recorded before any accessibility claim | REQ-DESK-012 | tests |
| 11 | When agents talk in the window: say it is an AI at the first interaction, label generated text, ask before sending project data to a third party, offer a way to report an answer | AI Act 50, Apple 5.1.2 (i), Microsoft 11.16 | agents work |
| 12 | Keep Claude Code unmodified, with the person's own sign-in; never a Claude.ai login or token in the app; wait for Anthropic's answer before a chat | Anthropic's terms | agents work |
| 13 | A terminal inside the app changes the privacy text, the security model and the store notes: decide it with them | - | design |
