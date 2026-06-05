# Plan: Document retohub-api ↔ retohub-vendor UID relation

## Problem
Transactions with item type "uid" in retohub-api create a corresponding partner_transaction in retohub-vendor. Same money, two records. This needs to be documented to avoid double-counting.

## Steps
- [x] Add relation note to PROJECT.md under new "Cross-System Transaction Relations" section
- [x] Commit
