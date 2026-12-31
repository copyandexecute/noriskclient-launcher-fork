package gg.norisk.NoRiskClientLauncherV3

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import androidx.annotation.RequiresApi

@Suppress("DEPRECATION")
class CallAudioRoute(context: Context) {
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  private val deviceChanges = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) = useHeadsetOrSpeaker()
    override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) = useHeadsetOrSpeaker()
  }

  fun claim() {
    audio.requestAudioFocus(null, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    audio.mode = AudioManager.MODE_IN_COMMUNICATION
    useHeadsetOrSpeaker()
    audio.registerAudioDeviceCallback(deviceChanges, null)
  }

  fun release() {
    audio.unregisterAudioDeviceCallback(deviceChanges)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      audio.clearCommunicationDevice()
    } else {
      useBluetooth(false)
      audio.isSpeakerphoneOn = false
    }
    audio.mode = AudioManager.MODE_NORMAL
    audio.abandonAudioFocus(null)
  }

  private fun useHeadsetOrSpeaker() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) pickCommunicationDevice() else switchSpeakerphone()
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun pickCommunicationDevice() {
    val devices = audio.availableCommunicationDevices
    val wanted = PREFERRED.firstNotNullOfOrNull { type -> devices.find { it.type == type } } ?: return
    if (audio.communicationDevice?.id != wanted.id) audio.setCommunicationDevice(wanted)
  }

  private fun switchSpeakerphone() {
    val connected = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).map { it.type }
    val bluetooth = AudioDeviceInfo.TYPE_BLUETOOTH_SCO in connected
    useBluetooth(bluetooth)
    audio.isSpeakerphoneOn = !bluetooth && WIRED.none { it in connected }
  }

  private fun useBluetooth(on: Boolean) {
    if (audio.isBluetoothScoOn == on) return
    if (on) audio.startBluetoothSco() else audio.stopBluetoothSco()
    audio.isBluetoothScoOn = on
  }

  private companion object {
    val WIRED = listOf(
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
      AudioDeviceInfo.TYPE_USB_HEADSET,
    )
    val PREFERRED = listOf(
      AudioDeviceInfo.TYPE_BLE_HEADSET,
      AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
      AudioDeviceInfo.TYPE_HEARING_AID,
    ) + WIRED + AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
  }
}
