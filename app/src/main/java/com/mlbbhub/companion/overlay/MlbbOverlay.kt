package com.mlbbhub.companion.overlay

import android.content.Context
import android.graphics.Color
import android.webkit.WebResourceResponse
import com.companion.overlay.HudSlot
import com.companion.overlay.OverlayApp
import com.companion.overlay.OverlayColors
import com.companion.overlay.OverlayService
import com.companion.overlay.OverlayTileService
import com.companion.overlay.OverlayWords
import com.companion.overlay.RuneLook
import com.mlbbhub.companion.MainActivity
import com.mlbbhub.companion.OtaDbHelper
import com.mlbbhub.companion.R

// Android remembers these two by class name: renaming the tile removes it from Quick Settings.
class MlbbOverlayService : OverlayService(MlbbOverlay)
class MlbbQuickTileService : OverlayTileService(MlbbOverlay)

/** The floating window as Mobile Legends shows it. The window itself is in the shared overlay folder. */
object MlbbOverlay : OverlayApp {
    override val service = MlbbOverlayService::class.java
    override val tile = MlbbQuickTileService::class.java
    override val mainActivity = MainActivity::class.java
    override val theme = R.style.Theme_MLBBCompanion
    override val notificationIcon = R.drawable.ic_notif_hud

    override val prefsName = "mlbb_prefs"
    override val channelId = "mlbb_floating_hud_channel"
    override val channelName = "MLBBHub Floating HUD"
    override val channelDescription = "Keeps your in-game Draft Overlay & MLBBHub build pinned over Mobile Legends"
    override val shortName = "MLBB"
    override val hudName = "MLBB HUD"
    override val draftHudName = "MLBB Draft HUD"
    override val userAgent = "MLBBHubCompanion/3.5.0"

    override val colors = OverlayColors(
        background = Color.parseColor("#0B1120"),
        card = Color.parseColor("#121A2E"),
        cardLight = Color.parseColor("#1B2540"),
        gold = Color.parseColor("#F1C75E"),
        accent = Color.parseColor("#EE6A2C")
    )
    override val words = OverlayWords(
        runes = "Emblem",
        spell = "Battle Spell",
        boots = "Boots",
        bootsBadge = "BOOT",
        swappedBootsBadge = "B⚡",
        lastEmptySlot = "#6"
    )

    override val skillKeys = setOf("S1", "S2", "S3", "ULT", "U", "1", "2", "3")
    override val skillKeyLength = 3

    override val spellSizeWithItems = 30
    override val spellSizeAlone = 34

    override fun runeLook(index: Int, rune: HudSlot) = RuneLook(
        title = if (rune.tier.isNotBlank()) "Emblem (${rune.tier})" else "Emblem",
        // Red, blue and green emblems
        borderColor = when (rune.initials.firstOrNull()) {
            'R' -> Color.parseColor("#EF4444")
            'B' -> Color.parseColor("#3AA6E0")
            'G' -> Color.parseColor("#46C08A")
            else -> colors.gold
        },
        sizeWithItems = 30,
        sizeAlone = 34,
        badge = rune.tier.ifBlank { null }
    )

    override val sparesShown = 4

    override val page = "mlbb_companion.html"

    override fun openLiveFile(context: Context, path: String): WebResourceResponse? = when {
        path.endsWith("/$page") -> OtaDbHelper.openPreferredLiveHtml(context)
        path.endsWith("/master_mlbb.json") -> OtaDbHelper.openPreferredLiveDatabase(context)
        path.endsWith("/mlbb_live_overlay.json") -> OtaDbHelper.openLiveOverlayJson(context)
        else -> null
    }
}
