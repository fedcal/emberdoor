---
name: record-platform
description: Records the vendor platforms, tenants and customisations of a project (SAP, Salesforce, ServiceNow, Workday). Use before working on one or before its next release. It never signs in.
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

## What it covers and when to use it

Declare which vendor platforms a project touches (SAP, Oracle, Salesforce, ServiceNow, Workday, Microsoft business applications), whose tenant each environment is, and every customisation with its reason and upgrade impact. Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant.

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

## Read the result

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the rows keep every rule | say so, with the number of rows and the boundary sentence |
| 1 | findings, one per line | fix the row with the user, or report it. Never edit a row to silence a rule |
| 2 | could not measure | say what is missing and ask. Never call it clean |

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/customisations.*`. Never edit their ignore file unasked.
