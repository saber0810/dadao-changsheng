---
name: Mobile packaging direction
description: Keep the browser game ready for later mobile packaging.
---

**Rule:** Keep cultivation and combat state transitions independent from browser-only storage and presentation, so a later mobile package can reuse the game logic with platform-specific persistence and UI.

**Why:** The user wants the game structured so it can later be packaged as a mobile app.

**How to apply:** Keep new game systems platform-neutral and isolate browser storage and desktop/mobile view code.
