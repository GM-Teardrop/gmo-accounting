# Monthly Summary — color Platform Revenue green

## Goal
Match the Platform Revenue column styling to the Platform Fee Income column
(emerald/green). Currently Platform Revenue uses neutral grays at every row
level, while Platform Fee Income uses `text-emerald-300`.

## Color mapping
- Month row, grand total: `text-gray-200` → `text-emerald-300`
- Project row: `text-gray-400` → `text-emerald-300/80`
- Category row: `text-gray-500 text-xs` → `text-emerald-400/70 text-xs`
- Type row: `text-gray-600 text-xs` → `text-emerald-400/60 text-xs`

(Slight darkening at sub-rows mirrors the existing fade pattern for other
columns in the same hierarchy.)

## Steps
1. [x] Update Platform Revenue cell colors at month, project, category, type, total rows.
2. [x] PROJECT.md.
3. [x] Commit on `dev`.
