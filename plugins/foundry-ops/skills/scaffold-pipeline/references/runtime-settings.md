# One build, several environments

Development, acceptance and production run **the same bytes**. What differs between them is read
when the application starts, never compiled in. A second build for production ships something
nobody tried.

This has never been run on GitHub. Only the check step below is tested, with a fake `curl`; the
TypeScript is an example and is not tested.

## Browser application (Angular and other single-page apps)

The application fetches `/config.json` before the application starts. Each environment serves its
own copy from outside the artefact (a mounted file, or a web server rule pointing elsewhere), so
the artefact and its digest do not change. Keep a development copy out of `dist/`.

```ts
// main.ts
const response = await fetch('/config.json', { cache: 'no-store' });
if (!response.ok) throw new Error(`config.json: HTTP ${response.status}`);
const settings = await response.json(); // validate the fields you need, and fail here
await bootstrapApplication(AppComponent, {
  providers: [{ provide: APP_SETTINGS, useValue: settings }], // APP_SETTINGS: your InjectionToken
});
```

`environment.ts` files selected by `--configuration` are compiled into the bundle: use them for
build options only, never for an address or a setting that differs between environments.

## Server (Node)

Read `process.env` once at startup, check every required name, and exit with the missing one in
the message. The platform supplies the values per environment.

## Never in a file the browser can read

`config.json`, the bundle and `release.json` are public to anyone who loads the page. Keep out of
all three: a client secret, an API key or token that grants anything, a password, a database or
broker connection string, a private key, signing secrets and internal host names. What the browser
needs to stay secret belongs on a server, which calls the other service itself.

## Only the accepted build goes to production

The acceptance deploy (`staging` in these templates) removes `release.json` before it starts, and
writes it, as `{"digest": "sha256:..."}`, only after its smoke tests pass. The production job runs
this step after it has downloaded `app.tar` from the run that built it, and before it changes
anything:

```yaml
- id: accepted
  name: Production gets only the build acceptance is running
  env:
    ACCEPTED_URL: <ACCEPTANCE-URL>/release.json
  run: |
    set -euo pipefail
    actual="sha256:$(sha256sum app.tar | cut -d' ' -f1)"
    accepted=$(curl -fsS --max-time 10 "$ACCEPTED_URL" | jq -r '.digest // empty')
    if [[ -z "$accepted" || "$accepted" != "$actual" ]]; then
      echo "::error::acceptance runs '${accepted:-nothing}', this is '$actual'"
      exit 1
    fi
    echo "Same build as acceptance: $actual" >> "$GITHUB_STEP_SUMMARY"
```

For a container image there is no `app.tar`: set `actual` to the image digest being deployed.
`reusable-deploy.yml` does not include this step; add it, and the step that writes
`release.json`, for your target.

Limits: anyone who can write to the acceptance site can write the record, and the step shows that
the build ran there and passed its smoke tests, not that a person approved it.
