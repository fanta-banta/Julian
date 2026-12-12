package expo.modules.screentimeandroid

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings

/**
 * Läuft im Hintergrund, prüft alle 2 Sekunden die Vordergrund-App und öffnet während des
 * Unterrichts den Sperrbildschirm (Telefon, Notruf und Startbildschirm bleiben frei).
 */
class BlockerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var tracker: UsageTracker
  private var lastBlockLaunch = 0L
  private var lastNotificationUpdate = 0L
  private var lastNotificationText = ""

  private val tick = object : Runnable {
    override fun run() {
      try {
        check()
      } catch (t: Throwable) {
        // Niemals den Dienst wegen eines einzelnen Fehlers beenden.
      }
      handler.postDelayed(this, CHECK_INTERVAL_MS)
    }
  }

  override fun onCreate() {
    super.onCreate()
    tracker = UsageTracker(applicationContext)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startInForeground(buildNotification("Schul-Modus an"))
    handler.removeCallbacks(tick)
    handler.post(tick)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun check() {
    if (!SchoolGuard.hasBlocks(this)) return
    if (!UsageTracker.hasUsageAccess(this)) {
      updateNotification("Nutzungszugriff fehlt – bitte Keine Zeit öffnen")
      return
    }
    val now = System.currentTimeMillis()
    tracker.update(RulesStore.startOfDayMillis(), now)
    val fg = tracker.foregroundPackage()

    // Uhrzeit oder Zeitzone verstellt (z. B. auf „nach der Schule“): alle Apps zu, bis sie wieder stimmt
    if (ClockGuard.isTampered(this)) {
      updateNotification("Uhrzeit verstellt – alle Apps sind gesperrt")
      if (fg != null && !SchoolGuard.isAllowed(this, fg)) launchBlock(now, BlockActivity.REASON_CLOCK, 0L)
      return
    }

    // Schul-Modus: während des Unterrichts alle Apps zu (außer Telefon/Notruf, Startbildschirm, Einstellungen)
    val until = SchoolGuard.activeUntil(this, now)
    if (until == null) {
      val next = SchoolGuard.nextStart(this, now)
      updateNotification(
        if (next != null) "Nächster Unterricht: " + clock(next, true) else "Schul-Modus an"
      )
      return
    }
    updateNotification("Unterricht bis " + clock(until, false) + " – alle Apps sind gesperrt")
    if (fg != null && !SchoolGuard.isAllowed(this, fg)) launchBlock(now, BlockActivity.REASON_SCHOOL, until)
  }

  private fun launchBlock(now: Long, reason: String, until: Long) {
    if (now - lastBlockLaunch < BLOCK_DEBOUNCE_MS) return
    lastBlockLaunch = now
    showBlockScreen(reason, until)
  }

  private fun clock(ms: Long, withDay: Boolean): String {
    val pattern = if (withDay) "EE HH:mm" else "HH:mm"
    return java.text.SimpleDateFormat(pattern, java.util.Locale.GERMANY).format(java.util.Date(ms))
  }

  private fun showBlockScreen(reason: String, until: Long = 0L) {
    // Ohne "Über anderen Apps einblenden" blockiert Android den Start aus dem Hintergrund.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
      updateNotification("Limit erreicht – Berechtigung \"Über anderen Apps\" fehlt")
    }
    val intent = Intent(this, BlockActivity::class.java).addFlags(
      Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_ANIMATION
    ).putExtra(BlockActivity.EXTRA_REASON, reason)
      .putExtra(BlockActivity.EXTRA_UNTIL, until)
    startActivity(intent)
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        val channel = NotificationChannel(CHANNEL_ID, "Schul-Modus", NotificationManager.IMPORTANCE_LOW)
        channel.description = "Zeigt an, dass der Schul-Modus von Keine Zeit aktiv ist."
        channel.setShowBadge(false)
        nm.createNotificationChannel(channel)
      }
    }
  }

  private fun buildNotification(text: String): Notification {
    ensureChannel()
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val pending = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    return builder
      .setContentTitle("Keine Zeit")
      .setContentText(text)
      .setSmallIcon(applicationInfo.icon)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .apply { if (pending != null) setContentIntent(pending) }
      .build()
  }

  private fun updateNotification(text: String) {
    val now = System.currentTimeMillis()
    if (text == lastNotificationText && now - lastNotificationUpdate < 60_000L) return
    lastNotificationText = text
    lastNotificationUpdate = now
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.notify(NOTIFICATION_ID, buildNotification(text))
  }

  private fun startInForeground(notification: Notification) {
    if (Build.VERSION.SDK_INT >= 34) {
      // ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
      startForeground(NOTIFICATION_ID, notification, 1 shl 30)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  companion object {
    private const val CHANNEL_ID = "keine_zeit_monitor"
    private const val NOTIFICATION_ID = 4711
    private const val CHECK_INTERVAL_MS = 2_000L
    private const val BLOCK_DEBOUNCE_MS = 1_500L

    fun start(context: Context) {
      RulesStore.setEnabled(context, true)
      val intent = Intent(context, BlockerService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun stop(context: Context) {
      RulesStore.setEnabled(context, false)
      context.stopService(Intent(context, BlockerService::class.java))
    }
  }
}
