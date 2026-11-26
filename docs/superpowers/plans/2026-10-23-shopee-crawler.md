# Shopee Category Crawler Implementation Plan

> For agentic workers: use superpowers:executing-plans to implement this plan task-by-task. User authorized implementation; execute inline without another approval round.

Goal: installable Chrome extension collecting every reachable category page and exporting XLSX/CSV.
Architecture: static isolated content script reads and drives the page; serial service-worker handlers save an atomic local snapshot before navigation; popup manages one run. Pure adapter/policy/export functions are tested independently and together.
Tech Stack: Manifest V3, plain JavaScript, chrome.storage, Node test runner + jsdom for tests. No runtime third-party dependencies.
Spec: docs/superpowers/specs/design.md (approved by “ok làm đi”).

## Global Constraints
- Only shopee.vn; begin page 1, preserve filters, crawl all pages until verified last page.
- Deduplicate shop_id + item_id; no invented data; preserve zero and approximate sold counts.
- Stop/resume, persistent checkpoint; no automatic restart after browser restart.
- Export XLSX and UTF-8 BOM CSV; root manifest in ZIP; report actual verification limits.

## Review Focus
- Old DOM while URL already changed must never become the new page's data.
- Stop or a replacement run while a save is pending must prevent subsequent navigation.
- Missing/disabled next button without page-total evidence must not report completion.
- Placeholder cards, repeated page results and storage errors must retain progress and report incomplete.
- IDs and spreadsheet text must not lose precision or become formulas.

### Task 1: Extraction and page policy
Files: extension/adapter.js, extension/policy.js, tests/adapter.test.cjs, tests/fixtures/category.html.
Interfaces: SCAdapter.scan(document,url) -> {rows,cardCount,missing,page,total,nextUrl,atEnd,signature}; SCPolicy.category(url), firstUrl(url), mergeRows(existing,incoming), decide(state,scan).
- [x] Write tests on sanitized provided HTML: 45 populated cards, correct first product, 0 price, footer exclusion, pager 1/5; synthetic range price, IDs, disabled next, other origins.
- [x] Run node --test tests/adapter.test.cjs; expect missing feature failure.
- [x] Implement extraction and policy; next page only same category/filter scope, numeric contiguous page.
- [x] Run tests; expect all pass. Commit.

### Task 2: Durable crawl controller
Files: extension/background.js, extension/controller.js, extension/content.js, tests/controller.test.cjs, tests/content.test.cjs.
Interfaces: SCController creates serial async handle(message,sender) over storage/tabs dependencies; HELLO grants current document ownership; PROGRESS saves partial rows; PAGE saves completed page and returns next action; STOP/RESUME/START control session. Every mutation uses runId + owner + expected page checks.
- [x] Write tests for 3-page completion/dedupe, pause/resume, stale run/document rejection, failed persistence and repeated results.
- [x] Run tests; expect missing controller/runner failure.
- [x] Implement worker and content loop with 180s page timeout, 2s polls, three stable bottom samples, and 30s page-transition timeout. Store pending navigation before click; new document can continue checkpoint.
- [x] Test stop during async save, late-loaded cards and old DOM after transition; expect all pass. Commit.

### Task 3: Export and popup
Files: extension/export.js, extension/popup.{html,css,js}, extension/manifest.json, icons; tests/export.test.cjs, tests/popup.test.cjs.
Interfaces: SCExport.csv(rows) -> string; SCExport.xlsx(rows) -> Uint8Array. Popup calls worker actions and renders status safely as text.
- [x] Write export tests for Unicode, ID strings, range/zero prices, formula strings and parseable XLSX ZIP; popup start/stop/export wiring.
- [x] Run tests; expect feature failures.
- [x] Implement local ZIP/OOXML writer (no eval or remote scripts), compact Vietnamese UI with progress and errors. Add version 1.0.0 MV3 manifest.
- [x] Run whole npm test; expect pass. Commit.

### Task 4: Package and review
Files: README.md, TEST-REPORT.md, scripts/package.py, final ZIP.
- [x] Run JS syntax, full tests, inspect ZIP references and XLSX with independent parser.
- [x] Review whole implementation with fresh reviewer; fix important findings with regression tests.
- [x] Package runtime at root and sources/tests under development; exclude uploaded full DOM, dependencies and git.
- [x] Save deliverable and provide concise installation instructions with actual test limits.
