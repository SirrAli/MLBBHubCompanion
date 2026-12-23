package com.mlbbhub.companion

import android.content.Context
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.InputStream

object OtaDbHelper {
    private val SCHEMA_REGEX = Regex("\"schemaVersion\"\\s*:\\s*\"([^\"]+)\"")
    private val SYNCED_AT_REGEX = Regex("\"syncedAt\"\\s*:\\s*\"([^\"]+)\"")
    private val ENGINE_VER_REGEX = Regex("OTA_ENGINE_VER\\s*:\\s*([0-9]+(?:\\.[0-9]+)*)")

    private fun extractSchemaVersion(prefix: String): String {
        return SCHEMA_REGEX.find(prefix)?.groupValues?.getOrNull(1).orEmpty()
    }

    internal fun extractHtmlEngineVersion(prefix: String): String {
        return ENGINE_VER_REGEX.find(prefix)?.groupValues?.getOrNull(1).orEmpty()
    }

    /** UTC timestamp such as 2026-12-22T23:27:40Z. The format is fixed, so text order is time order. */
    private fun extractSyncedAt(prefix: String): String {
        return SYNCED_AT_REGEX.find(prefix)?.groupValues?.getOrNull(1).orEmpty()
    }

    private fun readPrefix(open: () -> InputStream): String {
        return try {
            open().use { input ->
                val buf = ByteArray(2048)
                val n = input.read(buf)
                if (n > 0) String(buf, 0, n, Charsets.UTF_8) else ""
            }
        } catch (_: Exception) {
            ""
        }
    }

    private fun readAssetPrefix(context: Context): String =
        readPrefix { context.assets.open("master_mlbb.json") }

    internal fun readAssetSchemaVersion(context: Context): String =
        extractSchemaVersion(readAssetPrefix(context))

    internal fun compareSemver(a: String, b: String): Int {
        val pa = a.split(".").map { it.trim().toIntOrNull() ?: 0 }
        val pb = b.split(".").map { it.trim().toIntOrNull() ?: 0 }
        val len = maxOf(pa.size, pb.size)
        for (i in 0 until len) {
            val va = if (i < pa.size) pa[i] else 0
            val vb = if (i < pb.size) pb[i] else 0
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    fun openPreferredLiveDatabase(context: Context): WebResourceResponse? {
        val liveFile = File(context.filesDir, "master_mlbb_live.json")
        if (!liveFile.exists() || liveFile.length() <= 1000L) return null

        val bundled = readAssetPrefix(context)
        val live = readPrefix { FileInputStream(liveFile) }
        val bundledVer = extractSchemaVersion(bundled)
        val liveVer = extractSchemaVersion(live)
        val order = compareSemver(liveVer, bundledVer)
        // After an app update the bundled data can be newer than an old download of the same version.
        val liveIsOlder = order < 0 || (order == 0 && extractSyncedAt(live) < extractSyncedAt(bundled))

        if (bundledVer.isNotEmpty() && (liveVer.isEmpty() || liveIsOlder)) {
            try {
                liveFile.delete()
            } catch (_: Exception) {
            }
            return null
        }

        return try {
            WebResourceResponse("application/json", "UTF-8", FileInputStream(liveFile))
        } catch (_: Exception) {
            null
        }
    }

    internal fun readAssetHtmlEngineVersion(context: Context): String {
        return try {
            context.assets.open("mlbb_companion.html").use { input ->
                val buf = ByteArray(1024)
                val n = input.read(buf)
                if (n > 0) extractHtmlEngineVersion(String(buf, 0, n, Charsets.UTF_8)) else ""
            }
        } catch (_: Exception) {
            ""
        }
    }

    internal fun readFileHtmlEngineVersion(file: File): String {
        return try {
            FileInputStream(file).use { input ->
                val buf = ByteArray(1024)
                val n = input.read(buf)
                if (n > 0) extractHtmlEngineVersion(String(buf, 0, n, Charsets.UTF_8)) else ""
            }
        } catch (_: Exception) {
            ""
        }
    }

    internal fun getEffectiveHtmlEngineVersion(context: Context): String {
        val bundled = readAssetHtmlEngineVersion(context)
        val liveFile = File(context.filesDir, "mlbb_companion_live.html")
        if (liveFile.exists() && liveFile.length() > 40_000L) {
            val liveVer = readFileHtmlEngineVersion(liveFile)
            if (liveVer.isNotEmpty() && (bundled.isEmpty() || compareSemver(liveVer, bundled) >= 0)) {
                return liveVer
            }
        }
        return bundled
    }

    fun openPreferredLiveHtml(context: Context): WebResourceResponse? {
        val liveFile = File(context.filesDir, "mlbb_companion_live.html")
        if (!liveFile.exists() || liveFile.length() < 40_000L) return null

        val bundledVer = readAssetHtmlEngineVersion(context)
        val liveVer = readFileHtmlEngineVersion(liveFile)

        if (liveVer.isEmpty() || (bundledVer.isNotEmpty() && compareSemver(liveVer, bundledVer) < 0)) {
            try {
                liveFile.delete()
            } catch (_: Exception) {
            }
            return null
        }

        return try {
            WebResourceResponse("text/html", "UTF-8", FileInputStream(liveFile))
        } catch (_: Exception) {
            null
        }
    }

    fun openLiveOverlayJson(context: Context): WebResourceResponse {
        val overlayFile = File(context.filesDir, "mlbb_live_overlay.json")
        if (overlayFile.exists() && overlayFile.length() > 10L) {
            try {
                return WebResourceResponse("application/json", "UTF-8", FileInputStream(overlayFile))
            } catch (_: Exception) {
            }
        }
        return WebResourceResponse(
            "application/json",
            "UTF-8",
            ByteArrayInputStream("{}".toByteArray(Charsets.UTF_8))
        )
    }
}
