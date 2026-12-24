# Publishing Foundry Desktop in the stores

What each store asks of Foundry Desktop, and whether it can accept the app. For the maintainer and
for whoever develops the app. Every source was read on **2026-12-24**; ids such as `[A1]` are in
[Sources](#sources). "Not found" means that no page read that day stated it. Nothing here is legal
advice: the questions for a professional are in [What to ask](#what-to-ask-a-professional).

This page is under `docs/`, not `docs/design/`, because it records outside rules and tasks, not a
design. It has no publishing effect: nothing was sent, registered or submitted.

## Before any store

The app cannot be submitted anywhere today. `desktop/README.md` says it is "a walking skeleton. It is
not distributed". The approvals are invented data, the contributors are invented people, there is no
icon, and the version is `0.0.0`. Apple asks that "placeholder text, empty websites, and other
temporary content should be scrubbed before submission" `[A1]`, guideline 2.1. The column "possible"
below assumes these are fixed. See [the changes the app needs](desktop/app-changes.md).

## Summary

| Store | Possible now? | What blocks it | What to prepare | Cost |
|---|---|---|---|---|
| Microsoft Store (MSIX) | Yes, after the common fixes; not tried | `runFullTrust` must be justified; no MSIX build exists | Package, listing, privacy policy, notes | 0 for an individual account `[M2]` |
| winget | Yes, once a release is public | No release exists | A manifest and a pull request | Not found (no fee stated) |
| Mac App Store | **No, as it is** | Sandbox cannot run `node`, `claude`; store-only updates | A reduced second app; not advised | 99 USD a year `[A9]` |
| Homebrew, official cask | **No, for now** | Too few stars and forks; needs notarisation | Own tap instead | Notarisation needs the Apple programme: 99 USD a year `[A9]` (the need is recorded in ADR-0010 `[R2]`, not re-read) |
| Snap Store | Only as *classic*, on request | Manual approval; one listed refusal reason applies | Classic request, snap recipe | Not found |
| Flathub | **Unlikely** | Host-dependent app, host commands, AI-content rules | Not advised now | Not found |
| AppImage, and its catalogue | Yes | No AppImage build exists | Build; optional catalogue entry | None stated |
| Debian, Fedora, AUR | Official archives: not advised; AUR: possible | Build from source with their packages | Nothing now | Not found |
| Apple App Store (phones, later) | **No, as it is** | A phone cannot run the desktop's programs | A different, companion app | 99 USD a year `[A9]` |
| Google Play (later) | **No, as it is** | Same; new personal accounts must test first | A different app; 12 testers, 14 days | 25 USD once `[G2]` |

Signing the app outside a store is a separate cost and belongs to the release work. For Windows, an
individual in Italy cannot use Azure Artifact Signing ("Individual developers are currently limited
to the USA and Canada"); an OV certificate is "Typically $150–300/year"; SignPath Foundation is free
for qualifying open-source projects `[M9]`. Whether Foundry qualifies was not checked.

## Recommended order

1. **GitHub Releases, signed.** Every other route except MSIX downloads from there.
2. **Microsoft Store, MSIX.** No registration fee and Microsoft signs the package `[M9]`. A full-trust
   package asks for a justification, not for a different app; that it can start `node` and `claude` is
   expected and **not tested**.
3. **winget.** A text manifest pointing at the signed release.
4. **AppImage** (and a `.deb`) on the same releases.
5. **Own Homebrew tap**, once macOS builds are notarised.
6. **Snap, classic**, only if Linux users ask.

Leave out: the Mac App Store, Flathub (until the app has a history and a person can write the
packaging by hand), the official Homebrew cask (until the project has the numbers), distribution
archives, and phones (a different product).

## Status words

**done**: true in the code or the repository today. **to do**: possible, not yet made. **not
possible**: the rule excludes it for this app as it is. **to ask**: a person, a company or a
professional must answer first.

## Checklists by store

Every source date is 2026-12-24.

### Microsoft Store

| Check | Status | Source |
|---|---|---|
| Choose MSIX. An EXE or MSI submission needs your own certificate: "The binary and all of its Portable Executable (PE) files must be digitally signed with a code signing certificate that chains up to a certificate issued by a Certificate Authority (CA) that is part of the Microsoft Trusted Root Program" (10.2.9) | to do | `[M1]` |
| Declare `runFullTrust` and say why in the submission: restricted capabilities need approval | to ask (Microsoft, at submission) | `[M4]` `[M6]` |
| Name the dependencies at the start of the description: a product may depend on other software "if you disclose the dependency at the beginning of the description in metadata" (10.2.4) | to do (drafted) | `[M1]` |
| No downloaded code that changes what the product does (10.2.2) | done: the window loads only its own files | `[M1]` |
| The app never writes into its own install folder (not supported in MSIX) | done for data; to do: no self-updater in this build | `[M5]` |
| Test under MSIX: starting `node`, `claude`, the `claude-cli://` link; `AppData` writes go to a private per-app place; the app refuses any command-line switch it does not know, so check how Windows starts it | to do | `[M5]` |
| Privacy policy URL: "Product types that inherently have access to Personal Information must always have privacy policies. These include, but are not limited to, Desktop Bridge and Win32 products" (10.5.1) | to do (drafted) | `[M1]` |
| Testable without accounts (10.3) | to do: demo mode, notes drafted | `[M1]` |
| Unique name, no other product's name or images (10.1.1) | to ask: "Foundry" is crowded | `[M1]` |
| When agents answer inside the app: "Disclose the use of live generative AI in the metadata" and note it in Partner Center (11.16) | to do, when the feature exists | `[M1]` |
| Individual account: government ID and selfie. It is for those whose distribution "is not in relation to their business, trade, or profession"; otherwise a company account | to ask (accountant or lawyer) | `[M2]` |
| Age rating questionnaire (IARC). The publisher display name and e-mail are shared with IARC | to do | `[M7]` |
| Screenshots: PNG, 1366x768 or larger, at least 1, up to 10, at most 50 MB each; 1:1 app tile icon 300x300 recommended | to do | `[M8]` |
| Description up to 10,000 characters, no URLs or HTML; short description best under 270; search terms at most 7 (10.1.3) | done (draft) | `[M3]` `[M1]` |
| Certification "can take up to three business days" | information | `[M6]` |
| Withdrawal: tell users on the product page before sunsetting (10.4.3) | information | `[M1]` |

### winget

| Check | Status | Source |
|---|---|---|
| The installer URL is the publisher's own release location (1.1.4) | to do | `[W1]` |
| The product may depend on non-integrated software (1.2.3) and must be testable (1.3) | to do: demo mode | `[W1]` |
| `PrivacyUrl` when personal information is accessed (1.5.1, "should") | to do | `[W1]` |
| Manifest by pull request to `microsoft/winget-pkgs`; automated validation, including an installation scan. A failed pull request is closed after 10 days without an answer | to do (the maintainer opens it) | `[W2]` |
| Publisher folders with "foundry" already exist: FactFoundry, Foundry376, FoundryLabs | information | `[W3]` |

### Mac App Store

Verdict: **not as it is**.

| Rule | Status | Source |
|---|---|---|
| "Your app can't run programs in locations outside its app bundle, sandbox container, or app group containers using the entitlements to access user-selected files." The app starts the login shell, `node` and `claude` from the person's computer | not possible | `[A2]` |
| "Apps should be self-contained in their bundles, and may not read or write data outside the designated container area, nor may they download, install, or execute code which introduces or changes features or functionality of the app, including other apps." (2.5.2) | not possible | `[A1]` |
| "They must use the Mac App Store to distribute updates; other update mechanisms are not allowed." (2.4.5 vii) | to do in any MAS build | `[A1]` |
| Electron's MAS build disables `autoUpdater` and `crashReporter`, and only that build runs in the sandbox | information | `[E1]` |
| "They must be appropriately sandboxed" (2.4.5 i) | not possible without losing features | `[A1]` |
| "Your app should work on its own without requiring installation of another app to function." (4.2.3 i) | done in design (REQ-DESK-010): configuration and approvals work without Claude Code | `[A1]` |

**What a store version would lose:** finding Node.js and Claude Code, `foundry doctor`, a terminal,
agents started from the app, and updates outside the store. It would keep the configuration form, the
approvals screen (demo data today), and the About page. **Not worth it**: it is a second product to keep,
and the direct, notarised download serves the same people.

### Homebrew

| Check | Status | Source |
|---|---|---|
| Apps "must pass Homebrew's Gatekeeper checks": sign and notarise | to do (release work) | `[H1]` |
| Notability: "at least 30 forks, 30 watchers or 75 stars", and "at least 90 forks, 90 watchers or 225 stars for a self-submission". The repository had 0 stars, 0 watchers, 1 fork | not possible now | `[H2]` `[R1]` |
| Homebrew formula named `foundry` is taken (Ethereum toolkit) | information | `[H4]` |
| The pull request must "disclose AI assistance when applicable" | to do, if ever submitted | `[H3]` |
| Own tap (`fedcal/homebrew-tap`): no acceptance review | to do | `[H5]` |

### Snap Store

| Check | Status | Source |
|---|---|---|
| Classic confinement is needed. Listed reasons that may require it: "access to files on the host outside the snap's runtime" and "running arbitrary command" | to ask (store reviewers, on the forum) | `[S1]` |
| Supported categories include "IDEs", "terminal emulators, multiplexers and shells", and tools for "switching to development workspaces/environments" | information | `[S1]` |
| Listed as **unsupported** reason: "dependent software only available on host (ship in instead snap ...)". `node` could be shipped inside; the person's Claude Code cannot be | to ask | `[S1]` |
| Classic approval "may be revoked by the store"; the publisher is vetted first | information | `[S1]` |
| Name: at most 40 characters, lowercase, digits, hyphens. No published snap named `foundry` or `foundry-desktop` was found (this does not prove it can be registered) | to do | `[S2]` `[S3]` |
| Updates: by the Snap system, so no updater inside | to do (inference from the format; the rule text was not found) | - |
| Listing images and limits; account cost; review time | not found | - |

### Flathub

| Rule | Status | Source |
|---|---|---|
| "Applications that rely on host components or complicated post installation setups for core functionality will not be accepted. Exceptions to this can be considered on a case by case basis." | to ask | `[F1]` |
| "development tools, file managers, terminals, IDEs with a broad scope are generally not well-suited for Flatpak"; accepted when "officially submitted by the upstream developers" | possible only as the maintainer's own submission | `[F1]` |
| Running host commands needs `--talk-name=org.freedesktop.Flatpak`, which "allows commands to run outside the sandbox"; the linter flags it | to ask (exception) | `[F2]` |
| Build entirely from source with no network access | to do | `[F1]` |
| "Applications that have only existed for a very short period of time will generally not be accepted." | not possible today | `[F1]` |
| "Submitters must disclose any AI-generated code, documentation, packaging, or other material ... The disclosure must identify the affected parts and approximate extent." Much of this repository is written with AI | to do, and at the reviewers' discretion | `[F1]` |
| "Flathub manifests must not contain AI-generated or AI-assisted content." | to do: a person writes manifest and metainfo by hand. **Do not copy the drafts here into them** | `[F1]` |
| "AI tools or agents must not open or automate Flathub submission pull requests, or generate their commit messages, descriptions, review comments, or replies. Submitters must not request AI-agent reviews." | information: no agent may take part | `[F1]` |
| Application id: `io.github.fedcal.foundry-desktop` has an allowed form (four parts, hyphen only in the last). But Flathub derives the repository address from it, `github.com/fedcal/foundry-desktop`, and the project is at `fedcal/foundry`. Such a mismatch needs an exception, a repository of that name, or another id | to ask, **before the first release fixes the id** | `[F1]` |
| Icon SVG or PNG of at least 256x256, square; name under 20 characters (ideally 15: "Foundry Desktop" is 15); summary at most 35; at least one screenshot in English | to do | `[F3]` |

### AppImage, AppImageHub and distributions

| Check | Status | Source |
|---|---|---|
| The AppImage format "does not impose restrictions on the person generating AppImages" | information | `[I1]` |
| Catalogue appimage.github.io: type 2; runs on the oldest supported Ubuntu LTS without extra packages; works on X11; "Must run without active Internet connection"; English by default | to do | `[I1]` |
| Catalogue test: a pull request adds one file in `data/` | to do (optional) | `[I1]` |
| Sandbox helper or AppArmor profile on Ubuntu 24.04 | to do (recorded in ADR-0010, not re-read) | `[R2]` |
| AUR: check that the package does not exist; do not create duplicates | to do (optional) | `[I2]` |
| Debian and Fedora official archives: they build from source under their own rules; the pages read were not enough to quote a rule on Electron | not found; leave out | - |

### Apple App Store, iPhone and iPad (later)

| Rule | Status | Source |
|---|---|---|
| 2.5.2 (self-contained, no downloaded code) and 4.2.3 (i) apply: a phone app cannot start the desktop's programs | not possible as it is | `[A1]` |
| A companion that shows the person's own computer falls under 4.2.7, Remote Desktop Clients | to do: design question | `[A1]` |
| "If your app uses exempt forms of encryption, you might alternatively be required to submit a year-end self-classification report to the U.S. government" | to ask | `[A6]` |
| Privacy label, age rating, DSA trader status, privacy policy: as for macOS below | to do | `[A3]` `[A4]` `[A5]` |

### Google Play (later)

| Rule | Status | Source |
|---|---|---|
| "An app distributed via Google Play may not modify, replace, or update itself using any method other than Google Play's update mechanism. Likewise, an app may not download executable code (such as dex, JAR, .so files) from a source other than Google Play." | to do | `[G1]` |
| US$25 one-time fee; at least 18 | information | `[G2]` |
| Personal accounts created after 13 November 2023: closed test with at least 12 testers opted in for 14 days before production | to do | `[G3]` |
| Google shows the legal name, country and developer e-mail of a personal account; full address if you monetise; phone or address in some regions | information | `[G4]` |
| From 31 August 2026 new apps target Android 16 (API level 36) or higher | information | `[G5]` |
| Data safety form and privacy policy, also with no data collected | to do | `[G6]` |
| Listing: name 30, short description 80, full description 4,000; icon 512x512; feature graphic 1024x500; at least two screenshots | to do | `[G7]` `[G8]` |
| AI chat as a central feature falls under the AI-Generated Content policy | to ask | `[G9]` |

## Accounts, identity and what becomes public

| Store | Documents and time | Shown in public |
|---|---|---|
| Apple | Apple Account with two-factor authentication, legal name, age of majority. 99 USD a year. Fee waivers exclude individuals `[A10]`. Verification time: not found | "your personal legal name will be listed as the seller" `[A9]` |
| Microsoft | Personal Microsoft account, government ID and selfie, no fee `[M2]`. Verification time for individuals: not found | Publisher display name and support contact; exact fields for individuals: not found. **If distribution relates to your profession**, the account is a company account `[M2]`: DUNS number or business documents, and a required phone number, physical address and e-mail (a P.O. box is possible) `[M11]` |
| Google | Legal name and address, verified e-mail and phone `[G4]` | See the Google Play table |
| Snap, Flathub | Snap: an Ubuntu One account `[S2]`. Flathub: a GitHub pull request | Not found |
| winget, Homebrew, AppImageHub | A GitHub account | The pull request and its author |

### EU trader status

The Digital Services Act defines a trader as "any natural person, or any legal person irrespective of
whether it is privately or publicly owned, who is acting, including through any person acting in his
or her name or on his or her behalf, for purposes relating to his or her trade, business, craft or
profession" `[L5]`.

Apple asks every developer to declare it, also outside the EU. It lists, among the factors, whether
you develop the app "in connection with your trade, business, craft, or profession", and says that
"if you're a hobbyist and you developed your app with no intention of commercializing it, you may not
be considered a trader" `[A5]`. A trader who is an individual publishes an address or P.O. box, a
phone number and an e-mail address. For a non-trader, EU consumers are told that consumer-protection
rights do not apply to the contract `[A5]`.

The app is free. It is also credited to `federicocalo.dev`. Whether that makes its publication part of
a profession is the question to ask. It decides what of your address and phone becomes public.

## What to prepare

### Name

"Foundry" is crowded. These are findings of searches on 2026-12-24, **not a legal conclusion**.

| Where | Found |
|---|---|
| Apple search (Italy, US) | Many apps with "Foundry" in the name, among them `FOUNDRY app`, returned for "foundry desktop". No app called "Foundry Desktop" seen |
| Microsoft Store search | "Foundry Tunnel Manager", "osFoundry"; nothing for "foundry desktop" |
| Google Play search | `FOUNDRY app`, "Foundry Local", "The Foundry" and many more |
| Homebrew | Formula `foundry` (foundry-rs); cask "Foundry Sterling" (a font); no `foundry-desktop` |
| Snap, Flathub | No app called `foundry` or `foundry-desktop` seen |
| Microsoft's product | Microsoft Learn documents a product called "Microsoft Foundry" `[N1]` |
| Project record | foundry-rs crowds search results (fact-0031) |
| TMview (EU and national registers) | **Not readable**: the automated request was rejected. Search by hand at <https://www.tmdn.org/tmview/> |
| USPTO | **Not readable**: the search page returns no results to a program. <https://tmsearch.uspto.gov/> |
| EUIPO eSearch | **Not readable**: connection reset. <https://euipo.europa.eu/eSearch/> |
| UIBM (Italy) | **Not read**: the page has a search form, which was not run. Search by hand at <https://www.uibm.gov.it/bancadati/>, "Marchi" |

Search classes 9 and 42 first. Consider a more distinctive name before the first signed release:
ADR-0010 records that the identifier, the signing identity and the update channel stay with every
installed copy.

**Third-party names.** You may "accurately say, in plain text, that your product ... runs Claude
Code", but not use "the Claude Code or Anthropic names or logos as part of your own product, feature,
or company name, in your own logo, or in a way that suggests Anthropic built, endorses, or is
partnered with your product" `[C1]`. Apple forbids another developer's brand in an app's name or icon
(4.1 c) `[A1]`. The app already says it is not affiliated (`about.independent`): **done**.

### Claude Code: a rule that is not a store rule

The same page says that "preinstalling or running Claude Code in your products or services ...
requires agreeing to our Commercial Terms of Service", that the binary "must not be modified", and
that third-party developers may not "offer Claude.ai login into their own applications, or to route
requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users". A person may
sign in to the unmodified binary with their own subscription `[C1]`.

Today the app asks Claude Code its version and plugin list, and opens it. Talking to agents from the
window changes the answer: a feature built on the Agent SDK is told to use API keys; one that drives
the person's own unmodified Claude Code is the other case. **To ask Anthropic before building it.**

### Identifiers, icons, listing

| Item | Value or rule | Status |
|---|---|---|
| Bundle and app id | `io.github.fedcal.foundry-desktop` (`desktop/scripts/package.mjs`) | done, confirm before first release |
| Product name | Foundry Desktop | to ask (see Name) |
| Apple limits | name 2-30 characters, subtitle 30, promotional text 170, description 4,000, keywords 100 bytes, what's new 4,000 `[A7]` | to do if ever used |
| Apple screenshots (Mac) | 1 to 10; 16:10 at 1280x800, 1440x900, 2560x1600 or 2880x1800 `[A8]` | to do if ever used |
| Apple icon | square 1024x1024, layers preferred, system applies the mask `[A11]` | to do |
| Windows icon | package assets in several sizes; store tile 300x300 `[M8]` `[M10]` | to do |
| Linux icon | SVG, or PNG of at least 256x256, square `[F3]` | to do |
| Category | Developer tools / Development. The stores' category lists were not read | to do |
| Age rating | Apple's values are 4+, 9+, 13+, 16+, 18+; "unrestricted web access" raises it, and the app has none `[A4]`. Others use IARC or their own | to do |
| Screenshots | from the real app, with data marked as demo | to do |
| Support address | required by the listings: the repository's issues, and a contact | to do |
| Terms | the licence is Apache-2.0. Whether a store needs separate terms: not found | to ask |

### Privacy policy, privacy forms, accessibility, encryption, licences

- **Privacy policy: needed even though no data is collected.** Apple: "All apps must include a link to
  their privacy policy in the App Store Connect metadata field and within the app in an easily
  accessible manner" `[A1]`. Microsoft: see 10.5.1 above. Google: see Data safety. Drafts:
  [English](desktop/privacy-policy.en.md), [Italian](desktop/privacy-policy.it.md). **to do**: publish
  and link from the app.
- **Apple privacy label.** "'Collect' refers to transmitting data off the device" `[A3]`. The app
  transmits nothing of its own, so the expected answer is that no data is collected. **to do**.
- **Accessibility.** Apple's accessibility labels are voluntary "to start" `[A12]`. The app's WCAG 2.2
  AA requirement is "built in part": no screen reader test is recorded (REQ-DESK-012). Claim nothing
  more. **to do**.
- **Encryption and export.** Apple treats encryption built into the operating system as typically
  exempt `[A6]`. Electron brings its own TLS library, so the answer to
  `ITSAppUsesNonExemptEncryption` is **to ask**. It matters only for uploads to Apple.
- **Licences and notices.** Electron's `LICENSE` and `LICENSES.chromium.html`, `LICENSE.foundry.txt`
  and `THIRD-PARTY-NOTICES.md` are placed beside the app, and the notices are shown in it: **done**.
  The repository's `NOTICE` file is not copied: **to do**.

## Review

| Store | How | Common refusals that fit this app |
|---|---|---|
| Apple | "90% in less than 48 hours"; over 40% of unresolved issues are under 2.1, App Completeness `[A13]` | placeholders, crashes, sandbox, updater |
| Microsoft | technical and content tests, up to three business days `[M6]` | untestable product, undisclosed dependency, restricted capability |
| winget | automated validation, then people `[W2]` | installer warnings, unreachable URL, wrong hash |
| Flathub | volunteers; "response time may vary" `[F4]` | sandbox permissions, host dependency, AI content |
| Snap | human review for classic `[S1]` | reason for classic not accepted |

**Trying it without an account or payment.** The app has no account and no payment. A reviewer needs a
demonstration that works with nothing installed: today the approvals are demo data, but the project
page reports missing programs. See [the notes for the reviewer](desktop/reviewer-notes.md).

**Updates and withdrawal.** The Mac App Store and Google Play forbid updating any other way `[A1]` `[G1]`. A Microsoft Store MSIX cannot write into its install folder `[M5]`; a rule that forbids a desktop app's own updater was not found (10.2.5 names games and Xbox `[M1]`). Snap: rule not found. Apple removes an app within
24 hours, and people who already have it keep receiving updates in the described case `[A14]`.
Microsoft asks for notice on the product page (10.4.3) `[M1]`. winget, Snap and Flathub withdrawal
rules: not found.

## Duties outside the stores

Each row is the question the text raises here. No row answers it.

| Law | Text | Question for this app |
|---|---|---|
| European Accessibility Act, Directive (EU) 2019/882 `[L1]` | Art. 2 lists the products (computer hardware and operating systems, certain terminals) and services (among them e-commerce, e-books, consumer banking) it covers, from 28 June 2025. Art. 4(5): "Microenterprises providing services shall be exempt" | Is a free desktop app any listed product or service? A general application is not named in the passages read. The Italian transposition was not read |
| Cyber Resilience Act, Regulation (EU) 2024/2847 `[L2]` | It covers products "made available on the market" in a commercial activity, paid or free. Recital 18: free and open-source software "not monetised by their manufacturers should not be considered to be a commercial activity". Reporting duties apply from 11 September 2026, the rest from 11 December 2027. The "open-source software steward" is a legal person | Is anything monetised around the app (consulting through the site it credits, sponsorship, donations above cost: recital 15)? |
| GDPR, Regulation (EU) 2016/679 `[L3]` | Art. 2(2)(c) excludes processing "by a natural person in the course of a purely personal or household activity". Recital 18: it applies to those "which provide the means" for such processing | The app keeps approvers' names and contacts on the user's computer and sends them to nobody. Is the maintainer a controller of anything? The user at work is not in the household exception. The site and the issue tracker are separate |
| AI Act, Regulation (EU) 2024/1689 `[L4]`, amended by (EU) 2026/1744 `[L6]` | Art. 50(1): providers make sure people know they interact with an AI system "unless this is obvious". Applies from 2 August 2026. A provider includes one who offers it "free of charge". Art. 2(12): the open-source exemption does not cover Art. 50. Art. 50(2) marking: systems already on the market before 2 August 2026 had until 2 December 2026 | When the app shows agents and talks to them: is it a provider of an AI system, or an interface to Anthropic's? Plan a visible "you are talking to an AI" from the first version |

## What to ask a professional

To a lawyer or an accountant (*commercialista*):

1. Am I a trader in the sense of the DSA and of Apple's and Google's declarations, given that the app
   is free and credited to my professional site? Does a VAT number change the answer?
2. Which store account type applies to me?
3. Do the CRA's "commercial activity" criteria apply to me through consulting or sponsorship?
4. Am I a controller under GDPR for anything this app does?
5. Is the name "Foundry Desktop" safe to use, after a register search in classes 9 and 42?

To Anthropic (ADR-0010 lists the same): whether running or talking to the person's Claude Code from
the app needs the Commercial Terms, and which wording is acceptable.

## A machine-readable checklist: proposed, not built

No script reads this page, so none was made. If the release workflow ever stops a release on an open
item, add `docs/publishing/desktop-checks.json` with `store`, `id`, `status`, `source` and `read` for
the few checks a script can prove: icon files present, version not `0.0.0`, no fixture data in the
package, privacy link present, `NOTICE` shipped. Until then, `desktop/scripts/check-package.mjs` is
the place for those five.

## Sources

All read on 2026-12-24.

| Id | Page |
|---|---|
| A1 | <https://developer.apple.com/app-store/review/guidelines/> (last updated there: 16 October 2026) |
| A2 | <https://developer.apple.com/documentation/security/accessing-files-from-the-macos-app-sandbox> |
| A3 | <https://developer.apple.com/app-store/app-privacy-details/> |
| A4 | <https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions> |
| A5 | <https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/> |
| A6 | <https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations> |
| A7 | <https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information> and <https://developer.apple.com/help/app-store-connect/reference/app-information/app-information> |
| A8 | <https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/> |
| A9 | <https://developer.apple.com/programs/enroll/> and <https://developer.apple.com/help/account/membership/program-enrollment/> |
| A10 | <https://developer.apple.com/support/membership-fee-waiver/> |
| A11 | <https://developer.apple.com/design/human-interface-guidelines/app-icons> |
| A12 | <https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels> |
| A13 | <https://developer.apple.com/distribute/app-review/> |
| A14 | <https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store> |
| E1 | <https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/mac-app-store-submission-guide.md> |
| M1 | <https://learn.microsoft.com/en-us/windows/apps/publish/store-policies> (version 7.20, effective 22 October 2026) |
| M2 | <https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account> |
| M3 | <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/add-and-edit-store-listing-info> |
| M4 | <https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/app-capability-declarations> |
| M5 | <https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-prepare> and <https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes> |
| M6 | <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process> and <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/manage-submission-options> |
| M7 | <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/age-ratings> |
| M8 | <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/screenshots-and-images> |
| M9 | <https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options> |
| M10 | <https://learn.microsoft.com/en-us/windows/apps/design/style/iconography/app-icon-construction> |
| M11 | <https://learn.microsoft.com/en-us/windows/apps/publish/store-business-verification-reqs> |
| W1 | <https://learn.microsoft.com/en-us/windows/package-manager/package/windows-package-manager-policies> |
| W2 | <https://learn.microsoft.com/en-us/windows/package-manager/package/repository> |
| W3 | `manifests/f` of <https://github.com/microsoft/winget-pkgs> |
| H1 | <https://docs.brew.sh/Acceptable-Casks> |
| H2 | <https://docs.brew.sh/Package-Acceptance-Policy> |
| H3 | <https://docs.brew.sh/Adding-Software-to-Homebrew> |
| H4 | <https://formulae.brew.sh/api/formula/foundry.json> |
| H5 | <https://docs.brew.sh/How-to-Create-and-Maintain-a-Tap> |
| S1 | <https://forum.snapcraft.io/t/process-for-reviewing-classic-confinement-snaps/1460> (the page says its documentation moved to snapcraft.io/docs; the new page was not found) |
| S2 | <https://documentation.ubuntu.com/snapcraft/stable/how-to/publishing/register-a-snap/> |
| S3 | <https://api.snapcraft.io/v2/snaps/info/foundry-desktop> (404) |
| F1 | <https://docs.flathub.org/docs/for-app-authors/requirements> |
| F2 | <https://docs.flathub.org/docs/for-app-authors/linter> |
| F3 | <https://docs.flathub.org/docs/for-app-authors/metainfo-guidelines/quality-guidelines> |
| F4 | <https://docs.flathub.org/docs/for-app-authors/submission> |
| I1 | <https://raw.githubusercontent.com/AppImage/appimage.github.io/master/README.md> |
| I2 | <https://wiki.archlinux.org/title/AUR_submission_guidelines> |
| G1 | <https://support.google.com/googleplay/android-developer/answer/9888379> |
| G2 | <https://support.google.com/googleplay/android-developer/answer/6112435> |
| G3 | <https://support.google.com/googleplay/android-developer/answer/14151465> |
| G4 | <https://support.google.com/googleplay/android-developer/answer/13628312> |
| G5 | <https://support.google.com/googleplay/android-developer/answer/11926878> |
| G6 | <https://support.google.com/googleplay/android-developer/answer/10787469> |
| G7 | <https://support.google.com/googleplay/android-developer/answer/9859152> |
| G8 | <https://support.google.com/googleplay/android-developer/answer/9866151> |
| G9 | <https://support.google.com/googleplay/android-developer/answer/14094294> |
| C1 | <https://code.claude.com/docs/en/legal-and-compliance> |
| N1 | <https://learn.microsoft.com/en-us/azure/ai-foundry/what-is-foundry> |
| R1 | `gh repo view fedcal/foundry` (stars, forks, watchers) |
| R2 | [ADR-0010](../adr/0010-build-the-desktop-app-with-electron.md), its own sources |
| L1 | <https://eur-lex.europa.eu/eli/dir/2019/882/oj> |
| L2 | <https://eur-lex.europa.eu/eli/reg/2024/2847/oj> |
| L3 | <https://eur-lex.europa.eu/eli/reg/2016/679/oj> |
| L4 | <https://eur-lex.europa.eu/eli/reg/2024/1689/oj> |
| L5 | <https://eur-lex.europa.eu/eli/reg/2022/2065/oj> |
| L6 | <https://eur-lex.europa.eu/eli/reg/2026/1744/oj> |

The EU texts were read from the Publications Office's copy of each CELEX number; the addresses above
are the official permanent ones.
