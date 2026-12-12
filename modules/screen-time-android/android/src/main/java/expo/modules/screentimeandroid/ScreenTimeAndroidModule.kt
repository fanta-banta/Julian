package expo.modules.screentimeandroid

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

class ScreenTimeAndroidModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ScreenTimeAndroid")

    Function("hasUsageAccess") {
      UsageTracker.hasUsageAccess(context)
    }

    Function("hasOverlayPermission") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
    }

    Function("openUsageAccessSettings") {
      openSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    Function("openOverlaySettings") {
      openSettings(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + context.packageName))
      )
    }

    Function("isProtectionActive") {
      ProtectionAdmin.isActive(context)
    }

    Function("wasProtectionRemoved") {
      RulesStore.isProtectionRemoved(context)
    }

    Function("openProtectionSettings") {
      openSettings(ProtectionAdmin.requestIntent(context))
    }

    Function("isClockTampered") {
      ClockGuard.isTampered(context)
    }

    AsyncFunction("getInstalledApps") {
      val pm = context.packageManager
      val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val activities = if (Build.VERSION.SDK_INT >= 33) {
        pm.queryIntentActivities(launcherIntent, PackageManager.ResolveInfoFlags.of(0L))
      } else {
        @Suppress("DEPRECATION")
        pm.queryIntentActivities(launcherIntent, 0)
      }
      val own = context.packageName
      activities
        .mapNotNull { it.activityInfo }
        .filter { it.packageName != own }
        .distinctBy { it.packageName }
        .map { info ->
          mapOf(
            "packageName" to info.packageName,
            "label" to info.applicationInfo.loadLabel(pm).toString(),
            "icon" to iconToDataUri(info.applicationInfo.loadIcon(pm))
          )
        }
        .sortedBy { (it["label"] as String).lowercase() }
    }

    AsyncFunction("getUsedMinutes") { packages: List<String>, period: String ->
      if (UsageTracker.hasUsageAccess(context)) {
        val tracker = UsageTracker(context)
        tracker.update(RulesStore.startOfPeriodMillis(period))
        tracker.usedMillis(packages.toSet()) / 60_000.0
      } else {
        -1.0
      }
    }

    AsyncFunction("getUsageByApp") { packages: List<String>, period: String ->
      if (!UsageTracker.hasUsageAccess(context)) {
        emptyList<Map<String, Any>>()
      } else {
        val tracker = UsageTracker(context)
        val now = System.currentTimeMillis()
        tracker.update(RulesStore.startOfPeriodMillis(period), now)
        val pm = context.packageManager
        packages.distinct().map { pkg ->
          mapOf(
            "packageName" to pkg,
            "label" to labelFor(pm, pkg),
            "minutes" to tracker.usedMillis(setOf(pkg), now) / 60_000.0
          )
        }.sortedByDescending { it["minutes"] as Double }
      }
    }

    AsyncFunction("getUsedMinutesBetween") { packages: List<String>, startMillis: Double, endMillis: Double ->
      if (UsageTracker.hasUsageAccess(context)) {
        val tracker = UsageTracker(context)
        val end = endMillis.toLong()
        tracker.update(startMillis.toLong(), end)
        // Sitzungen, die am Ende noch offen waren, zählen bis zum Ende des Zeitraums
        tracker.usedMillis(packages.toSet(), end) / 60_000.0
      } else {
        -1.0
      }
    }

    Function("setAppLimits") { packages: List<String>, minutes: List<Int>, extraDay: String, extraMinutes: List<Int> ->
      RulesStore.saveAppLimits(context, packages, minutes, extraDay, extraMinutes)
    }

    Function("setSchoolBlocks") { starts: List<Double>, ends: List<Double> ->
      SchoolGuard.saveBlocks(context, starts, ends)
    }

    Function("setRules") { packages: List<String>, limitMinutes: Int, period: String ->
      RulesStore.saveRules(context, packages, limitMinutes, period)
    }

    Function("setBonus") { periodKey: String, bonusMinutes: Int ->
      RulesStore.saveBonus(context, periodKey, bonusMinutes)
    }

    Function("startEnforcement") {
      BlockerService.start(context)
    }

    Function("stopEnforcement") {
      BlockerService.stop(context)
    }
  }

  private fun openSettings(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) {
      activity.startActivity(intent)
    } else {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  private fun labelFor(pm: PackageManager, pkg: String): String =
    try {
      pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (t: Throwable) {
      pkg
    }

  private fun iconToDataUri(drawable: Drawable?): String? {
    if (drawable == null) return null
    return try {
      val size = 96
      val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
        Bitmap.createScaledBitmap(drawable.bitmap, size, size, true)
      } else {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        drawable.setBounds(0, 0, size, size)
        drawable.draw(canvas)
        bmp
      }
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (t: Throwable) {
      null
    }
  }
}
