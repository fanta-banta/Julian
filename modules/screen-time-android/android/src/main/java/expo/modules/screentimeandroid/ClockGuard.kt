package expo.modules.screentimeandroid

import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import java.util.TimeZone
import kotlin.math.abs

/**
 * Erkennt eine verstellte Uhrzeit oder Zeitzone. Sonst könnte man das Datum auf morgen stellen
 * und bekäme sofort neue Zeit.
 *
 * Idee: Die Zeit seit dem Einschalten (elapsedRealtime) lässt sich nicht verstellen. Springt die
 * Uhrzeit gegenüber dieser Zeit um mehr als ein paar Minuten, wurde sie verstellt. Bei automatischer
 * Uhrzeit (vom Netz) ist ein Sprung eine echte Korrektur und wird übernommen.
 */
object ClockGuard {
  private const val PREFS = "keinezeit_clock"
  private const val TOLERANCE_MS = 3 * 60_000L

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun autoTime(c: Context): Boolean =
    Settings.Global.getInt(c.contentResolver, Settings.Global.AUTO_TIME, 1) == 1

  private fun autoZone(c: Context): Boolean =
    Settings.Global.getInt(c.contentResolver, Settings.Global.AUTO_TIME_ZONE, 1) == 1

  private fun bootCount(c: Context): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N)
      Settings.Global.getInt(c.contentResolver, Settings.Global.BOOT_COUNT, -1)
    else -1

  /** true, wenn die Uhrzeit oder Zeitzone gerade verstellt ist (dann wird gesperrt) */
  fun isTampered(c: Context): Boolean {
    val p = prefs(c)
    val wall = System.currentTimeMillis()
    val elapsed = SystemClock.elapsedRealtime()
    val boot = bootCount(c)
    val zone = TimeZone.getDefault().id

    fun anchor() {
      p.edit()
        .putLong("wall", wall)
        .putLong("elapsed", elapsed)
        .putInt("boot", boot)
        .putString("zone", zone)
        .putBoolean("tampered", false)
        .apply()
    }

    if (!p.contains("wall")) {
      anchor()
      return false
    }

    // Zeitzone gewechselt, ohne dass das Handy sie automatisch einstellt
    val savedZone = p.getString("zone", zone)
    if (savedZone != zone && !autoZone(c)) return mark(p, true)

    val sameBoot = boot != -1 && boot == p.getInt("boot", -2) && elapsed >= p.getLong("elapsed", 0L)
    if (!sameBoot) {
      // Nach einem Neustart: Uhr darf nicht hinter die zuletzt gesehene Zeit zurückgehen
      // Vor dem Neustart verstellt und immer noch ohne automatische Uhrzeit: bleibt gesperrt
      if (p.getBoolean("tampered", false) && !autoTime(c)) return true
      val lastSeen = p.getLong("lastSeen", 0L)
      if (lastSeen > 0 && wall < lastSeen - TOLERANCE_MS && !autoTime(c)) return mark(p, true)
      anchor()
      remember(p, wall)
      return false
    }

    val expected = p.getLong("wall", wall) + (elapsed - p.getLong("elapsed", elapsed))
    val drift = wall - expected
    if (abs(drift) <= TOLERANCE_MS) {
      if (p.getBoolean("tampered", false) || savedZone != zone) anchor()
      remember(p, wall)
      return false
    }
    // Großer Sprung: mit automatischer Uhrzeit eine echte Korrektur, sonst verstellt
    if (autoTime(c) && (savedZone == zone || autoZone(c))) {
      anchor()
      remember(p, wall)
      return false
    }
    return mark(p, true)
  }

  private fun mark(p: android.content.SharedPreferences, tampered: Boolean): Boolean {
    if (p.getBoolean("tampered", false) != tampered) p.edit().putBoolean("tampered", tampered).apply()
    return tampered
  }

  /** Zuletzt gesehene Uhrzeit, höchstens einmal pro Minute gespeichert */
  private fun remember(p: android.content.SharedPreferences, wall: Long) {
    if (wall - p.getLong("lastSeen", 0L) > 60_000L || wall < p.getLong("lastSeen", 0L)) {
      p.edit().putLong("lastSeen", wall).apply()
    }
  }
}
