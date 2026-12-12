package expo.modules.screentimeandroid

import android.content.Context
import java.util.Calendar

/** Kleiner Speicher für den Hintergrund-Dienst (ohne JavaScript lesbar). */
object RulesStore {
  private const val PREFS = "keine_zeit_rules"
  private const val KEY_ENABLED = "enabled"
  private const val KEY_PROTECTION_REMOVED = "protectionRemoved"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Heute 00:00 (lokale Zeit) */
  fun startOfDayMillis(): Long {
    val cal = Calendar.getInstance()
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    return cal.timeInMillis
  }

  /** Merkt sich, dass der Schutz vor dem Löschen (Geräteadministrator) ausgeschaltet wurde */
  fun setProtectionRemoved(context: Context, removed: Boolean) {
    prefs(context).edit().putBoolean(KEY_PROTECTION_REMOVED, removed).apply()
  }

  fun isProtectionRemoved(context: Context): Boolean = prefs(context).getBoolean(KEY_PROTECTION_REMOVED, false)

  fun setEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
  }

  fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)
}
