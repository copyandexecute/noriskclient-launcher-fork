#!/usr/bin/env bash
P=gg.norisk.noriskclient; A=$P/gg.norisk.NoRiskClientLauncherV3.MainActivity; O=$GITHUB_WORKSPACE/out; mkdir -p "$O"; cd "$GITHUB_WORKSPACE/simtest"; N=0
L(){ echo "$(date +%T) $*" | tee -a "$O/steps.txt"; }
shot(){ N=$((N+1)); adb exec-out screencap -p > "$O/$(printf %02d $N)-$1.png"; }
ctl(){ curl -s "http://127.0.0.1:47190/ctl/$1"; }
sound(){ L "$1: $(ctl stats)"; timeout 3 parec -d speaker.monitor --format=s16le --rate=48000 --channels=1 >/tmp/r; L "$1: $(python3 level.py </tmp/r)"; K=$((${K:-0}+1)); [ $K = 1 ] && cp /tmp/r "$O/first.raw"; true; }
phone(){ L "$1: $(adb shell dumpsys audio | grep -oE 'MODE_(IN_[A-Z]+|NORMAL|RINGTONE)' | head -1) | $(adb shell dumpsys audio | grep -iE 'communication device|mActiveCommunicationDevice' | head -2 | tr -s ' \r\n' ' ') | service $(adb shell dumpsys activity services $P | grep -oE 'isForeground=[a-z]+ foregroundId=[0-9]+ types=[0-9A-Fx]+' | head -1)"; }
button(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb exec-out cat /sdcard/u.xml | tr '>' '\n' | grep -E "$1" | head -1 | grep -oE '[0-9]+' >/tmp/n; adb exec-out cat /sdcard/u.xml | tr '>' '\n' | grep -E "$1" | head -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' | { read -r a b c d; [ -n "$d" ] && adb shell input tap $(((a+c)/2)) $(((b+d)/2)) && echo "tapped $1" || echo "no $1"; }; }
tap(){ adb shell input tap "$1" "$2"; }
calm(){ for i in 1 2 3; do adb shell dumpsys window | grep -q "Application Not Responding" || break; button aerr_wait; sleep 5; done; }
start(){ adb shell am start -W $A >/dev/null; sleep "${1:-25}"; }

adb shell settings put global hide_error_dialogs 1; sleep 45; calm; adb emu avd hostmicon; L "emulator sound: $(pactl list short sink-inputs | tr "\n\t" "; ") | $(pactl list short source-outputs | tr "\n\t" "; ")"; adb shell settings put global hide_error_dialogs 1; adb install -r "$O/app.apk"; adb logcat -c
start 40; shot first; adb shell am force-stop $P
D=$(adb shell run-as $P find . -name launcher_config.json | head -1 | tr -d '\r'); L "data in $D"; python3 accounts.py > /tmp/a.json
adb push /tmp/a.json /data/local/tmp/a.json >/dev/null; adb shell chmod 644 /data/local/tmp/a.json; adb shell "run-as $P cp /data/local/tmp/a.json $(dirname "$D")/accounts.json"
start 30; calm; shot home; L "signed in: $(ctl stats)"

L "== friend calls, permission dialog"; calm; ctl ring >/dev/null; sleep 3; shot ringing; tap 765 680 accept; sleep 4; shot permission; button permission_allow_foreground_only; sleep 8; shot in-call; sound "in the app"; phone "in the app"; adb shell dumpsys media.audio_flinger > "$O/flinger.txt"; adb shell dumpsys audio | grep -iE -A6 "STREAM_VOICE_CALL|STREAM_MUSIC:" > "$O/volume.txt"
L "== home button"; adb shell input keyevent HOME; sleep 5; shot background; for i in 1 2 3; do sleep 20; sound "background"; done; phone background
adb shell cmd statusbar expand-notifications; sleep 3; shot notification; adb shell cmd statusbar collapse
L "== screen off"; adb shell input keyevent SLEEP; for i in 1 2 3; do sleep 20; sound "screen off"; done; adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; start 5; shot back
L "== normal phone call in between"; adb emu gsm call 5551234; sleep 5; shot gsm-ringing; adb shell input keyevent CALL; sleep 6; sound "during the phone call"; adb emu gsm cancel 5551234; sleep 8; start 4; sound "after the phone call"; phone "after the phone call"; shot after-gsm
L "== mute"; tap 707 217 mute; sleep 3; sound muted; tap 707 217 unmute; sleep 3; sound unmuted
L "== hang up"; tap 980 217 disconnect; sleep 4; sound "hung up"; phone "hung up"; shot hung-up; ctl end >/dev/null
L "== phone calls the friend"; tap 638 2230 friends; sleep 3; tap 300 940 alex; sleep 3; shot chat; tap 786 209 call; sleep 2; shot calling; sleep 8; sound "own call"; shot own-call; ctl end >/dev/null; sleep 4; phone "friend ended"; shot ended
L "== swiped away in a call"; ctl ring >/dev/null; sleep 3; tap 765 680 accept; sleep 6; sound "before the swipe"; adb shell input keyevent APP_SWITCH; sleep 3; shot recents; adb shell input swipe 540 1300 540 200 250; sleep 4; shot swiped; L "process: $(adb shell pidof $P || echo gone)"; adb shell pidof $P >/dev/null && adb shell am stack remove "$(adb shell am stack list | grep -B0 -oE "taskId=[0-9]+: $P" | grep -oE "[0-9]+" | head -1)"; sleep 4; L "process: $(adb shell pidof $P || echo gone)"; phone swiped; L "$(ctl stats)"; ctl end >/dev/null; sleep 1
L "== microphone refused"; adb shell pm revoke $P android.permission.RECORD_AUDIO; start 25; ctl ring >/dev/null; sleep 3; tap 765 680 accept; sleep 4; button permission_deny; sleep 6; sound refused; phone refused; shot refused
adb logcat -d | grep -iE "norisk|Meter|FATAL|AndroidRuntime|RustStdout|AAudio|AudioTrack|AudioRecord|ForegroundService" | grep -vE 'GET /|Window::is_visible|Token Check|frame=|MC Utils|API call|Request URL|glBind' | tail -4000 > "$O/logcat.txt"; cp /tmp/call.log "$O/server.txt"; true
