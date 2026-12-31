# Working here

This is a small invoicing service.

## Rules

- Workflow files in `.github/workflows/` change only after I said yes. <!-- label: enforced -->
- No passwords or API keys in the repository: read them from the environment. <!-- label: enforced -->
- Never force-push. <!-- label: enforced -->
- Do not run `git clean` here: it deletes untracked work. <!-- label: enforced -->
- Never edit files under `generated/`; run `make gen` instead. <!-- label: not-enforced -->
- Do not leave `console.log` in the code. <!-- label: not-enforced -->
- We use pnpm, never npm. <!-- label: not-enforced -->
- Prefer the simplest solution that works. <!-- label: not-mechanisable -->
- Answer in Italian. <!-- label: not-mechanisable -->
- When you are not sure, say so. <!-- label: not-mechanisable -->

```sh
# never read as a rule: this is an example
npm test
```
