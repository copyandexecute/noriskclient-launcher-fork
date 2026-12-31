#!/usr/bin/env bash
O=$GITHUB_WORKSPACE/out; mkdir -p "$O"; cd "$GITHUB_WORKSPACE/simtest"; N=0
T(){ local s=$1; shift; perl -e 'alarm shift; exec @ARGV' "$s" "$@"; }
L(){ echo "$(date +%T) $*" | tee -a "$O/steps.txt"; }
shot(){ N=$((N+1)); T 150 xcrun simctl io "$I" screenshot "$O/$(printf %02d $N)-$1.png" >/dev/null 2>&1; }
ctl(){ curl -s -m 20 "http://127.0.0.1:47190/ctl/$1"; }
live(){ for i in $(seq 1 100); do ctl stats | grep -q '"live": true' && break; sleep 4; done; sleep 12; }
click(){ ctl "click?name=$1" >/dev/null; sleep "${2:-3}"; }
sound(){ L "$1: $(ctl stats)"; }
B=$(plutil -extract CFBundleIdentifier raw "$APPDIR/Info.plist"); plutil -p "$APPDIR/Info.plist" | grep -A3 -iE 'Background|Microphone' | tee "$O/plist.txt"
OPUS_LIB=/tmp/opus/lib/libopus.dylib PYTHONUNBUFFERED=1 nohup python3 call.py 47190 >/tmp/call.log 2>&1 </dev/null & sleep 5; cat /tmp/call.log; L "server: $(ctl stats)"
I=$(xcrun simctl list devices available | grep -E 'iPhone 1[67] Pro \(' | head -1 | grep -oE '[0-9A-F-]{36}'); L "boot $I"; T 60 xcrun simctl boot "$I"; T 900 xcrun simctl bootstatus "$I" -b >/dev/null; L "booted $?"
T 900 xcrun simctl install "$I" "$APPDIR"; L "installed $?"; T 240 xcrun simctl privacy "$I" grant microphone "$B"; L "microphone granted $?"
T 400 xcrun simctl launch --stdout="$O/app.txt" --stderr="$O/app-errors.txt" "$I" "$B"; for i in $(seq 1 60); do find "$(T 60 xcrun simctl get_app_container "$I" "$B" data)" -name launcher_config.json | grep -q . && break; sleep 4; done; sleep 10; shot first; T 120 xcrun simctl terminate "$I" "$B"
D=$(find "$(T 60 xcrun simctl get_app_container "$I" "$B" data)" -name launcher_config.json | head -1); L "data ${D:+found}"; python3 accounts.py > "$(dirname "$D")/accounts.json"
(xcrun simctl spawn "$I" log stream --style compact --predicate 'process CONTAINS[c] "norisk"' > /tmp/ios.log 2>&1 &)
T 400 xcrun simctl launch --stdout="$O/app.txt" --stderr="$O/app-errors.txt" "$I" "$B"; live; shot home; L "signed in: $(ctl stats)"
L "== friend calls"; ctl ring >/dev/null; sleep 4; shot ringing; click Accept 12; shot in-call; sound "in the app"
L "== background"; T 200 xcrun simctl launch "$I" com.apple.Preferences; sleep 5; shot background; for i in 1 2 3; do sleep 20; sound background; done; T 200 xcrun simctl launch "$I" "$B"; sleep 6; shot back; sound "back in the app"
L "== mute"; click Mute; sound muted; click Unmute; sound unmuted
L "== hang up"; click Disconnect 5; sound "hung up"; shot hung-up
L "== phone calls the friend"; click Friends; click Alex_Local; shot chat; click "Call Alex" 3; shot calling; sleep 8; sound "own call"; shot own-call; ctl end >/dev/null; sleep 4; shot ended; L "friend ended: $(ctl stats)"
L "== microphone refused"; T 240 xcrun simctl privacy "$I" revoke microphone "$B"; sleep 3; T 400 xcrun simctl launch --stdout="$O/app.txt" --stderr="$O/app-errors.txt" "$I" "$B"; live; ctl ring >/dev/null; sleep 3; click Accept 8; sound refused; shot refused
grep -iE 'norisk|voice|audio|crash|panic' /tmp/ios.log | tail -1500 > "$O/log.txt"; cp /tmp/call.log "$O/server.txt"; cp ~/Library/Logs/DiagnosticReports/*orisk* "$O/" 2>/dev/null; true
