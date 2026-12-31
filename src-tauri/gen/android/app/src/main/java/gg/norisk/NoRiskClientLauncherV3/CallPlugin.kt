package gg.norisk.NoRiskClientLauncherV3

import android.Manifest
import android.app.Activity
import android.content.Intent
import app.tauri.Logger
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = CallPlugin.MICROPHONE)])
class CallPlugin(private val activity: Activity) : Plugin(activity) {
  private val route = CallAudioRoute(activity.applicationContext)
  private var inCall = false

  @Command
  fun begin(invoke: Invoke) {
    if (inCall || isMicrophoneAllowed()) beginCall(invoke)
    else requestPermissionForAlias(MICROPHONE, invoke, "microphoneAnswered")
  }

  @PermissionCallback
  fun microphoneAnswered(invoke: Invoke) = beginCall(invoke)

  @Command
  fun end(invoke: Invoke) {
    if (inCall) {
      inCall = false
      route.release()
      activity.stopService(serviceIntent())
    }
    invoke.resolve()
  }

  private fun beginCall(invoke: Invoke) {
    if (!inCall) {
      inCall = true
      route.claim()
      keepRunningInBackground()
    }
    invoke.resolve(JSObject().put("microphone", isMicrophoneAllowed()))
  }

  private fun keepRunningInBackground() {
    try {
      activity.startService(serviceIntent())
    } catch (e: IllegalStateException) {
      Logger.warn("Could not keep the call running in the background: ${e.message}")
    }
  }

  private fun isMicrophoneAllowed() = getPermissionState(MICROPHONE) == PermissionState.GRANTED

  private fun serviceIntent() = Intent(activity, CallService::class.java)

  companion object {
    const val MICROPHONE = "microphone"
  }
}
