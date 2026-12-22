# MLBBHub Companion (`v1.0.0`)

Offline-first Android Companion & Floating Draft Overlay powered by `mlbbhub.com` data.

## Features
- **Full 8-Tab Hero Pages (all 134 Heroes):** Overview, Builds (up to 3 curated paths + Flex Swaps), Matchups (Weak/Strong + Synergies + Game Phase), Skills & Combos, Stats by Rank (`Epic` -> `Mythical Glory+`), Patch History, Skins (lazy HD preview), and Lore.
- **Smart Draft & Counter Engine:** Auto-selects the best curated build path, applies hero-specific `flexItems` triggers + MLBB strict rules (No `Golden Staff` + Crit conflict, No duplicate `Lifebane` or `Armor Buster`, 1 Boots + Lane-locked Jungle/Roam Blessing), `1v2 Safe Lane` mode for Gold Lane, `Fed` enemy weighting, and `Mythical Glory+` Counter-Pick scoring.
- **Native Floating Overlay:** Draggable & Pinnable Pill + live two-way synced Chain Picker with golden active-slot indicator + Custom Build persistence.
- **Automated CI/CD & Daily OTA Sync:** GitHub Actions scrapes all 134 heroes + compact local WebP icons and compiles `MLBBHub-v1.0.0.apk` automatically.
