package com.mlbbhub.companion

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Display
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import com.mlbbhub.companion.overlay.MlbbOverlayService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var pendingOverlayJson: String? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .build()

    companion object {
        const val DEFAULT_OTA_JSON_URL =
            "https://raw.githubusercontent.com/SirrAli/MLBBHubCompanion/main/app/src/main/assets/master_mlbb.json"
        const val DEFAULT_OTA_HTML_URL =
            "https://raw.githubusercontent.com/SirrAli/MLBBHubCompanion/main/app/src/main/assets/mlbb_companion.html"
    }

    private val notifPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* optional on Android 13+; service still runs cleanly */ }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("#0B1120")
        window.navigationBarColor = Color.parseColor("#0B1120")
        enableMaxRefreshRate()

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B1120"))
            overScrollMode = View.OVER_SCROLL_NEVER
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                loadsImagesAutomatically = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                allowFileAccess = false
                allowContentAccess = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
            }
            addJavascriptInterface(AndroidBridge(), "AndroidBridge")
            webChromeClient = WebChromeClient()

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val path = request.url?.path.orEmpty()
                    if (path.endsWith("/mlbb_companion.html")) {
                        OtaDbHelper.openPreferredLiveHtml(this@MainActivity)?.let { return it }
                    }
                    if (path.endsWith("/master_mlbb.json")) {
                        OtaDbHelper.openPreferredLiveDatabase(this@MainActivity)?.let { return it }
                    }
                    if (path.endsWith("/mlbb_live_overlay.json")) {
                        return OtaDbHelper.openLiveOverlayJson(this@MainActivity)
                    }
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return false
                    if (uri.host == "appassets.androidplatform.net") {
                        return false
                    }
                    openInExternalBrowser(uri.toString())
                    return true
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/mlbb_companion.html")

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(window.handleAndroidBack ? window.handleAndroidBack() : 'exit')"
                ) { raw ->
                    val handled = raw?.contains("handled") == true
                    if (!handled) {
                        if (webView.canGoBack()) {
                            webView.goBack()
                        } else {
                            isEnabled = false
                            onBackPressedDispatcher.onBackPressed()
                        }
                    }
                }
            }
        })
    }

    override fun onResume() {
        super.onResume()
        val pending = pendingOverlayJson
        if (pending != null && Settings.canDrawOverlays(this)) {
            pendingOverlayJson = null
            launchOverlayService(pending)
        }
        if (::webView.isInitialized) {
            webView.evaluateJavascript(
                "if(window.syncUserPrefsFromStorage){window.syncUserPrefsFromStorage();}if(window.onAppResumeInstantSync){window.onAppResumeInstantSync();}",
                null
            )
        }
    }

    private fun enableMaxRefreshRate() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val activeDisplay: Display? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    display
                } else {
                    @Suppress("DEPRECATION")
                    windowManager.defaultDisplay
                }
                if (activeDisplay != null) {
                    val cur = activeDisplay.mode
                    val best = activeDisplay.supportedModes
                        .filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
                        .maxByOrNull { it.refreshRate }
                    if (best != null) {
                        val lp = window.attributes
                        lp.preferredDisplayModeId = best.modeId
                        lp.preferredRefreshRate = best.refreshRate
                        window.attributes = lp
                    }
                }
            }
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun openInExternalBrowser(url: String) {
        try {
            val parsed = Uri.parse(url.trim())
            val scheme = parsed.scheme?.lowercase().orEmpty()
            if (scheme != "https" && scheme != "http") {
                notifyWebToast("Blocked unsupported link scheme.")
                return
            }
            val intent = Intent(Intent.ACTION_VIEW, parsed).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (_: Exception) {
            notifyWebToast("Could not open browser for link.")
        }
    }

    private fun launchOverlayService(payloadJson: String) {
        val prefsEd = getSharedPreferences("mlbb_prefs", Context.MODE_PRIVATE).edit()
        if (payloadJson.isNotBlank()) {
            prefsEd.putString("last_payload", payloadJson)
        } else {
            prefsEd.remove("last_payload")
        }
        prefsEd.apply()

        val intent = Intent(this, MlbbOverlayService::class.java).apply {
            action = MlbbOverlayService.ACTION_SHOW_OR_UPDATE
            putExtra(MlbbOverlayService.EXTRA_PAYLOAD_JSON, payloadJson)
        }
        ContextCompat.startForegroundService(this, intent)

        val champ = try {
            if (payloadJson.isBlank()) "" else JSONObject(payloadJson).optString("champion", "").trim()
        } catch (_: Exception) {
            ""
        }
        val msg = if (champ.isNotEmpty()) {
            "$champ Floating HUD active over Mobile Legends!"
        } else {
            "Draft HUD active (Ready — tap ⚡ Draft to pick Counter Hero)"
        }
        notifyWebToast(msg)
    }

    private fun requestOverlayPermission(payloadJson: String) {
        pendingOverlayJson = payloadJson
        notifyWebToast("Enable 'Display over other apps' once to float Draft HUD over Mobile Legends.")
        try {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            )
            startActivity(intent)
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION))
        }
    }

    private fun notifyWebToast(message: String) {
        val safe = JSONObject.quote(message)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.onAndroidOverlayStatus && window.onAndroidOverlayStatus($safe);",
                    null
                )
            }
        }
    }

    private fun notifyRunningOverlayRefresh(fullReload: Boolean = false) {
        try {
            if (!MlbbOverlayService.isRunning) return
            val i = Intent(this, MlbbOverlayService::class.java).apply {
                action = MlbbOverlayService.ACTION_REFRESH_LIVE_OVERLAY
                putExtra(MlbbOverlayService.EXTRA_FULL_RELOAD, fullReload)
            }
            startService(i)
        } catch (_: Exception) {
        }
    }

    private fun notifyOtaResult(success: Boolean, message: String) {
        val safe = JSONObject.quote(message)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.onOtaSyncComplete && window.onOtaSyncComplete($success, $safe);",
                    null
                )
            }
        }
    }

    inner class AndroidBridge {

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread { openInExternalBrowser(url) }
        }

        @JavascriptInterface
        fun pinToOverlay(payloadJson: String) {
            runOnUiThread {
                if (!Settings.canDrawOverlays(this@MainActivity)) {
                    requestOverlayPermission(payloadJson)
                } else {
                    launchOverlayService(payloadJson)
                }
            }
        }

        @JavascriptInterface
        fun toggleSystemOverlay(payloadJson: String) {
            runOnUiThread {
                if (MlbbOverlayService.isRunning) {
                    val stopIntent = Intent(this@MainActivity, MlbbOverlayService::class.java).apply {
                        action = MlbbOverlayService.ACTION_STOP
                    }
                    startService(stopIntent)
                    notifyWebToast("Floating HUD hidden.")
                } else {
                    val effective = payloadJson.trim()
                    if (!Settings.canDrawOverlays(this@MainActivity)) {
                        requestOverlayPermission(effective)
                    } else {
                        launchOverlayService(effective)
                    }
                }
            }
        }

        @JavascriptInterface
        fun setOverlayOpacity(percent: Int) {
            runOnUiThread {
                if (MlbbOverlayService.isRunning) {
                    val i = Intent(this@MainActivity, MlbbOverlayService::class.java).apply {
                        action = MlbbOverlayService.ACTION_SET_OPACITY
                        putExtra(MlbbOverlayService.EXTRA_OPACITY, percent)
                    }
                    startService(i)
                }
            }
        }

        @JavascriptInterface
        fun syncOtaDatabase(url: String) {
            scope.launch(Dispatchers.IO) {
                try {
                    val targetUrl = url.trim().ifEmpty { DEFAULT_OTA_JSON_URL }
                    if (!targetUrl.startsWith("https://")) {
                        notifyOtaResult(false, "OTA URL must start with https://")
                        return@launch
                    }
                    val req = Request.Builder()
                        .url(targetUrl)
                        .header("User-Agent", "MLBBHubCompanion/3.3.8")
                        .get()
                        .build()
                    httpClient.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) {
                            notifyOtaResult(false, "OTA download failed (HTTP ${resp.code}).")
                            return@launch
                        }
                        val body = resp.body?.string().orEmpty()
                        if (body.length > 12 * 1024 * 1024) {
                            notifyOtaResult(false, "OTA file exceeds 12MB safety limit.")
                            return@launch
                        }
                        val parsed = JSONObject(body)
                        val items = parsed.optJSONArray("items")
                        val heroes = parsed.optJSONArray("heroes")
                        val metaObj = parsed.optJSONObject("meta")
                        val patch = metaObj?.optString("patch", parsed.optString("patch", "MLBB")).orEmpty()
                        val remoteSchema = metaObj?.optString("schemaVersion", "").orEmpty()
                        val bundledSchema = OtaDbHelper.readAssetSchemaVersion(this@MainActivity)
                        if (items == null || heroes == null || items.length() < 40 || heroes.length() < 50) {
                            notifyOtaResult(false, "Invalid OTA JSON schema (missing items/heroes).")
                            return@launch
                        }
                        var jsonUpdated = false
                        if (bundledSchema.isEmpty() || remoteSchema.isEmpty() ||
                            OtaDbHelper.compareSemver(remoteSchema, bundledSchema) >= 0
                        ) {
                            val tmp = File(filesDir, "master_mlbb_live.tmp")
                            val dst = File(filesDir, "master_mlbb_live.json")
                            tmp.writeText(body, Charsets.UTF_8)
                            if (!tmp.renameTo(dst)) {
                                dst.delete()
                                tmp.renameTo(dst)
                            }
                            jsonUpdated = true
                        }

                        var engineUpdVer = ""
                        try {
                            val htmlUrl = if (targetUrl.endsWith("master_mlbb.json")) {
                                targetUrl.substring(0, targetUrl.length - "master_mlbb.json".length) + "mlbb_companion.html"
                            } else {
                                DEFAULT_OTA_HTML_URL
                            }
                            val hReq = Request.Builder()
                                .url(htmlUrl)
                                .header("User-Agent", "MLBBHubCompanion/3.3.8")
                                .get()
                                .build()
                            httpClient.newCall(hReq).execute().use { hResp ->
                                if (hResp.isSuccessful) {
                                    val hBody = hResp.body?.string().orEmpty()
                                    if (hBody.length in 40_000..4_000_000 &&
                                        hBody.trimStart().startsWith("<!DOCTYPE html>", ignoreCase = true) &&
                                        hBody.contains("</html>", ignoreCase = true) &&
                                        hBody.contains("computeCounterBuild")
                                    ) {
                                        val remVer = OtaDbHelper.extractHtmlEngineVersion(hBody.take(1024))
                                        val curVer = OtaDbHelper.getEffectiveHtmlEngineVersion(this@MainActivity)
                                        if (remVer.isNotEmpty() && (curVer.isEmpty() || OtaDbHelper.compareSemver(remVer, curVer) > 0)) {
                                            val hTmp = File(filesDir, "mlbb_companion_live.tmp")
                                            val hDst = File(filesDir, "mlbb_companion_live.html")
                                            hTmp.writeText(hBody, Charsets.UTF_8)
                                            if (!hTmp.renameTo(hDst)) {
                                                hDst.delete()
                                                hTmp.renameTo(hDst)
                                            }
                                            engineUpdVer = remVer
                                        }
                                    }
                                }
                            }
                        } catch (_: Exception) {
                        }

                        if (!jsonUpdated && engineUpdVer.isEmpty()) {
                            notifyOtaResult(false, "Bundled DB (v$bundledSchema) is already up to date.")
                            return@launch
                        }
                        val engSuffix = if (engineUpdVer.isNotEmpty()) " + Hot-OTA Engine v$engineUpdVer (reloading)!" else "!"
                        notifyRunningOverlayRefresh(fullReload = true)
                        notifyOtaResult(true, "Synced Patch $patch (${heroes.length()} heroes, ${items.length()} items)$engSuffix")
                        if (engineUpdVer.isNotEmpty()) {
                            runOnUiThread {
                                webView.postDelayed({ webView.reload() }, 700L)
                            }
                        }
                    }
                } catch (e: Exception) {
                    notifyOtaResult(false, "OTA sync error: ${e.message ?: "unknown"}")
                }
            }
        }

        @JavascriptInterface
        fun haptic(style: String) {
            runOnUiThread {
                try {
                    val code = when (style) {
                        "heavy" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            HapticFeedbackConstants.CONFIRM
                        } else {
                            HapticFeedbackConstants.LONG_PRESS
                        }
                        "medium" -> HapticFeedbackConstants.KEYBOARD_TAP
                        else -> HapticFeedbackConstants.CLOCK_TICK
                    }
                    webView.performHapticFeedback(code)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun launchMlbbWithHud(payloadJson: String) {
            runOnUiThread {
                if (!Settings.canDrawOverlays(this@MainActivity)) {
                    requestOverlayPermission(payloadJson)
                    return@runOnUiThread
                }
                val effective = payloadJson.trim()
                launchOverlayService(effective)
                val candidates = listOf(
                    "com.mobile.legends",
                    "com.mobile.legends.hwag",
                    "com.mobilelegends.mi",
                    "com.vng.mlbbvn"
                )
                var launched = false
                for (pkg in candidates) {
                    val launchIntent = packageManager.getLaunchIntentForPackage(pkg)
                    if (launchIntent != null) {
                        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        try {
                            startActivity(launchIntent)
                            launched = true
                            break
                        } catch (_: Exception) {
                        }
                    }
                }
                if (!launched) {
                    notifyWebToast("HUD active! Open Mobile Legends manually (package not detected).")
                }
            }
        }

        @JavascriptInterface
        fun clearOverlayHud() {
            runOnUiThread {
                getSharedPreferences("mlbb_prefs", Context.MODE_PRIVATE)
                    .edit()
                    .remove("last_payload")
                    .apply()
                if (MlbbOverlayService.isRunning) {
                    val i = Intent(this@MainActivity, MlbbOverlayService::class.java).apply {
                        action = MlbbOverlayService.ACTION_CLEAR_HUD
                    }
                    startService(i)
                }
            }
        }

        @JavascriptInterface
        fun hideKeyboard() {
            runOnUiThread {
                try {
                    val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
                    val token = currentFocus?.windowToken ?: webView.windowToken
                    if (token != null) {
                        imm.hideSoftInputFromWindow(token, 0)
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun resetOtaDatabase() {
            val liveFile = File(filesDir, "master_mlbb_live.json")
            if (liveFile.exists()) liveFile.delete()
            val overlayLive = File(filesDir, "mlbb_live_overlay.json")
            if (overlayLive.exists()) overlayLive.delete()
            val htmlLive = File(filesDir, "mlbb_companion_live.html")
            if (htmlLive.exists()) htmlLive.delete()
            notifyRunningOverlayRefresh(fullReload = true)
            notifyOtaResult(true, "Reset to bundled MLBBHub v3.3.8 database & engine.")
        }
    }
}
