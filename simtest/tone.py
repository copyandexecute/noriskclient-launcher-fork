"""python3 tone.py SECONDS > file.wav : a 440 Hz tone, stands in for a voice."""
import array, math, sys, wave
w = wave.open(sys.stdout.buffer, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000)
second = array.array("h", [v for i in range(48000) for v in [int(9000 * math.sin(2 * math.pi * 440 * i / 48000))] * 2]).tobytes()
w.setnframes(48000 * int(sys.argv[1]))
for _ in range(int(sys.argv[1])): w.writeframesraw(second)
