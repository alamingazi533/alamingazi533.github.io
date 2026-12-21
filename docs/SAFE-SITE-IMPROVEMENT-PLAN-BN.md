# নিরাপদ সাইট উন্নয়ন — বাস্তবায়ন পরিকল্পনা

তারিখ: ২১ ডিসেম্বর ২০২৬  
মূল শাখা: `main`  
কাজের শাখা: `improvements/secure-seo-site-2026-12-21`

## নিরাপত্তা-নীতি

- `main`-এ সরাসরি পরিবর্তন নয়; সব কাজ এই আলাদা শাখায়।
- বর্তমান পোস্ট, আবেদন, Google Sheets, Script Properties, ব্যাকআপ ও প্রকাশিত URL অপরিবর্তিত রাখতে হবে।
- কোনো destructive migration, bulk edit, restore বা archive চালানো যাবে না।
- কোনো গোপন token, password, applicant PII বা Script Property value Git-এ রাখা যাবে না।
- Apps Script-এর সম্পূর্ণ বর্তমান source এবং deployment যাচাই না করে backend পরিবর্তন নয়।
- প্রতিটি ধাপে syntax/build/link/SEO regression test; শেষে PR review ও preview।
- কেবল সফল যাচাইয়ের পরই আলাদা প্রকাশ-সিদ্ধান্ত।

## ইতিমধ্যে থাকা সুবিধা — পুনরায় বানানো হবে না

- বাংলা/ইংরেজি নেভিগেশন ও hreflang
- ডার্ক/লাইট মোড, সার্চ, নোটিফিকেশন
- PWA manifest, Service Worker ও Home Screen অভিজ্ঞতা
- RSS, sitemap, canonical, robots
- reading progress ও font-size preference-এর কিছু ভিত্তি
- অ্যাডমিনে আবেদন, পোস্ট, রিভিউ, কমেন্ট, সাবস্ক্রাইবার, অ্যানালিটিক্স, backup/restore, Trash, Activity Log, site health/sync এবং indexing/SEO tools
- প্রতিদিনের ডেটা ব্যাকআপ

## পর্যায় ১ — নিরাপত্তা ও রিকভারি (সর্বোচ্চ অগ্রাধিকার)

1. Public receipt API-তে response minimization: প্রয়োজনীয় receipt field ছাড়া DOB, address, email, payment/transaction এবং photo data যেন public response-এ না যায়। পুরোনো receipt compatibility test ছাড়া পরিবর্তন নয়।
2. Public error response-এ raw exception message বন্ধ; বিস্তারিত শুধু admin-side log-এ।
3. Rate-limit fail-open আচরণ পর্যালোচনা; Apps Script Cache/Lock ব্যর্থ হলে নিরাপদ fallback, false positive ও quota impact পরীক্ষা।
4. CAPTCHA legacy bypass বন্ধ আছে তা নিশ্চিত; বর্তমান Script Properties value প্রকাশ/লগ করা যাবে না।
5. 2FA বর্তমানে ইচ্ছাকৃতভাবে বন্ধ—ব্যবহারকারীর সম্মতি ছাড়া চালু করা যাবে না। Enable-state/secret mismatch হলে স্পষ্ট admin warning।
6. পুরোনো applicant Drive file permissions-এর audit-only report; applicant ছবি public করা বা স্বয়ংক্রিয় bulk পরিবর্তন নয়।
7. Backup integrity: প্রতিটি backup file-এর উপস্থিতি, parseability, expected sheet names/row counts এবং ZIP readability পরীক্ষা। Restore preview আলাদা; live restore নয়।
8. Apps Script source backup: read-only API/অনুমতি যাচাই; API না থাকলে নিরাপদ manual fallback, কোনো write scope নয়।
9. Archive/delete policy: retention preview ও explicit confirmation; বর্তমান “যোগ্য আবেদন নেই” ফল অপরিবর্তিত।

## পর্যায় ২ — SEO ও কনটেন্ট মান

1. সব প্রকাশিত post URL বনাম sitemap URL reconciliation; duplicate, missing, stale lastmod report।
2. Title, meta description, canonical, hreflang, H1, image alt, structured data ও robots audit।
3. Broken internal/external link scan; external network failure-কে নিশ্চিত 404 হিসেবে গণ্য নয়।
4. Duplicate/near-duplicate title ও content detection; কেবল report, স্বয়ংক্রিয় merge/delete নয়।
5. Thin utility pages review; প্রয়োজনমতো useful content অথবা উপযুক্ত noindex সুপারিশ।
6. Internal-link assistant: কেবল প্রাসঙ্গিক প্রস্তাব; auto-insert নয়।
7. GSC data-তে clicks, impressions, CTR, position ও indexing status-এর রিপোর্ট; indexing API বা instant indexing দাবি নয়।
8. Bangla/English language metadata এবং hreflang reciprocal checks।
9. SEO scorecard যেন Google ranking-এর নিশ্চয়তা হিসেবে উপস্থাপিত না হয়।

## পর্যায় ৩ — পাঠকের অভিজ্ঞতা ও কর্মক্ষমতা

প্রথমে বিদ্যমান implementation-এর gap যাচাই করে শুধু অনুপস্থিত অংশ:
- post TOC ও heading anchor
- reading progress (বর্তমান home implementation-এর সঙ্গে সংঘর্ষ নয়)
- font controls (বর্তমান preference storage পুনর্ব্যবহার)
- related/next posts (category/topic relevance)
- bookmark ও recently-read (local device storage; কোনো account/PII নয়)
- typo-tolerant Bangla/English search ও category filter
- offline cache সীমিত ও versioned; ব্যক্তিগত আবেদন/receipt/API response cache নয়
- mobile performance: lazy loading, image dimensions, script splitting, cache strategy
- accessibility: keyboard, focus, contrast, reduced motion

## পর্যায় ৪ — রিপোর্টিং ও অটোমেশন

- দৈনিক/সাপ্তাহিক/মাসিক CSV/PDF রিপোর্ট
- নির্ভরযোগ্য event data থাকলেই read-time ও conversion report; অনুমানভিত্তিক metric নয়
- application notification কেবল existing consent ও quota limits মেনে
- AI Site Assistant: read-only audit ও recommendations; কোনো auto-publish/delete/edit নয়
- free-tier quota guard, backoff, retry cap ও graceful degradation

## বর্তমান যাচাইয়ের নোট

- ৪১৪টি static post page; admin site-health-এ সব হালনাগাদ দেখিয়েছে।
- ২১ ডিসেম্বর ২০২৬-এ daily backup enabled এবং backup timestamp দেখিয়েছে।
- Site-health report-এ ২৪টি post-এর view শূন্য; এটি SEO/indexing failure-এর একক প্রমাণ নয়।
- 2FA intentionally off; CAPTCHA_LEGACY Script Property অনুপস্থিত বলে ব্যবহারকারী জানিয়েছেন।
- Applicant image privacy tool-এ “বদলেছে: ০টি ফাইল”; এটি একা সব পুরোনো ফাইল private প্রমাণ করে না।
- পূর্ববর্তী audit-এ sitemap-এ ৪১৪ post URL এবং ৪টি thin-content utility page শনাক্ত হয়েছিল।
- Apps Script project-এর live source/deployed version এবং Drive file ACL এই GitHub branch থেকে যাচাই করা যায় না।

## Acceptance criteria

- কোনো বিদ্যমান public URL, post content, form flow, receipt flow বা admin workflow ভাঙবে না।
- কোনো applicant PII/secret repository, client-side bundle বা public API response-এ অপ্রয়োজনে যাবে না।
- Backup/restore test isolated copy-তে হবে; live sheet untouched থাকবে।
- GitHub Actions checks এবং manual smoke tests pass না করা পর্যন্ত merge/deploy নয়।
- সব পরিবর্তনের rollback path ও changed-file summary থাকতে হবে।
