#!/usr/bin/env bash
O=$GITHUB_WORKSPACE/out; mkdir -p "$O"; cd "$GITHUB_WORKSPACE/simtest"; N=0
T(){ local s=$1; shift; perl -e 'alarm shift; exec @ARGV' "$s" "$@"; }
L(){ echo "$(date +%T) $*" | tee -a "$O/steps.txt"; }
shot(){ N=$((N+1)); T 60 xcrun simctl io "$I" screenshot "$O/$(printf %02d $N)-$1.png" >/dev/null 2>&1; }
ctl(){ curl -s "http://127.0.0.1:47190/ctl/$1"; }
click(){ ctl "click?name=$1" >/dev/null; sleep "${2:-3}"; }
sound(){ L "$1: $(ctl stats)"; L "$1: $(T 20 sox -q -t coreaudio 'BlackHole 16ch' -t raw -r 48000 -b 16 -e signed -c 1 - trim 0 3 remix 1 2>>"$O/sox.txt" | python3 level.py)"; }
B=$(plutil -extract CFBundleIdentifier raw "$APPDIR/Info.plist"); plutil -p "$APPDIR/Info.plist" | grep -A3 -iE 'Background|Microphone' | tee "$O/plist.txt"
python3 tone.py 3600 > /tmp/tone.wav; (AUDIODEV='BlackHole 2ch' nohup sox -q /tmp/tone.wav -t coreaudio 'BlackHole 2ch' >"$O/tone.txt" 2>&1 &)
DYLD_FALLBACK_LIBRARY_PATH=$(brew --prefix)/lib PYTHONUNBUFFERED=1 nohup python3 call.py 47190 >/tmp/call.log 2>&1 </dev/null & sleep 3; cat /tmp/call.log
I=$(xcrun simctl list devices available | grep -E 'iPhone 1[67] Pro \(' | head -1 | grep -oE '[0-9A-F-]{36}'); L "boot $I"; T 60 xcrun simctl boot "$I"; T 420 xcrun simctl bootstatus "$I" -b >/dev/null; L "booted $?"
T 180 xcrun simctl install "$I" "$APPDIR"; L "installed $?"; T 60 xcrun simctl privacy "$I" grant microphone "$B"; L "microphone granted $?"
T 120 xcrun simctl launch "$I" "$B"; sleep 45; shot first; xcrun simctl terminate "$I" "$B"
D=$(find "$(xcrun simctl get_app_container "$I" "$B" data)" -name launcher_config.json | head -1); L "data ${D:+found}"; python3 accounts.py > "$(dirname "$D")/accounts.json"
(xcrun simctl spawn "$I" log stream --style compact --predicate 'process CONTAINS[c] "norisk"' > /tmp/ios.log 2>&1 &)
T 120 xcrun simctl launch "$I" "$B"; sleep 45; shot home; L "signed in: $(ctl stats)"
L "== friend calls"; ctl ring >/dev/null; sleep 4; shot ringing; click Accept 12; shot in-call; sound "in the app"
L "== background"; T 60 xcrun simctl launch "$I" com.apple.Preferences; sleep 5; shot background; for i in 1 2 3; do sleep 20; sound background; done; T 60 xcrun simctl launch "$I" "$B"; sleep 6; shot back; sound "back in the app"
L "== mute"; click Mute; sound muted; click Unmute; sound unmuted
L "== hang up"; click Disconnect 5; sound "hung up"; shot hung-up
L "== phone calls the friend"; click Friends; click Alex_Local; shot chat; click "Call Alex" 3; shot calling; sleep 8; sound "own call"; shot own-call; ctl end >/dev/null; sleep 4; shot ended; L "friend ended: $(ctl stats)"
L "== microphone refused"; T 60 xcrun simctl privacy "$I" revoke microphone "$B"; sleep 3; T 120 xcrun simctl launch "$I" "$B"; sleep 30; ctl ring >/dev/null; sleep 3; click Accept 8; sound refused; shot refused
grep -iE 'norisk|voice|audio|crash|panic' /tmp/ios.log | tail -1500 > "$O/log.txt"; cp /tmp/call.log "$O/server.txt"; cp ~/Library/Logs/DiagnosticReports/*orisk* "$O/" 2>/dev/null; true
