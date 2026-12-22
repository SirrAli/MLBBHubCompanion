package com.mlbbhub.companion

import android.content.Context
import android.content.Intent
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

object AppStore {
    const val PREFS = "mlbbhub_prefs"
    const val KEY_DRAFT_STATE = "draft_state_json"
    const val KEY_CUSTOM_BUILDS = "custom_builds_json"
    const val KEY_OTA_URL = "ota_sync_url"
    const val KEY_PILL_X = "pill_x"
    const val KEY_PILL_Y = "pill_y"
    const val KEY_PILL_PINNED = "pill_pinned"
    const val KEY_HUD_SUMMARY = "hud_summary_json"

    const val ACTION_STATE_UPDATED = "com.mlbbhub.companion.STATE_UPDATED"
    const val ACTION_BUNDLE_UPDATED = "com.mlbbhub.companion.BUNDLE_UPDATED"
    const val ACTION_RESET_PILL = "com.mlbbhub.companion.RESET_PILL"
    const val ACTION_SET_PINNED = "com.mlbbhub.companion.SET_PINNED"
    const val ACTION_STOP_OVERLAY = "com.mlbbhub.companion.STOP_OVERLAY"

    fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun otaDir(ctx: Context): File = File(ctx.filesDir, "ota").apply { mkdirs() }
    fun otaBundleFile(ctx: Context): File = File(otaDir(ctx), "mlbb_bundle.json")

    fun defaultOtaUrl(): String {
        val repo = BuildConfig.GITHUB_REPO.trim()
        return if (repo.isNotEmpty()) {
            "https://raw.githubusercontent.com/$repo/main/data/mlbb_bundle.json"
        } else {
            ""
        }
    }

    fun getOtaUrl(ctx: Context): String {
        return prefs(ctx).getString(KEY_OTA_URL, null) ?: defaultOtaUrl()
    }

    fun setOtaUrl(ctx: Context, url: String) {
        prefs(ctx).edit().putString(KEY_OTA_URL, url.trim()).apply()
    }

    fun getDraftState(ctx: Context): String {
        return prefs(ctx).getString(KEY_DRAFT_STATE, "{}") ?: "{}"
    }

    fun setDraftState(ctx: Context, json: String, source: String) {
        prefs(ctx).edit().putString(KEY_DRAFT_STATE, json).apply()
        val intent = Intent(ACTION_STATE_UPDATED).apply {
            setPackage(ctx.packageName)
            putExtra("source", source)
        }
        ctx.sendBroadcast(intent)
    }

    fun getCustomBuilds(ctx: Context): String {
        return prefs(ctx).getString(KEY_CUSTOM_BUILDS, "{}") ?: "{}"
    }

    fun setCustomBuilds(ctx: Context, json: String, source: String) {
        prefs(ctx).edit().putString(KEY_CUSTOM_BUILDS, json).apply()
        val intent = Intent(ACTION_STATE_UPDATED).apply {
            setPackage(ctx.packageName)
            putExtra("source", source)
        }
        ctx.sendBroadcast(intent)
    }

    fun getHudSummary(ctx: Context): String {
        return prefs(ctx).getString(KEY_HUD_SUMMARY, "{}") ?: "{}"
    }

    fun setHudSummary(ctx: Context, json: String) {
        prefs(ctx).edit().putString(KEY_HUD_SUMMARY, json).apply()
    }

    fun isPinned(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_PILL_PINNED, false)

    fun setPinned(ctx: Context, pinned: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_PILL_PINNED, pinned).apply()
        ctx.sendBroadcast(Intent(ACTION_SET_PINNED).apply {
            setPackage(ctx.packageName)
            putExtra("pinned", pinned)
        })
    }

    fun syncOtaBundle(ctx: Context, urlStr: String): Pair<Boolean, String> {
        val target = urlStr.trim().ifEmpty { getOtaUrl(ctx) }
        if (target.isEmpty()) {
            return Pair(false, "No OTA URL configured. Set your GitHub Raw URL in Settings.")
        }
        return try {
            val conn = (URL(target).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000
                readTimeout = 30000
                requestMethod = "GET"
                setRequestProperty("User-Agent", "MLBBHubCompanion/1.0.0")
            }
            val code = conn.responseCode
            if (code != 200) {
                conn.disconnect()
                return Pair(false, "HTTP $code from OTA server")
            }
            val bytes = conn.inputStream.use { it.readBytes() }
            conn.disconnect()
            val text = bytes.toString(Charsets.UTF_8)
            if (!text.contains("\"heroes\"") || !text.contains("\"items\"")) {
                return Pair(false, "Downloaded file is not a valid MLBBHub bundle")
            }
            val tmp = File(otaDir(ctx), "mlbb_bundle.tmp")
            tmp.writeBytes(bytes)
            val finalFile = otaBundleFile(ctx)
            if (finalFile.exists()) finalFile.delete()
            tmp.renameTo(finalFile)
            ctx.sendBroadcast(Intent(ACTION_BUNDLE_UPDATED).apply { setPackage(ctx.packageName) })
            Pair(true, "Synced ${bytes.size / 1024} KB successfully")
        } catch (e: Exception) {
            Pair(false, e.message ?: "Network error")
        }
    }
}
