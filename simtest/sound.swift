import CoreAudio
func address(_ s: AudioObjectPropertySelector) -> AudioObjectPropertyAddress { AudioObjectPropertyAddress(mSelector: s, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0) }
let system = AudioObjectID(kAudioObjectSystemObject)
var list = address(kAudioHardwarePropertyDevices), size: UInt32 = 0
AudioObjectGetPropertyDataSize(system, &list, 0, nil, &size)
var ids = [AudioObjectID](repeating: 0, count: Int(size) / 4)
AudioObjectGetPropertyData(system, &list, 0, nil, &size, &ids)
for id in ids {
    var a = address(kAudioObjectPropertyName), n: CFString = "" as CFString, s = UInt32(MemoryLayout<CFString>.size), d = id
    withUnsafeMutablePointer(to: &n) { _ = AudioObjectGetPropertyData(id, &a, 0, nil, &s, $0) }
    print(id, n)
    for (i, which) in [(1, kAudioHardwarePropertyDefaultInputDevice), (2, kAudioHardwarePropertyDefaultOutputDevice)] where (n as String) == CommandLine.arguments[i] {
        var w = address(which); print("default", i, AudioObjectSetPropertyData(system, &w, 0, nil, 4, &d))
    }
}
