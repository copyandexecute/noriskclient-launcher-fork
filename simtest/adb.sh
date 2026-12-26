#!/usr/bin/env bash
P=gg.norisk.noriskclient; O=$GITHUB_WORKSPACE/out/adb; mkdir -p $O
s(){ sleep "${2:-1.5}"; adb exec-out screencap -p > $O/$1.png; }
t(){ adb shell input tap $1 $2; }
adb shell settings put global hide_error_dialogs 1
adb shell pm clear $P; adb shell am start -W $P/gg.norisk.NoRiskClientLauncherV3.MainActivity
s 01-legal 30; t 816 1949; s 02-home 4
t 437 2240; s 03-mcreal-out 3; t 640 2240; s 04-friends-out 3; t 845 2240; s 05-me-out 3
adb shell input swipe 173 344 173 344 1200; s 06-review 3
t 540 2029; s 07-review-keyboard 3
adb shell input text test-code; adb shell input keyevent 66; s 08-me 7
t 437 2240; s 09-mcreal 7; t 960 1850; s 10-comments-or-menu 4; adb shell input keyevent 4; sleep 2
t 640 2240; s 11-friends 5; t 300 940; s 12-chat 5; t 500 2230; s 13-chat-keyboard 4
adb shell input keyevent 4; sleep 2; adb shell input keyevent 4; sleep 2
t 845 2240; s 14-me 3; t 500 1565; s 15-settings 4; adb shell input keyevent 4; sleep 2
t 500 1980; s 16-delete 4
adb logcat -d | grep -iE "norisk|FATAL|chromium" | tail -300 > $O/logcat.txt; true
