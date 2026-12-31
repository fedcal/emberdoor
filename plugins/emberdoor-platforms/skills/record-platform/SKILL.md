---
name: record-platform
description: Declare which vendor platforms a project touches (SAP, Oracle, Salesforce, ServiceNow, Workday, Microsoft business applications), whose tenant each environment is, and every customisation with its reason and upgrade impact. Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: platforms
  emberdoor.io: "repository and owner answers -> platform-profile and customisations registers"
license: Apache-2.0
---

# Record the platform and its customisations

## Limits

Do not sign in to a tenant or call its API. State nothing about a vendor's licence, roadmap or support terms unless
you read it today on a page the user can open; record that page and the day in `factSource`.

## Steps

1. `emberdoor.mjs register show platform-profile`, then one row per environment in
   `.emberdoor/registers/platform-profile.json`. When you cannot tell the platform, write `family` as `not-known`:
   never guess from a folder name.
2. Ask whose tenant each environment is. A production tenant that is not the user's needs the written permission in
   `authorisation`; without it, do not work on it.
3. `.emberdoor/registers/customisations.json`: one row per departure from the standard product, with `reason`,
   `decision`, `owner` and `upgradeImpact`. `files` lists the exported files that hold it.
4. `emberdoor.mjs register check platform-profile` and `emberdoor.mjs register check customisations`.

The check does not compare the register with the tenant or with the branch you changed: say so when you report.

## Before the vendor's next version

1. The user gives the version and its day, with the vendor's page read today. With no page, stop: never give a day yourself.
2. One row of `platform-retests` for each customisation, due before that day, with a person. Code and integrations name a
   test file in which the id of the customisation appears; a configuration may have steps by hand.
3. `emberdoor.mjs register check platform-retests`, then
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/plan-platform-release.mjs" --release "<name>" --out <plan.json>`.

## Who has which rights

The user exports the list of users; you never do. Ask which two roles one person must never hold, which roles are an
administrator's and how many days without a login are too many, and write them in the policy file the header shows:
`node "${CLAUDE_PLUGIN_ROOT}/scripts/check-platform-access.mjs" --users <export.csv> --policy <policy.json>`.
A role of the policy that nobody in the export holds gives 2: check with the user how the platform writes it, and add it to
`unusedRoles` only when they confirm that nobody has it. The export names people: keep it out of git.

## Read the result

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the rows keep every rule | say so, with the number of rows and the boundary sentence |
| 1 | findings, one per line | fix the row with the user, or report it. Never edit a row to silence a rule |
| 2 | could not measure | say what is missing and ask. Never call it clean |

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/customisations.*`. Never edit their ignore file unasked.
