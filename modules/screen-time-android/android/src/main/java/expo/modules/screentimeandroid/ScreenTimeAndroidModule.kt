package expo.modules.screentimeandroid

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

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

    Function("setSchoolBlocks") { starts: List<Double>, ends: List<Double> ->
      SchoolGuard.saveBlocks(context, starts, ends)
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
}
