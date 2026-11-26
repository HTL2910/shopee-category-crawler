# Multi-category Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Sequential category crawling with one Excel sheet per category.
**Architecture:** Extend the existing controller; archive completed categories and retain current top-level state for content compatibility. Export builds category groups.
**Tech Stack:** Chrome MV3, plain JS, node:test/jsdom; Python openpyxl verification.
**Spec:** docs/superpowers/specs/2026-10-24-multi-category-design.md

## Global Constraints
- crawler Shoppe 1.1.0; Chrome 120+; no runtime CDN or dependencies.
- Save before navigation; all pages; errors retain data; logs capped 300.
- Preserve legacy sessions and current navigation fixes.

## Review Focus
- Same product across categories must remain in both sheets.
- Category transitions must not be mistaken for unauthorized scope change or stale pages.
- Stop/storage failure at boundary must not trigger navigation or lose archive.
- Legacy 1.0.1 checkpoint/rows must survive migration.
- Invalid/duplicate/long Excel names and mixed invalid URL inputs must not corrupt export or silently drop inputs.

### Task 1: Category queue
Files: extension/categories.js (presets + normalize + groups); extension/controller.js, background.js; tests/categories.test.cjs, controller.test.cjs, integration.test.cjs.
Interface: SCCategories.normalize(entries) -> [{name,url,scope}]; groups(state) -> [{name,url,rows,status}]; controller START accepts optional categories array.
- [x] Write failing tests for scope normalization/rejection and two-category crawl with shared IDs, migrated legacy sessions, Stop and failed save at boundary.
- [x] Run node --test tests/categories.test.cjs tests/controller.test.cjs and inspect failures.
- [x] Implement queue transitions, group snapshots and compact category progress. Log category labels; invalidate old ownership/run on transition.
- [x] Run npm test; commit.

### Task 2: Export and UI
Files: extension/export.js, popup.html/js/css, manifest.json/package*.json; tests/export.test.cjs, popup.test.cjs.
Interface: xlsxGroups(groups) -> Uint8Array; csvGroups(groups) -> string; existing xlsx(rows) stays supported.
- [x] Write failing multi-sheet tests with shared product, empty category, invalid/colliding names; popup preset+URL selection tests.
- [x] Run tests to confirm missing behavior.
- [x] Implement grouped workbook relationships, sanitized unique names, combined CSV, category picker/status and log label.
- [x] Run npm test and independently open generated workbook with openpyxl; commit.

### Task 3: Integration and delivery
Files: tests/integration.test.cjs, README.md, TEST-REPORT.md, PROGRESS.md.
- [x] Add multi-category full-document mock navigation integration, then run suite.
- [x] Fresh review, fix important findings with regression tests.
- [x] Package ZIP with scripts/package.py, validate manifest/assets/CRC, save updated artifact and deliver update instructions.
