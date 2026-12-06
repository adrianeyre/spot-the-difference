---
status: accepted
---

# Client-only app with no backend; progress lives in localStorage

The game has no server: no accounts, no cloud save and no global leaderboard. Unlocked levels, best scores, stars and settings are stored in the browser's `localStorage`. This keeps hosting free and static (see ADR-0004), avoids handling personal data, and matches the casual, single-device use case.

## Consequences

- Progress is per browser and per device. Clearing site data loses it, and it doesn't sync between devices.
- Scores can be edited by the player and can't be trusted, which rules out a meaningful global leaderboard. Adding one later would mean a backend and server-side score validation, and would supersede this ADR.
- The app must still work when storage is unavailable (private mode or blocked storage): play continues and progress just isn't saved.
- Stored data uses a versioned schema so it can be migrated without silently corrupting it.
