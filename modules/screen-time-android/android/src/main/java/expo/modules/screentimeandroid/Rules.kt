package expo.modules.screentimeandroid

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** Gespeicherte Regeln, die auch der Hintergrund-Dienst lesen kann (ohne JavaScript). */
data class Rules(
  val packages: Set<String>,
  /** Minuten pro Zeitraum */
  val limitMinutes: Int,
  /** "day" (Tageslimit) oder "week" (Wochenguthaben, Montag bis Sonntag) */
  val period: String,
  val bonusPeriodKey: String?,
  val bonusMinutes: Int
) {
  fun periodStartMillis(): Long = RulesStore.startOfPeriodMillis(period)

  fun allowedMillis(): Long {
    val bonus = if (bonusPeriodKey == RulesStore.periodKey(period)) bonusMinutes else 0
    return (limitMinutes + bonus).toLong() * 60_000L
  }
}

object RulesStore {
  private const val PREFS = "keine_zeit_rules"
  private const val KEY_PACKAGES = "packages"
  private const val KEY_LIMIT = "limitMinutes"
  private const val KEY_PERIOD = "period"
  private const val KEY_BONUS_DATE = "bonusPeriodKey"
  private const val KEY_BONUS_MINUTES = "bonusMinutes"
  private const val KEY_ENABLED = "enabled"
  private const val KEY_APP_LIMITS = "appLimits"
  private const val KEY_APP_EXTRA = "appExtra"
  private const val KEY_APP_EXTRA_DAY = "appExtraDay"
  private const val KEY_PROTECTION_REMOVED = "protectionRemoved"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /**
   * Beginn des Zeitraums: heute 00:00 bzw. Montag 00:00 dieser Woche (lokale Zeit).
   * Muss zu startOfWeek() in rules.ts passen.
   */
  fun startOfPeriodMillis(period: String): Long {
    val cal = Calendar.getInstance()
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    if (period == "week") {
      // Calendar.SUNDAY = 1, MONDAY = 2 ... -> Tage seit Montag
      val daysSinceMonday = (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7
      cal.add(Calendar.DAY_OF_MONTH, -daysSinceMonday)
    }
    return cal.timeInMillis
  }

  /** yyyy-MM-dd des Zeitraum-Beginns (muss zu periodKey() in rules.ts passen). */
  fun periodKey(period: String): String =
    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(startOfPeriodMillis(period)))

  fun saveRules(context: Context, packages: List<String>, limitMinutes: Int, period: String) {
    prefs(context).edit()
      .putStringSet(KEY_PACKAGES, packages.toSet())
      .putInt(KEY_LIMIT, limitMinutes)
      .putString(KEY_PERIOD, if (period == "week") "week" else "day")
      .apply()
  }

  fun saveBonus(context: Context, periodKey: String, bonusMinutes: Int) {
    prefs(context).edit()
      .putString(KEY_BONUS_DATE, periodKey)
      .putInt(KEY_BONUS_MINUTES, bonusMinutes)
      .apply()
  }

  /** Eigene Tageslimits pro App (Paket -> Minuten), von den Eltern gesetzt */
  fun saveAppLimits(context: Context, packages: List<String>, minutes: List<Int>, extraDay: String, extraMinutes: List<Int>) {
    val entries = packages.zip(minutes).filter { it.second > 0 }.map { "${it.first}|${it.second}" }.toSet()
    val extras = packages.zip(extraMinutes).filter { it.second > 0 }.map { "${it.first}|${it.second}" }.toSet()
    prefs(context).edit()
      .putStringSet(KEY_APP_LIMITS, entries)
      .putStringSet(KEY_APP_EXTRA, extras)
      .putString(KEY_APP_EXTRA_DAY, extraDay)
      .apply()
  }

  /** Verlängerungen der eigenen App-Zeit, die ein Elternteil für HEUTE freigegeben hat (Paket -> Minuten) */
  fun loadAppExtraToday(context: Context): Map<String, Int> {
    val p = prefs(context)
    if (p.getString(KEY_APP_EXTRA_DAY, null) != periodKey("day")) return emptyMap()
    return parsePairs(p.getStringSet(KEY_APP_EXTRA, null))
  }

  private fun parsePairs(raw: Set<String>?): Map<String, Int> {
    if (raw == null) return emptyMap()
    val out = HashMap<String, Int>()
    for (entry in raw) {
      val i = entry.lastIndexOf('|')
      if (i <= 0) continue
      val min = entry.substring(i + 1).toIntOrNull() ?: continue
      if (min > 0) out[entry.substring(0, i)] = min
    }
    return out
  }

  fun loadAppLimits(context: Context): Map<String, Int> = parsePairs(prefs(context).getStringSet(KEY_APP_LIMITS, null))

  fun setEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
  }

  /** Merkt sich, dass der Schutz vor dem Löschen (Geräteadministrator) ausgeschaltet wurde */
  fun setProtectionRemoved(context: Context, removed: Boolean) {
    prefs(context).edit().putBoolean(KEY_PROTECTION_REMOVED, removed).apply()
  }

  fun isProtectionRemoved(context: Context): Boolean = prefs(context).getBoolean(KEY_PROTECTION_REMOVED, false)

  fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

  fun load(context: Context): Rules? {
    val p = prefs(context)
    val packages = p.getStringSet(KEY_PACKAGES, null) ?: return null
    val limit = p.getInt(KEY_LIMIT, -1)
    if (packages.isEmpty() || limit <= 0) return null
    return Rules(
      packages = HashSet(packages),
      limitMinutes = limit,
      period = p.getString(KEY_PERIOD, "day") ?: "day",
      bonusPeriodKey = p.getString(KEY_BONUS_DATE, null),
      bonusMinutes = p.getInt(KEY_BONUS_MINUTES, 0)
    )
  }
}
