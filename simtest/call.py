"""Stands in for the live gateway and the voice server, so a phone in a simulator can take part in a real call.
python3 call.py PORT  -> HTTP and WebSocket on PORT, sound on UDP PORT+1.
GET /ctl/ring, /ctl/end, /ctl/stats, /ctl/silence, /ctl/speak, /ctl/click?name=Accept (iPhone, needs the hook in lib.rs); one line per second with the measured sound goes to stdout.
Needs: pip install cryptography, libopus."""
import array, base64, ctypes, ctypes.util, hashlib, json, math, os, socket, struct, sys, threading, time, uuid, http.server
import stub
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PORT = int(sys.argv[1]); HOST = os.environ.get("VOICE_HOST", "127.0.0.1")
ME = uuid.UUID(os.environ.get("ME", stub.ME)); PEER = uuid.UUID(stub.P["Alex_Local"]); KEY = b"0123456789abcdef"
MIC_HZ, PEER_HZ = 440, 880
opus = ctypes.CDLL(os.environ.get("OPUS_LIB") or ctypes.util.find_library("opus"))
opus.opus_encoder_create.restype = opus.opus_decoder_create.restype = ctypes.c_void_p
err = ctypes.c_int()
enc = ctypes.c_void_p(opus.opus_encoder_create(48000, 1, 2048, ctypes.byref(err)))
dec = ctypes.c_void_p(opus.opus_decoder_create(48000, 1, ctypes.byref(err)))

def log(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)
def vi(v):
    o = b""
    while v >= 0x80: o += bytes([v & 0x7F | 0x80]); v >>= 7
    return o + bytes([v])
def st(s): b = s.encode(); return vi(len(b)) + b
class R:
    def __init__(s, b): s.b, s.p = b, 0
    def take(s, n): v = s.b[s.p:s.p + n]; s.p += n; return v
    def vi(s):
        v = i = 0
        while True:
            c = s.take(1)[0]; v |= (c & 0x7F) << i; i += 7
            if c < 0x80: return v
    def by(s): return s.take(s.vi())
    def st(s): return s.by().decode()
    def id(s): return uuid.UUID(bytes=bytes(s.take(16)))

class Call:
    group = None; caller = None; started = 0; members = {}; ringing = []; ws = None; phone = None; speaking = True; lock = threading.Lock()
C = Call(); PCM = []; PACKETS = [0]

def send(body):
    if not C.ws: return log("no live connection")
    text = ("nrc_voice:svc " + base64.b64encode(body).decode()).encode(); n = len(text)
    head = bytes([0x81]) + (bytes([n]) if n < 126 else bytes([126]) + struct.pack(">H", n))
    with C.lock: C.ws.sendall(head + text)
def state():
    b = st("nrc:call_state") + C.group.bytes + C.caller.bytes + struct.pack(">q", C.started) + vi(len(C.members))
    for m, (mu, de) in C.members.items(): b += m.bytes + bytes([mu, de])
    b += vi(len(C.ringing)) + b"".join(p.bytes + struct.pack(">i", 30000) for p in C.ringing); send(b + vi(0))
def new(caller, rings):
    C.group, C.caller, C.started, C.members, C.ringing = uuid.uuid4(), caller, int(time.time() * 1000), {caller: (0, 0)}, [rings]
def ring():
    new(PEER, ME); send(st("nrc:call_ring") + C.group.bytes + PEER.bytes + st("Alex_Local") + struct.pack(">i", 30000)); state(); log("RINGING the phone")
def end():
    if C.group: send(st("nrc:call_end") + C.group.bytes + st("ended")); C.group = None; C.phone = None; log("ENDED by the friend")
def answered():
    time.sleep(4)
    if C.group and PEER in C.ringing: C.ringing = []; C.members[PEER] = (0, 0); state(); log("FRIEND ANSWERED")
def control(b):
    r = R(b); ch = r.st(); log("phone:", ch)
    if ch == "voicechat:request_secret":
        send(st("voicechat:secret") + KEY + struct.pack(">i", PORT + 1) + ME.bytes + b"\0" + struct.pack(">id", 1024, 48.0) + struct.pack(">i", 1000) + b"\1" + st(HOST) + b"\0")
    elif ch in ("nrc:call_accept", "nrc:call_join"):
        C.ringing = []; C.members[ME] = (0, 0); send(st("voicechat:joined_group") + b"\1" + C.group.bytes + b"\0"); state()
    elif ch == "nrc:call_decline": C.ringing = []; state(); log("DECLINED")
    elif ch in ("nrc:call", "nrc:call_chat"):
        new(ME, PEER); send(st("nrc:call_started") + C.group.bytes + vi(1) + PEER.bytes); state(); threading.Thread(target=answered, daemon=True).start()
    elif ch == "nrc:voice_status":
        s = r.take(2); log("status: muted", s[0], "deafened", s[1])
        if C.group and ME in C.members: C.members[ME] = (s[0], s[1]); state()
    elif ch in ("nrc:leave", "voicechat:leave_group") and C.group:
        C.members.pop(ME, None); C.phone = None; log("PHONE HUNG UP"); C.members and state()

class H(stub.H):
    def route(s, m, p, q, b):
        if p.startswith("/ctl/"):
            what = p[5:]
            if what == "js": return (JS.pop(0) if JS else "").encode(), 200, "text/plain"
            if what == "click": JS.append("(()=>{const w=%s,e=[...document.querySelectorAll('button')].filter(b=>b.offsetParent).find(b=>(b.getAttribute('aria-label')||b.innerText).trim().toLowerCase().startsWith(w));e&&e.click()})()" % json.dumps(q["name"].lower())); return {}
            if what == "ring": ring()
            elif what == "end": end()
            elif what in ("silence", "speak"): C.speaking = what == "speak"
            return dict(live=bool(C.ws), in_call=bool(C.group) and ME in C.members, sound=bool(C.phone), last=LAST)
        if p == "/payback/flags": return {"flags": {k: {"enabled": True, "value": None} for k in ("chat.v2", "calls.voice")}}
        if p == "/payback/legal/updates" and not os.environ.get("LEGAL"): return {"documents": []}
        return super().route(m, p, q, b)
    def do_GET(s):
        if s.headers.get("upgrade", "").lower() != "websocket": return s.go()
        k = base64.b64encode(hashlib.sha1((s.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        s.wfile.write(f"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {k}\r\n\r\n".encode())
        s.close_connection = True; C.ws = s.connection; log("LIVE", s.path.split("?")[0])
        threading.Thread(target=s.beat, args=(s.connection,), daemon=True).start()
        while True:
            h = s.rfile.read(2)
            if len(h) < 2: break
            n = h[1] & 127
            if n == 126: n = struct.unpack(">H", s.rfile.read(2))[0]
            mask = s.rfile.read(4); d = bytes(c ^ mask[i % 4] for i, c in enumerate(s.rfile.read(n)))
            if h[0] & 15 == 8: break
            if h[0] & 15 == 2: control(d[2 + struct.unpack(">H", d[:2])[0]:])
        log("LIVE GONE")
        if C.ws is s.connection: C.ws = None
    def beat(s, ws):
        try:
            while True:
                time.sleep(10)
                with C.lock: ws.sendall(b"\x89\0")
        except OSError: pass

udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); udp.bind(("0.0.0.0", PORT + 1))
def out(plain, to):
    iv = os.urandom(12); d = iv + AESGCM(KEY).encrypt(iv, plain, None); udp.sendto(b"\xff" + vi(len(d)) + d, to)
def sound_in():
    pcm = (ctypes.c_int16 * 960)()
    while True:
        d, a = udp.recvfrom(4096); r = R(d[17:]); d = r.by()
        try: p = AESGCM(KEY).decrypt(d[:12], d[12:], None)
        except Exception: continue
        if p[0] == 5: out(b"\x06", a)
        elif p[0] == 9: out(b"\x0a", a); C.phone != a and log("SOUND CONNECTED"); C.phone = a
        elif p[0] == 1:
            o = bytes(R(p[1:]).by()); n = opus.opus_decode(dec, o, len(o), pcm, 960, 0); PACKETS[0] += 1
            if n > 0: PCM.extend(pcm[:n])
def sound_out():
    seq = t = 0; buf = ctypes.create_string_buffer(1275); nxt = time.time()
    while True:
        nxt += 0.02; time.sleep(max(0, nxt - time.time()))
        to = C.phone
        if not to or not C.speaking: continue
        f = (ctypes.c_int16 * 960)(*[int(9000 * math.sin(2 * math.pi * PEER_HZ * (t + i) / 48000)) for i in range(960)]); t += 960
        n = opus.opus_encode(enc, f, 960, buf, 1275); seq += 1
        out(b"\x03" + PEER.bytes * 2 + vi(n) + buf.raw[:n] + struct.pack(">q", seq) + b"\0", to)
def level(a, hz):
    k = 2 * math.pi * hz / 48000
    return round(2 * math.hypot(sum(v * math.sin(k * i) for i, v in enumerate(a)), sum(v * math.cos(k * i) for i, v in enumerate(a))) / len(a)) if a else 0
LAST = {}; JS = []
def meter():
    while True:
        time.sleep(1)
        to = C.phone
        if to: out(b"\x08", to)
        a, n = PCM[:], PACKETS[0]; PCM.clear(); PACKETS[0] = 0; w = a[:4800]
        LAST.update(packets=n, rms=round(math.sqrt(sum(v * v for v in a) / len(a))) if a else 0, mic=level(w, MIC_HZ), echo=level(w, PEER_HZ))
        if C.phone or n: log("mic", json.dumps(LAST))
for f in (sound_in, sound_out, meter): threading.Thread(target=f, daemon=True).start()
http.server.ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
