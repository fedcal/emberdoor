# The organisation profile

Read this before recording what the organisation is (sector, size, markets, a figure a check relies on),
and before a fact is tagged `sensitive`.

The profile is one fact per field, in the project, written with `memory_write`:

| Part of the fact | Content |
|---|---|
| `tags` | `profile`, `field:<name>`, and `sensitive` for a value that must not leave unasked |
| `body` | one line `Value: <value>`, then where it came from. A sensitive field without that line is refused |
| `expires` | the day after which the field is not to be trusted; set one per field |

To change a field, write a fact that supersedes the old one.

## The account of a connected source

A field named `account-<source>` says which account a source must be connected to before it is read:
`account-jira`, `account-github`, `account-google-mail`. Its value is one or more of the site, the user name or
id and the e-mail address, separated by spaces, and all of them must match.

```text
tags:  profile, field:account-jira
Value: acme.atlassian.net 5b10a2844c20165700ede21g
```

Name the site too: one person can have the same account on the sites of two organisations. `jira-read.mjs`
(emberdoor-pmo) compares it by itself. For any other source, a connector included, ask it who is connected and
pass the answer:

```bash
emberdoor account check github --site github.com/acme --id octocat
```

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the same account, or the profile names none and the line says "was not compared" | read; write down who answered and the day |
| 1 | another account; both are named | read nothing, tell the person |
| 2 | the source does not say it, or the fact has expired, has no `Value:` line or is there twice | read nothing, say why |

## What the fields do

- **Expiry.** `review-due` (emberdoor-business) lists an expired field and exits 1. Recall leaves it out, and
  `readProfile` in `lib/org-profile.mjs` returns no value for it.
- **Sensitive.** The connector gate asks before an MCP call whose input carries the value, whether the tool
  writes or reads, and names the field, never the value. An expired or replaced sensitive value is still asked
  about. A hand-written sensitive fact with no `Value:` line makes the gate ask on every call it looks at.
- **Recall.** A fact that matches the prompt is put into the session with its body, a sensitive one too.

## Limits

The account check compares what it is told: for a connector, the agent reads the name and passes it on. Nothing
stops a session that reads a connector without asking.

The value is compared as written, apart from case and spacing. An amount is one value however its separators
and its currency (a symbol, a common code, or a word such as euro or kr) are written; where a number can be read two ways, both count. A rounded, translated or
reworded value is not recognised, nor is a scale word such as "1.2 million". Only MCP tool calls are checked: a shell command or
a web fetch that carries the value is not. With `connectors.gate: false` or `enforcement: "off"` nothing is
asked.
