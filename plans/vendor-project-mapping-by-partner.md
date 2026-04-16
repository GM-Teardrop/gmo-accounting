# Plan: Vendor items project mapping by partner_name

## Goal

Vendor items in Monthly Summary should resolve their project via the
existing project mappings system, using the **partner name** from the
`partners` table. Currently all vendor items are hardcoded to
`project: "Vendor"`.

## Changes

1. **`retohub-api-items.ts`** — export `loadProjectMappings` and
   `resolveProject` so vendor-items can reuse them. Add `partner_name`
   as a new match type in `resolveProject` (checked between
   `brand_name` and `game_name`).

2. **`retohub-vendor-items.ts`** — join `partners p ON p.id =
   pt.partner_id` in the SQL to get `p.name AS partner_name`. Call
   `resolveProject(mappings, type, null, null, partnerName)` to
   resolve the project. Falls back to the partner name if no mapping
   exists.

3. **Project Mappings UI** — add `partner_name` as a match type option
   in the dropdown on `/settings/project-mappings`.

## Steps

1. [x] Read current resolveProject + loadProjectMappings + project-mappings page.
2. [x] Export `loadProjectMappings` and update `resolveProject` to
       accept an optional `partnerName` param checked as match type
       `partner_name`.
3. [x] Update `retohub-vendor-items.ts`: join partners, call
       resolveProject with partner name.
4. [x] Add `partner_name` option to the match type dropdown in the
       project-mappings settings page.
5. [x] Typecheck.
6. [x] Update PROJECT.md.
7. [x] Commit on dev.
