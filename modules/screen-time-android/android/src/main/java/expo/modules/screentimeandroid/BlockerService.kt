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
 * Läuft im Hintergrund, prüft alle 2 Sekunden die Vordergrund-App und öffnet den
 * Sperrbildschirm, sobald das Tageslimit der ausgewählten Apps erreicht ist.
 */
class BlockerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var tracker: UsageTracker
  /** Zählt immer ab heute 00:00, für die Einzel-Limits pro App */
  private lateinit var dayTracker: UsageTracker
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
    dayTracker = UsageTracker(applicationContext)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startInForeground(buildNotification("Bildschirmzeit wird überwacht"))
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
    val rules = RulesStore.load(this)
    val appLimits = RulesStore.loadAppLimits(this)
    val school = SchoolGuard.hasBlocks(this)
    if (rules == null && appLimits.isEmpty() && !school) return
    if (!UsageTracker.hasUsageAccess(this)) {
      updateNotification("Nutzungszugriff fehlt – bitte Keine Zeit öffnen")
      return
    }
    val now = System.currentTimeMillis()
    var block = false
    var reason = "total"

    // 0. Uhrzeit oder Zeitzone verstellt: alle begrenzten Apps bleiben zu, bis sie wieder stimmt.
    //    Mit Schul-Modus sogar alle Apps (sonst könnte man die Uhr auf "nach der Schule" stellen).
    if (ClockGuard.isTampered(this)) {
      updateNotification(
        if (school) "Uhrzeit verstellt – alle Apps sind gesperrt" else "Uhrzeit verstellt – begrenzte Apps sind gesperrt"
      )
      dayTracker.update(RulesStore.startOfPeriodMillis("day"), now)
      val fg = dayTracker.foregroundPackage()
      val hit = fg != null && (
        (school && !SchoolGuard.isAllowed(this, fg)) ||
          (rules != null && fg in rules.packages) || fg in appLimits
        )
      if (hit) {
        if (now - lastBlockLaunch >= BLOCK_DEBOUNCE_MS) {
          lastBlockLaunch = now
          showBlockScreen(BlockActivity.REASON_CLOCK)
        }
      }
      return
    }

    // 0b. Schul-Modus: während des Unterrichts sind alle Apps zu (außer Telefon/Notruf, Startbildschirm, Einstellungen)
    val schoolUntil = if (school) SchoolGuard.activeUntil(this, now) else null
    if (schoolUntil != null) {
      val until = java.text.SimpleDateFormat("HH:mm", java.util.Locale.GERMANY).format(java.util.Date(schoolUntil))
      updateNotification("Unterricht bis $until – alle Apps sind gesperrt")
      dayTracker.update(RulesStore.startOfPeriodMillis("day"), now)
      val fg = dayTracker.foregroundPackage()
      if (fg != null && !SchoolGuard.isAllowed(this, fg) && now - lastBlockLaunch >= BLOCK_DEBOUNCE_MS) {
        lastBlockLaunch = now
        showBlockScreen(BlockActivity.REASON_SCHOOL, schoolUntil)
      }
      return
    }

    // 1. Gesamtlimit der begrenzten Apps (inkl. Tickets, Eltern-Zeit, Übertrag)
    if (rules != null) {
      tracker.update(rules.periodStartMillis(), now)
      val used = tracker.usedMillis(rules.packages, now)
      val allowed = rules.allowedMillis()
      val periodLabel = if (rules.period == "week") "diese Woche" else "heute"
      val usedMin = used / 60_000L
      val allowedMin = allowed / 60_000L
      updateNotification(
        if (used >= allowed) "Zeit für $periodLabel aufgebraucht ($allowedMin Min.)"
        else "Genutzt $periodLabel: $usedMin von $allowedMin Min."
      )
      val fg = tracker.foregroundPackage()
      if (fg != null && fg in rules.packages && used >= allowed) block = true
    }

    // 2. Eigene Tageslimits für einzelne Apps (von den Eltern)
    if (!block && appLimits.isNotEmpty()) {
      dayTracker.update(RulesStore.startOfPeriodMillis("day"), now)
      val fg = dayTracker.foregroundPackage()
      val base = if (fg != null) appLimits[fg] else null
      // plus Verlängerung, die ein Elternteil heute mit dem Code freigegeben hat
      val limit = if (fg != null && base != null) base + (RulesStore.loadAppExtraToday(this)[fg] ?: 0) else null
      if (fg != null && limit != null && dayTracker.usedMillis(setOf(fg), now) >= limit * 60_000L) {
        block = true
        reason = BlockActivity.REASON_APP_LIMIT
      }
    }

    if (!block) return
    if (now - lastBlockLaunch < BLOCK_DEBOUNCE_MS) return
    lastBlockLaunch = now
    showBlockScreen(reason)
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
        val channel = NotificationChannel(CHANNEL_ID, "Bildschirmzeit", NotificationManager.IMPORTANCE_LOW)
        channel.description = "Zeigt an, dass Keine Zeit dein Tageslimit überwacht."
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
