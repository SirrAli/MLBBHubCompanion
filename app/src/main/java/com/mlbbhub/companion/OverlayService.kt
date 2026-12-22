package com.mlbbhub.companion

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.util.TypedValue
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import kotlin.math.abs

class OverlayService : Service() {

    companion object {
        @Volatile
        var isRunning: Boolean = false
        private const val CHANNEL_ID = "mlbbhub_overlay_channel"
        private const val NOTIF_ID = 7701
    }

    private lateinit var wm: WindowManager
    private var pillView: LinearLayout? = null
    private var pillParams: WindowManager.LayoutParams? = null
    private var pillTitle: TextView? = null
    private var pinBtn: TextView? = null

    private var panelContainer: FrameLayout? = null
    private var panelParams: WindowManager.LayoutParams? = null
    private var overlayWebView: WebView? = null
    private var isExpanded = false
    private var isPinned = false
    private var receiverRegistered = false

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                AppStore.ACTION_STATE_UPDATED -> {
                    updatePillSummary()
                    if (intent.getStringExtra("source") != "overlay") {
                        overlayWebView?.post {
                            overlayWebView?.evaluateJavascript("window.onNativeStateSync && window.onNativeStateSync();", null)
                        }
                    }
                }
                AppStore.ACTION_BUNDLE_UPDATED -> {
                    overlayWebView?.post {
                        overlayWebView?.evaluateJavascript("window.onNativeBundleUpdated && window.onNativeBundleUpdated();", null)
                    }
                }
                AppStore.ACTION_SET_PINNED -> {
                    isPinned = intent.getBooleanExtra("pinned", false)
                    refreshPinIcon()
                }
                AppStore.ACTION_RESET_PILL -> {
                    pillParams?.let { p ->
                        p.x = dp(12)
                        p.y = dp(90)
                        pillView?.let { v -> safeUpdateLayout(v, p) }
                    }
                }
                AppStore.ACTION_STOP_OVERLAY -> stopSelf()
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        isPinned = AppStore.isPinned(this)

        startOverlayForeground()
        createPillView()
        createPanelView()
        updatePillSummary()

        val filter = IntentFilter().apply {
            addAction(AppStore.ACTION_STATE_UPDATED)
            addAction(AppStore.ACTION_BUNDLE_UPDATED)
            addAction(AppStore.ACTION_SET_PINNED)
            addAction(AppStore.ACTION_RESET_PILL)
            addAction(AppStore.ACTION_STOP_OVERLAY)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(receiver, filter)
        }
        receiverRegistered = true
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == AppStore.ACTION_STOP_OVERLAY) {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        if (receiverRegistered) {
            unregisterReceiver(receiver)
            receiverRegistered = false
        }
        pillView?.let { runCatching { wm.removeView(it) } }
        panelContainer?.let { runCatching { wm.removeView(it) } }
        overlayWebView?.destroy()
        pillView = null
        panelContainer = null
        overlayWebView = null
        super.onDestroy()
    }

    private fun dp(v: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics
    ).toInt()

    private fun startOverlayForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(CHANNEL_ID, "MLBBHub Floating Overlay", NotificationManager.IMPORTANCE_LOW)
            nm.createNotificationChannel(ch)
        }
        val openIntent = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this, 1, Intent(this, OverlayService::class.java).setAction(AppStore.ACTION_STOP_OVERLAY),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notif: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle("MLBBHub Overlay Active")
            .setContentText("Tap floating pill to open Draft & Counter-Build")
            .setContentIntent(openIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopIntent)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun createPillView() {
        val bg = GradientDrawable().apply {
            setColor(Color.parseColor("#E8121620"))
            cornerRadius = dp(20).toFloat()
            setStroke(dp(1), Color.parseColor("#E6B84C"))
        }

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = bg
            setPadding(dp(10), dp(6), dp(8), dp(6))
            elevation = dp(8).toFloat()
        }

        val badge = TextView(this).apply {
            text = "⚔"
            setTextColor(Color.parseColor("#E6B84C"))
            textSize = 13f
            setPadding(0, 0, dp(5), 0)
        }

        val title = TextView(this).apply {
            text = "MLBBHub"
            setTextColor(Color.parseColor("#F3F5F9"))
            textSize = 12f
            isSingleLine = true
            paint.isFakeBoldText = true
        }
        pillTitle = title

        val pin = TextView(this).apply {
            text = if (isPinned) "📌" else "🔓"
            textSize = 12f
            setPadding(dp(7), dp(2), dp(4), dp(2))
            setOnClickListener {
                isPinned = !isPinned
                AppStore.setPinned(this@OverlayService, isPinned)
                refreshPinIcon()
                Toast.makeText(
                    this@OverlayService,
                    if (isPinned) "Pill Pinned (Locked)" else "Pill Unlocked (Draggable)",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
        pinBtn = pin

        container.addView(badge)
        container.addView(title)
        container.addView(pin)

        val prefs = AppStore.prefs(this)
        val savedX = prefs.getInt(AppStore.KEY_PILL_X, dp(12))
        val savedY = prefs.getInt(AppStore.KEY_PILL_Y, dp(90))

        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = savedX
            y = savedY
        }

        var startX = 0
        var startY = 0
        var touchX = 0f
        var touchY = 0f
        var dragged = false

        container.setOnTouchListener { _, ev ->
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = lp.x
                    startY = lp.y
                    touchX = ev.rawX
                    touchY = ev.rawY
                    dragged = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (ev.rawX - touchX).toInt()
                    val dy = (ev.rawY - touchY).toInt()
                    if (abs(dx) > dp(4) || abs(dy) > dp(4)) {
                        dragged = true
                    }
                    if (!isPinned && dragged) {
                        lp.x = startX + dx
                        lp.y = startY + dy
                        safeUpdateLayout(container, lp)
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (dragged && !isPinned) {
                        prefs.edit()
                            .putInt(AppStore.KEY_PILL_X, lp.x)
                            .putInt(AppStore.KEY_PILL_Y, lp.y)
                            .apply()
                    } else if (!dragged) {
                        togglePanel()
                    }
                    true
                }
                else -> false
            }
        }

        pillView = container
        pillParams = lp
        wm.addView(container, lp)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createPanelView() {
        val dm = resources.displayMetrics
        val panelW = (minOf(dm.widthPixels, dm.heightPixels) * 0.94f).toInt().coerceAtLeast(dp(330)).coerceAtMost(dp(460))
        val panelH = (dm.heightPixels * 0.72f).toInt().coerceAtLeast(dp(380)).coerceAtMost(dp(640))

        val themedCtx = ContextThemeWrapper(this, R.style.Theme_MLBBHub)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/ota/", WebViewAssetLoader.InternalStoragePathHandler(this, AppStore.otaDir(this)))
            .build()

        val cardBg = GradientDrawable().apply {
            setColor(Color.parseColor("#F40E121B"))
            cornerRadius = dp(16).toFloat()
            setStroke(dp(1), Color.parseColor("#E6B84C"))
        }

        val frame = FrameLayout(themedCtx).apply {
            background = cardBg
            clipToOutline = true
            elevation = dp(12).toFloat()
            visibility = View.GONE
        }

        val wv = WebView(themedCtx).apply {
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.allowFileAccess = false
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
            addJavascriptInterface(OverlayBridge(), "MLBBOverlay")
            loadUrl("https://appassets.androidplatform.net/assets/web/overlay.html")
        }

        frame.addView(wv, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))

        val lp = WindowManager.LayoutParams(
            panelW,
            panelH,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
            softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        }

        panelContainer = frame
        panelParams = lp
        overlayWebView = wv
        wm.addView(frame, lp)
    }

    private fun togglePanel() {
        isExpanded = !isExpanded
        panelContainer?.visibility = if (isExpanded) View.VISIBLE else View.GONE
        if (isExpanded) {
            overlayWebView?.evaluateJavascript("window.onOverlayOpened && window.onOverlayOpened();", null)
        }
    }

    private fun refreshPinIcon() {
        pinBtn?.post {
            pinBtn?.text = if (isPinned) "📌" else "🔓"
        }
    }

    private fun updatePillSummary() {
        pillTitle?.post {
            runCatching {
                val obj = JSONObject(AppStore.getHudSummary(this))
                val hero = obj.optString("heroName", "")
                val lane = obj.optString("lane", "")
                val enemies = obj.optInt("enemyCount", 0)
                pillTitle?.text = when {
                    hero.isNotEmpty() && enemies > 0 -> "$hero • vs $enemies"
                    hero.isNotEmpty() && lane.isNotEmpty() -> "$hero ($lane)"
                    hero.isNotEmpty() -> hero
                    else -> "MLBBHub"
                }
            }
        }
    }

    private fun safeUpdateLayout(view: View, lp: WindowManager.LayoutParams) {
        runCatching { wm.updateViewLayout(view, lp) }
    }

    inner class OverlayBridge {
        @JavascriptInterface
        fun getAppInfo(): String {
            return JSONObject().apply {
                put("hasOtaBundle", AppStore.otaBundleFile(this@OverlayService).exists())
                put("pinned", isPinned)
            }.toString()
        }

        @JavascriptInterface
        fun getDraftState(): String = AppStore.getDraftState(this@OverlayService)

        @JavascriptInterface
        fun saveDraftState(json: String) {
            AppStore.setDraftState(this@OverlayService, json, "overlay")
        }

        @JavascriptInterface
        fun saveHudSummary(json: String) {
            AppStore.setHudSummary(this@OverlayService, json)
            updatePillSummary()
        }

        @JavascriptInterface
        fun getCustomBuilds(): String = AppStore.getCustomBuilds(this@OverlayService)

        @JavascriptInterface
        fun saveCustomBuilds(json: String) {
            AppStore.setCustomBuilds(this@OverlayService, json, "overlay")
        }

        @JavascriptInterface
        fun collapseOverlay() {
            panelContainer?.post {
                isExpanded = false
                panelContainer?.visibility = View.GONE
            }
        }

        @JavascriptInterface
        fun stopOverlay() {
            panelContainer?.post { stopSelf() }
        }

        @JavascriptInterface
        fun togglePin(): Boolean {
            isPinned = !isPinned
            AppStore.setPinned(this@OverlayService, isPinned)
            refreshPinIcon()
            return isPinned
        }

        @JavascriptInterface
        fun openMainApp() {
            val i = Intent(this@OverlayService, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            startActivity(i)
            collapseOverlay()
        }
    }
}
