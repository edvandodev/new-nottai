package com.nottai.app

import android.os.Bundle
import android.graphics.Color
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.getcapacitor.BridgeActivity
import com.nottai.app.work.PendingSyncScheduler

class MainActivity : BridgeActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    registerPlugin(NottaiUpdater::class.java)
    super.onCreate(savedInstanceState)
    // Keep even fixed WebView content inside the usable screen on edge-to-edge devices.
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(Color.rgb(239, 239, 237))
    WindowCompat.getInsetsController(window, content).apply {
      isAppearanceLightStatusBars = true
      isAppearanceLightNavigationBars = true
    }
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(content)
    PendingSyncScheduler.init(this)
  }

  override fun onDestroy() {
    PendingSyncScheduler.dispose(this)
    super.onDestroy()
  }
}
