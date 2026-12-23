package com.mlbbhub.companion.overlay

import com.companion.overlay.OverlayPicturesTest

class MlbbOverlayPicturesTest : OverlayPicturesTest(
    serviceClass = MlbbOverlayService::class.java,
    actionPrefix = "com.mlbbhub.companion",
    runesOnLabel = "+Emblem",
    sampleBuild = """
        {
          "champion": "Sample", "champInitials": "SA", "tag": "Gold", "sustainShort": "Sustain 12%",
          "activeLane": "Gold", "availableLanes": ["Gold", "Mid"], "skillOrder": "S1 > ULT > S2",
          "slots": [
            {"name": "First", "initials": "FI"}, {"name": "Second", "initials": "SE", "rushTip": "Rush it"},
            {"name": "Boots", "initials": "BO", "isBoot": true}, {"name": "Fourth", "initials": "FO", "isSwapped": true},
            {"name": "Fifth", "initials": "FF", "tier": "S"}, {"name": "Swapped boots", "initials": "SB", "isBoot": true, "isSwapped": true}
          ],
          "spareSlots": [{"name": "Spare", "initials": "SP"}],
          "runes": [
            {"name": "One", "initials": "R1", "tier": "T3"}, {"name": "Two", "initials": "B2"}, {"name": "Three", "initials": "G3"},
            {"name": "Four", "initials": "X4", "isSwapped": true}, {"name": "Five", "initials": "X5"}
          ],
          "spells": [{"name": "Flash", "initials": "FL"}, {"name": "Smite", "initials": "SM", "isSwapped": true}]
        }
    """
)
