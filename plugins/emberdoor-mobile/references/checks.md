# What each mobile check reads

Exit codes of every script: **0** no defect, **1** defects, **2** could not measure. With both it is 1, and both lists are printed.
A `REVIEW` line is for a person to judge: it is not a defect and never a pass. A report with one, or
from a check that only matches names in source text, carries `heuristic: true`, which the kernel check
runner turns into `review` on exit 0 when the
script is run with `--json`. No pack registers these scripts with the runner yet.

Dated values (levels, limits, versions) live in [`../data/rules.json`](../data/rules.json), each with
its source and the day it was read. `--on YYYY-MM-DD` chooses the day the question is about.

## Android: `scripts/check-android.mjs <project>`

| Row | Reads | Defect (1) | Review | Not measured (2) |
|---|---|---|---|---|
| K-A1 | `build.gradle(.kts)`, else manifest `<uses-sdk>` | target below the dated level of the form factor | | an expression (`flutter.targetSdkVersion`, `rootProject.ext`, an unknown catalogue entry), nothing written, a date before the table |
| K-A2 | manifest components with an intent filter | no `android:exported` when the target is 31+ or unknown | exported to every app with no permission and not the launcher; no `exported` below 31 | |
| K-A3 | `<application>` | `debuggable="true"` in a release source set | | a placeholder value |
| K-A4 | `<application>` | `testOnly="true"` in a release source set | | a placeholder value |
| K-A5 | manifest and network security configuration | cleartext for the whole app | cleartext for a domain; the manifest flag beside a configuration | a referenced configuration that is not there |
| K-A6 | network security configuration | user CAs or `overridePins` outside `debug-overrides` | | |
| K-A7 | `<pin-set>` | fewer than 2 pins; expired | an expiration date | an expiration that is not a date |
| K-A8 | `<application>`, dependency files | | default backup with no rules and an authentication SDK | referenced rules file that is not there |
| K-A9 | `<application>` | | `isMonitoringTool` declared | |
| K-A10 | `git ls-files` | `key.properties`, `*.jks`, `*.keystore` tracked (`debug.keystore` included) | | key files and no git repository |

Only the source manifests are read, and the report says `source manifest; merged manifest not seen`.
The source sets `debug`, `profile`, `test*` and `androidTest*` are not release source sets; product
A level read from Gradle is
matched by pattern, so that report is for review and never a pass. Product flavours are read as release. The Play Console is not read (Tier 0).

## iOS: `scripts/check-ios.mjs <project>`

| Row | Reads | Defect (1) | Review | Not measured (2) |
|---|---|---|---|---|
| K-I1 | `Info.plist`, `INFOPLIST_KEY_*` in `project.pbxproj` | `NSAllowsArbitraryLoads` true | true beside a narrower key, so ignored | a binary list; no list and none generated |
| K-I2 | the same | | export key absent, or true without a compliance code | a value that is not true or false |
| K-I3 | `*.xcprivacy`, Swift and Objective-C sources | a required-reason name in source with no manifest, or its category not declared; no reason; empty file | | a binary framework (each is named); a binary manifest |
| K-I4 | sources and the lists | a framework named in source without its purpose string, or with an empty or placeholder one | | |
| K-I5 | `IPHONEOS_DEPLOYMENT_TARGET` | below the dated minimum | | not a number; not written; no project file |
| K-I6 | `.xcode-version`, `.github/workflows/*.yml` | below the dated floor in a lane that uploads | below it in another lane | `latest`, an expression, nothing declared |

Lists under a test folder or a framework are not the app's. Extension lists are not asked for the export
key. K-I3 and K-I4 match names in text, so the report is always `heuristic`: a clean answer is not a
pass. A privacy manifest that is present is not proof of compliance. App Store Connect is not read
(Tier 0).

## React Native and Flutter: `scripts/check-cross-platform.mjs <project>`

| Row | Reads | Defect (1) | Review | Not measured (2) |
|---|---|---|---|---|
| K-R1 | `android/gradle.properties`; Expo managed: `app.json` | `newArchEnabled=false` from the React Native line that ignores it | the same before that line | the version cannot be resolved; `app.config.js` or `.ts` |
| K-R2 | `ios/Podfile` | `RCT_NEW_ARCH_ENABLED` set to `'0'`, as K-R1 | as K-R1 | as K-R1 |
| K-R3 | direct dependencies in `node_modules` | | native code and no `codegenConfig` | no `node_modules`; a dependency not installed |
| K-F1 | `pubspec.yaml` | no `environment: sdk:` | | anchors or flow maps in the section |
| K-F2 | the same | | a Flutter upper bound below the language version that enforces it | no lower SDK bound |
| K-F3 | the same | | `dependency_overrides` has entries | anchors or flow maps |
| K-F4 | `android/app/build.gradle(.kts)` | | a number written as `versionCode` | |
| K-F5 | `pubspec.lock` of a `publish_to: none` package | | absent, or not tracked by git | |

K-R3 is a heuristic, so a React Native report is never a pass. `node_modules` is looked for from the
app folder up to the project folder, not above it.

## Store listing: `scripts/check-store-listing.mjs <project>` (K-X1)

Reads `fastlane/metadata/android/<locale>/` (title, short and full description) and
`fastlane/metadata/<locale>/` (name, subtitle, keywords, promotional text, description, release
notes). Each limit is in the store's own unit: the Apple keyword field in **bytes**, the others in
characters (one code point each). Final line ends are not counted. Over the limit: 1. No metadata in
the repository, or text that is not UTF-8: 2. Change logs, images, listing JSON and the live listing
are not read.

## Account deletion: `scripts/check-account-deletion.mjs <project>` (K-X2)

Matches names of account creation and deletion in application source (tests left out) and looks for
a web address about deletion in the listing metadata. Every answer is a review flag: it never passes,
and finding nothing does not show that there are no accounts. No source: 2.

## Release plan: `scripts/check-release-plan.mjs <plan.json> [--store]`

Reads a `plan.v1` or `plan.v2` artifact that releases a store build (named in its text, or `--store`).
Defect: a sentence that counts on a rollback or a downgrade, unless it denies one or what is rolled
back is named as server side; a `rollback` field that holds anything but the values below; no kill switch;
no hotfix lane.

| Value of `rollback` | What it means | Where it comes from |
|---|---|---|
| `halt-rollout` | halt the Play staged rollout or pause the Apple phased release | the store pages in `data/rules.json` |
| `forward-fix` | a new build with a higher version, through review | the Play page on halting a rollout |
| `server-switch` | turn the feature off on the server or with a remote flag | the app's own design, not a store feature |

Several are comma separated; free text goes after `; note:` and is read like any other sentence.
Example: `"rollback": "halt-rollout, forward-fix; note: the remote flag hides the new screen"`. What the store pages say (dates in
`data/rules.json`): halting a Play rollout leaves what is installed, and the remedy is a new release;
halting a full Play release gives new users the previous version; an Apple phased release can be
paused. None describes moving an installed app back. A plan that names no
store build, or is not a plan: 2. The plan is read by its words, so a clean answer is for review.
