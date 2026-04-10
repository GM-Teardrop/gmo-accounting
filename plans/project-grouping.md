# Plan: Project Grouping for Reports

## Goal
Add a "project" level grouping: Month → **Project** → Category → Type

## Project Resolution Logic
1. **Escrow types** (express, middleman, rav, dbsync): project = game name
   - Join: `ti.dynamic_item_id` → `product_dynamicitem.game_id` → `game_game.name`
2. **3rd-party official** (kabasakal, official): project = store name
   - Join: `t.official_store_id` → `store_store.name`
3. **uid, wepay**: project = "Reto Hub" (override from project_mapping in app DB)

## Steps
- [x] 1. Add `project_mapping` table to app.prisma + migrate
- [x] 2. Seed default mappings (uid→"Reto Hub", wepay→"Reto Hub") — included in migration SQL
- [x] 3. Update SQL in retohub-api-items.ts to join game_game + store_store
- [x] 4. Resolve project in application code (mapping override > game/store name)
- [x] 5. Update interfaces, summary, monthly summary with project level
- [x] 6. Update PROJECT.md, commit
