package expo.modules.screentimeandroid

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent

/**
 * Schutz vor dem Löschen: Solange Keine Zeit Geräteadministrator ist, lassen sich die App
 * und ihre Daten nicht einfach entfernen. Wird der Schutz ausgeschaltet, merkt sich die App das
 * und zeigt beim nächsten Öffnen eine Warnung.
 */
class ProtectionAdmin : DeviceAdminReceiver() {
  override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
    "Ohne diesen Schutz kann Keine Zeit gelöscht werden. Bitte nur gemeinsam mit einem Elternteil ausschalten."

  override fun onDisabled(context: Context, intent: Intent) {
    RulesStore.setProtectionRemoved(context, true)
  }

  override fun onEnabled(context: Context, intent: Intent) {
    RulesStore.setProtectionRemoved(context, false)
  }

  companion object {
    fun component(context: Context) = ComponentName(context, ProtectionAdmin::class.java)

    fun isActive(context: Context): Boolean {
      val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
      return dpm.isAdminActive(component(context))
    }

    fun requestIntent(context: Context): Intent =
      Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
        .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, component(context))
        .putExtra(
          DevicePolicyManager.EXTRA_ADD_EXPLANATION,
          "Damit Keine Zeit nicht einfach gelöscht werden kann. Ausschalten geht jederzeit in den Einstellungen."
        )
  }
}
