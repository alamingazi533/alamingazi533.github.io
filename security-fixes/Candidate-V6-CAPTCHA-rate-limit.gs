// ============================================
// অ্যাডমিন পাসওয়ার্ড — Script Properties এ সংরক্ষিত (পরিবর্তনযোগ্য)
// ============================================
const ADMIN_EMAIL = "alamingazi533@gmail.com";
const SITE_URL = "https://alamingazi533.github.io/";

// ============================================
// OneSignal (নতুন পোস্টের জন্য ব্রাউজার নোটিফিকেশন)
// ============================================
const ONESIGNAL_APP_ID = "414e7c02-46ae-4e1f-9b04-3dcc19eaedf7";
// REST API key কোডে রাখা হয় না — Apps Script → Project Settings → Script Properties-এ
// ONESIGNAL_REST_API_KEY নামে সেট করুন।
function getOneSignalKey() {
  return PropertiesService.getScriptProperties().getProperty("ONESIGNAL_REST_API_KEY") || "";
}

// ============================================
// Telegram নোটিফিকেশন (Bot Token/Chat ID Script Properties এ সংরক্ষিত)
// ============================================
// Script Properties এ দুটো key সেট করতে হবে:
//   TELEGRAM_BOT_TOKEN  — BotFather থেকে পাওয়া টোকেন
//   TELEGRAM_CHAT_ID    — আপনার/গ্রুপের chat id
// দুটোর যেকোনো একটা না থাকলে ফাংশনটা চুপচাপ কিছু করবে না, তাই বাকি কাজ থেমে যাবে না।
function getTelegramConfig_() {
  const props = PropertiesService.getScriptProperties();
  return {
    token: props.getProperty("TELEGRAM_BOT_TOKEN") || "",
    chatId: props.getProperty("TELEGRAM_CHAT_ID") || ""
  };
}
function sendTelegramMessage(text) {
  try {
    const cfg = getTelegramConfig_();
    if (!cfg.token || !cfg.chatId) return; // কনফিগার করা না থাকলে কিছু হবে না
    UrlFetchApp.fetch("https://api.telegram.org/bot" + cfg.token + "/sendMessage", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ chat_id: cfg.chatId, text: String(text).slice(0, 4000) }),
      muteHttpExceptions: true
    });
  } catch (err) {
    // টেলিগ্রামে পাঠাতে ব্যর্থ হলেও মূল কাজ (ফর্ম সাবমিশন ইত্যাদি) থেমে যাবে না
  }
}

// নতুন পোস্ট হলে সব ভিজিটরকে (যারা নোটিফিকেশন অ্যালাউ করেছেন) পুশ নোটিফিকেশন পাঠানো হয়।
// এটা ব্যর্থ হলেও পোস্ট সেভ হওয়া যেন থেমে না যায়, তাই try/catch দিয়ে ঘিরে রাখা হয়েছে।
function sendPushNotificationForPost(title, content, postId) {
  try {
    const plainContent = String(content).replace(/<[^>]*>/g, "").trim();
    const preview = plainContent.length > 90 ? plainContent.substring(0, 90) + "..." : plainContent;
    const payload = {
      app_id: ONESIGNAL_APP_ID,
      included_segments: ["Subscribed Users"],
      headings: { "en": title },
      contents: { "en": preview || "নতুন পোস্ট প্রকাশিত হয়েছে" },
      url: SITE_URL + "?post=" + encodeURIComponent(postId)
    };
    UrlFetchApp.fetch("https://onesignal.com/api/v1/notifications", {
      method: "post",
      contentType: "application/json",
      headers: { "Authorization": "Basic " + getOneSignalKey() },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (err) {
    // নোটিফিকেশন পাঠাতে সমস্যা হলেও পোস্ট যাতে সেভ থাকে, তাই এখানে কিছু করা হচ্ছে না।
  }
}

// নতুন পোস্ট হলে যারা ব্লগে ইমেইল সাবস্ক্রাইব করেছেন তাদের প্রত্যেককে ইমেইল পাঠানো হয়।
// একজনের ঠিকানায় পাঠাতে সমস্যা হলেও বাকিদের পাঠানো থামবে না, এবং পুরো প্রক্রিয়া
// ব্যর্থ হলেও পোস্ট সেভ হওয়া যেন থেমে না যায়, তাই try/catch দিয়ে ঘিরে রাখা হয়েছে।
function sendBlogSubscriberEmails(title, content, postId) {
  try {
    const subSheet = getSubscribeSheet();
    const values = subSheet.getDataRange().getValues();
    const plainContent = String(content).replace(/<[^>]*>/g, "").trim();
    const preview = plainContent.length > 250 ? plainContent.substring(0, 250) + "..." : plainContent;
    const postUrl = SITE_URL + "?post=" + encodeURIComponent(postId);
    const subject = "নতুন পোস্ট প্রকাশিত হয়েছে: " + title;
    const body = title + "\n\n" + (preview || "") +
      "\n\nপুরো পোস্টটি পড়ুন: " + postUrl +
      "\n\n---\nআপনি আমাদের ব্লগে ইমেইল সাবস্ক্রাইব করেছিলেন বলে এই ইমেইলটি পেয়েছেন।";
    for (let i = 1; i < values.length; i++) {
      const email = String(values[i][1] || "").trim();
      if (!email || String(values[i][2] || "") === "pending") continue;
      try {
        MailApp.sendEmail(email, subject, body);
      } catch (err) {
        // একজন সাবস্ক্রাইবারের ঠিকানায় পাঠাতে সমস্যা হলেও বাকিদের পাঠানো চলবে
      }
    }
  } catch (err) {
    // পুরো প্রক্রিয়া ব্যর্থ হলেও পোস্ট সেভ হওয়া প্রভাবিত হবে না
  }
}

// ============================================
// পোস্ট সিডিউলিং: সময় হলে সিডিউল করা পোস্টের নোটিফিকেশন পাঠানো
// ============================================
// getPosts আগে থেকেই PublishAt সময় না হওয়া পোস্ট আড়াল করে রাখে — অর্থাৎ
// সিডিউল করা পোস্ট এমনিতেই সময় মতো ওয়েবসাইটে (getPosts কল হওয়া মাত্র) দেখা যাবে,
// কোনো ট্রিগার ছাড়াই। কিন্তু "নতুন পোস্ট" পুশ নোটিফিকেশন/ইমেইল ঠিক প্রকাশের সময়
// পাঠানোর জন্য এই ফাংশনটা একটা টাইম-ড্রিভেন ট্রিগার দিয়ে নিয়মিত (যেমন প্রতি ১৫ মিনিটে)
// চালাতে হবে। একবার নিচের setupScheduledPostsTrigger() ফাংশনটা Apps Script এডিটর থেকে
// ম্যানুয়ালি Run করলেই ট্রিগারটা তৈরি হয়ে যাবে, এরপর থেকে এটা এমনিতেই চলতে থাকবে।
function publishScheduledPosts() {
  const due = [];
  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (lockErr) { return; } // পরের রানে আবার চেষ্টা হবে
  try {
    const postSheet = getPostSheet();
    ensurePostExtraColumns(postSheet);
    const values = postSheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      const r = values[i];
      if (!r[1]) continue;
      if (isPostDraft(r[12])) continue; // খসড়া কখনো নোটিফাই হবে না
      const publishAtCell = r[8];
      const notified = String(r[11] || "").trim();
      if (notified === "yes") continue;
      const silentSched = notified === "silent"; // বাল্ক শিডিউল: সময় হলে প্রকাশ হবে, কিন্তু নোটিফিকেশন/ইমেইল যাবে না
      if (!(publishAtCell instanceof Date)) continue;
      if (publishAtCell.getTime() > Date.now()) continue; // সময় এখনো হয়নি
      // আগে ফ্ল্যাগ বসিয়ে নেওয়া হয় (ডাবল নোটিফিকেশন ঠেকাতে), পাঠানো হয় লক ছাড়ার পরে
      postSheet.getRange(i + 1, 12).setValue("yes");
      due.push({id: getPostId(r, i + 1), title: r[1], content: r[2], silent: silentSched});
    }
    if (due.length) { clearCache(["cache_getPosts", "cache_approvedCommentCounts"]); autoSnapshot_(); }
  } finally {
    lock.releaseLock();
  }
  due.forEach(function(d) {
    if (d.silent) return;
    sendPushNotificationForPost(d.title, d.content, d.id);
    sendBlogSubscriberEmails(d.title, d.content, d.id);
  });
}

// এটা Apps Script এডিটরে গিয়ে ফাংশন লিস্ট থেকে "setupScheduledPostsTrigger" বেছে নিয়ে
// একবার ম্যানুয়ালি Run করলেই যথেষ্ট — এরপর থেকে প্রতি ১৫ মিনিটে publishScheduledPosts()
// নিজে থেকেই চলবে, আলাদা করে আর কিছু করতে হবে না।
function setupScheduledPostsTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "publishScheduledPosts") {
      return; // আগে থেকেই ট্রিগার থাকলে আবার তৈরি করা হচ্ছে না
    }
  }
  ScriptApp.newTrigger("publishScheduledPosts")
    .timeBased()
    .everyMinutes(15)
    .create();
}

function getAdminPassword() {
  const props = PropertiesService.getScriptProperties();
  const pw = props.getProperty("ADMIN_PASSWORD");
  if (!pw) {
    // পাসওয়ার্ড সেট না থাকলে কেউই ঢুকতে পারবে না (প্রতিবার আলাদা এলোমেলো মান ফেরত যায়)।
    // Script Properties-এ ADMIN_PASSWORD নিজে সেট করুন।
    return "__not_set__" + Utilities.getUuid();
  }
  return pw;
}

function setAdminPassword(newPw) {
  PropertiesService.getScriptProperties().setProperty("ADMIN_PASSWORD", newPw);
  PropertiesService.getScriptProperties().deleteProperty("ADMIN_TOKENS"); // পুরনো সব লগইন বাতিল
}

// ============ লগইন টোকেন (পাসওয়ার্ড ফোনে না রেখে ১৪ দিনের টোকেন রাখা হয়) ============
// ব্রাউজার/অ্যাপ বন্ধ বা রিফ্রেশ হলেও লগইন থাকে। পাসওয়ার্ড বদলালে বা লগআউট করলে টোকেন বাতিল হয়।
function readAdminTokens_() {
  try {
    return JSON.parse(PropertiesService.getScriptProperties().getProperty("ADMIN_TOKENS") || "{}");
  } catch (err) {
    return {};
  }
}
function issueAdminToken_() {
  const props = PropertiesService.getScriptProperties();
  const map = readAdminTokens_();
  const now = Date.now();
  Object.keys(map).forEach(function(t) { if (map[t] < now) delete map[t]; });
  // শুধু মেয়াদ-উত্তীর্ণ টোকেন মোছা হয়; অনেকগুলো ডিভাইস/ব্রাউজার একসাথে লগইন থাকলেও
  // আগে ভ্যালিড থাকা টোকেন যেন হঠাৎ invalid হয়ে ব্যাকগ্রাউন্ড রিফ্রেশ থেকে বারবার
  // "ভুল পাসওয়ার্ড" গণনা না বাড়ায় (যা admin প্যানেল লক করে দিচ্ছিল) — তাই cap বাড়ানো হলো।
  const keys = Object.keys(map).sort(function(a, b) { return map[a] - map[b]; });
  while (keys.length >= 40) { delete map[keys.shift()]; }
  const token = "tk_" + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  map[token] = now + 14 * 24 * 60 * 60 * 1000;
  props.setProperty("ADMIN_TOKENS", JSON.stringify(map));
  return token;
}
function isValidAdminToken_(t) {
  if (typeof t !== "string" || t.indexOf("tk_") !== 0) return false;
  const exp = readAdminTokens_()[t];
  return !!exp && exp > Date.now();
}
function revokeAdminToken_(t) {
  const map = readAdminTokens_();
  if (map[t]) {
    delete map[t];
    PropertiesService.getScriptProperties().setProperty("ADMIN_TOKENS", JSON.stringify(map));
  }
}

// ============ অ্যাডমিন পাসওয়ার্ড ভুল দেওয়ার সীমা (ব্রুট-ফোর্স ঠেকাতে) ============
// ১৫ মিনিটে ১০ বার ভুল হলে ১৫ মিনিটের জন্য সব অ্যাডমিন রিকোয়েস্ট বন্ধ থাকে।
// গুরুত্বপূর্ণ: এই ফাংশন শুধু আসল পাসওয়ার্ড ভুল দেওয়ার ক্ষেত্রে ডাকা উচিত।
// মেয়াদ-উত্তীর্ণ/অচেনা টোকেন (tk_...) এখানে আসা মানে ব্রুট-ফোর্স চেষ্টা না —
// সেটা authCheckValue_() দিয়ে আগেই আলাদা করে "session expired" হিসেবে ফেরত
// পাঠানো হয়, যাতে ব্যাকগ্রাউন্ড অটো-রিফ্রেশ টাইমারগুলো বারবার এই গণনা না বাড়ায়
// (আগে এই বাগের কারণেই মাঝেমধ্যে পুরো অ্যাডমিন প্যানেল ১৫ মিনিটের জন্য লক হয়ে যেত)।
function adminAuthGuard_(pw) {
  const cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    // একই সময়ে একাধিক ভুল পাসওয়ার্ড এলে কাউন্টার যেন হারিয়ে না যায়।
    locked = lock.tryLock(3000);
    if (!locked) return jsonOut({success: false, error: "temporarily unavailable"});
    const fails = parseInt(cache.get("adm_fail") || "0", 10);
    // Always check the real password before applying the failure throttle.
    // A public attacker may fill the shared counter, but must never be able
    // to block the legitimate administrator who supplies the correct password.
    if (pw === getAdminPassword()) {
      if (fails > 0) cache.remove("adm_fail");
      return null;
    }
    if (fails >= 10) return jsonOut({success: false, error: "locked"});
    cache.put("adm_fail", String(fails + 1), 900);
    return jsonOut({success: false, error: "wrong password"});
  } catch (err) {
    // নিরাপত্তা যাচাই ব্যর্থ হলে পাসওয়ার্ড-ভিত্তিক অনুরোধ অনুমোদন করা হবে না।
    return jsonOut({success: false, error: "temporarily unavailable"});
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (releaseErr) {} }
  }
}

// ============ টোকেন/পাসওয়ার্ড যাচাই একসাথে, তবে ব্রুট-ফোর্স গণনা থেকে টোকেন-এক্সপায়ারি আলাদা রেখে ============
// রিটার্ন করে: null (সব ঠিক আছে, এগিয়ে যাও) অথবা একটা error response (সাথে সাথে রিটার্ন করে দাও)
function authCheckValue_(rawAuth) {
  if (rawAuth === undefined || rawAuth === "") return null; // পাবলিক রিকোয়েস্ট, পাসওয়ার্ড লাগে না
  if (typeof rawAuth === "string" && rawAuth.indexOf("tk_") === 0) {
    // এটা একটা সেশন-টোকেন — মেয়াদ আছে কিনা শুধু সেটাই দেখা হবে, ব্রুট-ফোর্স কাউন্টার ছোঁয়া হবে না
    if (isValidAdminToken_(rawAuth)) return null;
    return jsonOut({success: false, error: "session expired"});
  }
  // টোকেন নয় — সরাসরি পাসওয়ার্ড দেওয়ার চেষ্টা, এখানেই ব্রুট-ফোর্স গার্ড প্রযোজ্য
  return adminAuthGuard_(rawAuth);
}


// ============ একই ছবি দুইবার আপলোড আটকানো: ছবির ডিজিটাল ছাপ (MD5) "ImageHashes" শিটে রাখা হয় ============
function getImageHashSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("ImageHashes");
  if (!sh) { sh = ss.insertSheet("ImageHashes"); sh.appendRow(["Hash", "FileId", "Label", "Date"]); }
  return sh;
}
function imgDigest_(bytes) {
  // Drive-এর md5Checksum-এর সাথে মেলার জন্য হেক্স (ছোট হাতের) ফরম্যাট
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, bytes).map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}
// অনেকগুলো Drive ফাইলের MD5 একসাথে (ছবি ডাউনলোড ছাড়াই, সমান্তরালে) আনে
function driveMd5Batch_(ids) {
  const out = {};
  if (!ids.length) return out;
  try {
    const token = ScriptApp.getOAuthToken();
    const reqs = ids.map(function (id) {
      return { url: "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "?fields=md5Checksum&supportsAllDrives=true", headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true };
    });
    const res = UrlFetchApp.fetchAll(reqs);
    res.forEach(function (r, i) {
      try {
        if (r.getResponseCode() === 200) {
          const m = JSON.parse(r.getContentText()).md5Checksum;
          if (m) out[ids[i]] = String(m).toLowerCase();
        }
      } catch (e) {}
    });
  } catch (e) {}
  return out;
}
function imgFindDup_(hash) {
  try {
    const sh = getImageHashSheet_();
    const n = sh.getLastRow();
    if (n < 2) return null;
    const vals = sh.getRange(2, 1, n - 1, 3).getValues();
    for (let i = 0; i < vals.length; i++) {
      if (vals[i][0] === hash) return { fileId: String(vals[i][1] || ""), label: String(vals[i][2] || "") };
    }
  } catch (e) {}
  return null;
}
function imgRecord_(hash, fileId, label) {
  try { getImageHashSheet_().appendRow([hash, fileId, String(label || "").slice(0, 120), new Date()]); } catch (e) {}
}

// ============ সিকিউরিটি/অ্যাডমিন Activity Log + Trash + Auto Backup helpers ============
function getAdminActivitySheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("AdminActivity");
  if (!sh) { sh = ss.insertSheet("AdminActivity"); sh.appendRow(["Date","Action","Details"]); }
  return sh;
}
function logAdminActivity_(action, details) {
  try {
    const sh = getAdminActivitySheet_();
    sh.appendRow([new Date(), String(action || "").slice(0,120), String(details || "").slice(0,1000)]);
    if (sh.getLastRow() > 1001) sh.deleteRows(2, sh.getLastRow() - 1001);
  } catch (e) {}
}
function getApplicationHistorySheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("ApplicationHistory");
  if (!sh) { sh = ss.insertSheet("ApplicationHistory"); sh.appendRow(["Date","MainRow","AppId","Action","Details"]); }
  return sh;
}
function logApplicationHistory_(mainRow, action, details) {
  try {
    const rowNum=parseInt(mainRow,10);
    if(!rowNum || rowNum<2) return;
    const main=getMainSheet();
    if(rowNum>main.getLastRow()) return;
    const r=main.getRange(rowNum,1,1,Math.max(20,main.getLastColumn())).getValues()[0];
    const sh=getApplicationHistorySheet_();
    sh.appendRow([new Date(),rowNum,String(r[14]||""),String(action||"").slice(0,120),String(details||"").slice(0,1000)]);
    if(sh.getLastRow()>5001) sh.deleteRows(2,sh.getLastRow()-5001);
  } catch(e) {}
}
function getTrashSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("Trash");
  if (!sh) { sh = ss.insertSheet("Trash"); sh.appendRow(["DeletedAt","Type","OriginalRow","Payload"]); }
  return sh;
}
function csvEscape_(v) { return '"' + String(v == null ? "" : v).replace(/"/g,'""') + '"'; }
// ব্যাকআপের মূল ফোল্ডার: "সাইট এর সকল ফাইল" (পুরনো "Site Backups" থাকলে নাম বদলে নেয়, ভেতরের ব্যাকআপ হারায় না)
function backupRoot_() {
  const NEW = "সাইট এর সকল ফাইল";
  let it = DriveApp.getFoldersByName(NEW);
  if (it.hasNext()) {
    const existing = it.next();
    existing.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    return existing;
  }
  const old = DriveApp.getFoldersByName("Site Backups");
  if (old.hasNext()) {
    const f = old.next();
    f.setName(NEW);
    f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    return f;
  }
  const created = DriveApp.createFolder(NEW);
  created.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return created;
}
function createSiteBackup_(opts) {
  const names=["Main","Posts","Reviews","Comments","Subscribers","Visits","AdminActivity","Trash"];
  const sheets=[getMainSheet(),getPostSheet(),getReviewSheet(),getCommentSheet(),getSubscribeSheet(),getVisitSheet(),getAdminActivitySheet_(),getTrashSheet_()];
  const csvs=[]; let fpSrc="";
  for(let i=0;i<sheets.length;i++){
    const sh=sheets[i]; if(!sh){csvs.push(null);continue;}
    const values=sh.getDataRange().getDisplayValues();
    const csv=values.map(function(row){return row.map(csvEscape_).join(',');}).join('\n');
    csvs.push(csv);
    // সব শিটের কনটেন্ট fingerprint-এ থাকবে; Visits/AdminActivity বাদ দিলে পুরোনো ডেটা ব্যাকআপে আটকে যেতে পারে।
    fpSrc+=names[i]+":"+csv.length+":"+Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,csv))+"|";
  }
  try {
    const tk0 = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
    if (tk0) { const hr = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB_REPO_ + "/commits/HEAD", { headers: { Authorization: "Bearer " + tk0, Accept: "application/vnd.github.sha" }, muteHttpExceptions: true }); if (hr.getResponseCode()===200) fpSrc+="gh:"+hr.getContentText().trim(); }
  } catch (eH) {}
  const fp = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,fpSrc));
  const prp = PropertiesService.getScriptProperties();
  if (opts && opts.skipIfSame && prp.getProperty("BACKUP_FP")===fp) {
    try { prp.setProperty("BACKUP_LAST", new Date().toISOString()); } catch (eS) {}
    return {skipped:true,folderName:"",files:[]};
  }
  const root=backupRoot_();
  const stamp=Utilities.formatDate(new Date(),Session.getScriptTimeZone(),"yyyy-MM-dd_HH-mm-ss");
  const folder=root.createFolder("Backup_"+stamp);
  folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  const files=[];
  for(let i=0;i<csvs.length;i++){
    if(csvs[i]===null) continue;
    const csv=csvs[i];
    folder.createFile(Utilities.newBlob("\uFEFF"+csv,"text/csv",names[i]+".csv")); files.push(names[i]+".csv");
  }
  try {
    const pj = JSON.parse(doGet_internal({ parameter: { action: "listPosts", password: getAdminPassword() } }).getContent());
    if (pj && pj.success && Array.isArray(pj.posts)) {
      folder.createFile(Utilities.newBlob(JSON.stringify({ exported: new Date().toISOString(), count: pj.posts.length, posts: pj.posts }, null, 1), "application/json", "posts-backup.json"));
      files.push("posts-backup.json");
    }
  } catch (eJ) {}
  try {
    const tk = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
    if (tk) {
      const zr = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB_REPO_ + "/zipball", { headers: { Authorization: "Bearer " + tk, Accept: "application/vnd.github+json" }, muteHttpExceptions: true, followRedirects: true });
      if (zr.getResponseCode() === 200) { folder.createFile(zr.getBlob().setName("github-site-files.zip")); files.push("github-site-files.zip"); }
    }
  } catch (eZ) {}
  // Manifest সর্বশেষে লেখা হয়: ফাইলের নাম, আকার ও SHA-256 দিয়ে ব্যাকআপ যাচাই করা যাবে।
  try {
    const manifestFiles = [], fit = folder.getFiles();
    while (fit.hasNext()) {
      const mf = fit.next();
      const mb = mf.getBlob().getBytes();
      manifestFiles.push({name:mf.getName(), size:mf.getSize(), sha256:backupSha256Hex_(mb)});
    }
    const missingSheets = names.filter(function(n, i){ return csvs[i] === null; });
    const manifest = {version:1, created:new Date().toISOString(), backup:folder.getName(),
      requiredCsv:names, missingSheets:missingSheets, files:manifestFiles};
    folder.createFile(Utilities.newBlob(JSON.stringify(manifest, null, 2), "application/json", "backup-manifest.json"));
  } catch (manifestErr) {
    logAdminActivity_("backup_manifest_error", String(manifestErr).slice(0,180));
    throw new Error("ব্যাকআপ Manifest তৈরি হয়নি; এই ব্যাকআপ যাচাইকৃত নয়");
  }
  try { prp.setProperty("BACKUP_FP", fp); prp.setProperty("BACKUP_LAST", new Date().toISOString()); } catch (eB) {}
  logAdminActivity_("backup", "Created " + folder.getName());
  return {folderName:folder.getName(),files:files};
}
// পুরনো ব্যাকআপ পরিষ্কার: সর্বশেষ ৪টি রাখে, বাকিগুলো Drive-এর ট্র্যাশে পাঠায় (ট্র্যাশ থেকে ফেরানো যায়)
function pruneOldBackups_(keep) {
  keep = keep || 4;
  const kids = backupRoot_().getFolders(); const list = [];
  while (kids.hasNext()) { const f = kids.next(); if (/^Backup_/.test(f.getName())) list.push(f); }
  list.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  let n = 0;
  for (let i = keep; i < list.length; i++) { try { list[i].setTrashed(true); n++; } catch (e) {} }
  if (n) logAdminActivity_("backup_prune", "পুরনো " + n + "টি ব্যাকআপ ট্র্যাশে গেছে");
  return n;
}
function dailySiteBackup() {
  try {
    const result = createSiteBackup_({skipIfSame:true});
    // নতুন ব্যাকআপ তৈরি ও SHA-256 যাচাই সফল না হলে পুরোনো ব্যাকআপ মুছবে না।
    if (result && result.folderName) {
      const check = verifyBackupFolder_(result.folderName);
      if (check && check.verified === true) pruneOldBackups_(4);
      else logAdminActivity_("backup_verify_error", "নতুন ব্যাকআপ যাচাই হয়নি; পুরোনো ব্যাকআপ রাখা হয়েছে");
    }
  } catch (e) { logAdminActivity_("backup_error", String(e)); }
  try { opsWatch_(); } catch (e2) {}
}
// ============ প্রতিদিন সাইটের স্বাস্থ্য দেখে সমস্যা থাকলে Telegram-এ জানানো ============
function opsWatch_() {
  const pr = PropertiesService.getScriptProperties();
  const issues = [];
  try { const q = MailApp.getRemainingDailyQuota(); if (q < 20) issues.push("ইমেইল কোটা কমে গেছে (বাকি " + q + ")"); } catch (e1) {}
  try { if (!pr.getProperty("GITHUB_TOKEN")) issues.push("GitHub টোকেন সেভ করা নেই, পেজ সিঙ্ক হবে না"); } catch (e2) {}
  try {
    const pd = JSON.parse(doGet_internal({ parameter: { action: "getPosts" } }).getContent());
    if (pd && pd.success && Array.isArray(pd.posts)) {
      const eligible = sgEligible(pd.posts);
      let hashes = null; try { hashes = JSON.parse(pr.getProperty("SG_HASHES") || ""); } catch (e3) { hashes = null; }
      if (hashes) {
        const pending = eligible.filter(function (q) { return hashes[sgSlug(q) + ".html"] !== sgHashR(q, eligible); }).length;
        const prev = Number(pr.getProperty("PENDING_PREV") || 0);
        pr.setProperty("PENDING_PREV", String(pending));
        if (pending > 0 && prev > 0) issues.push("স্ট্যাটিক পেজ আপডেট বাকি " + pending + "টা (আগের দিনও বাকি ছিল)। অ্যাডমিনে \"সব পেজ আপডেট করুন\" চাপুন");
      }
    }
  } catch (e4) {}
  try {
    const last = pr.getProperty("BACKUP_LAST"); const t = last ? Date.parse(last) : 0;
    if (t && Date.now() - t > 3 * 86400000) issues.push("৩ দিনের বেশি হলো ব্যাকআপ হয়নি");
  } catch (e5) {}
  if (issues.length) sendTelegramMessage("⚠️ সাইট স্বাস্থ্য সতর্কতা:\n- " + issues.join("\n- "));
}
function setupDailyBackupTrigger_() {
  const triggers=ScriptApp.getProjectTriggers();
  triggers.forEach(function(t){ if(t.getHandlerFunction()==="dailySiteBackup") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("dailySiteBackup").timeBased().everyDays(1).atHour(2).create();
}
function getMainSheet() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
}

// ============ একবারের জন্য: হারিয়ে যাওয়া ৬টা পুরনো আবেদনের প্লেসহোল্ডার row যোগ করা ============
// Apps Script ফাইল মুছে ফেলায় পুরনো ৬টা "সম্পন্ন" আবেদনের আসল নাম/ফোন/বিস্তারিত হারিয়ে গেছে।
// এই ফাংশনটা Apps Script এডিটর থেকে ম্যানুয়ালি একবার Run করলে মূল শিটে ৬টা প্লেসহোল্ডার
// row যোগ হবে (status: "সম্পন্ন") — যাতে অ্যাডমিন প্যানেলের row-ভিত্তিক গণনাও
// হোমপেজের সংখ্যার (৮ আবেদন, ৬ সমাধান) সাথে মিলে যায়। দ্বিতীয়বার Run করলে কিছু হবে না।
function seedHistoricalApplications() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("HISTORICAL_ROWS_SEEDED") !== null) {
    Logger.log("আগেই যোগ করা হয়েছে — আবার করা হয়নি।");
    return;
  }
  const sheet = getMainSheet();
  const placeholderName = "পুরনো এন্ট্রি (তথ্য উদ্ধার করা যায়নি)";
  const note = "স্বয়ংক্রিয়ভাবে যোগ করা — মূল ডেটা Apps Script ফাইল মোছার সময় হারিয়ে গিয়েছিল";
  for (let i = 1; i <= 6; i++) {
    sheet.appendRow([
      new Date(),            // date
      placeholderName,       // fullName
      "", "", "", "", "", "", "", // phone, dob, gender, email, division, district, areaDetail
      "",                     // comment
      "",                     // screenshotUrl
      "", "", "",             // paymentMethod, txnId, senderNumber
      "OLD-" + i,             // appId
      "\u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8", // status: সম্পন্ন
      "", "",                 // photoUrl, idLink
      note,                   // note
      new Date()              // completedAt
    ]);
  }
  props.setProperty("HISTORICAL_ROWS_SEEDED", "1");
  Logger.log("৬টা প্লেসহোল্ডার row যোগ করা হয়েছে।");
}

function getReviewSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Reviews");
  if (!sheet) {
    sheet = ss.insertSheet("Reviews");
    sheet.appendRow(["Timestamp", "Name", "Rating", "Text", "Status"]);
  }
  return sheet;
}

// ============ ব্লগ সাবস্ক্রাইবারদের ইমেইল রাখার শিট ============
function getQuestionSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("Questions");
  if (!sh) { sh = ss.insertSheet("Questions"); sh.appendRow(["Time", "PostId", "PostTitle", "Question", "Contact", "Status"]); }
  return sh;
}
function getSubscribeSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Subscribers");
  if (!sheet) {
    sheet = ss.insertSheet("Subscribers");
    sheet.appendRow(["Timestamp", "Email"]);
  }
  return sheet;
}

// ============ প্রতিটা ভিজিটের সময় ও ডিভাইস টাইপ লগ করার শিট ============
function getVisitSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Visits");
  if (!sheet) {
    sheet = ss.insertSheet("Visits");
    sheet.appendRow(["Timestamp", "DeviceType", "Location"]);
  }
  return sheet;
}

// ============ পুরনো Visits শিটে "Location" কলাম না থাকলে যোগ করা (মাইগ্রেশন) ============
function ensureVisitLocationColumn(sheet) {
  const header = sheet.getRange(1, 3).getValue();
  if (!header) {
    sheet.getRange(1, 3).setValue("Location");
  }
}

// ============ Visits শিটে "VisitId" ও "DurationSec" কলাম না থাকলে যোগ করা (মাইগ্রেশন) ============
// VisitId: প্রতিটা ভিজিটের ছোট আইডি, DurationSec: ওই ভিজিটে ভিজিটর কত সেকেন্ড সক্রিয় ছিলেন।
function ensureVisitExtraColumns(sheet) {
  if (!sheet.getRange(1, 4).getValue()) sheet.getRange(1, 4).setValue("VisitId");
  if (!sheet.getRange(1, 5).getValue()) sheet.getRange(1, 5).setValue("DurationSec");
  if (!sheet.getRange(1, 6).getValue()) sheet.getRange(1, 6).setValue("Source");
  if (!sheet.getRange(1, 7).getValue()) sheet.getRange(1, 7).setValue("Returning");
  if (!sheet.getRange(1, 8).getValue()) sheet.getRange(1, 8).setValue("FormStage");
}

// সর্বশেষ ৪০০টা ভিজিটের মধ্যে VisitId খুঁজে row নম্বর ফেরত দেয় (না পেলে 0)
function findVisitRowById(sheet, vid) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const startRow = Math.max(2, lastRow - 400);
  const ids = sheet.getRange(startRow, 4, lastRow - startRow + 1, 1).getValues();
  for (let n = ids.length - 1; n >= 0; n--) {
    if (String(ids[n][0]) === vid) return startRow + n;
  }
  return 0;
}

// ============ Visits শিট খুব বড় হয়ে গেলে পুরনো অর্ধেক ছেঁটে ফেলা (পারফরম্যান্স রক্ষার জন্য) ============
// ছাঁটার আগে যতগুলো row মোছা হচ্ছে সেটা "VISITOR_TRIMMED_BASE"-এ যোগ করে রাখা হয়,
// যাতে মোট ভিজিট সংখ্যা থেকে সেই মোছা রো-গুলো বাদ না পড়ে যায়।
function trimVisitSheetIfNeeded(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 20000) {
    const trimCount = Math.floor((lastRow - 1) / 2);
    const props = PropertiesService.getScriptProperties();
    const prevBase = parseInt(props.getProperty("VISITOR_TRIMMED_BASE") || "0", 10);
    props.setProperty("VISITOR_TRIMMED_BASE", String(prevBase + trimCount));
    sheet.deleteRows(2, trimCount);
  }
}

// ============ পুরনো ইতিহাসের ভিজিট সংখ্যা (১৯০০+) একবারই যোগ করে নেওয়া ============
// আগে VISITOR_TRIMMED_BASE সেট করা ছিল না বলে হিসাব ৪০০+ থেকে শুরু দেখাচ্ছিল।
// এই ফাংশন একবারই চলে (property আগে থেকে না থাকলে) — user কে Apps Script এডিটরে
// গিয়ে ম্যানুয়ালি Script Property বসাতে হবে না।
function initVisitorBaseIfNeeded() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("VISITOR_TRIMMED_BASE") === null) {
    props.setProperty("VISITOR_TRIMMED_BASE", "1500");
  }
}

// ============ মোট ভিজিট সংখ্যা: Sheet-row ও Script Property — দুটোর মধ্যে যেটা বড় সেটা ============
// প্রথমে শুধু Sheet-row গোনা হচ্ছিল, কিন্তু দেখা গেছে ব্যস্ত সময়ে একসাথে অনেক রিকোয়েস্ট এলে
// কিছু visitSheet.appendRow() নীরবে ব্যর্থ হয় (Sheets-এ concurrent write conflict) — ফলে
// পুরনো VISITOR_COUNT প্রপার্টি (১৯০০+) ঠিকই সব ভিজিট গুনেছিল, কিন্তু শিটে রো কম (৪০০+) জমা হয়েছিল।
// তাই এখন থেকে দুটো উৎসই রাখা হচ্ছে এবং যেটা বড় সংখ্যা দেখায় সেটাই দেখানো হবে:
// - Sheet/Script প্রজেক্ট কপি হলে প্রপার্টি হারিয়ে যাবে, তখন শিট-নির্ভর সংখ্যাটা কাজ করবে।
// - কখনো appendRow ব্যর্থ হলে প্রপার্টি-নির্ভর সংখ্যাটা কাজ করবে।
function getVisitorTotalCount(visitSheet) {
  initVisitorBaseIfNeeded();
  const props = PropertiesService.getScriptProperties();
  const base = parseInt(props.getProperty("VISITOR_TRIMMED_BASE") || "0", 10);
  const rowCount = Math.max(visitSheet.getLastRow() - 1, 0); // হেডার রো বাদ দিয়ে
  const sheetDerived = base + rowCount;
  const propertyDerived = parseInt(props.getProperty("VISITOR_COUNT") || "0", 10);
  return Math.max(sheetDerived, propertyDerived);
}

function getPostSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Posts");
  if (!sheet) {
    sheet = ss.insertSheet("Posts");
    sheet.appendRow(["Timestamp", "Title", "Content", "Id", "ImageFileId", "VideoFileId", "Likes", "Category", "PublishAt", "Views", "Clicks", "Notified"]);
  }
  return sheet;
}

// ============ পুরনো Posts শিটে "Category" কলাম না থাকলে যোগ করা (মাইগ্রেশন) ============
function ensurePostCategoryColumn(sheet) {
  const header = sheet.getRange(1, 8).getValue();
  if (!header) {
    sheet.getRange(1, 8).setValue("Category");
  }
}

// ============ পুরনো Posts শিটে "Likes" কলাম না থাকলে যোগ করা (মাইগ্রেশন) ============
function ensurePostLikesColumn(sheet) {
  const header = sheet.getRange(1, 7).getValue();
  if (!header) {
    sheet.getRange(1, 7).setValue("Likes");
  }
}

// ============ পুরনো Posts শিটে "PublishAt"/"Views"/"Clicks"/"Notified" কলাম না থাকলে যোগ করা (মাইগ্রেশন) ============
// PublishAt: পোস্ট সিডিউল করার তারিখ-সময় (ফাঁকা থাকলে সাথে সাথেই প্রকাশিত)
// Views: পোস্ট ডিটেইল পেজ কতবার খোলা হয়েছে, Clicks: তালিকা থেকে কার্ডে কতবার ক্লিক হয়েছে
// Notified: সিডিউল করা পোস্ট প্রকাশ হওয়ার সময় নোটিফিকেশন পাঠানো হয়ে গেছে কিনা
// ============ পোস্টের আগের ভার্সন জমা রাখা (এডিটে ভুল হলে ফেরত আনতে) ============
function savePostRevision_(id, title, content, category) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName("PostHistory");
    if (!sh) { sh = ss.insertSheet("PostHistory"); sh.appendRow(["Timestamp", "PostId", "Title", "Content", "Category"]); }
    sh.appendRow(sanitizeRow([new Date(), String(id), String(title || ""), String(content || "").slice(0, 45000), String(category || "")]));
    const last = sh.getLastRow();
    if (last > 1500) sh.deleteRows(2, last - 1500);
  } catch (e) {}
}
function ensurePostExtraColumns(sheet) {
  const headers = sheet.getRange(1, 9, 1, 5).getValues()[0];
  if (!headers[0]) sheet.getRange(1, 9).setValue("PublishAt");
  if (!headers[1]) sheet.getRange(1, 10).setValue("Views");
  if (!headers[2]) sheet.getRange(1, 11).setValue("Clicks");
  if (!headers[3]) sheet.getRange(1, 12).setValue("Notified");
  if (!headers[4]) sheet.getRange(1, 13).setValue("Status"); // "draft" অথবা ফাঁকা/"published"
  // Updated: লেখা (শিরোনাম/কনটেন্ট) সর্বশেষ কবে বদলানো হয়েছে — পোস্ট পেজে "আপডেট" তারিখ দেখাতে
  if (sheet.getMaxColumns() < 14) sheet.insertColumnsAfter(sheet.getMaxColumns(), 14 - sheet.getMaxColumns());
  if (!sheet.getRange(1, 14).getValue()) sheet.getRange(1, 14).setValue("Updated");
}

// ============ কোনো পোস্ট "খসড়া" (draft) কিনা — খসড়া হলে পাবলিক সাইটে কখনোই দেখানো হবে না ============
// "draft" (খসড়া) এবং "private" (আনপাবলিক — শুধু অ্যাডমিন দেখবে) দুটোই পাবলিক সাইট থেকে লুকানো থাকে
function isPostDraft(statusCell) {
  const v = String(statusCell || "").trim().toLowerCase();
  return v === "draft" || v === "private";
}
function isPostPrivate(statusCell) {
  return String(statusCell || "").trim().toLowerCase() === "private";
}
function normPostStatus_(v) {
  const x = String(v || "").trim().toLowerCase();
  return (x === "draft" || x === "private") ? x : "";
}

// ============ কোনো পোস্ট এখন পাবলিক ভিউয়ের জন্য প্রকাশিত কিনা (সিডিউল টাইম পার হয়ে গেছে কিনা) ============
function isPostPublished(publishAtCell) {
  if (publishAtCell === "" || publishAtCell === null || typeof publishAtCell === "undefined") return true; // ফাঁকা মানে সাথে সাথেই প্রকাশিত
  if (publishAtCell instanceof Date) {
    const time = publishAtCell.getTime();
    return !isNaN(time) && time <= Date.now();
  }
  const parsed = new Date(publishAtCell);
  // অচেনা/অবৈধ PublishAt-কে প্রকাশিত ধরা যাবে না: পাবলিক SEO ও পোস্ট API-তে fail closed.
  if (isNaN(parsed.getTime())) return false;
  return parsed.getTime() <= Date.now();
}

// ============ পোস্টে কমেন্টের জন্য শিট — অ্যাডমিন অনুমোদনের পর পাবলিকলি দেখানো হয় ============
function getCommentSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("PostComments");
  if (!sheet) {
    sheet = ss.insertSheet("PostComments");
    sheet.appendRow(["Timestamp", "PostId", "Name", "Comment", "Status"]);
  }
  return sheet;
}

// ============ পোস্টের ছবি/ভিডিওর Drive ফাইল আইডি থেকে দেখানোর লিংক বানানো ============
function blogImageUrl(fileId) {
  return fileId ? ("https://lh3.googleusercontent.com/d/" + fileId + "=w1200") : "";
}
function blogVideoEmbedUrl(fileId) {
  return fileId ? ("https://drive.google.com/file/d/" + fileId + "/preview") : "";
}

// ============ শেয়ার প্রিভিউ (Open Graph) পেজ তৈরি ============
function stripHtmlForSEO(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}
// সীমা অতিক্রম করলে সম্পূর্ণ শব্দ রেখে কাটে; বাংলা ও ইংরেজি উভয়ের জন্য।
function seoWordSafeTruncate(text, maxLength) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  const limit = Math.max(1, Number(maxLength) || 160);
  if (value.length <= limit) return value;
  const head = value.slice(0, limit);
  const boundary = head.lastIndexOf(" ");
  if (boundary > 0) return head.slice(0, boundary).trim();
  // প্রথম শব্দই সীমার চেয়ে বড় হলে শব্দটি অক্ষত রাখে।
  const nextBoundary = value.indexOf(" ", limit);
  return nextBoundary < 0 ? value : value.slice(0, nextBoundary).trim();
}
function escapeForHtmlAttr(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
function renderPostSEOPage(postId) {
  const postSheet = getPostSheet();
  const values = postSheet.getDataRange().getValues();
  let found = null;
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[1]) continue;
    if (getPostId(r, i + 1) === String(postId)) {
      found = r;
      break;
    }
  }

  // Public SEO/share previews must never expose drafts, private posts, or
  // posts whose scheduled publication time has not arrived.
  if (found && (isPostDraft(found[12]) || !isPostPublished(found[8]))) {
    found = null;
  }

  const destUrl = SITE_URL + "?post=" + encodeURIComponent(postId);

  if (!found) {
    const notFoundHtml =
      '<!DOCTYPE html><html><head><meta charset="utf-8">' +
      '<meta http-equiv="refresh" content="0; url=' + escapeForHtmlAttr(SITE_URL) + '">' +
      '<title>পোস্ট পাওয়া যায়নি</title></head><body>পোস্ট পাওয়া যায়নি — <a href="' +
      escapeForHtmlAttr(SITE_URL) + '">হোমপেজে যান</a></body></html>';
    return HtmlService.createHtmlOutput(notFoundHtml);
  }

  const title = stripHtmlForSEO(found[1]);
  const description = seoWordSafeTruncate(stripHtmlForSEO(found[2]), 160);
  const imageUrl = blogImageUrl(found[4]) || (SITE_URL + "profile.jpg");
  const category = found[7] || "সাধারণ আপডেট";
  let datePublished = "";
  if (found[0] instanceof Date) {
    datePublished = Utilities.formatDate(found[0], "GMT", "yyyy-MM-dd'T'HH:mm:ssXXX");
  }
  const articleSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": title,
    "description": description,
    "image": imageUrl,
    "datePublished": datePublished || undefined,
    "dateModified": datePublished || undefined,
    "mainEntityOfPage": { "@type": "WebPage", "@id": destUrl },
    "articleSection": category,
    "author": { "@type": "Person", "name": "মোঃ আলামিন ইসলাম" },
    "publisher": {
      "@type": "Organization",
      "name": "সোশ্যাল মিডিয়া সমস্যা সমাধান সেবা",
      "logo": { "@type": "ImageObject", "url": SITE_URL + "profile.jpg" }
    }
  });

  const html =
    '<!DOCTYPE html><html lang="bn"><head>' +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeForHtmlAttr(title) + '</title>' +
    '<meta name="description" content="' + escapeForHtmlAttr(description) + '">' +
    '<link rel="canonical" href="' + escapeForHtmlAttr(destUrl) + '">' +
    '<meta property="og:type" content="article">' +
    '<meta property="og:title" content="' + escapeForHtmlAttr(title) + '">' +
    '<meta property="og:description" content="' + escapeForHtmlAttr(description) + '">' +
    '<meta property="og:image" content="' + escapeForHtmlAttr(imageUrl) + '">' +
    '<meta property="og:url" content="' + escapeForHtmlAttr(destUrl) + '">' +
    '<meta property="article:section" content="' + escapeForHtmlAttr(category) + '">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta name="twitter:title" content="' + escapeForHtmlAttr(title) + '">' +
    '<meta name="twitter:description" content="' + escapeForHtmlAttr(description) + '">' +
    '<meta name="twitter:image" content="' + escapeForHtmlAttr(imageUrl) + '">' +
    '<script type="application/ld+json">' + articleSchema + '</' + 'script>' +
    '<base target="_top">' +
    '<script>try{window.top.location.replace(' + JSON.stringify(destUrl) + ');}catch(e){}</' + 'script>' +
    '</head><body style="font-family:sans-serif; text-align:center; padding:40px 16px;">' +
    '<p style="font-size:18px;">' + escapeForHtmlAttr(title) + '</p>' +
    '<p><a target="_top" href="' + escapeForHtmlAttr(destUrl) + '" style="display:inline-block;padding:14px 28px;background:#1F3B2C;color:#fff;border-radius:8px;text-decoration:none;font-size:18px;">পুরো পোস্ট পড়ুন</a></p>' +
    '</body></html>';

  return HtmlService.createHtmlOutput(html);
}

// ============ Sitemap.xml স্বয়ংক্রিয়ভাবে তৈরি — সব পোস্ট সহ ============
// প্রতিটা পোস্টের URL এখানে অন্তর্ভুক্ত হয়, তাই নতুন পোস্ট করার পর ম্যানুয়ালি
// Search Console-এ "Request Indexing" করার দরকার পড়বে না — Google নিয়মিত এই
// sitemap নিজে থেকেই চেক করে নতুন পোস্ট খুঁজে নেবে।
function renderSitemapXml() {
  const postSheet = getPostSheet();
  const values = postSheet.getDataRange().getValues();

  let urls = [
    { loc: SITE_URL, priority: "1.0", changefreq: "weekly" },
    { loc: SITE_URL + "?blog=all", priority: "0.8", changefreq: "weekly" }
  ];

  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[1]) continue;
    // Sitemap contains only content currently visible to public visitors.
    if (isPostDraft(r[12]) || !isPostPublished(r[8])) continue;
    const id = getPostId(r, i + 1);
    let lastmod = "";
    if (r[0] instanceof Date) {
      lastmod = Utilities.formatDate(r[0], "GMT", "yyyy-MM-dd");
    }
    urls.push({
      loc: SITE_URL + "?post=" + encodeURIComponent(id),
      lastmod: lastmod,
      priority: "0.7",
      changefreq: "monthly"
    });
  }

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  urls.forEach(function(u) {
    xml += '  <url>\n';
    xml += '    <loc>' + escapeForHtmlAttr(u.loc) + '</loc>\n';
    if (u.lastmod) xml += '    <lastmod>' + u.lastmod + '</lastmod>\n';
    xml += '    <changefreq>' + u.changefreq + '</changefreq>\n';
    xml += '    <priority>' + u.priority + '</priority>\n';
    xml += '  </url>\n';
  });
  xml += '</urlset>';

  return ContentService.createTextOutput(xml).setMimeType(ContentService.MimeType.XML);
}

// ============ পোস্টের জন্য স্থায়ী/ইউনিক আইডি — ব্লগ লিংকের জন্য ব্যবহৃত ============
// পুরনো পোস্ট (যেগুলোর Id কলাম খালি) এর জন্য rowIndex ভিত্তিক আইডি তৈরি হয়,
// যাতে আগের কোনো পোস্ট বাদ না পড়ে।
function getPostId(row, rowIndex) {
  const raw = row[3];
  if (raw) return String(raw);
  return "r" + rowIndex;
}

// ============ শীট ফর্মুলা ইনজেকশন প্রতিরোধ ============
// কেউ যদি নাম/মন্তব্য ইত্যাদি ঘরে "=...", "+...", "-...", "@..." দিয়ে টেক্সট
// শুরু করে, Google Sheets সেটাকে ফর্মুলা হিসেবে চালানোর চেষ্টা করতে পারে।
// এড়াতে এমন মান পেলে সামনে একটা অ্যাপোস্ট্রফি বসিয়ে দেওয়া হয়, যাতে সবসময়
// প্লেইন টেক্সট হিসেবেই সংরক্ষিত হয়।
function sanitizeCell(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return val; // তারিখ অবজেক্ট স্ট্রিং-এ রূপান্তর করা হবে না, নয়তো শিটে সঠিক তারিখ ফরম্যাট থাকবে না
  const str = String(val);
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function sanitizeRow(arr) {
  return arr.map(sanitizeCell);
}

// ============ কমেন্ট স্প্যাম-চেক (অটো-পাবলিশের আগে সার্ভার-সাইড ফিল্টার) ============
// একাধিক লিংক, লিংক-শর্টেনার, অতিরিক্ত বড় টেক্সট, বা সাধারণ স্প্যাম বাক্যাংশ
// থাকলে কমেন্টটা স্প্যাম ধরে নেওয়া হয় এবং পাবলিশ করা হয় না।
const COMMENT_SPAM_KEYWORDS = [
  "bit.ly", "tinyurl", "t.me/", "wa.me/", "earn money", "make money fast",
  "click here", "prize", "you won", "congratulations you", "loan approved",
  "casino", "bet now", "৳০ থেকে", "লটারি জিতেছেন", "ফ্রি টাকা", "উপহার জিতেছেন"
];
function isLikelySpamComment(text) {
  if (text.length > 1000) return true;
  const linkCount = (text.match(/https?:\/\//gi) || []).length;
  if (linkCount > 1) return true;
  const lower = text.toLowerCase();
  for (let i = 0; i < COMMENT_SPAM_KEYWORDS.length; i++) {
    if (lower.indexOf(COMMENT_SPAM_KEYWORDS[i].toLowerCase()) !== -1) return true;
  }
  // একই অক্ষর/শব্দ বারবার পুনরাবৃত্তি (যেমন "aaaaaaaaaa") — বট-জেনারেটেড হওয়ার লক্ষণ
  if (/(.)\1{9,}/.test(text)) return true;
  return false;
}

// ============ কলাম ২০ (T): স্ট্যাটাস "সম্পন্ন" হওয়ার সময় সংরক্ষণ ============
const COMPLETED_AT_COL = 20;

// ============ স্থায়ী কাউন্টার (Script Properties) ============
// শীট থেকে প্রতিবার গণনা করার বদলে এখানে স্থায়ীভাবে সংখ্যা রাখা হয়, তাই
// একটি এন্ট্রি পরে ডিলিট করে দিলেও আগের বাস্তব ঘটনার গণনা কমে যায় না।
function getCounter(name) {
  return parseInt(PropertiesService.getScriptProperties().getProperty(name) || "0", 10);
}

function setCounter(name, val) {
  PropertiesService.getScriptProperties().setProperty(name, String(val));
}

function bumpCounter(name, delta) {
  const current = getCounter(name);
  setCounter(name, current + delta);
  if (name === "TOTAL_APPLICATIONS" || name === "SOLVED_COUNT") {
    setMetaBackup(name, current + delta);
  }
}

// ============ Script Properties হারিয়ে গেলেও যেন সংখ্যা না কমে যায় ============
// আগে একবার (কোডের মধ্যেই দুইবার মন্তব্য আছে) Script Properties খালি হয়ে গিয়ে
// TOTAL_APPLICATIONS/SOLVED_COUNT ভুলভাবে রিসেট হয়ে গিয়েছিল। VISITOR_COUNT-এর মতো
// এখন এই দুটো সংখ্যাও শিটের একটা লুকানো "Meta" ট্যাবে ব্যাকআপ রাখা হয়, আর সবসময়
// Script Property ও শিট-ব্যাকআপ — দুটোর মধ্যে যেটা বড় সেটাই আসল ধরা হয়।
function getMetaSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Meta");
  if (!sheet) {
    sheet = ss.insertSheet("Meta");
    sheet.appendRow(["Key", "Value"]);
    sheet.appendRow(["TOTAL_APPLICATIONS", 0]);
    sheet.appendRow(["SOLVED_COUNT", 0]);
    sheet.hideSheet();
  }
  return sheet;
}

function getMetaBackup(key) {
  const sheet = getMetaSheet();
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (values[i][0] === key) return parseInt(values[i][1] || "0", 10);
  }
  return 0;
}

function setMetaBackup(key, val) {
  const sheet = getMetaSheet();
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (values[i][0] === key) {
      sheet.getRange(i + 1, 2).setValue(val);
      return;
    }
  }
  sheet.appendRow([key, val]);
}

// TOTAL_APPLICATIONS / SOLVED_COUNT পড়ার সময় সবসময় এটা ব্যবহার করা হয় (getCounter সরাসরি না) —
// Script Property আর শিট-ব্যাকআপ, দুটোর মধ্যে যেটা বড় সেটা ফেরত দেয়।
function getPersistentCount(name) {
  const fromProps = getCounter(name);
  const fromSheet = getMetaBackup(name);