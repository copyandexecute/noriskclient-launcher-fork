"""python3 seconds.py FILE START : loudness of the friend's 880 Hz tone and the peak, one line per second of a 48 kHz recording."""
import array, sys, time
from level import level
a = array.array("h"); d = open(sys.argv[1], "rb").read(); a.frombytes(d[:len(d) // 2 * 2])
for i in range(len(a) // 48000):
    p = a[i * 48000:(i + 1) * 48000]; print(time.strftime("%T", time.gmtime(int(sys.argv[2]) + i)), "peak", max(map(abs, p)), "friend", [level(p[k:k + 4800], 880) for k in (0, 12000, 24000, 36000)])
