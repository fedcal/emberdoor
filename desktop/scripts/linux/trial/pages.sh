# shellcheck shell=bash
# Trials 4 to 12 of the Ubuntu guide on the installed app, as a person does them: real clicks, the real folder
# chooser and the real questions. Read by inside.sh, which sets the display and the functions used here.
# Claude Code and the plugin are installed with no login. gh has no account: that part needs one.
# The form of the delivery file is found by the labels read from the screen (find.py). The other clicks are by
# position, for this screen (1280x900), English and the fonts of these images: LOOK AT THE PICTURES. Only what the
# script can see by itself is said ok or FAIL.
echo '--- pages: trials 4 to 12'
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends nodejs npm gh python3 tesseract-ocr tesseract-ocr-eng > /out/pages-tools.log 2>&1 || exit 2
sudo npm install -g @anthropic-ai/claude-code >> /out/pages-tools.log 2>&1 || exit 2
timeout 300 claude plugin marketplace add fedcal/emberdoor < /dev/null >> /out/pages-tools.log 2>&1
timeout 300 claude plugin install emberdoor-core@emberdoor < /dev/null >> /out/pages-tools.log 2>&1 || say FAIL 'the plugin installs with no login'
k() { xdotool mousemove "$1" "$2" click 1; sleep "${3:-2}"; }
wheel() { local i; xdotool mousemove 600 500; for ((i = 0; i < $2; i++)); do xdotool click "$1"; done; sleep 2; }
# A label of the page, read from the screen (the page scrolls down to it): found, or a failure of the trial.
at() { python3 /trial/find.py "$1" 2>> /out/find.log; }
press() {
  local where
  where=$(at "$1") || { say FAIL "there is '$1' on the page"; return 1; }
  # shellcheck disable=SC2086
  k $where 2
}
seen() { at "$1" > /dev/null; }
text() { xdotool type --delay 40 "$1"; }
running() { pgrep -f '[/]opt/emberdoor/' > /dev/null; }
rm -r "$HOME/.config/dev.federicocalo.emberdoor"
git init -q "$HOME/prova-emberdoor"
emberdoor > /tmp/pages.log 2>&1 & pid=$!
sleep 10
# The clicks are by position: a check of its own says that each one found what it was for.
config=$HOME/.config/dev.federicocalo.emberdoor
chooser() { xdotool search --onlyvisible --name '^Open a project folder$' > /dev/null 2>&1; }
# The app notes what it did: it looks at the programs of a project only once one is open.
opened() { grep -q '"project.inspect"' "$config/log.json" 2>/dev/null; }
evidence() {
  cp /tmp/pages.log /out/pages.log
  cp "$config/running" /out/running.txt 2>/dev/null
  cp "$config/log.json" /out/log.json 2>/dev/null
  find "$config" "$HOME" -maxdepth 4 \( -name '*.dmp' -o -name 'core' -o -name 'core.*' \) -type f -exec cp {} /out/ \; 2>/dev/null
}
ulimit -c unlimited
k 416 364 4; shot 06-chooser
check 'the folder chooser is on the screen' chooser
k 323 122 1; k 1152 837 8; shot 06-project
check 'the app is still running after the folder chooser' running
check 'the folder chooser is gone' bash -c '! xdotool search --onlyvisible --name "^Open a project folder$" > /dev/null 2>&1'
check 'the project really opened' opened
evidence
running || { evidence; echo 'what the app and GTK wrote:'; tail -30 /tmp/pages.log; echo 'the pages after this one are not measured'; return 0; }
k 391 398 45; wheel 5 8; shot 07-checks
check '7. the checks leave no file in the folder' test -z "$(git -C "$HOME/prova-emberdoor" status --porcelain)"
k 90 514 8; shot 07-plugins
k 111 422 3; wheel 5 4; k 388 597 8; shot 08-github-check
k 116 468 4
press Identifier; text prova
press GitHub
press Repository; text fedcal/emberdoor
press 'Add a component'
press Identifier; text app
press Folder; xdotool key ctrl+a; text .
press 'What builds it'; xdotool key ctrl+a; text node; sleep 1
press 'Show the difference'
check '9. the difference is shown' seen 'What would change'
check '9. with the button that would write it' seen 'Write the file'
shot 09-difference
check '9. showing the difference writes nothing' test -z "$(git -C "$HOME/prova-emberdoor" status --porcelain)"
press 'Leave the file as it is'; press 'Show the difference'; press 'Write the file'; shot 10-question
# The question is a window of the system: its button is found from where that window is, not from a fixed point.
question() { xdotool search --onlyvisible --name '^Make a delivery file' 2>/dev/null | head -1; }
written() { test -n "$(git -C "$HOME/prova-emberdoor" status --porcelain)"; }
check '10. the app asks before it writes' test -n "$(question)"
if asked=$(question) && [ -n "$asked" ]; then
  eval "$(xdotool getwindowgeometry --shell "$asked")"
  echo "note the question is at $X,$Y and measures ${WIDTH}x$HEIGHT"
  # Relative to the window: the position xdotool reports is off by the frame under some window managers.
  xdotool mousemove --window "$asked" $((WIDTH * 3 / 4)) $((HEIGHT - 18)) click 1
  for _ in $(seq 20); do written && break; sleep 1; done
fi
shot 10-written
# Said here too: the run keeps what it saw, and its log is read before anybody opens that.
written || { echo 'what the app noted:'; tail -c 3000 "$config/log.json"; echo; }
k 116 468 3; wheel 4 80; press Identifier; text x; wmctrl -c ' - Emberdoor'; sleep 3; shot 10-close
check '10. closing with a change unsaved shows the question' bash -c 'xdotool search --onlyvisible --name "^Close without saving" > /dev/null 2>&1'
k 483 490 2
evidence
check '10. the file was written in the project' written
check '10. and it names the repository that was typed' grep -q '"repository": "fedcal/emberdoor"' "$HOME/prova-emberdoor/.emberdoor/delivery.json"
check '10. closing with a change unsaved asks, and going back keeps it open' running
k 83 376 4; k 402 378 8; shot 11-github
k 85 284 3; wheel 5 40; k 445 505 5; shot 12-claude
k 85 694 3; shot 04-about
# RELEASE_MARK: this package was marked as a release, for the trial only. It asks the site for the list of versions,
# and says what it found: nothing while no list is published, then the latest version or a newer one. Each of these is
# only said when a server answered. A list that cannot be trusted or read is none of them, and stays a failure.
answered() { seen 'There is no update...' || seen 'This is the latest...' || seen 'Version 0...'; }
if [ -n "${RELEASE_MARK:-}" ]; then
  check 'a release copy gets an answer about newer versions, and says it' answered
  check 'it goes on running' running
  check 'nothing was downloaded' test -z "$(ls -A "$config/updates" 2>/dev/null)"
  check 'the app wrote no error about updates' bash -c '! grep -q "^updates:" /tmp/pages.log'
else
  check 'an unsigned copy says that it does not update itself' seen 'This copy is not signed...'
fi
shot 04-updates
k 94 602 3; wheel 4 40; k 638 355 3; shot 05-dark; wmctrl -c ' - Emberdoor'; sleep 3
# The form still holds the unsaved letter: the question comes again.
if xdotool search --name 'Close without saving' > /dev/null; then k 794 490 3; fi
check '5. the window closes' bash -c "! kill -0 $pid 2>/dev/null"
evidence
check 'a closed app leaves no mark of a run that did not end' test ! -e "$config/running"
emberdoor > /tmp/pages.log 2>&1 & pid=$!
sleep 10; shot 05-reopened
k 111 334 3; wheel 5 4; k 392 423 3; shot 08-guide
wmctrl -c ' - Emberdoor'; sleep 3
cat /tmp/pages.log >> /out/pages.log
