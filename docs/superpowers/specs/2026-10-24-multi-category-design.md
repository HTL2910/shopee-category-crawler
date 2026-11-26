# crawler Shoppe 1.1.0 — multiple categories
User delegated approach and requested implementation without more questions.

Goal: crawl many Shopee categories sequentially, all confirmed pages per category, export one XLSX with one sheet per selected category.

Approach: keep the existing single-tab crawler and extend its durable controller with a category queue. Use 27 main category names/URLs extracted from the supplied homepage HTML, plus a multiline URL input. Selected presets precede pasted URLs; deduplicate identical category/filter scopes, ignore page index. No recursive subcategory crawl. This preserves working navigation and avoids competing tabs. Parallel tabs and manually starting each category were rejected because they add coordination or user work without helping this request.

Each category owns rows and checkpoints; deduplicate products within each category, retain the same product in different sheets. Completed categories are archived; top-level legacy fields represent the active category. Migrate 1.0.1 sessions without deleting rows. At category completion save archive and new checkpoint atomically, reset old page signatures and document ownership, then navigate. Stop/error retains all data and the current checkpoint. Login/CAPTCHA still requires manual handling; no auto skip or false success.

Popup: presets with all/none, URL textarea, current-category fallback, category queue progress and existing Log tab with category labels. Inputs locked during runs. Excel includes every selected category, including header-only sheets for pending categories. CSV remains one combined table with category columns. Use valid unique sheet names. Exports can be made mid-run. Request unlimitedStorage for many-category local data; no external upload or cookie access. Preserve Chrome 120+ MV3 and dependency-free runtime.

Verification: unit controller, DOM integration, popup selection, legacy migration, workbook independently opened with openpyxl. Actual Chrome/Shopee live execution remains unverified in this environment. Package full source/tests/docs in ZIP, replace delivered Library artifact.
