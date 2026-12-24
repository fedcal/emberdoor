#!/bin/bash
# Brings a branch written under the old name onto the present main, under the new name.
#   cross.sh <branch> [-m "<subject>"]        start: a new worktree and a new local branch x/<branch>
#   cross.sh --continue <branch>              after you solved and `git add`ed what it listed
#   cross.sh --continue <branch> --hooks-read after you read the hook code it listed
# -m leaves one commit on main instead of the history of the branch.
# Run it anywhere in the repository. It never writes to the original branch or its worktree, never pushes,
# never solves a conflict of content. Only what a generator writes (whole files, and the regions between
# `gen:` marks) is taken from main and generated again.
# Exit: 0 crossed, 1 refused or failed, 2 wrong usage, 3 something for a person (listed).
#
# Why two merges. OLD is the last tree of main under the old name; NEW is the same tree after rename.mjs.
# First OLD is merged into the branch, old name against old name. Then the result is renamed and recorded
# as a merge of NEW. So git compares the branch with main only from NEW on, and the rename itself can
# never conflict.
#
# SQUASHED is for branches built on work that main received as other, squashed commits. The local
# reference refs/cross/squashed names the last original commit of that work, whose tree equals OLD. Its
# history is used for the merge and left out of the result, so such a branch needs -m.
#
# CROSS_OLD and CROSS_NEW exist for the test. CROSS_TRAILER is added at the end of each commit message.
set -euo pipefail
OLD=${CROSS_OLD:-85c72ed595737bc5b44adf929fda2c9de7f8407b}
NEW=${CROSS_NEW:-d0cf35cfdfae95ff3edb70983776e0bdbee73d19}
TRAILER=${CROSS_TRAILER:+$'\n\n'$CROSS_TRAILER}
HERE=$(cd "$(dirname "$0")" && pwd)
D='site/src/content/docs/(en|it)'
# Found by experiment on 0.3.5: spoilt, then written again byte for byte by the generators.
WHOLE="^(plugins/[a-z]+-[a-z]+/(README\.md|hooks/integrity\.json)|site/src/data/project-status\.json|$D/(how-to/troubleshooting|plugins/index|project/(changelog|contributors|decisions|press|roadmap)|reference/(index|agents|authoring|packs|profiles|skills)|reference/gates/[^/]+|integrations/(add-to-existing-project|github|gitlab|index|jira|linear|slack))\.md)$"

die() { echo "cross: $1" >&2; exit "${2:-1}"; }
usage() { sed -n '2,6p' "$0" >&2; exit 2; }

GO= ; READ= ; MSG= ; BRANCH=
while [ $# -gt 0 ]; do case $1 in
  --continue) GO=1;; --hooks-read) READ=1;; -m) [ $# -gt 1 ] || usage; MSG=$2; shift;;
  -*) usage;; *) [ -z "$BRANCH" ] || usage; BRANCH=$1;; esac; shift; done
[ -n "$BRANCH" ] || usage
SHORT=${BRANCH#origin/}; X=x/$SHORT
R=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
W=$R/.claude/worktrees/x-$(echo "$SHORT" | tr / -)
g() { git -C "$W" -c core.quotePath=false -c rerere.enabled=true -c rerere.autoupdate=false "$@"; }

# Notes and logs live with the worktree, out of its files: they go away when it is removed.
place() { N=$(g rev-parse --absolute-git-dir)/cross; mkdir -p "$N"; }
state() { printf '%s\n' "$STEP" "$ONTO" "$MSG" > "$N/state"; }

if [ -z "$GO" ]; then
  git -C "$R" rev-parse -q --verify "$BRANCH^{commit}" > /dev/null || die "no such branch: $BRANCH"
  [ ! -e "$W" ] || die "$W exists: go on with --continue, or remove that worktree yourself"
  ! git -C "$R" show-ref -q --verify "refs/heads/$X" || die "$X exists: remove that branch yourself to start again"
  git -C "$R" fetch -q origin main
  ONTO=$(git -C "$R" rev-parse origin/main)
  git -C "$R" merge-base --is-ancestor "$NEW" "$ONTO" || die "main does not hold the rename"
  ! git -C "$R" merge-base --is-ancestor "$NEW" "$BRANCH" || die "$BRANCH is under the new name already: merge main into it"
  FROM=$OLD
  if SQUASHED=$(git -C "$R" rev-parse -q --verify "refs/cross/squashed^{commit}"); then
    [ "$(git -C "$R" rev-parse "$SQUASHED^{tree}")" = "$(git -C "$R" rev-parse "$OLD^{tree}")" ] || die "refs/cross/squashed does not have the tree of $OLD"
    if ! git -C "$R" merge-base --is-ancestor "$(git -C "$R" merge-base "$BRANCH" "$SQUASHED")" "$ONTO"; then
      FROM=$SQUASHED; [ -n "$MSG" ] || die "$BRANCH holds commits that main received squashed: give the subject of the one commit with -m"
    fi
  fi
  git -C "$R" worktree add -q --no-track -b "$X" "$W" "$BRANCH"
  place; STEP=old; state
  g merge -q --no-ff --no-commit "$FROM" > /dev/null 2>&1 || g rev-parse -q --verify MERGE_HEAD > /dev/null || die "the merge of the old main failed: run it by hand in $W"
  echo "$BRANCH $(git -C "$R" rev-parse --short "$BRANCH") -> $X, onto main $(git -C "$R" rev-parse --short "$ONTO")"
else
  [ -d "$W" ] || die "nothing to continue: $W is missing"
  place; [ -f "$N/state" ] || die "nothing to continue in $W"
  { IFS= read -r STEP; IFS= read -r ONTO; IFS= read -r M0; } < "$N/state"; [ -n "$MSG" ] || MSG=$M0
fi

# The released sections of the changelog: they belong to main.
released() { sed -n '/^## \[[0-9]/,$p'; }

# Takes main's side of the files that are generated whole, then stops if anything is left.
settled() {
  local f bad= n
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    if echo "$f" | grep -qE "$WHOLE" && [ "$(g ls-files -u -- "$f" | awk '$3!=1' | wc -l)" -eq 2 ]; then
      g checkout -q --theirs -- "$f"; g add -- "$f"; echo "  generated, written again at the end: $f"
    elif node "$HERE/cross-regions.mjs" "$W/$f"; then g add -- "$f"; echo "  only in generated regions, written again at the end: $f"
    else bad="$bad$f"$'\n'; fi
  done < <(g diff --name-only --diff-filter=U)
  if [ -n "$bad" ]; then
    echo "STOP: conflicts for a person, in $W ($1):"
    printf %s "$bad" | while IFS= read -r f; do
      n=$(grep -c '^<<<<<<< ' "$W/$f" 2>/dev/null || true)
      echo "  $(g status --porcelain -- "$f" | cut -c1-2) $f: $([ "${n:-0}" -gt 0 ] && echo "$n place(s)" || echo 'no marks: one side removed it, or an answer given before was filled in; read it')"
    done
    echo "Solve them there, \`git add\` each, then: $0 --continue $BRANCH"; exit 3
  fi
  f=$(g diff --cached --name-only -z -G'^(<<<<<<<|>>>>>>>) ' | tr '\0' '\n' | while IFS= read -r f; do [ ! -f "$W/$f" ] || ! grep -qE '^(<<<<<<<|>>>>>>>) ' "$W/$f" || echo "  $f"; done)
  [ -z "$f" ] || { echo "STOP: conflict marks are still in:"; echo "$f"; exit 3; }
}
save() { g add -A; g diff --cached --quiet || g commit -qm "$1$TRAILER"; }

if [ "$STEP" = old ]; then
  settled "the branch against the last main under the old name"
  ! g rev-parse -q --verify MERGE_HEAD > /dev/null || g commit -qm "Merge the last main under the old name$TRAILER"
  [ -z "$(g status --porcelain)" ] || die "not clean: $W"
  # The rename makes one name of two: a list of both names would say the new one twice, and nothing would fail.
  g diff -U0 "$OLD" HEAD -- 'plugins/*.mjs' 'scripts/*.mjs' 'site/scripts/*.mjs' | awk '/^\+\+\+ /{f=substr($0,7)} /^\+[^+]/ && tolower($0) ~ /foundry.*emberdoor|emberdoor.*foundry/{print "  " f ": " substr($0,2,110)}' > "$N/both"
  g ls-files | sed -nE 's#^(.+/\.foundry)/.*#  \1#p' | sort -u > "$N/folders"
  git -C "$R" archive "$OLD" scripts/rename | tar -x -C "$N"
  node "$N/scripts/rename/rename.mjs" --root "$W" --apply | head -1
  g add -A
  g update-ref HEAD "$(printf '%s' "Carry the branch across the change of name (written by scripts/rename)$TRAILER" | g commit-tree "$(g write-tree)" -p HEAD -p "$NEW")"
  STEP=new; state
  g merge -q --no-ff --no-commit "$ONTO" > /dev/null 2>&1 || g rev-parse -q --verify MERGE_HEAD > /dev/null || die "the merge of main failed: run it by hand in $W"
fi

if [ "$STEP" = new ]; then
  settled "the renamed branch against the present main"
  if ! cmp -s <(released < "$W/CHANGELOG.md") <(g show "$ONTO:CHANGELOG.md" | released); then
    echo "STOP: CHANGELOG.md changes a section that is already released. Move the lines of the branch under [Unreleased] and leave the rest as on main, in $W:"
    diff <(g show "$ONTO:CHANGELOG.md" | released) <(released < "$W/CHANGELOG.md") | grep '^[<>]' | cut -c1-140 | head -12 || true
    B=$(g rev-parse -q --verify MERGE_HEAD > /dev/null && echo HEAD || echo HEAD^1)
    if node "$HERE/cross-changelog.mjs" "$W" "$NEW" "$B" "$ONTO" "$N/CHANGELOG.md"; then
      echo "A proposal to read, nothing was applied: diff '$N/CHANGELOG.md' '$W/CHANGELOG.md'"
    else echo "No proposal: the branch changed lines that were there, or main has unreleased entries. Write it by hand."; fi
    echo "Then \`git add CHANGELOG.md\` and: $0 --continue $BRANCH"; exit 3
  fi
  ! g rev-parse -q --verify MERGE_HEAD > /dev/null || g commit -qm "Merge main under the new name$TRAILER"
  if [ -n "$MSG" ]; then g update-ref HEAD "$(printf '%s' "$MSG$TRAILER" | g commit-tree 'HEAD^{tree}' -p "$ONTO")"; fi
  STEP=made; state
fi

[ -z "$(g status --porcelain)" ] || die "not clean: $W (commit what you changed, then --continue)"
cd "$W"
if ! node scripts/hook-integrity.mjs > /dev/null 2>&1; then
  if [ -z "$READ" ]; then
    echo "STOP: the hook code differs from its recorded hashes. Read this first, in $W:"
    echo "  git diff $(g rev-parse --short "$ONTO") -- 'plugins/*/hooks/*' 'plugins/*/lib/*'   # $(g diff --shortstat "$ONTO" -- 'plugins/*/hooks/*' 'plugins/*/lib/*')"
    echo "Then: $0 --continue $BRANCH --hooks-read"; exit 3
  fi
  node scripts/hook-integrity.mjs --write > /dev/null
fi
if [ ! -d site/node_modules ]; then
  # A copy that shares the blocks on disk, when some worktree has the same lock file.
  for d in "$R/site" "$R"/.claude/worktrees/*/site; do
    [ -d "$d/node_modules" ] && [ ! -L "$d/node_modules" ] && cmp -s "$d/package-lock.json" site/package-lock.json && { cp -cR "$d/node_modules" site/node_modules 2>/dev/null || cp -R "$d/node_modules" site/node_modules; } && break
  done
  [ -d site/node_modules ] || (cd site && npm ci --silent)
fi
LOG=$N/gen.log
gen() { (cd site && npm run gen > "$LOG" 2>&1) || { grep -E 'exited|failed|Error|must|stale' "$LOG" | head -12; die "a generator failed: correct its source in $W, commit, then --continue ($LOG)"; }; }
node scripts/gen-plugin-readmes.mjs > "$LOG" 2>&1 || { tail -5 "$LOG"; die "the plugin READMEs could not be written"; }
gen; save "chore: files generated again after the change of name"
gen; save "docs(site): page dates from the history"

BAD=0
node scripts/rename/rename.mjs --check 2>&1 | tail -20 || BAD=1
node scripts/validate-assets.mjs 2>&1 | tail -3 || BAD=1
[ ! -s "$N/both" ] || { echo "BOTH NAMES: $(wc -l < "$N/both" | tr -d ' ') line(s) of the branch named the product both ways before the rename, which leaves the new name twice. Take the names from lib/names.mjs."; head -15 "$N/both"; }
[ ! -s "$N/folders" ] || { echo "OLD FOLDER: state folders below the root keep the old name; move those that a test expects under the new one:"; cat "$N/folders"; }
ONE=$(g diff -U0 "$ONTO" -- 'plugins/*.mjs' 'scripts/*.mjs' ':!plugins/*/test/*' ':!*.test.mjs' | awk '/^\+\+\+ /{f=substr($0,7)} /^\+[^+]/ && /\.emberdoor([^.a-z]|$)|EMBERDOOR_[A-Z]/{print "  " f ": " substr($0,2,110)}')
[ -z "$ONE" ] || { echo "READ: $(echo "$ONE" | wc -l | tr -d ' ') line(s) of the branch name the state folder or a variable by the new name only. A project set up before 0.3.5 has the old one: code must ask lib/names.mjs or lib/state-folders.mjs."; echo "$ONE" | head -15; }
[ -z "$(g diff --name-only "$ONTO" -- brand/source site/scripts/brand site/scripts/make-brand.mjs)" ] || echo "TODO: the sources of the pictures changed: run node site/scripts/make-brand.mjs"
echo "$X $(g rev-parse --short HEAD) in $W: $(g diff --shortstat "$ONTO")"
[ $BAD = 0 ] || die "a check above is red"
echo "crossed. Not done here: the full tests, the site build, the recorded test count."
