"""Sound of the Android emulator without a sound card, over its gRPC port 8554 (-grpc 8554).
python3 emulator_sound.py tone            a 440 Hz tone into the phone's microphone, forever
python3 emulator_sound.py record SECONDS  what the phone's speaker plays, 48 kHz mono 16 bit to stdout
Needs: pip install grpcio grpcio-tools."""
import array, glob, math, os, sys, tempfile, time, threading, importlib
import grpc
from grpc_tools import protoc

PROTO = '''syntax = "proto3"; package android.emulation.control; import "google/protobuf/empty.proto";
service EmulatorController { rpc streamAudio(AudioFormat) returns (stream AudioPacket) {} rpc injectAudio(stream AudioPacket) returns (google.protobuf.Empty) {} }
message AudioFormat { uint64 samplingRate = 1; uint32 channels = 2; uint32 format = 3; uint32 mode = 4; }
message AudioPacket { AudioFormat format = 1; uint64 timestamp = 2; bytes audio = 3; }'''
d = tempfile.mkdtemp(); open(d + "/emu.proto", "w").write(PROTO)
import grpc_tools; inc = os.path.join(os.path.dirname(grpc_tools.__file__), "_proto")
assert protoc.main(["", "-I" + d, "-I" + inc, "--python_out=" + d, "--grpc_python_out=" + d, d + "/emu.proto"]) == 0
sys.path.insert(0, d); pb = importlib.import_module("emu_pb2"); rpc = importlib.import_module("emu_pb2_grpc")
token = next((l.split("=", 1)[1].strip() for f in glob.glob(os.environ.get("XDG_RUNTIME_DIR", "/run/user/%d" % os.getuid()) + "/avd/running/pid_*.ini") for l in open(f) if l.startswith("grpc.token=")), None)
meta = [("authorization", "Bearer " + token)] if token else []
emulator = rpc.EmulatorControllerStub(grpc.insecure_channel("127.0.0.1:8554")); fmt = pb.AudioFormat(samplingRate=48000, channels=0, format=1)
if sys.argv[1] == "tone":
    def packets():
        i = 0
        while True:
            yield pb.AudioPacket(format=fmt, timestamp=int(time.time() * 1e6), audio=array.array("h", [int(9000 * math.sin(2 * math.pi * 440 * k / 48000)) for k in range(i, i + 960)]).tobytes()); i = (i + 960) % 48000
    while True:
        try: emulator.injectAudio(packets(), metadata=meta)
        except grpc.RpcError as e: print(time.strftime("%T"), e.code(), e.details(), flush=True)
        time.sleep(1)
seconds = float(sys.argv[2]); got = bytearray(); call = emulator.streamAudio(fmt, metadata=meta, timeout=seconds + 3); stop = time.time() + seconds
try:
    for p in call:
        got += p.audio
        if time.time() > stop: break
except grpc.RpcError as e: print(time.strftime("%T"), e.code(), e.details(), file=sys.stderr)
sys.stdout.buffer.write(bytes(got))
