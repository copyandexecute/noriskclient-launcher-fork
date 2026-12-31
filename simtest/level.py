"""python3 level.py < 48 kHz 16 bit mono sound : how loud the friend (880 Hz) and the microphone tone (440 Hz) are."""
import array, math, sys
def level(p, hz):
    k = 2 * math.pi * hz / 48000
    return round(2 * math.hypot(sum(v * math.sin(k * i) for i, v in enumerate(p)), sum(v * math.cos(k * i) for i, v in enumerate(p))) / len(p))
if __name__ == "__main__":
    b = sys.stdin.buffer.read(); a = array.array("h", b[len(b) % 2:]); parts = [a[i:i + 4800] for i in range(0, len(a) - 4799, 4800)]
    print("speaker peak=%s friend=%s mic=%s" % (max(map(abs, a), default=0), sorted(level(p, 880) for p in parts)[len(parts) // 2] if parts else 0, sorted(level(p, 440) for p in parts)[len(parts) // 2] if parts else 0))
