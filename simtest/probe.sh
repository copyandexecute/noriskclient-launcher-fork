mkdir -p out; E=$ANDROID_HOME/emulator; O=$PWD/out; printf 'pcm.!default { type pulse }\nctl.!default { type pulse }\n' > ~/.asoundrc
(Xvfb :7 -screen 0 1280x1400x24 >/dev/null 2>&1 &)
{ cat > /tmp/loud.py <<'P'
import array, sys
b = sys.stdin.buffer.read(); a = array.array("h", b[len(b) % 2:]); print("samples", len(a), "peak", max(map(abs, a), default=0))
P
for q in $E/qemu/linux-x86_64/*; do echo "$q pa=$(strings -a $q | grep -c pa_context_) libpulse=$(strings -a $q | grep -c libpulse) alsa=$(strings -a $q | grep -c snd_pcm_)"; done
adb emu kill; sleep 6
try(){ echo "=== $1 | $2"; rm -f /tmp/st; (DISPLAY=:7 strace -f -e trace=connect,openat,execve -o /tmp/st "$E/emulator" -avd test -port 5554 $1 -gpu swiftshader_indirect -no-snapshot -no-boot-anim -allow-host-audio -grpc 8554 $2 >/tmp/e.log 2>&1 &)
timeout 150 adb -s emulator-5554 wait-for-device; for i in $(seq 1 50); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done; sleep 12
grep -iE 'audio|pulse|alsa|cannot|fatal' /tmp/e.log | head; echo "strace $(wc -l </tmp/st) lines"; grep execve /tmp/st | head -4 | cut -c1-160; grep -iE 'pulse|asound' /tmp/st | grep -v ENOENT | head -6 | cut -c1-160
pactl list short sink-inputs; pactl list short source-outputs
adb emu gsm call 5551234; sleep 5; echo "host $(timeout 4 parec -d speaker.monitor --format=s16le --rate=48000 --channels=1 | python3 /tmp/loud.py)"; echo "grpc $(timeout 12 python3 simtest/emulator_sound.py record 3 2>/tmp/g | python3 /tmp/loud.py) $(cat /tmp/g)"
adb emu gsm cancel 5551234; adb emu kill; sleep 8; pkill -f qemu-system; sleep 2; }
try "-no-window" "-audio alsa"; try "" "-audio pa"; try "" "-audio alsa"; try "-no-window" ""
} >$O/probe.txt 2>&1; true
