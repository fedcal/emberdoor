# Checking a palette you already have

## Existing CSS

Name your own tokens. Only `pairs` and `states` are required.

```json
{
  "pairs": [
    { "foreground": "--text", "background": "--page" },
    { "foreground": "--on-error", "background": "--error" },
    { "foreground": "--error", "background": "--page", "kind": "non-text" }
  ],
  "states": {
    "success": { "solid": "--ok",    "cue": { "icon": "check", "shape": "circle",  "label": "Saved" } },
    "error":   { "solid": "--error", "cue": { "icon": "cross", "shape": "octagon", "label": "Error" } }
  },
  "separation": { "min": 0.08 },
  "exempt": [{ "foreground": "--text-off", "background": "--page", "why": "inactive control" }]
}
```

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-palette.mjs" src/theme.css --manifest tokens.manifest.json --json report.json
```

Fill `cue` from the component, not from intention: open the alert and write the icon that is there. A
state whose component shows only a coloured border has no cue, and leaving it out is how it gets found.

Themes are read as in `design-tokens`: `:root`, `[data-theme]` and similar attributes, `.dark`, and
each media query. A scope that is not read as a theme is named by `check-token-contrast.mjs`, and
measured on top of the default theme when it sets a token of a pair.

A cue is checked as written in the manifest: an empty or blank value is no cue. The script cannot see
the page, and every report says so; open the page to check that each declared cue is there.

## A product with no CSS

Put the values in the manifest and pass no stylesheet. This fits a Swift, Kotlin, Flutter or desktop
application, a JavaScript theme object, or a list of hex values from a brand book.

```json
{
  "tokens": {
    "light": { "surface": "#ffffff", "onSurface": "#1b1b1f", "ok": "#0c8462", "error": "#8a1026" },
    "dark":  { "surface": "#131316", "onSurface": "#e4e1e6", "ok": "#4cc39a", "error": "#ff8a90" }
  },
  "pairs": [{ "foreground": "onSurface", "background": "surface" }],
  "states": {
    "success": { "solid": "ok",    "cue": { "icon": "checkmark", "label": "Done" } },
    "error":   { "solid": "error", "cue": { "icon": "xmark",     "label": "Failed" } }
  }
}
```

## Exit codes

| Code | Meaning |
|---|---|
| 0 | every pair, every distance and every cue was measured and passes |
| 1 | at least one finding; what could not be measured is printed too |
| 2 | no finding, but something was not measured: no pairs, fewer than two states, no cue data, an unreadable or translucent colour, a missing file |

## In CI

```yaml
- run: node tools/palette/check-palette.mjs src/styles/palette.css --manifest src/styles/tokens.manifest.json
```

`check-palette.mjs` imports `palette-color.mjs` beside it and `check-token-contrast.mjs` from the
`design-tokens` skill. Copy the three keeping their relative folders, or call them where the plugin is
installed.
