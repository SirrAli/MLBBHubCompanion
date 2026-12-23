package com.mlbbhub.companion.overlay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

data class SkillMeta(
    val name: String,
    val iconUrl: String
)

object IconCache {
    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .build()

    private val memoryCache = object : LruCache<String, Bitmap>(220) {}

    suspend fun load(context: Context, primaryUrl: String, fallbackUrl: String = ""): Bitmap? {
        if (primaryUrl.isBlank() && fallbackUrl.isBlank()) return null
        val cacheKey = primaryUrl.ifBlank { fallbackUrl }
        memoryCache.get(cacheKey)?.let { return it }

        return withContext(Dispatchers.IO) {
            val first = fetchSingle(context, primaryUrl)
            if (first != null) {
                memoryCache.put(cacheKey, first)
                return@withContext first
            }
            if (fallbackUrl.isNotBlank() && fallbackUrl != primaryUrl) {
                val second = fetchSingle(context, fallbackUrl)
                if (second != null) {
                    memoryCache.put(cacheKey, second)
                    return@withContext second
                }
            }
            null
        }
    }

    suspend fun loadSkillMeta(
        ddragonId: String,
        primaryVer: String = "",
        legacyVer: String = ""
    ): Map<String, SkillMeta>? {
        return null
    }

    private fun fetchSingle(context: Context, url: String): Bitmap? {
        if (url.isBlank()) return null
        return try {
            if (!url.startsWith("http://") && !url.startsWith("https://")) {
                val assetPath = url.removePrefix("assets/").removePrefix("/")
                context.assets.open(assetPath).use { stream ->
                    return BitmapFactory.decodeStream(stream)
                }
            }
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "MLBBHubCompanion/3.5.0")
                .get()
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val bytes = resp.body?.bytes() ?: return null
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            }
        } catch (_: Exception) {
            null
        }
    }
}
