mkdir -p out; E=$ANDROID_HOME/emulator; O=$PWD/out
{ echo "== first emulator"; pactl list short clients; pactl list short sink-inputs; pactl list short source-outputs
adb shell getprop | grep -iE 'audio|snd'; adb shell cat /proc/asound/cards /proc/asound/pcm
adb push /tmp/tone.wav /sdcard/Music/tone.wav; adb shell am start -a android.intent.action.VIEW -d file:///sdcard/Music/tone.wav -t audio/wav; sleep 6
timeout 12 python3 simtest/emulator_sound.py record 3 | tee /tmp/r | wc -c; python3 simtest/level.py </tmp/r
timeout 3 parec -d speaker.monitor --format=s16le --rate=48000 --channels=1 | python3 simtest/level.py
adb shell dumpsys media.audio_flinger | grep -iE 'Standby|Total writes|Output devices|Frames written|HAL' | head -30
adb logcat -d | grep -iE 'audio.*(hal|pcm|ranchu|goldfish|virtio)|pcm_|talsa|NullSink' | head -40
echo "== driver"; "$E/emulator" -help-audio; find $E -name '*pulse*' ; for q in $E/qemu/linux-x86_64/qemu-system-x86_64-headless; do ldd $q | grep -iE 'pulse|not found'; strings $q | grep -iE 'libpulse|QEMU_PA|PULSE_' | head; done
echo "== strace"; adb emu kill; sleep 6
timeout 25 strace -f -e trace=connect,openat,access,socket -o /tmp/st "$E/emulator" -avd test -port 5556 -no-window -gpu swiftshader_indirect -no-snapshot -audio pa -allow-host-audio 2>&1 | grep -iE 'audio|pulse|pa ' ; grep -iE 'pulse|libpulse|/pulse|asound' /tmp/st | head -40
} >$O/probe.txt 2>&1; true
