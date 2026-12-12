package expo.modules.screentimeandroid

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Startet die Überwachung nach einem Neustart oder App-Update wieder. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    if (RulesStore.isEnabled(context) &&
      (RulesStore.load(context) != null || RulesStore.loadAppLimits(context).isNotEmpty())
    ) {
      try {
        BlockerService.start(context)
      } catch (t: Throwable) {
        // Manche Hersteller verbieten den Start; dann startet die App ihn beim nächsten Öffnen.
      }
    }
  }
}
