# The organisation profile

Read this before recording what the organisation is (sector, size, markets, a figure a check relies on),
and before a fact is tagged `sensitive`.

The profile is one fact per field, in the project, written with `memory_write`:

| Part of the fact | Content |
|---|---|
| `tags` | `profile`, `field:<name>`, and `sensitive` for a value that must not leave unasked |
| `body` | one line `Value: <value>`, then where it came from |
| `expires` | the day after which the field is not to be trusted; set one per field |

To change a field, write a fact that supersedes the old one.

## What the fields do

- **Expiry.** `review-due` (emberdoor-business) lists an expired field and exits 1. Recall leaves it out, and
  `readProfile` in `lib/org-profile.mjs` returns no value for it.
- **Sensitive.** The connector gate asks before an MCP call whose input carries the value, whether the tool
  writes or reads, and names the field, never the value. An expired sensitive value is still asked about.

## Limits

The value is compared as written, apart from case, spacing and the thousands separators of a number. A
rounded, translated or reworded value is not recognised. Only MCP tool calls are checked: a shell command or
a web fetch that carries the value is not. With `connectors.gate: false` or `enforcement: "off"` nothing is
asked.
