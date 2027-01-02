# Active Remaining Work — 2027-01-02

এই তালিকায় কেবল অসম্পূর্ণ, অনুপস্থিত, অথবা প্রয়োজনীয় বাস্তব-পরীক্ষা এখনো প্রমাণিত হয়নি—এমন কাজ রাখা হয়েছে। আগে থেকেই থাকা ও যাচাইকৃত ফিচারগুলো ইচ্ছাকৃতভাবে বাদ। কোনো ফিচার আংশিক থাকলে আগে বর্তমান বাস্তবায়ন পরীক্ষা করতে হবে; নতুন করে একই ফিচার বানানো যাবে না।

## 1. Security — runtime blockers

- [ ] **F-1183 (SSRF / DNS rebinding):** নিরাপদ connection-time destination IP validation/pinning, redirect revalidation এবং isolated deployed tests (IPv4/IPv6, mixed DNS answers, rebinding, redirects, timeout/failure)। পরীক্ষা শেষ না হওয়া পর্যন্ত outbound egress disabled থাকবে।
- [x] **F-1195 (reader question — isolated guard checks):** ২ জানুয়ারি isolated runtime-এ unsigned direct `askQuestion` rejection (`edge_auth_required`) এবং durable nonce one-time consume/replay rejection PASS।
- [ ] **F-1195 remaining:** ordinary question flow এবং trusted visitor identity/quota আচরণ end-to-end যাচাই; production integration review আলাদা।
- [x] **F-1209 isolated runtime bridge:** ২ জানুয়ারি isolated Apps Script → Worker-এ sequential/concurrent boundary, replay, atomic batch এবং invalid HMAC tests PASS।
- [x] **F-1209 SQLite storage readback:** isolated `AtomicRateCounter` SQLite namespace/object-এ `rate_counter_events` টেবিল পাওয়া গেছে; দুইটি পৃথক read-only SQL request-এ একই ১১টি committed event/১১টি unique request ID পাওয়া গেছে; SQLite export সফল (256,006-byte ZIP response)। কোনো write, eviction বা deployment করা হয়নি।
- [x] **F-1209 Workers Vitest lifecycle checks:** PR #258 merge হয়েছে (`bf2e036`); deterministic instance eviction-এর পর replay/quota SQLite state এবং alarm retention cleanup tests, Worker unit tests, workflow security, Site safety ও Lighthouse সব PASS।
- [x] **Cloudflare account security:** ২ জানুয়ারি পুনরায় যাচাইয়ে account-wide two-factor enforcement সক্রিয় (`true`); ব্যক্তিগত profile-এও 2FA enabled।
- [x] **Cloudflare Worker logging:** ২ জানুয়ারি ব্যবহারকারীর Cloudflare Dashboard পাঠানো তথ্য অনুযায়ী Production Worker-এ Workers Logs Disabled এবং Workers Traces Disabled; API `observability:null`-এর সঙ্গে এটি সামঞ্জস্যপূর্ণ। Runtime log collection বর্তমানে বন্ধ।
- [ ] **Cloudflare Worker query-string redaction:** Logs/Traces বন্ধ থাকলেও `redact_query_string`-এর পৃথক persisted value নিশ্চিত নয়; ভবিষ্যতে observability চালু করার আগে redaction behavior যাচাই আবশ্যক।
- [ ] **F-1209 deployed-version parity:** Cloudflare-এ থাকা isolated Worker-এর deployed source এখনো PR #258-এর merged constructor/test revision-এর আগের; cross-isolate, restart ও alarm runtime proof-এর আগে নতুন version deploy/verify করতে হবে।
- [x] **SEO draft deduplication:** ২০টি low-CTR page-এর Title/Meta drafts ২৪ Dec report-এ আগে থেকেই আছে; পুনরায় draft তৈরি বা publish করা হয়নি। `p/8bdfce87.html` ২৮ Nov 2026-এ explicit remove commit-এ মুছে ফেলা; GSC last crawl ৯ Nov (deletion-এর আগে), তাই historical impressions দেখে restore করা যাবে না।
- [ ] **F-1209 remaining:** deployed cross-isolate runtime proof এবং production call-site migration review; production migration-এর আগে deployed proof, full CI ও আলাদা safety review PASS আবশ্যক।
- [x] **PR #256 runtime harness:** isolated Apps Script project-এ `runIsolatedF1195F1209Suite()` চালানো হয়েছে; F-1195 guard ও F-1209 counter assertions PASS।
- [ ] **PR #256 remaining:** PR #258-এ Workers Vitest eviction/replay/quota readback ও expiry/alarm lifecycle tests PASS হয়েছে; PR #256-এর পৃথক isolated harness evidence এবং deployed cross-isolate proof সমন্বয়/যাচাই বাকি। PR বর্তমানে Draft/open; বাকি evidence ও safety review ছাড়া merge নয়।
- [ ] **PR #253 Apps Script runtime validation:** static-page sync hash এবং orphan-page warning isolated test project-এ যাচাই; orphan page কখনো স্বয়ংক্রিয়ভাবে delete করা যাবে না। PR বর্তমানে Draft/open।
- [ ] **Admin server-side security review:** Apps Script server-side authorization, Sheet/Drive permissions, admin session enforcement এবং 2FA configuration বাস্তবে যাচাই; কোনো দুর্বলতা পাওয়া গেলে safe remediation + regression tests।

## 2. Backup and recovery

- [ ] Backup manifest, checksum এবং row-count verification বাস্তব backup output-এ যোগ/সম্পূর্ণ করা।
- [ ] Restore preview ও selective restore সম্পূর্ণ করা; restore-এর আগে কী বদলাবে তা দেখাতে হবে।
- [ ] disposable/synthetic data দিয়ে end-to-end restore rehearsal এবং post-restore integrity verification।
- [ ] Apps Script source files (`.gs`, HTML, `appsscript.json`) backup coverage নিশ্চিত করা; বর্তমান Drive backup-এ এগুলো স্বয়ংক্রিয়ভাবে নেই।
- [ ] Backup/restore success ও failure report এবং recovery evidence সংরক্ষণ।

## 3. SEO and Search Console — data-driven work only

- [ ] Search Console-এর পূর্ণ 414-post URL inspection/export নিয়ে Indexed, Crawled-not-indexed, Discovered-not-indexed, Excluded ও Unknown শ্রেণিতে ভাগ; প্রতিটি শ্রেণির কারণ ও safe action নির্ধারণ।
- [ ] Search Console clicks/impressions/CTR/position report তৈরি এবং কম CTR-যুক্ত পেজে তথ্যভিত্তিক title/meta উন্নয়ন।
- [ ] 404, redirect, noindex/canonical ও sitemap drift-এর নিয়মিত monitoring/reporting।
- [ ] নতুন পোস্ট publish করার আগে SEO validation report (title, description, canonical, schema, indexability, internal links)।

## 4. Admin and application workflow — missing enhancements

- [ ] আবেদন status পরিবর্তনের notification workflow (delivery/retry evidence সহ)।
- [ ] Duplicate application detection, priority/flagging, status history এবং internal notes।
- [ ] Application archive/retention policy ও প্রয়োজনীয় CSV/report export।
- [ ] Post version history/rollback এবং নিরাপদ bulk SEO editor।
- [ ] Content quality checker (missing fields, thin/duplicate content, broken internal references) — existing SEO Scorecard/Internal Link Assistant/Duplicate Checker পুনর্নির্মাণ নয়; কেবল তাদের অনুপস্থিত অংশ যোগ।

## 5. Reader experience — partial or unverified only

- [ ] Bangla/English smart search-এর বাস্তব query coverage ও result relevance test; অনুপস্থিত bilingual behavior থাকলে তবেই উন্নয়ন।
- [ ] Bookmark এবং reading-history persistence/restore test; অনুপস্থিত অংশ থাকলে implement।
- [ ] Table of contents ও reading-progress behavior সব supported post template/mobile viewport-এ যাচাই; অসম্পূর্ণ template ঠিক করা।
- [ ] Share/feedback flow-এর success/failure handling যাচাই।
- [ ] PWA offline/app-shell runtime test এবং OneSignal delivery receipt সংগ্রহ; manifest/service worker ইতিমধ্যে থাকা অংশ পুনর্নির্মাণ নয়।

## 6. Reporting and automation

- [ ] Daily/weekly/monthly site report (traffic, popular posts, search queries, applications)।
- [ ] Application source/attribution report এবং প্রয়োজনীয় CSV/PDF export।
- [ ] Reading-time metric নির্ভরযোগ্যভাবে পাওয়া গেলে report-এ যোগ; নির্ভরযোগ্য না হলে অনুমানভিত্তিক metric নয়।
- [ ] AI Site Assistant-এর সীমিত, read-only diagnostics ও actionable suggestions; স্বয়ংক্রিয় publish/delete বা production data mutation নয়।

## Validation and release rules

- Existing implementation আগে inspect/test করতে হবে; PASS থাকা কাজ পুনরায় audit নয়, code পরিবর্তন বা regression না হলে পুনরায় চালানো যাবে না।
- Local mocks, static assertions ও green CI একা Apps Script/Cloudflare runtime finding বন্ধ করে না।
- সব নতুন পরিবর্তন free-tier/service preference বজায় রাখবে; AdSense, Tawk.to, OneSignal, Analytics এবং বিদ্যমান content/data অক্ষত রাখতে হবে।
- Production deploy/merge-এর আগে required tests PASS, আলাদা safety review PASS, backup/rollback প্রস্তুত থাকতে হবে। কোনো security warning, failed/incomplete test বা production-data risk থাকলে release বন্ধ থাকবে।
- Credentials, triggers, billing, unrelated external account settings বা destructive data actions আলাদা অনুমতি ছাড়া পরিবর্তন নয়।

Last reconciled: 2027-01-02 (Bangladesh time)
