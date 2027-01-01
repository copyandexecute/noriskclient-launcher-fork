package gg.norisk.NoRiskClientLauncherV3

import android.Manifest
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.IBinder
import android.os.Process
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import app.tauri.Logger

class CallService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, ongoingCall(), allowedType())
    } catch (e: RuntimeException) {
      Logger.warn("Could not keep the call running in the background: ${e.message}")
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    stopSelf()
    Process.killProcess(Process.myPid())
  }

  private fun allowedType(): Int {
    val microphone = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
    return if (microphone == PackageManager.PERMISSION_GRANTED) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    else ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
  }

  private fun ongoingCall(): Notification {
    val title = getString(R.string.call_ongoing)
    val channel = NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_LOW).setName(title).build()
    NotificationManagerCompat.from(this).createNotificationChannel(channel)
    val openApp = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_call)
      .setContentTitle(title)
      .setContentIntent(openApp)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setOngoing(true)
      .build()
  }

  private companion object {
    const val CHANNEL = "calls"
    const val NOTIFICATION_ID = 1
  }
}
