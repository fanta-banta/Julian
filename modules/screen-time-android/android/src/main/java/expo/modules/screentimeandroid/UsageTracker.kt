package expo.modules.screentimeandroid

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process

/**
 * Berechnet die Vordergrund-Zeit pro App für den heutigen Tag aus den Nutzungsereignissen
 * von Android. Arbeitet inkrementell, damit der Dienst nicht jedes Mal den ganzen Tag liest.
 */
// Werte von UsageEvents.Event, als Zahlen, damit es auf allen API-Stufen kompiliert.
private const val ACTIVITY_RESUMED = 1
private const val ACTIVITY_PAUSED = 2
private const val ACTIVITY_STOPPED = 23
private const val DEVICE_SHUTDOWN = 26

class UsageTracker(private val context: Context) {

  private var dayStart = 0L
  private var processedUntil = 0L
  private val totals = HashMap<String, Long>()
  /** Paket -> Klassen der Activities, die gerade im Vordergrund sind */
  private val resumed = HashMap<String, MutableSet<String>>()
  /** Paket -> Zeitpunkt, seit dem es im Vordergrund ist */
  private val foregroundSince = HashMap<String, Long>()
  private val seen = HashSet<String>()

  private fun reset(start: Long) {
    dayStart = start
    processedUntil = start
    totals.clear()
    resumed.clear()
    foregroundSince.clear()
    seen.clear()
  }

  /**
   * Liest neue Ereignisse bis jetzt ein.
   * @param periodStart Beginn des Zeitraums (Tag oder Woche), ab dem gezählt wird
   */
  @Synchronized
  fun update(periodStart: Long, now: Long = System.currentTimeMillis()) {
    val todayStart = periodStart
    if (todayStart != dayStart) {
      // Neuer Zeitraum: Apps, die über Mitternacht offen sind, zählen ab 00:00 weiter.
      val stillOpen = foregroundSince.keys.toSet()
      val openClasses = HashMap(resumed)
      reset(todayStart)
      for (pkg in stillOpen) {
        foregroundSince[pkg] = todayStart
        resumed[pkg] = openClasses[pkg] ?: mutableSetOf("")
        seen.add(pkg)
      }
    }
    if (now <= processedUntil) return

    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val events = usm.queryEvents(processedUntil, now) ?: return
    val e = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(e)
      val pkg = e.packageName ?: continue
      val cls = e.className ?: ""
      val ts = e.timeStamp.coerceAtLeast(dayStart)
      when (e.eventType) {
        ACTIVITY_RESUMED -> {
          val set = resumed.getOrPut(pkg) { mutableSetOf() }
          if (set.isEmpty()) foregroundSince[pkg] = ts
          set.add(cls)
          seen.add(pkg)
        }
        ACTIVITY_PAUSED, ACTIVITY_STOPPED -> {
          val set = resumed[pkg]
          if (set == null || set.isEmpty()) {
            // Pause ohne Start heute: App war schon vor Mitternacht offen.
            if (!seen.contains(pkg)) addTime(pkg, ts - dayStart)
          } else {
            set.remove(cls)
            if (set.isEmpty() || cls.isEmpty()) {
              set.clear()
              val since = foregroundSince.remove(pkg) ?: ts
              addTime(pkg, ts - since)
            }
          }
          seen.add(pkg)
        }
        DEVICE_SHUTDOWN -> closeAll(ts)
      }
    }
    processedUntil = now
  }

  private fun addTime(pkg: String, millis: Long) {
    if (millis > 0) totals[pkg] = (totals[pkg] ?: 0L) + millis
  }

  private fun closeAll(ts: Long) {
    for ((pkg, since) in foregroundSince) addTime(pkg, ts - since)
    foregroundSince.clear()
    resumed.clear()
  }

  /** Summe der heutigen Nutzung der angegebenen Pakete, inkl. laufender Sitzung. */
  @Synchronized
  fun usedMillis(packages: Set<String>, now: Long = System.currentTimeMillis()): Long {
    var sum = 0L
    for (pkg in packages) {
      sum += totals[pkg] ?: 0L
      val since = foregroundSince[pkg]
      if (since != null) sum += (now - since).coerceAtLeast(0L)
    }
    return sum
  }

  /** Paket, das zuletzt in den Vordergrund kam und noch offen ist. */
  @Synchronized
  fun foregroundPackage(): String? = foregroundSince.maxByOrNull { it.value }?.key

  companion object {
    fun hasUsageAccess(context: Context): Boolean {
      val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(
          AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName
        )
      } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(
          AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName
        )
      }
      return mode == AppOpsManager.MODE_ALLOWED
    }
  }
}
