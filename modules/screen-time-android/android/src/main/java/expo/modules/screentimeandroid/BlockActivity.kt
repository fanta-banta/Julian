package expo.modules.screentimeandroid

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Vollbild-Sperre, die über einer gesperrten App erscheint. */
class BlockActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val dp = { v: Int -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt() }

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(32), dp(32), dp(32), dp(32))
      setBackgroundColor(Color.parseColor("#4A0E22"))
    }

    root.addView(TextView(this).apply {
      text = if (intent?.getStringExtra(EXTRA_REASON) == REASON_SCHOOL) "Unterricht" else "Keine Zeit mehr"
      setTextColor(Color.parseColor("#F8F2EF"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 30f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
    })
    root.addView(TextView(this).apply {
      // Eigene Zeit einer einzelnen App: Tickets helfen hier nicht, erst morgen gibt es neue Zeit.
      text = if (intent?.getStringExtra(EXTRA_REASON) == REASON_SCHOOL)
        "Gerade ist Unterricht" + schoolUntilText() + ".\nAlle Apps sind bis dahin gesperrt. Telefon und Notruf gehen immer."
      else if (intent?.getStringExtra(EXTRA_REASON) == REASON_CLOCK)
        "Die Uhrzeit oder Zeitzone wurde verstellt.\nStelle unter Einstellungen > Datum & Uhrzeit die automatische Uhrzeit wieder ein, dann geht es weiter."
      else if (intent?.getStringExtra(EXTRA_REASON) == REASON_APP_LIMIT)
        "Die eigene Zeit für diese App ist für heute aufgebraucht.\nMorgen geht es weiter. Deine anderen Apps kannst du weiter nutzen. Ein Elternteil kann die Zeit in Keine Zeit mit dem Code verlängern."
      else
        "Deine Zeit für diese App ist aufgebraucht.\nNutz deine Zeit für etwas anderes – oder öffne Keine Zeit für ein Ticket oder den Notfallknopf."
      setTextColor(Color.parseColor("#E9D9D6"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      gravity = Gravity.CENTER
      setPadding(0, dp(16), 0, dp(32))
    })

    fun button(label: String, filled: Boolean, onClick: () -> Unit) = Button(this).apply {
      text = label
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setTextColor(if (filled) Color.parseColor("#4A0E22") else Color.parseColor("#E9D9D6"))
      background = GradientDrawable().apply {
        cornerRadius = dp(12).toFloat()
        if (filled) setColor(Color.parseColor("#F2B134")) else setStroke(dp(2), Color.parseColor("#F2B134"))
      }
      setOnClickListener { onClick() }
      layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(52)).apply {
        topMargin = dp(12)
      }
    }

    root.addView(button("Keine Zeit öffnen (Ticket / Notfall)", true) { openMainApp() })
    root.addView(button("Zum Startbildschirm", false) { goHome() })
    setContentView(root)

    // Ab Android 13: "Zurück" über den neuen Weg abfangen (onBackPressed wird dort nicht immer aufgerufen)
    if (Build.VERSION.SDK_INT >= 33) {
      onBackInvokedDispatcher.registerOnBackInvokedCallback(
        android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT
      ) { goHome() }
    }
  }

  private fun openMainApp() {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      launch.putExtra("keineZeitOpenedFromBlock", true)
      startActivity(launch)
    }
    finish()
  }

  private fun goHome() {
    startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    finish()
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    // Zurück führt nicht in die gesperrte App, sondern zum Startbildschirm.
    goHome()
  }

  private fun schoolUntilText(): String {
    val until = intent?.getLongExtra(EXTRA_UNTIL, 0L) ?: 0L
    if (until <= 0L) return ""
    return " bis " + java.text.SimpleDateFormat("HH:mm", java.util.Locale.GERMANY).format(java.util.Date(until)) + " Uhr"
  }

  // Die Sperre ist singleInstance: kommt ein neuer Grund (Gesamtzeit / einzelne App), Text neu aufbauen.
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (intent.getStringExtra(EXTRA_REASON) != this.intent?.getStringExtra(EXTRA_REASON)) {
      setIntent(intent)
      recreate()
    }
  }

  companion object {
    const val EXTRA_REASON = "keinezeit.reason"
    const val REASON_APP_LIMIT = "appLimit"
    const val REASON_CLOCK = "clock"
    const val REASON_SCHOOL = "school"
    const val EXTRA_UNTIL = "keinezeit.until"
  }
}
