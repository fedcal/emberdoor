# What each mobile check reads

Exit codes of every script: **0** no defect, **1** defects, **2** could not measure (it wins over 1).
A `REVIEW` line is for a person to judge: it is not a defect and never a pass. A report with one, or
from a check that only matches names in source text, carries `heuristic: true`, which the kernel check
runner turns into `review`.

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
flavours are read as release. The Play Console is not read (Tier 0).
