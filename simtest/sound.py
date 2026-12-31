"""Mac: python3 sound.py tone DEVICE | record DEVICE SECONDS > 48 kHz mono sound. Needs: pip install sounddevice."""
import array, math, sys, time, sounddevice as sd
what, name = sys.argv[1:3]; second = array.array("h", [int(9000 * math.sin(2 * math.pi * 440 * i / 48000)) for i in range(48000)]).tobytes()
if what == "tone":
    with sd.RawOutputStream(samplerate=48000, device=name, channels=1, dtype="int16") as s:
        while True: s.write(second)
with sd.RawInputStream(samplerate=48000, device=name, channels=1, dtype="int16") as s: sys.stdout.buffer.write(bytes(s.read(48000 * int(sys.argv[3]))[0]))
