package com.mlbbhub.companion.overlay

import org.json.JSONArray
import org.json.JSONObject

data class HudSlot(
    val name: String,
    val url: String,
    val fallbackUrl: String,
    val initials: String,
    val tier: String,
    val isWr: Boolean,
    val isBoot: Boolean,
    val isSwapped: Boolean = false,
    val rushTip: String = ""
)

data class HudPayload(
    val champion: String,
    val champUrl: String,
    val champFallbackUrl: String,
    val champInitials: String,
    val champDdragonId: String = "",
    val ddVer: String = "",
    val ddLegacyVer: String = "",
    val tag: String,
    val sustainShort: String,
    val opacity: Int,
    val slots: List<HudSlot>,
    val spareSlots: List<HudSlot> = emptyList(),
    val runes: List<HudSlot> = emptyList(),
    val spells: List<HudSlot> = emptyList(),
    val skills: List<HudSlot> = emptyList(),
    val skillOrder: String = "",
    val activeLane: String = "",
    val availableLanes: List<String> = emptyList(),
    val preferFullLoadout: Boolean = false,
    val isEmpty: Boolean = false
) {
    companion object {
        fun empty(opacity: Int = 92): HudPayload = HudPayload(
            champion = "",
            champUrl = "",
            champFallbackUrl = "",
            champInitials = "MLBB",
            tag = "READY",
            sustainShort = "",
            opacity = opacity.coerceIn(40, 100),
            slots = emptyList(),
            spareSlots = emptyList(),
            runes = emptyList(),
            spells = emptyList(),
            skills = emptyList(),
            skillOrder = "",
            activeLane = "",
            availableLanes = emptyList(),
            preferFullLoadout = false,
            isEmpty = true
        )

        private fun parseSlotList(arr: JSONArray?): List<HudSlot> {
            val list = mutableListOf<HudSlot>()
            if (arr == null) return list
            for (i in 0 until arr.length()) {
                val s = arr.optJSONObject(i) ?: continue
                val nm = s.optString("name", "").trim()
                if (nm.isEmpty()) continue
                list.add(
                    HudSlot(
                        name = nm,
                        url = s.optString("url", ""),
                        fallbackUrl = s.optString("fallbackUrl", ""),
                        initials = s.optString("initials", "MLBB"),
                        tier = s.optString("tier", ""),
                        isWr = s.optBoolean("isWr", false),
                        isBoot = s.optBoolean("isBoot", false),
                        isSwapped = s.optBoolean("isSwapped", false),
                        rushTip = s.optString("rushTip", "")
                    )
                )
            }
            return list
        }

        fun fromJson(raw: String): HudPayload? {
            if (raw.isBlank()) return null
            return try {
                val obj = JSONObject(raw)
                val champion = obj.optString("champion", "").trim()
                val list = parseSlotList(obj.optJSONArray("slots"))
                if (champion.isEmpty() || list.isEmpty()) return null
                val lanesArr = obj.optJSONArray("availableLanes")
                val lanesList = mutableListOf<String>()
                if (lanesArr != null) {
                    for (i in 0 until lanesArr.length()) {
                        val ln = lanesArr.optString(i, "").trim()
                        if (ln.isNotEmpty()) lanesList.add(ln)
                    }
                }
                HudPayload(
                    champion = champion,
                    champUrl = obj.optString("champUrl", ""),
                    champFallbackUrl = obj.optString("champFallbackUrl", ""),
                    champInitials = obj.optString("champInitials", "MLBB"),
                    tag = obj.optString("tag", "MLBB"),
                    sustainShort = obj.optString("sustainShort", ""),
                    opacity = obj.optInt("opacity", 92).coerceIn(40, 100),
                    slots = list,
                    spareSlots = parseSlotList(obj.optJSONArray("spareSlots")),
                    runes = parseSlotList(obj.optJSONArray("runes")),
                    spells = parseSlotList(obj.optJSONArray("spells")),
                    skills = parseSlotList(obj.optJSONArray("skills")),
                    skillOrder = obj.optString("skillOrder", ""),
                    activeLane = obj.optString("activeLane", "").trim(),
                    availableLanes = lanesList,
                    preferFullLoadout = obj.optBoolean("preferFullLoadout", false),
                    isEmpty = false
                )
            } catch (_: Exception) {
                null
            }
        }
    }
}
