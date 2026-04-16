# Plan: Fix vendor project mapping not matching

## Problem

User set project "CATS & SOUP" with 95% partner share, but it doesn't
show in the Monthly Summary. The project mapping has:

    partner_name: "catsnsoup" → "CATS & SOUP"

But "catsnsoup" is the **vendor name** (from `vendor_transactions.vendor`),
not the **partner name** (from `partners.name`). The `resolveProject`
function checks `partner_name` against `partners.name`, which is likely
a different value (e.g. "Cats n Soup" or an org name).

The vendor type is already set as `type = vendor.toLowerCase()` →
"catsnsoup", and `resolveProject` checks `item_type:{type}` first.
So the correct match type is `item_type: catsnsoup → CATS & SOUP`.

## Fix

Update the user's `config/project-mappings.json` to change:
- `partner_name: "catsnsoup"` → `item_type: "catsnsoup"`

This makes the `item_type` check in step 1 of `resolveProject` match
the vendor type "catsnsoup" and resolve to project "CATS & SOUP".

Then `shareMap.get("CATS & SOUP")` → 95% applies correctly.

## Steps

1. [x] Diagnose: checked config files, confirmed mismatch between
       vendor name vs partner name.
2. [x] Update project-mappings.json: change matchType to item_type.
3. [x] Commit on dev.
