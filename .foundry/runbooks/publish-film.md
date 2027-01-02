---
title: Publish the presentation video on the documentation site
trigger: video, film, presentation video, publish the film, player, filmato, video di presentazione
owner: maintainer
lastVerified: 2027-01-02
risk: medium
---

# Publish the presentation video

The player is on the home page of both languages. The films are assets of a GitHub release and are added to
the Pages artefact when the site is built. **Not run yet**: no step below has published anything.

## When to use

Publishing the films for the first time (not before 2027-01-12), or replacing them.

## When not to use

- Making the films: `film/build.sh` of the video work folder.
- Trying the player on this machine: `site/README.md`, "The presentation video".

## Steps

1. Take the ten final files, Italian and English: `emberdoor-v1-<lang>.mp4`, `-muto.mp4`, `-poster.jpg`,
   `.it.vtt`, `.en.vtt`. A draft carries "BOZZA" in the picture: look at both posters before going on.
2. Check that the chapter times and `seconds` in `site/src/data/film.json` are those of the film's
   `film.json`.
3. On the day, not before: a published release can be downloaded by anyone.

   ```bash
   gh release create film-v1 --title "Presentation video" --notes "" --latest=false emberdoor-v1-*
   shasum -a 256 emberdoor-v1-*
   ```

   `--latest=false` keeps the version release as the latest one. The tag has no `v*.*.*` form, so the
   `Release` workflow does not start.
4. In `site/src/data/film.json` set `"release": "film-v1"` and `sha256` to `{ "<file name>": "<hash>" }` for
   all ten files.
5. Build and test on the branch: `(cd site && npm run build)`, then from the root
   `node --test site/test/film-player.test.mjs`.
6. Merge into `main`. `Documentation` builds, fetches, checks and publishes.

## Verify

- `curl -sI https://emberdoor.federicocalo.dev/film/emberdoor-v1-it.mp4` answers 200 with `video/mp4`, and
  with `-H 'Range: bytes=0-99'` it answers 206.
- On a real iPhone and with a screen reader: play, music off, subtitles, language, full screen.

## Replacing a film

Use a new tag (`film-v2`) and new hashes. Never replace the assets of a published tag: a build of an old
commit would then fail its checksum.

## Rollback

Set `"release": null`, empty `sha256`, merge. The next deployment has no player and no film.
