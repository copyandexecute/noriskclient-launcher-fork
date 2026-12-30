package gg.norisk.NoRiskClientLauncherV3

import android.app.Activity
import android.content.Context
import android.net.wifi.WifiManager
import android.os.Build
import android.webkit.WebView
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

private const val LOCAL_NETWORK = "localNetwork"
private const val ANDROID_17 = 37

@InvokeArg
class StayAwakeArgs {
  var awake: Boolean = false
}

@TauriPlugin(
  permissions = [
    Permission(strings = ["android.permission.ACCESS_LOCAL_NETWORK"], alias = LOCAL_NETWORK)
  ]
)
class ConsolePlayPlugin(private val activity: Activity) : Plugin(activity) {
  private var webView: WebView? = null
  private val broadcasts by lazy {
    val wifi = activity.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    wifi.createMulticastLock("console-play").apply { setReferenceCounted(false) }
  }

  override fun load(webView: WebView) {
    this.webView = webView
  }

  @Command
  fun askForLocalNetwork(invoke: Invoke) {
    if (mayUseLocalNetwork()) invoke.resolve()
    else requestPermissionForAlias(LOCAL_NETWORK, invoke, "onLocalNetworkAnswer")
  }

  @PermissionCallback
  fun onLocalNetworkAnswer(invoke: Invoke) {
    if (mayUseLocalNetwork()) invoke.resolve()
    else invoke.reject("The local network permission was denied")
  }

  @Command
  fun stayAwake(invoke: Invoke) {
    val awake = invoke.parseArgs(StayAwakeArgs::class.java).awake
    if (awake) broadcasts.acquire() else if (broadcasts.isHeld) broadcasts.release()
    activity.runOnUiThread { webView?.keepScreenOn = awake }
    invoke.resolve()
  }

  private fun mayUseLocalNetwork() =
    Build.VERSION.SDK_INT < ANDROID_17 || getPermissionState(LOCAL_NETWORK) == PermissionState.GRANTED
}
