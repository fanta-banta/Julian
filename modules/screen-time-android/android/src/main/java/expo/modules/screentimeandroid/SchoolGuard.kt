package expo.modules.screentimeandroid

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.telecom.TelecomManager

/**
 * Schul-Modus: Während des Unterrichts sind alle Apps gesperrt.
 * Frei bleiben immer: Telefon (auch Notruf), der Startbildschirm, die Systemoberfläche,
 * die Einstellungen und Keine Zeit selbst.
 */
object SchoolGuard {
  private const val PREFS = "keinezeit_school"
  private const val KEY_BLOCKS = "blocks"

  private val ALWAYS_ALLOWED = setOf(
    "android",
    "com.android.systemui",
    "com.android.settings",
    "com.android.phone",
    "com.android.server.telecom",
    "com.android.incallui",
    "com.android.dialer",
    "com.google.android.dialer",
    "com.samsung.android.dialer",
    "com.samsung.android.incallui",
    "com.android.emergency",
    "com.google.android.apps.safetyhub",
    "com.samsung.android.emergency",
  )

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun saveBlocks(c: Context, starts: List<Double>, ends: List<Double>) {
    val entries = starts.zip(ends)
      .filter { it.second > it.first }
      .map { "${it.first.toLong()}|${it.second.toLong()}" }
      .toSet()
    prefs(c).edit().putStringSet(KEY_BLOCKS, entries).apply()
  }

  fun loadBlocks(c: Context): List<Pair<Long, Long>> =
    (prefs(c).getStringSet(KEY_BLOCKS, null) ?: emptySet()).mapNotNull { e ->
      val i = e.indexOf('|')
      if (i <= 0) null else {
        val s = e.substring(0, i).toLongOrNull()
        val t = e.substring(i + 1).toLongOrNull()
        if (s != null && t != null) s to t else null
      }
    }

  fun hasBlocks(c: Context): Boolean = loadBlocks(c).isNotEmpty()

  /** Ende des laufenden Unterrichts-Blocks, oder null, wenn gerade kein Unterricht ist */
  fun activeUntil(c: Context, now: Long): Long? =
    loadBlocks(c).filter { now >= it.first && now < it.second }.maxOfOrNull { it.second }

  /** Beginn des nächsten Unterrichts-Blocks, oder null */
  fun nextStart(c: Context, now: Long): Long? =
    loadBlocks(c).filter { it.first > now }.minOfOrNull { it.first }

  /** Darf diese App auch während des Unterrichts geöffnet werden? */
  fun isAllowed(c: Context, pkg: String): Boolean {
    if (pkg == c.packageName || pkg in ALWAYS_ALLOWED) return true
    if (pkg == defaultDialer(c)) return true
    return pkg in launchers(c)
  }

  private fun defaultDialer(c: Context): String? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      try {
        (c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).defaultDialerPackage
      } catch (t: Throwable) {
        null
      }
    } else null

  private var cachedLaunchers: Set<String>? = null

  private fun launchers(c: Context): Set<String> {
    cachedLaunchers?.let { return it }
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val pm = c.packageManager
    val list = if (Build.VERSION.SDK_INT >= 33) {
      pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
    } else {
      @Suppress("DEPRECATION")
      pm.queryIntentActivities(intent, 0)
    }
    val set = list.mapNotNull { it.activityInfo?.packageName }.toSet()
    cachedLaunchers = set
    return set
  }
}
