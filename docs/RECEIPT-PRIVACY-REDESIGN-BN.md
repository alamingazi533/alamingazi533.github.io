# রশিদ পুনরুদ্ধার: ব্যক্তিগত তথ্য কমানোর নিরাপদ পরিবর্তন

**অবস্থা:** GitHub Draft PR-এ ওয়েবসাইটের রশিদ UI/JavaScript পরিবর্তন এবং Apps Script-এর নির্দিষ্ট replacement patch যোগ করা হয়েছে। কোনো লাইভ পরিবর্তন বা Apps Script ডেপ্লয় করা হয়নি।

## পরীক্ষায় পাওয়া বর্তমান আচরণ

- `site-app.js`-এর `getReceipt` পুনরুদ্ধার সফল হলে `r-dob`, `r-gender`, `r-email`, ঠিকানার সব ঘর, মন্তব্য, পেমেন্ট মাধ্যম, ট্রানজেকশন আইডি, প্রেরকের নম্বর, প্রোফাইল লিংক এবং আবেদনকারীর ছবি DOM-এ বসায়।
- `index.html`-এর `#receipt` PDF-এ এই সব তথ্য দৃশ্যমানভাবে রাখে।
- Apps Script-এর `getReceipt` API একই সঙ্গে ওই সব ফিল্ড ফেরত দেয় এবং Drive থেকে আবেদনকারীর ছবির thumbnail এনে base64-এ পাঠায়।
- CAPTCHA, আবেদন নম্বর ও ফোন যাচাই এবং receipt rate-limit ইতিমধ্যে আছে; এগুলো অক্ষত রাখতে হবে।

## প্রস্তাবিত ন্যূনতম রশিদ

পাবলিক `getReceipt` উত্তরে শুধু এই ফিল্ড থাকবে:

- `id`: আবেদন নম্বর
- `date`: আবেদনের তারিখ/সময়
- `fullName`: আবেদনকারীর নাম
- `platform`: সংশ্লিষ্ট প্ল্যাটফর্ম

ফোন নম্বর যাচাই কেবল সার্ভারে হবে; পূর্ণ নম্বর বা masked নম্বরও উত্তরে পাঠানোর প্রয়োজন নেই। প্রোফাইল লিংক, মন্তব্য, জন্মতারিখ, লিঙ্গ, ইমেইল, ঠিকানা, পেমেন্ট তথ্য, ট্রানজেকশন/প্রেরক নম্বর এবং ছবি API response ও PDF—দুই জায়গা থেকেই বাদ যাবে।

## Draft PR-এ প্রস্তুত পরিবর্তনসমূহ

- `index.html`: রশিদ PDF-এ এখন শুধু আবেদন নম্বর, তারিখ, আবেদনকারীর নাম ও প্ল্যাটফর্ম দেখানোর সংক্ষিপ্ত layout রাখা হয়েছে। ছবি, ফোন, জন্মতারিখ, ইমেইল, ঠিকানা, মন্তব্য ও পেমেন্টের ঘর সরানো হয়েছে।
- `site-app.js`: নতুন আবেদন জমা ও পুরোনো রশিদ পুনরুদ্ধার—দুই পথই শুধু এই চারটি ফিল্ড populate করে।
- `docs/APPS-SCRIPT-GETRECEIPT-PRIVACY-PATCH.gs.txt`: Apps Script V6-এর `getReceipt` block-এর সীমিত replacement patch; API allowlist-এ চারটি field ছাড়া কিছু ফেরত দেয় না।
- Static consistency check: চারটি প্রয়োজনীয় DOM field উপস্থিত; পুরোনো sensitive field-এর ID HTML ও receipt recovery code-এ আর নেই। এটি browser/PDF বা Apps Script live regression test-এর বিকল্প নয়।

## প্রয়োজনীয় পরিবর্তনসমূহ

1. Apps Script `getReceipt`-এ CAPTCHA যাচাই, একবার-ব্যবহারযোগ্য token, phone match এবং `reserveReceiptAttempt_` অপরিবর্তিত রেখে Drive thumbnail fetch সম্পূর্ণ বাদ দিতে হবে। (Replacement patch Draft PR-এ প্রস্তুত।)
2. সফল উত্তরে কেবল `id/date/fullName/platform` পাঠাতে হবে।
3. `index.html`-এর রশিদ layout থেকে ব্যক্তিগত তথ্য, ঠিকানা, মন্তব্য, পেমেন্ট ও ছবি-সংক্রান্ত row সরিয়ে সংক্ষিপ্ত রশিদ রাখতে হবে।
4. `site-app.js`-এ শুধু চারটি অনুমোদিত ফিল্ড বসাতে হবে; পুরোনো response-এর অতিরিক্ত ফিল্ড আর পড়বে না।
5. নতুন আবেদন জমার পর তৈরি হওয়া তাৎক্ষণিক PDF এবং পুরোনো আবেদন পুনরুদ্ধার করে তৈরি PDF—দুই পথই একই সংক্ষিপ্ত layout ব্যবহার করবে।

## রিগ্রেশন পরীক্ষার তালিকা

- সঠিক আবেদন নম্বর + সঠিক ফোন + CAPTCHA: রশিদ তৈরি ও PDF ডাউনলোড হয়।
- ভুল ফোন / ভুল আবেদন নম্বর: কোনো আবেদন-তথ্য ফেরত আসে না।
- ভুল বা পুনর্ব্যবহৃত CAPTCHA: প্রত্যাখ্যাত হয়।
- receipt rate-limit আগের মতো কাজ করে।
- পুরোনো row-তে DOB, email, payment বা photo থাকলেও API response-এ সেগুলো থাকে না।
- নতুন আবেদন জমা, আবেদন নম্বর কপি, QR এবং PDF শেয়ার/ডাউনলোড আগের মতো কাজ করে।
- মোবাইল ও ডেস্কটপে PDF layout পরীক্ষা হয়।

## নিরাপদ রিলিজের ক্রম

1. প্রথমে GitHub Draft PR-এ HTML ও JavaScript পরিবর্তন এবং Apps Script replacement block আলাদা review করা।
2. mock/test data দিয়ে response allowlist ও PDF regression পরীক্ষা করা; বাস্তব আবেদনকারীর তথ্য ব্যবহার না করা।
3. Apps Script-এ পূর্ণ source-এর সঠিক deployed version মিলিয়ে তারপরই শুধু নির্দিষ্ট `getReceipt` block প্রতিস্থাপন করা।
4. নতুন Apps Script version deploy করে receipt recovery পরীক্ষা করা।
5. সব পরীক্ষা পাস হলে তবেই Draft PR review/merge করা।

**সতর্কতা:** Apps Script-এর deployed source এখানে সরাসরি সম্পাদনা বা deploy করা হয়নি। এই নথি কোনো live security fix সম্পন্ন হয়েছে—এমন দাবি করে না।
