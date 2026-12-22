package com.mlbbhub.companion

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var receiverRegistered = false

    private val syncReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                AppStore.ACTION_STATE_UPDATED -> {
                    if (intent.getStringExtra("source") != "main") {
                        runOnUiThread {
                            webView.evaluateJavascript("window.onNativeStateSync && window.onNativeStateSync();", null)
                        }
                    }
                }
                AppStore.ACTION_BUNDLE_UPDATED -> {
                    runOnUiThread {
                        webView.evaluateJavascript("window.onNativeBundleUpdated && window.onNativeBundleUpdated();", null)
                    }
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 101)
            }
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/ota/", WebViewAssetLoader.InternalStoragePathHandler(this, AppStore.otaDir(this)))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(0xFF0B0D12.toInt())
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.mediaPlaybackRequiresUserGesture = false

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
            addJavascriptInterface(MainBridge(), "MLBBBridge")
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("(window.handleAndroidBack && window.handleAndroidBack()) ? 'handled' : 'exit'") { result ->
                    if (result != "\"handled\"") {
                        finish()
                    }
                }
            }
        })

        val filter = IntentFilter().apply {
            addAction(AppStore.ACTION_STATE_UPDATED)
            addAction(AppStore.ACTION_BUNDLE_UPDATED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(syncReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(syncReceiver, filter)
        }
        receiverRegistered = true
    }

    override fun onDestroy() {
        if (receiverRegistered) {
            unregisterReceiver(syncReceiver)
            receiverRegistered = false
        }
        webView.destroy()
        super.onDestroy()
    }

    private fun startOverlayInternal() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Allow 'Display over other apps' for MLBBHub Overlay", Toast.LENGTH_LONG).show()
            val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName"))
            startActivity(intent)
            return
        }
        val svc = Intent(this, OverlayService::class.java)
        ContextCompat.startForegroundService(this, svc)
        Toast.makeText(this, "MLBBHub Overlay Active", Toast.LENGTH_SHORT).show()
    }

    private fun stopOverlayInternal() {
        stopService(Intent(this, OverlayService::class.java))
        Toast.makeText(this, "Overlay Stopped", Toast.LENGTH_SHORT).show()
    }

    inner class MainBridge {
        @JavascriptInterface
        fun getAppInfo(): String {
            return JSONObject().apply {
                put("version", BuildConfig.VERSION_NAME)
                put("hasOtaBundle", AppStore.otaBundleFile(this@MainActivity).exists())
                put("otaUrl", AppStore.getOtaUrl(this@MainActivity))
                put("overlayRunning", OverlayService.isRunning)
                put("overlayPermission", Settings.canDrawOverlays(this@MainActivity))
                put("pinned", AppStore.isPinned(this@MainActivity))
            }.toString()
        }

        @JavascriptInterface
        fun getDraftState(): String = AppStore.getDraftState(this@MainActivity)

        @JavascriptInterface
        fun saveDraftState(json: String) {
            AppStore.setDraftState(this@MainActivity, json, "main")
        }

        @JavascriptInterface
        fun saveHudSummary(json: String) {
            AppStore.setHudSummary(this@MainActivity, json)
            sendBroadcast(Intent(AppStore.ACTION_STATE_UPDATED).apply {
                setPackage(packageName)
                putExtra("source", "main")
            })
        }

        @JavascriptInterface
        fun getCustomBuilds(): String = AppStore.getCustomBuilds(this@MainActivity)

        @JavascriptInterface
        fun saveCustomBuilds(json: String) {
            AppStore.setCustomBuilds(this@MainActivity, json, "main")
        }

        @JavascriptInterface
        fun startOverlay() {
            runOnUiThread { startOverlayInternal() }
        }

        @JavascriptInterface
        fun stopOverlay() {
            runOnUiThread { stopOverlayInternal() }
        }

        @JavascriptInterface
        fun setPinned(pinned: Boolean) {
            AppStore.setPinned(this@MainActivity, pinned)
        }

        @JavascriptInterface
        fun resetPillPosition() {
            AppStore.prefs(this@MainActivity).edit()
                .remove(AppStore.KEY_PILL_X)
                .remove(AppStore.KEY_PILL_Y)
                .apply()
            sendBroadcast(Intent(AppStore.ACTION_RESET_PILL).apply { setPackage(packageName) })
            runOnUiThread { Toast.makeText(this@MainActivity, "Overlay position reset", Toast.LENGTH_SHORT).show() }
        }

        @JavascriptInterface
        fun setOtaUrl(url: String) {
            AppStore.setOtaUrl(this@MainActivity, url)
        }

        @JavascriptInterface
        fun syncOtaNow(url: String) {
            Thread {
                val (ok, msg) = AppStore.syncOtaBundle(this@MainActivity, url)
                val payload = JSONObject().apply {
                    put("ok", ok)
                    put("message", msg)
                }.toString()
                runOnUiThread {
                    webView.evaluateJavascript("window.onOtaSyncResult && window.onOtaSyncResult($payload);", null)
                }
            }.start()
        }

        @JavascriptInterface
        fun showToast(msg: String) {
            runOnUiThread { Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show() }
        }
    }
}
