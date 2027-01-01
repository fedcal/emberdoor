#!/usr/bin/env bash
# In the container: open the installed app, open a project and press the button of the checks, with real mouse and
# keyboard events. A picture of every step goes to /out/<project>/.  press.sh [progetto-di-esempio|progetto-pronto]
set -uo pipefail
. /tmp/session.env
project=${1:-progetto-di-esempio}
mkdir -p "/out/$project"
shot() { import -window root "/out/$project/$1.png"; echo "picture $project/$1"; }
# The clicks are by position, for 1280x900 and Italian: each one is followed by a check that it did its work.
k() { xdotool mousemove "$1" "$2" click 1; sleep "$3"; }
fail() { echo "FAIL $1"; shot fail; exit 1; }
pkill -f '[/]opt/emberdoor/' && sleep 2
rm -rf "$HOME/.config/dev.federicocalo.emberdoor"
# As a menu entry starts it: from a desktop that did not read the person's profile, so without ~/.local/bin.
emberdoor > "/out/$project/app.log" 2>&1 &
sleep "${WAIT_OPEN:-10}"
shot 01-aperta
k 453 341 4; shot 02-scelta-cartella
xdotool search --onlyvisible --name '^Apri la cartella di un progetto$' > /dev/null || fail 'the folder chooser did not open'
# The folder chooser lists the home: the row of the project, then "Apri".
case "$project" in progetto-di-esempio) row=122 ;; progetto-pronto) row=145 ;; *) fail "no row known for $project" ;; esac
k 310 "$row" 1; shot 03-cartella-scelta
k 1150 837 "${WAIT_PROJECT:-12}"; shot 04-progetto-aperto
xdotool search --onlyvisible --name "^$project - Emberdoor$" > /dev/null || fail 'the project did not open'
pgrep -f '[/]opt/emberdoor/' > /dev/null || fail 'the app is gone after the folder chooser'
shot 05-prima-del-pulsante
k 397 398 "${WAIT_CHECKS:-20}"; shot 06-risultato
grep -q '"project.doctor"' "$HOME/.config/dev.federicocalo.emberdoor/log.json" || fail 'the app did not note a run of the checks'
n=7
for _ in 1 2 3 4; do xdotool mousemove 600 500 click --repeat 5 --delay 80 5; sleep 2; shot "0$n-risultato-sotto"; n=$((n + 1)); done
cp "$HOME/.config/dev.federicocalo.emberdoor/log.json" "/out/$project/log.json" 2>/dev/null
echo "files left in the project: $(git -C "$HOME/$project" status --porcelain | wc -l)"
