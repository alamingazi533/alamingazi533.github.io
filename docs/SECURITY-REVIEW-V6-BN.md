# নিরাপত্তা পর্যালোচনা — Apps Script V6

পর্যালোচনার ভিত্তি: Library-তে থাকা `AppsScript-Security-Patch-v6-RedTeam.txt` (312,551 bytes), GitHub-এর বর্তমান `index.html`, `site-app.js` ও `privacy.html)। এটি সোর্স-ভিত্তিক পর্যালোচনা; লাইভ Apps Script deployment বা Script Properties সরাসরি পড়ে যাচাই করা হয়নি।

## অগ্রাধিকার ১ — রশিদ API-তে পুরোনো আবেদনকারীর তথ্য

`getReceipt` endpoint-এ আবেদন নম্বর, ফোন নম্বর ও signed CAPTCHA মিললে পুরোনো রেকর্ড থেকে নাম, ফোন, জন্মতারিখ, লিঙ্গ, ইমেইল, এলাকা, সমস্যার বিবরণ, পেমেন্ট/transaction তথ্য, profile link এবং applicant photo data ফেরত যায়। একই API-র client-side receipt builder এই তথ্যগুলো PDF-এ বসায়।

**ঝুঁকি:** আবেদন নম্বর ও ফোন নম্বর অন্যের হাতে গেলে CAPTCHA পেরিয়ে পুরোনো রেকর্ডের অতিরিক্ত ব্যক্তিগত তথ্য প্রকাশ হতে পারে। প্রতি আবেদন নম্বরে ৫ বার/ঘণ্টা ও মোট ৬০ বার/ঘণ্টা সীমা আছে, কিন্তু এটি পরিচয় যাচাইয়ের বিকল্প নয়।

**নিরাপদ সমাধানের প্রস্তাব (এখনো প্রয়োগ করা হয়নি):**
1. নতুন রশিদে কেবল প্রয়োজনীয় তথ্য রাখুন; জন্মতারিখ, লিঙ্গ, ইমেইল, পূর্ণ ঠিকানা, payment/transaction এবং applicant photo বাদ দেওয়ার আগে PDF template ও পুরোনো আবেদন-প্রয়োজনীয়তা যাচাই করুন।
2. পুরোনো রশিদের জন্য অতিরিক্ত যাচাইকরণ বা প্রশাসকের মাধ্যমে পুনরুদ্ধার পদ্ধতি নকশা করুন।
3. সীমিত/নমুনা পুরোনো রেকর্ডে পরীক্ষা করে PDF output, বাংলা লেখা ও download flow যাচাই করুন; তারপরই live deployment বিবেচনা করুন।

## অগ্রাধিকার ২ — public error response

`doGet` এবং `doPost` wrapper অপ্রত্যাশিত exception-এর `err.message` সরাসরি JSON-এ ফেরত দেয়। এতে internal implementation বা service error-এর তথ্য public caller দেখতে পারে।

**প্রস্তাব:** public response-এ স্থির সাধারণ error code/message ফেরত দিন; বিস্তারিত error শুধু AdminActivity/Stackdriver-এ রাখুন। Admin UI যেন generic error দেখালেও লগে diagnosis থাকে—এটি পরীক্ষা করতে হবে।

## অগ্রাধিকার ৩ — গোপনীয়তা নীতির ঐতিহাসিক তথ্য ব্যাখ্যা

বর্তমান ফর্মে legacy fields লুকানো আছে এবং বর্তমান privacy page সঠিকভাবেই জানায় যে বর্তমান ফর্মে জন্মতারিখ, লিঙ্গ, ইমেইল, ছবি/স্ক্রিনশট বা transaction তথ্য চাওয়া হয় না। তবে পুরোনো আবেদনগুলোর রেকর্ডে এসব legacy field থাকতে পারে এবং রশিদ পুনরুদ্ধার endpoint থেকে কিছু তথ্য PDF-এ ফেরত আসে।

**প্রস্তাব:** privacy page-এ স্পষ্ট করুন যে পূর্বের আবেদনগুলোর ক্ষেত্রে পুরোনো ফর্মের তথ্য সংরক্ষিত থাকতে পারে, সেগুলো কীভাবে ব্যবহৃত/রশিদে দেখানো হয়, এবং তথ্য সংশোধন/মুছে ফেলার অনুরোধ কীভাবে করা যায়। বর্তমান ফর্মের বক্তব্য অপরিবর্তিত থাকবে।

## বর্তমানে যাচাই করা কনফিগারেশন

- `CAPTCHA_SECRET` আছে — ব্যবহারকারী Project Settings-এ নিশ্চিত করেছেন; মান পড়া বা প্রকাশ করা হয়নি।
- `CAPTCHA_LEGACY` নেই — ব্যবহারকারী নিশ্চিত করেছেন। কোডে legacy CAPTCHA bypass কেবল property-র মান `on` হলে চালু হয়।
- `TOTP_ON` ও `TOTP_SECRET` নেই — ব্যবহারকারী নিশ্চিত করেছেন এবং 2FA ইচ্ছাকৃতভাবে বন্ধ রেখেছেন। এই পর্যালোচনায় 2FA চালু/বন্ধ করা হবে না।
- `CHECKER_KEY` ও `CHECKER_URL` আছে — মান যাচাই বা প্রকাশ করা হয়নি।
- নতুন applicant upload private permission দিয়ে তৈরি হয়; পুরোনো Drive ফাইলের permission-এর ফল আলাদা করে নিশ্চিত করতে হবে।

## পরিবর্তন না করার সীমানা

- কোনো Apps Script, Script Properties, Google Sheet, আবেদন, Drive ফাইল বা live deployment পরিবর্তন করা হয়নি।
- কোনো backup restore, archive, delete বা bulk edit করা হয়নি।
- 2FA বন্ধ অবস্থাই রাখা হয়েছে।
- এই নথি remediation checklist; এটি কোনো live security fix সম্পন্ন হয়েছে—এমন দাবি নয়।

## প্রকাশের আগে বাধ্যতামূলক পরীক্ষা

1. Apps Script editor-এর বর্তমান deployed source-এর সঙ্গে V6 backup-এর version মিলিয়ে নিন।
2. রশিদ PDF-এর সব field ও privacy notice একসঙ্গে পর্যালোচনা করুন।
3. Public exception response পরিবর্তনের পর registration, status lookup, receipt, comments, posts, admin login ও admin operations regression test করুন।
4. GitHub Actions/preview-এ HTML/JS checks pass না হওয়া পর্যন্ত PR merge করবেন না।
5. Live Apps Script deployment-এর আগে আলাদা backup এবং rollback নির্দেশনা প্রস্তুত রাখুন।
