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

## What the fields do

- **Expiry.** `review-due` (emberdoor-business) lists an expired field and exits 1. Recall leaves it out, and
  `readProfile` in `lib/org-profile.mjs` returns no value for it.
- **Sensitive.** The connector gate asks before an MCP call whose input carries the value, whether the tool
  writes or reads, and names the field, never the value. An expired or replaced sensitive value is still asked
  about. A hand-written sensitive fact with no `Value:` line makes the gate ask on every call it looks at.
- **Recall.** A fact that matches the prompt is put into the session with its body, a sensitive one too.

## Limits

The value is compared as written, apart from case and spacing. An amount is one value however its separators
and its currency (a symbol, a common code, or a word such as euro or kr) are written; where a number can be read two ways, both count. A rounded, translated or
reworded value is not recognised, nor is a scale word such as "1.2 million". Only MCP tool calls are checked: a shell command or
a web fetch that carries the value is not. With `connectors.gate: false` or `enforcement: "off"` nothing is
asked.
