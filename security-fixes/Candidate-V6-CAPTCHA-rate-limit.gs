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
  } finally {
    lock.releaseLock();
  }
  // Snapshot/Drive work is deliberately outside the project-wide ScriptLock.
  if (due.length) {
    clearCache(["cache_getPosts", "cache_approvedCommentCounts"]);
    autoSnapshot_();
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

// ============ Cloudflare Durable Counter bridge (F-1209) ============
// Fixed policy IDs are resolved again by the Worker. Raw identities never leave Apps Script.
const EDGE_COUNTER_POLICY_IDS_ = Object.freeze({
  captcha_issue: true, registration_global: true, registration_identity: true,
  receipt_global: true, receipt_application: true, admin_password_failure: true,
  totp_failure: true, password_reset_send: true, review: true, review_mail: true,
  post_view: true, post_click: true, question_mail: true, comment: true,
  comment_mail: true, applicant_mail: true, status_lookup: true,
  subscription_confirmation: true, subscribe: true, visit: true,
  visit_duration: true, search_report_refresh: true
});
function edgeCounterHex_(bytes) {
  return bytes.map(function(b) {
    const n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
}
function edgeCounterHmac_(message, secret) {
  return edgeCounterHex_(Utilities.computeHmacSha256Signature(
    String(message), String(secret), Utilities.Charset.UTF_8
  ));
}
function edgeCounterHostIsValid_(host) {
  host = String(host || "").toLowerCase();
  if (!host || host.length > 253 || host.indexOf(".") < 1 ||
      /^(?:[0-9.]+|(?:0x[0-9a-f]+|[0-9]+)(?:\\.(?:0x[0-9a-f]+|[0-9]+))*)$/i.test(host) ||
      host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example")) return false;
  const labels = host.split(".");
  return labels.every(function(label) {
    return label.length >= 1 && label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label);
  });
}
function edgeCounterConfig_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const endpoint = String(props.getProperty("EDGE_RATE_COUNTER_URL") || "");
    const question = String(props.getProperty("EDGE_QUESTION_URL") || "");
    const endpointMatch = /^https:\/\/([A-Za-z0-9.-]+)\/internal\/rate-counter$/.exec(endpoint);
    const questionMatch = /^https:\/\/([A-Za-z0-9.-]+)\/api\/question$/.exec(question);
    const secret = String(props.getProperty("EDGE_HMAC_SECRET") || "");
    if (!endpointMatch || !questionMatch ||
        !edgeCounterHostIsValid_(endpointMatch[1]) ||
        !edgeCounterHostIsValid_(questionMatch[1]) ||
        endpointMatch[1].toLowerCase() !== questionMatch[1].toLowerCase() ||
        Utilities.newBlob(secret).getBytes().length < 32) return null;
    return {url: endpoint, secret: secret};
  } catch (err) {
    return null;
  }
}
// Returns exactly: allowed | limited | unavailable. Worker owns all numeric limits/windows.
function consumeDurableCountersStatusCandidate_(entries) {
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 5) return "unavailable";
  const config = edgeCounterConfig_();
  if (!config) return "unavailable";
  const seen = {};
  const requests = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i] || {};
    const policyId = String(entry.policyId || "");
    const identity = String(entry.identity || "");
    if (!EDGE_COUNTER_POLICY_IDS_[policyId] || !identity || identity.length > 512 || seen[policyId]) {
      return "unavailable";
    }
    seen[policyId] = true;
    const requestId = Utilities.getUuid().replace(/-/g, "").toLowerCase();
    const bucketKey = edgeCounterHmac_("edge-counter-bucket:v1\n" + policyId + "\n" + identity, config.secret);
    requests.push({policyId: policyId, bucketKey: bucketKey, requestId: requestId});
  }
  requests.sort(function(a, b) { return a.policyId < b.policyId ? -1 : (a.policyId > b.policyId ? 1 : 0); });
  const timestamp = String(Date.now());
  const canonical = timestamp + "\n" + requests.map(function(item) {
    return [item.policyId, item.bucketKey, item.requestId].join("\n");
  }).join("\n");
  const signature = edgeCounterHmac_(canonical, config.secret);
  try {
    const response = UrlFetchApp.fetch(config.url, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({timestamp: timestamp, requests: requests, signature: signature}),
      muteHttpExceptions: true,
      followRedirects: false
    });
    const code = response.getResponseCode();
    if (code === 429) return "limited";
    if (code !== 200) return "unavailable";
    const result = JSON.parse(response.getContentText() || "{}");
    return result && result.allowed === true ? "allowed" : "unavailable";
  } catch (err) {
    return "unavailable";
  }
}
function consumeDurableCountersCandidate_(entries) {
  return consumeDurableCountersStatusCandidate_(entries) === "allowed";
}
function consumeDurableCounterCandidate_(policyId, identity) {
  return consumeDurableCountersCandidate_([{policyId: policyId, identity: identity}]);
}

// ============ অ্যাডমিন পাসওয়ার্ড ভুল দেওয়ার সীমা (ব্রুট-ফোর্স ঠেকাতে) ============
// ১৫ মিনিটে ১০ বার ভুল হলে ১৫ মিনিটের জন্য সব অ্যাডমিন রিকোয়েস্ট বন্ধ থাকে।
// গুরুত্বপূর্ণ: এই ফাংশন শুধু আসল পাসওয়ার্ড ভুল দেওয়ার ক্ষেত্রে ডাকা উচিত।
// মেয়াদ-উত্তীর্ণ/অচেনা টোকেন (tk_...) এখানে আসা মানে ব্রুট-ফোর্স চেষ্টা না —
// সেটা authCheckValue_() দিয়ে আগেই আলাদা করে "session expired" হিসেবে ফেরত
// পাঠানো হয়, যাতে ব্যাকগ্রাউন্ড অটো-রিফ্রেশ টাইমারগুলো বারবার এই গণনা না বাড়ায়
// (আগে এই বাগের কারণেই মাঝেমধ্যে পুরো অ্যাডমিন প্যানেল ১৫ মিনিটের জন্য লক হয়ে যেত)।
function adminAuthGuard_(pw) {
  // Always verify a correct password before consulting the shared failure quota.
  // A public attacker must not be able to lock out the legitimate administrator.
  if (pw === getAdminPassword()) return null;
  // Durable Worker counter: 10 wrong attempts per rolling 15 minutes.
  // A quota denial is distinct from bridge/storage unavailability.
  const counterStatus = consumeDurableCountersStatusCandidate_([
    { policyId: "admin_password_failure", identity: "global-admin-password" }
  ]);
  if (counterStatus === "limited") return jsonOut({success: false, error: "locked"});
  if (counterStatus !== "allowed") return jsonOut({success: false, error: "temporarily unavailable"});
  return jsonOut({success: false, error: "wrong password"});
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
  const logLock = LockService.getUserLock();
  let held = false;
  try {
    held = logLock.tryLock(5000);
    if (!held) { Logger.log("AdminActivity log skipped: user lock unavailable"); return false; }
    const sh = getAdminActivitySheet_();
    sh.appendRow([new Date(), String(action || "").slice(0,120), String(details || "").slice(0,1000)]);
    const last = sh.getLastRow();
    if (last > 1001) sh.deleteRows(2, last - 1001);
    return true;
  } catch (e) {
    Logger.log("AdminActivity log failed: " + String(e && e.message || e).slice(0,160));
    return false;
  } finally {
    if (held) try { logLock.releaseLock(); } catch (releaseError) { Logger.log("AdminActivity log lock release failed"); }
  }
}
function getApplicationHistorySheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("ApplicationHistory");
  if (!sh) { sh = ss.insertSheet("ApplicationHistory"); sh.appendRow(["Date","MainRow","AppId","Action","Details"]); }
  return sh;
}
function logApplicationHistory_(mainRow, action, details) {
  const rowNum = Number(mainRow);
  if (!Number.isSafeInteger(rowNum) || rowNum < 2) return false;
  const logLock = LockService.getUserLock();
  let held = false;
  try {
    held = logLock.tryLock(5000);
    if (!held) { Logger.log("ApplicationHistory log skipped: user lock unavailable"); return false; }
    const main = getMainSheet();
    if (rowNum > main.getLastRow()) return false;
    const r = main.getRange(rowNum,1,1,Math.max(20,main.getLastColumn())).getValues()[0];
    const sh = getApplicationHistorySheet_();
    sh.appendRow([new Date(),rowNum,String(r[14]||""),String(action||"").slice(0,120),String(details||"").slice(0,1000)]);
    const last = sh.getLastRow();
    if (last > 5001) sh.deleteRows(2,last-5001);
    return true;
  } catch(e) {
    Logger.log("ApplicationHistory log failed: " + String(e && e.message || e).slice(0,160));
    return false;
  } finally {
    if (held) try { logLock.releaseLock(); } catch (releaseError) { Logger.log("ApplicationHistory log lock release failed"); }
  }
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
  // Dedicated override is accepted only for an explicitly named disposable test folder.
  // Leave BACKUP_RESTORE_TEST_FOLDER_ID unset in the production Apps Script project.
  const testFolderId = PropertiesService.getScriptProperties().getProperty("BACKUP_RESTORE_TEST_FOLDER_ID");
  if (testFolderId) {
    const testFolder = DriveApp.getFolderById(String(testFolderId));
    if (!testFolder || testFolder.getName() !== "BACKUP-RESTORE-TEST-ONLY") {
      throw new Error("নিরাপত্তার জন্য test backup root অবশ্যই BACKUP-RESTORE-TEST-ONLY নামে হতে হবে");
    }
    testFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    return testFolder;
  }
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
  const csvs=[]; const sheetMeta=[]; let fpSrc="", sourceRevision="";
  for(let i=0;i<sheets.length;i++){
    const sh=sheets[i];
    if(!sh){
      csvs.push(null);
      sheetMeta.push({sheet:names[i],available:false,rows:0,columns:0,schemaSha256:null});
      continue;
    }
    const values=sh.getDataRange().getDisplayValues();
    const csv=values.map(function(row){return row.map(csvEscape_).join(',');}).join('\n');
    csvs.push(csv);
    const columns=values.reduce(function(m,row){return Math.max(m,row.length);},0);
    const header=values.length?values[0]:[];
    sheetMeta.push({sheet:names[i],available:true,rows:Math.max(0,values.length-1),columns:columns,
      schemaSha256:backupSha256Hex_(Utilities.newBlob(JSON.stringify(header)).getBytes())});
    // সব শিটের কনটেন্ট fingerprint-এ থাকবে; Visits/AdminActivity বাদ দিলে পুরোনো ডেটা ব্যাকআপে আটকে যেতে পারে।
    fpSrc+=names[i]+":"+csv.length+":"+Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,csv))+"|";
  }
  try {
    const tk0 = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
    if (tk0) {
      const hr = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB_REPO_ + "/commits/HEAD", { headers: { Authorization: "Bearer " + tk0, Accept: "application/vnd.github.sha" }, muteHttpExceptions: true });
      if (hr.getResponseCode()===200) {
        const revision=String(hr.getContentText()||"").trim();
        if (/^[0-9a-f]{40}$/i.test(revision)) { sourceRevision=revision; fpSrc+="gh:"+revision; }
      }
    }
  } catch (eH) {}
  const fp = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,fpSrc));
  const prp = PropertiesService.getScriptProperties();
  const githubTokenForBackup = prp.getProperty("GITHUB_TOKEN");
  const zipRequired = !!githubTokenForBackup;
  const previousZipOk = prp.getProperty("BACKUP_ZIP_OK") === "1";
  if (opts && opts.skipIfSame && prp.getProperty("BACKUP_FP")===fp && (!zipRequired || previousZipOk)) {
    try { prp.setProperty("BACKUP_CHECK_LAST", new Date().toISOString()); } catch (eS) {}
    return {skipped:true,folderName:"",files:[],githubZipIncluded:previousZipOk};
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
  let githubZipIncluded = false, githubZipError = "";
  try {
    const tk = githubTokenForBackup;
    if (tk) {
      const zr = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB_REPO_ + "/zipball", { headers: { Authorization: "Bearer " + tk, Accept: "application/vnd.github+json" }, muteHttpExceptions: true, followRedirects: true });
      if (zr.getResponseCode() === 200) { folder.createFile(zr.getBlob().setName("github-site-files.zip")); files.push("github-site-files.zip"); githubZipIncluded = true; }
      else githubZipError = "GitHub ZIP export HTTP " + zr.getResponseCode();
    }
  } catch (eZ) { githubZipError = String(eZ).slice(0,160); }
  // Manifest সর্বশেষে লেখা হয়: ফাইলের নাম, আকার ও SHA-256 দিয়ে ব্যাকআপ যাচাই করা যাবে।
  try {
    const manifestFiles = [], fit = folder.getFiles();
    while (fit.hasNext()) {
      const mf = fit.next();
      const mb = mf.getBlob().getBytes();
      manifestFiles.push({name:mf.getName(), size:mf.getSize(), sha256:backupSha256Hex_(mb)});
    }
    const missingSheets = names.filter(function(n, i){ return csvs[i] === null; });
    const missingArtifacts = missingSheets.map(function(n){return n+".csv";});
    if (zipRequired && !githubZipIncluded) missingArtifacts.push("github-site-files.zip");
    const manifest = {version:2, created:new Date().toISOString(), backup:folder.getName(),
      requiredCsv:names, missingSheets:missingSheets, sheets:sheetMeta,
      sourceRevision:sourceRevision || null, githubZipRequired:zipRequired,
      githubZipIncluded:githubZipIncluded, githubZipError:githubZipError || null,
      missingArtifacts:missingArtifacts, files:manifestFiles};
    folder.createFile(Utilities.newBlob(JSON.stringify(manifest, null, 2), "application/json", "backup-manifest.json"));
  } catch (manifestErr) {
    logAdminActivity_("backup_manifest_error", String(manifestErr).slice(0,180));
    throw new Error("ব্যাকআপ Manifest তৈরি হয়নি; এই ব্যাকআপ যাচাইকৃত নয়");
  }
  const missingSheetsAfterUpload = names.filter(function(n, i){ return csvs[i] === null; });
  if (missingSheetsAfterUpload.length > 0 || (zipRequired && !githubZipIncluded)) {
    const reasons = [];
    if (missingSheetsAfterUpload.length) reasons.push("শিট অনুপস্থিত: " + missingSheetsAfterUpload.join(", "));
    if (zipRequired && !githubZipIncluded) reasons.push("GitHub ZIP ব্যাকআপ ব্যর্থ: " + (githubZipError || "অজানা ত্রুটি"));
    logAdminActivity_("backup_incomplete", folder.getName() + " / " + reasons.join("; "));
    throw new Error("ব্যাকআপ অসম্পূর্ণ—সফল হিসেবে গণ্য করা হয়নি। " + reasons.join("; "));
  }
  const backupCreatedAt = new Date().toISOString();
  try {
    prp.setProperty("BACKUP_LAST", backupCreatedAt);
    prp.setProperty("BACKUP_ZIP_OK", githubZipIncluded ? "1" : (zipRequired ? "0" : "NO_TOKEN"));
    if (!zipRequired || githubZipIncluded) prp.setProperty("BACKUP_FP", fp);
    else {
      prp.deleteProperty("BACKUP_FP");
      prp.setProperty("BACKUP_ZIP_ERROR", githubZipError || "GitHub ZIP export missing");
    }
  } catch (eB) {}
  logAdminActivity_("backup", "Created " + folder.getName() + (zipRequired && !githubZipIncluded ? " (GitHub ZIP missing; retry required)" : ""));
  return {folderName:folder.getName(),files:files,githubZipIncluded:githubZipIncluded,githubZipError:githubZipError};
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

function findUniquePostRowByStableId_(postSheet, postId) {
  const id = String(postId || "").trim();
  if (!id || id.length > 100 || /^r\d+$/.test(id)) return {success:false,error:"invalid post id"};
  const last = postSheet.getLastRow();
  if (last < 2) return {success:false,error:"not found"};
  const ids = postSheet.getRange(2, 4, last - 1, 1).getValues();
  let found = 0;
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || "").trim() === id) {
      if (found) return {success:false,error:"duplicate post id"};
      found = i + 2;
    }
  }
  return found ? {success:true,row:found} : {success:false,error:"not found"};
}

/**
 * Resolve a post counter target while the caller holds ScriptLock.
 * Read only the stable-ID column, not every column in the Posts sheet.
 * Legacy rN identifiers are accepted only when the corresponding row's ID
 * cell is blank; duplicate stored IDs fail closed.
 */
function findUniquePostCounterRow_(postSheet, postId) {
  const id = String(postId || "").trim();
  if (!id || id.length > 100) return {success:false,error:"invalid post id"};
  const last = postSheet.getLastRow();
  if (last < 2) return {success:false,error:"not found"};
  const ids = postSheet.getRange(2, 4, last - 1, 1).getValues();
  let found = 0;
  for (let i = 0; i < ids.length; i++) {
    const rowIndex = i + 2;
    const storedId = String(ids[i][0] || "").trim();
    const candidate = storedId || ("r" + rowIndex);
    if (candidate === id) {
      if (found) return {success:false,error:"duplicate post id"};
      found = rowIndex;
    }
  }
  return found ? {success:true,row:found} : {success:false,error:"not found"};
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
  const best = Math.max(fromProps, fromSheet);
  // দুটো উৎস অসামঞ্জস্যপূর্ণ হলে দুটোকেই বড় সংখ্যায় মিলিয়ে নেওয়া হচ্ছে, যাতে পরেরবার সরাসরি মিলে যায়
  if (fromProps !== best) setCounter(name, best);
  if (fromSheet !== best) setMetaBackup(name, best);
  return best;
}

// প্রথমবার চালু হওয়ার সময় শীটে যা সত্যিই আছে, শুধু সেটা দিয়েই কাউন্টার শুরু করা হয়
// (কোনো বানানো সংখ্যা নয়) — এরপর থেকে সব বৃদ্ধি বাস্তব ঘটনার ভিত্তিতে হয়।
// Script Property খালি পেলেই সরাসরি শিট রিস্ক্যান করা হয় না — প্রথমে Meta শিট-ব্যাকআপ
// চেক করা হয় (সেটা থাকলে সেটাই আসল ধরা হয়), কারণ প্রপার্টি হারিয়ে গিয়ে থাকলেও
// ব্যাকআপ ঠিকই টিকে থাকে, আর রিস্ক্যান করলে ততক্ষণে ডিলিট হওয়া পুরনো এন্ট্রি বাদ পড়ে যেত।
function initCountersIfNeeded(sheet) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("TOTAL_APPLICATIONS") !== null && props.getProperty("SOLVED_COUNT") !== null) {
    correctHistoricalCountersIfNeeded();
    return;
  }
  const backupTotal = getMetaBackup("TOTAL_APPLICATIONS");
  const backupSolved = getMetaBackup("SOLVED_COUNT");
  if (backupTotal > 0 || backupSolved > 0) {
    if (props.getProperty("TOTAL_APPLICATIONS") === null) props.setProperty("TOTAL_APPLICATIONS", String(backupTotal));
    if (props.getProperty("SOLVED_COUNT") === null) props.setProperty("SOLVED_COUNT", String(backupSolved));
    correctHistoricalCountersIfNeeded();
    return;
  }
  const values = sheet.getDataRange().getValues();
  let total = 0;
  let solved = 0;
  for (let i = 1; i < values.length; i++) {
    if (!values[i][1]) continue;
    total++;
    if (values[i][15] === "\u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8") solved++;
  }
  if (props.getProperty("TOTAL_APPLICATIONS") === null) props.setProperty("TOTAL_APPLICATIONS", String(total));
  if (props.getProperty("SOLVED_COUNT") === null) props.setProperty("SOLVED_COUNT", String(solved));
  setMetaBackup("TOTAL_APPLICATIONS", total);
  setMetaBackup("SOLVED_COUNT", solved);
  correctHistoricalCountersIfNeeded();
}

// ============ পুরনো ইতিহাসের আবেদন/সমাধান সংখ্যা একবারই সংশোধন করে নেওয়া ============
// Script Properties খালি হয়ে যাওয়ায় initCountersIfNeeded() বর্তমান শিট স্ক্যান করে একাধিকবার
// ভুলভাবে কম সংখ্যা বসিয়ে ফেলেছিল (একবার ২/০, তারপর আবার ৮/৬ ডিলিটের পর কমে গিয়ে)।
// ব্যবহারকারীর নিশ্চিত করা প্রকৃত সংখ্যা (৯ আবেদন, ৮ সম্পন্ন) দিয়ে আরেকবার মেঝে ঠিক করে
// দেওয়া হলো — COUNTERS_CORRECTED_V2 ফ্ল্যাগ দিয়ে এটাও যেন শুধু একবারই চলে।
function correctHistoricalCountersIfNeeded() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("COUNTERS_CORRECTED_V1") === null) {
    const currentTotal = getCounter("TOTAL_APPLICATIONS");
    const currentSolved = getCounter("SOLVED_COUNT");
    setCounter("TOTAL_APPLICATIONS", Math.max(currentTotal, 8));
    setCounter("SOLVED_COUNT", Math.max(currentSolved, 6));
    props.setProperty("COUNTERS_CORRECTED_V1", "1");
  }
  if (props.getProperty("COUNTERS_CORRECTED_V2") === null) {
    const currentTotal = getCounter("TOTAL_APPLICATIONS");
    const currentSolved = getCounter("SOLVED_COUNT");
    setCounter("TOTAL_APPLICATIONS", Math.max(currentTotal, 9));
    setCounter("SOLVED_COUNT", Math.max(currentSolved, 8));
    props.setProperty("COUNTERS_CORRECTED_V2", "1");
  }
  // সংশোধনের পর দুই উৎসই (Property ও Meta শিট-ব্যাকআপ) মিলিয়ে রাখা হচ্ছে
  setMetaBackup("TOTAL_APPLICATIONS", getCounter("TOTAL_APPLICATIONS"));
  setMetaBackup("SOLVED_COUNT", getCounter("SOLVED_COUNT"));
}

function markCompletedAt(sheet, rowIndex, status) {
  if (status !== "\u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8") return; // শুধু "সম্পন্ন" স্ট্যাটাসে
  try {
    initCountersIfNeeded(sheet);

    const row = sheet.getRange(rowIndex, 1, 1, COMPLETED_AT_COL).getValues()[0];
    const appId = row[14];
    const submittedAt = row[0];
    const flagName = "SOLVED_FLAG_" + appId;
    const props = PropertiesService.getScriptProperties();

    // একই এন্ট্রি একাধিকবার "সম্পন্ন" করলেও যেন দ্বিতীয়বার গণনা না হয়
    if (appId && !props.getProperty(flagName)) {
      bumpCounter("SOLVED_COUNT", 1);
      if (submittedAt instanceof Date) {
        const diffMs = new Date().getTime() - submittedAt.getTime();
        if (diffMs > 0) {
          bumpCounter("RESPONSE_TOTAL_MS", diffMs);
          bumpCounter("RESPONSE_COUNT", 1);
        }
      }
      props.setProperty(flagName, "1");
    }

    const cell = sheet.getRange(rowIndex, COMPLETED_AT_COL);
    if (!cell.getValue()) {
      cell.setValue(new Date());
    }
  } catch (err) {
    // এই কাজে ব্যর্থ হলেও মূল স্ট্যাটাস আপডেট প্রভাবিত হবে না
  }
}

// ============ নিরাপদ এরর হ্যান্ডলিং র‍্যাপার ============
// বিস্তারিত ত্রুটি শুধু Apps Script execution log-এ থাকবে; পাবলিক রেসপন্সে নয়।
function logUnexpectedError_(where, err) {
  try {
    const message = String(err && err.message ? err.message : err);
    const stack = String(err && err.stack ? err.stack : "");
    console.error("[" + String(where || "request") + "] " + message + (stack ? "\n" + stack : ""));
  } catch (loggingError) {}
}

function hasSensitiveCredentialQuery_(e) {
  const queryParams = (e && e.parameter) ? e.parameter : {};
  const forbiddenQueryKeys = {password: true, newpassword: true, otp: true};
  const queryKeys = Object.keys(queryParams);
  for (let i = 0; i < queryKeys.length; i++) {
    if (forbiddenQueryKeys[String(queryKeys[i]).toLowerCase()]) return true;
  }
  return false;
}

function doPost(e) {
  try {
    // F-04: secrets are forbidden in the URL for POST as well as GET.
    // The admin compatibility shim sends legacy GET parameters in the POST body
    // to the clean SCRIPT_URL, so legitimate shim requests have no secret query.
    if (hasSensitiveCredentialQuery_(e)) {
      return jsonOut({success: false, error: "use_post", message: "Sensitive parameters must be sent in a POST body."});
    }
    return doPost_internal(e);
  } catch (err) {
    logUnexpectedError_("doPost", err);
    return jsonOut({success: false, status: "error", error: "server_error"});
  }
}

function doGet(e) {
  try {
    // F-04: credentials and reset secrets must never be accepted in a URL query.
    // Internal server-to-server helpers call doGet_internal() directly, while
    // the admin frontend transports legacy GET actions through POST {__get:true}.
    if (hasSensitiveCredentialQuery_(e)) {
      return jsonOut({success: false, error: "use_post", message: "Sensitive parameters must be sent in a POST body."});
    }
    return doGet_internal(e);
  } catch (err) {
    logUnexpectedError_("doGet", err);
    return jsonOut({success: false, error: "server_error"});
  }
}

// ============ সিকিউরিটি হেল্পার: সই-করা ক্যাপচা টোকেন / গ্লোবাল রেট-লিমিট / মেইল কোটা ============
// ক্যাপচা: সার্ভার প্রশ্ন (a+b) বানিয়ে HMAC দিয়ে সই করে টোকেন দেয়। জমা দেওয়ার সময় টোকেন+উত্তর যাচাই হয়,
// টোকেনের মেয়াদ ৬ ঘণ্টা এবং একবার ব্যবহার হলে আর চলে না। ক্লায়েন্ট নিজের ইচ্ছেমতো a/b পাঠিয়ে পার পাবে না।
// CAPTCHA_SECRET প্রথমবার নিজে নিজে Script Properties-এ তৈরি হয় — আলাদা কিছু সেট করতে হবে না।
function captchaSecret_() {
  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty("CAPTCHA_SECRET");
  if (!sec) {
    sec = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("CAPTCHA_SECRET", sec);
  }
  return sec;
}
function captchaSign_(payload) {
  const raw = Utilities.computeHmacSha256Signature(payload, captchaSecret_());
  return raw.map(function(b) { const n = b < 0 ? b + 256 : b; return (n < 16 ? "0" : "") + n.toString(16); }).join("").slice(0, 32);
}
function captchaDigit_() {
  return 1 + (parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 6), 16) % 8);
}
function issueCaptcha_() {
  const a = captchaDigit_(), b = captchaDigit_();
  const nonce = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  const payload = a + "." + b + "." + Date.now() + "." + nonce;
  return {success: true, a: a, b: b, token: payload + "." + captchaSign_(payload)};
}
// শুধু যাচাই করে (ব্যবহার-চিহ্ন বসায় না); সফলভাবে কাজ এগোলে consumeCaptcha_ ডাকা হয়
function checkCaptcha_(data) {
  const token = String(data.captchaToken || "");
  if (!token) {
    // Legacy challenge bypass remains disabled unless the explicit compatibility property is enabled.
    if (PropertiesService.getScriptProperties().getProperty("CAPTCHA_LEGACY") === "on") {
      const aText = String(data.captchaA == null ? "" : data.captchaA).trim();
      const bText = String(data.captchaB == null ? "" : data.captchaB).trim();
      const answerText = String(data.captchaAns == null ? "" : data.captchaAns).trim();
      if (!/^\d{1,2}$/.test(aText) || !/^\d{1,2}$/.test(bText) || !/^\d{1,2}$/.test(answerText)) return false;
      const a = Number(aText), b = Number(bText);
      return a > 0 && b > 0 && Number(answerText) === a + b;
    }
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 5 || !/^[a-f0-9]{16}$/.test(parts[3])) return false;
  if (captchaSign_(parts.slice(0, 4).join(".")) !== parts[4]) return false;
  const a = parseInt(parts[0], 10), b = parseInt(parts[1], 10), ts = parseInt(parts[2], 10);
  if (!(a > 0 && b > 0 && ts > 0)) return false;
  const age = Date.now() - ts;
  if (age > 6 * 3600 * 1000 || age < -60000) return false;
  const answerText = String(data.captchaAns == null ? "" : data.captchaAns).trim();
  if (!/^\d{1,2}$/.test(answerText) || Number(answerText) !== a + b) return false;
  // Replay protection is handled atomically by the SQLite Durable Object in consumeCaptcha_.
  return true;
}

function consumeCaptchaDurably_(nonce) {
  const props = PropertiesService.getScriptProperties();
  const endpoint = props.getProperty("EDGE_CAPTCHA_CONSUME_URL");
  const secret = props.getProperty("EDGE_HMAC_SECRET");
  if (!endpoint || endpoint.indexOf("https://") !== 0 ||
      !secret || String(secret).length < 32 || !/^[a-f0-9]{16}$/.test(String(nonce))) return false;
  const timestamp = String(Date.now());
  const rawSignature = Utilities.computeHmacSha256Signature(
    timestamp + String.fromCharCode(10) + String(nonce), String(secret), Utilities.Charset.UTF_8
  );
  const signature = rawSignature.map(function(b) {
    const n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
  try {
    const response = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({timestamp:timestamp, nonce:String(nonce), signature:signature}),
      muteHttpExceptions: true,
      followRedirects: false
    });
    if (response.getResponseCode() !== 200) return false;
    const result = JSON.parse(response.getContentText() || "{}");
    return !!(result && result.consumed === true);
  } catch (err) {
    return false;
  }
}

function consumeCaptcha_(data) {
  const parts = String(data.captchaToken || "").split(".");
  if (parts.length !== 5 || !/^[a-f0-9]{16}$/.test(parts[3])) return false;
  return consumeCaptchaDurably_(parts[3]);
}

// Durable Object consumption is atomic, so this path no longer holds the
// project-wide ScriptLock while performing a network call.
function verifyAndConsumeCaptcha_(data) {
  try {
    if (!checkCaptcha_(data)) return false;
    return consumeCaptcha_(data);
  } catch (err) {
    return false;
  }
}
// সাধারণ/public ট্রাফিকের best-effort rate limit। এখানে ScriptLock ব্যবহার করা হয় না,
 // কারণ ScriptLock পুরো Apps Script project-এর সব execution-এ shared; প্রতিটি page view,
 // click বা visit-এ lock নিলে স্বাভাবিক ট্রাফিকও আটকে যেতে পারে। Cache counter-এ একই
 // মুহূর্তের অনুরোধে সামান্য race হতে পারে—তাই এটি একমাত্র security control নয়।
 // CAPTCHA challenge-এর জন্য আলাদা lock-protected rolling-window reservation ব্যবহৃত হয়।
function reserveCaptchaIssue_() {
  // Candidate migration: global 120-per-60-second policy is enforced atomically
  // by the Worker Durable Object. No CacheService fallback; unavailable = deny.
  return consumeDurableCounterCandidate_("captcha_issue", "global");
}
function globalRateLimited_(name, max, windowSec, failClosed) {
  // All current callers are mapped to fixed Worker policies. Dynamic identities
  // (status IDs / visit IDs) remain local and are HMAC-pseudonymized by bridge.
  const key = String(name || "");
  const policies = {
    registration: { id: "registration_global", max: 60, window: 3600, closed: true, identity: "global" },
    review: { id: "review", max: 10, window: 3600, closed: false, identity: "global" },
    reviewmail: { id: "review_mail", max: 10, window: 3600, closed: true, identity: "global" },
    postview: { id: "post_view", max: 200, window: 60, closed: false, identity: "global" },
    postclick: { id: "post_click", max: 200, window: 60, closed: false, identity: "global" },
    askqmail: { id: "question_mail", max: 5, window: 3600, closed: true, identity: "global" },
    comment: { id: "comment", max: 30, window: 600, closed: true, identity: "global" },
    commentmail: { id: "comment_mail", max: 10, window: 3600, closed: true, identity: "global" },
    applicantmail: { id: "applicant_mail", max: 30, window: 3600, closed: true, identity: "global" },
    confirm_subscription: { id: "subscription_confirmation", max: 12, window: 60, closed: true, identity: "global" },
    subscribe: { id: "subscribe", max: 30, window: 3600, closed: true, identity: "global" },
    search_report_force_refresh: { id: "search_report_refresh", max: 1, window: 600, closed: true, identity: "global" },
    visit: { id: "visit", max: 150, window: 60, closed: false, identity: "global" }
  };
  let policy = policies[key];
  if (!policy && key.indexOf("status_") === 0) {
    policy = { id: "status_lookup", max: 10, window: 60, closed: true, identity: key.slice(7) };
  }
  if (!policy && key.indexOf("visit_duration_") === 0) {
    policy = { id: "visit_duration", max: 8, window: 60, closed: true, identity: key.slice(15) };
  }
  // Unknown or mismatched callers never choose their own limit or window.
  if (!policy) return true;
  if (Number(max) !== policy.max || Number(windowSec) !== policy.window ||
      !policy.identity || policy.identity.length > 512) return policy.closed || !!failClosed;
  const status = consumeDurableCountersStatusCandidate_([
    { policyId: policy.id, identity: policy.identity }
  ]);
  if (status === "limited") return true;
  if (status === "allowed") return false;
  // Preserve each endpoint's previous fail-open/fail-closed outage behavior.
  return policy.closed || !!failClosed;
}
// Per phone/email registration quota is enforced by the durable Worker counter.
// Raw identity stays in Apps Script and is HMAC-pseudonymized by the bridge.
function reserveRegistrationIdentityAttempt_(phone, email) {
  // Candidate migration: durable Worker counter, no CacheService fallback.
  // Raw identity remains in Apps Script and is HMAC-pseudonymized by the bridge.
  return consumeDurableCounterCandidate_(
    "registration_identity",
    String(phone || "") + "|" + String(email || "")
  );
}// রশিদ পুনরুদ্ধারে একসাথে বহু অনুরোধ এলে rate-limit যেন race condition-এ পাশ কাটানো না যায়।
// প্রতি আবেদন নম্বরে ঘণ্টায় সর্বোচ্চ ৫টি চেষ্টা এবং সব রশিদ মিলিয়ে ঘণ্টায় সর্বোচ্চ ৬০টি চেষ্টা।
// Lock/Cache ব্যর্থ হলে নিরাপত্তার জন্য অনুরোধ অনুমোদন না করে বন্ধ রাখা হয়।
function reserveReceiptAttempt_(appId) {
  // Both global (60/hour) and per-application (5/hour) limits are consumed
  // in one atomic Durable Object batch. Unavailable = deny; no cache fallback.
  const id = String(appId || "").trim();
  if (!id || id.length > 128) return false;
  return consumeDurableCountersCandidate_([
    { policyId: "receipt_global", identity: "global" },
    { policyId: "receipt_application", identity: id }
  ]);
}
// দৈনিক মেইল কোটা প্রায় শেষ হলে অপ্রয়োজনীয় মেইল বন্ধ রাখা হয়, যাতে পাসওয়ার্ড-রিসেট কোডের জন্য কোটা বাকি থাকে
function mailQuotaOk_(reserve) {
  try { return MailApp.getRemainingDailyQuota() > (reserve || 20); } catch (err) { return false; }
}
// ============ পেমেন্ট যাচাই ইমেইল: durable outbox ============
const PAYMENT_EMAIL_OUTBOX_HEADERS_ = ["EventKey","AppId","Recipient","ApplicantName","CreatedAt","State","Attempts","NextAttemptAt","LastError","SentAt"];
function getPaymentEmailOutboxSheet_() {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  let sh=ss.getSheetByName("PaymentEmailOutbox");
  if(!sh){
    sh=ss.insertSheet("PaymentEmailOutbox");
    sh.getRange(1,1,1,PAYMENT_EMAIL_OUTBOX_HEADERS_.length).setValues([PAYMENT_EMAIL_OUTBOX_HEADERS_]);
    sh.setFrozenRows(1);
  } else {
    const h=sh.getRange(1,1,1,PAYMENT_EMAIL_OUTBOX_HEADERS_.length).getDisplayValues()[0];
    if(PAYMENT_EMAIL_OUTBOX_HEADERS_.some(function(v,i){return String(h[i]||"")!==v;})) throw new Error("PaymentEmailOutbox header mismatch");
  }
  return sh;
}
function ensurePaymentEmailOutboxTrigger_() {
  const ts=ScriptApp.getProjectTriggers();
  for(let i=0;i<ts.length;i++) if(ts[i].getHandlerFunction()==="processPaymentEmailOutbox_") return true;
  ScriptApp.newTrigger("processPaymentEmailOutbox_").timeBased().everyMinutes(15).create();
  return true;
}
function enqueuePaymentVerifiedEmail_(appId) {
  const id=String(appId||"").trim();
  if(!id) return {queued:false,error:"missing_app_id"};
  const lock=LockService.getScriptLock(); let held=false;
  try {
    lock.waitLock(15000); held=true;
    const main=getMainSheet(), found=findUniqueMainApplicationRowById_(main,id);
    if(!found.success) return {queued:false,error:"application_not_found"};
    const data=main.getRange(found.row,1,1,22).getValues()[0];
    if(String(data[21]||"").trim()!=="ভেরিফাইড") return {queued:false,error:"payment_not_verified"};
    const recipient=String(data[5]||"").trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) return {queued:false,error:"invalid_recipient"};
    const sh=getPaymentEmailOutboxSheet_(), last=sh.getLastRow(), key="payment-verified:"+id;
    if(last>1){
      const rows=sh.getRange(2,1,last-1,6).getValues();
      for(let i=0;i<rows.length;i++) if(String(rows[i][0])===key){
        const state=String(rows[i][5]||"");
        if(state==="SENT"||state==="PENDING"||state==="SENDING"){ensurePaymentEmailOutboxTrigger_();return {queued:true,existing:true,state:state};}
        return {queued:false,error:"notification_dead"};
      }
    }
    sh.appendRow([key,id,recipient,String(data[1]||""),new Date(),"PENDING",0,new Date(),"",""]);
    ensurePaymentEmailOutboxTrigger_();
    return {queued:true,existing:false,state:"PENDING"};
  } catch(err) {
    try{logAdminActivity_("payment_email_enqueue_error",String(err&&err.message||err).slice(0,180));}catch(_){}
    return {queued:false,error:"queue_unavailable"};
  } finally {if(held)try{lock.releaseLock();}catch(_){}}
}
function processPaymentEmailOutbox_() {
  let claim=null;
  const lock=LockService.getScriptLock(); let held=false;
  try {
    lock.waitLock(15000); held=true;
    const sh=getPaymentEmailOutboxSheet_(), last=sh.getLastRow(), now=Date.now();
    if(last<2)return;
    const rows=sh.getRange(2,1,last-1,10).getValues();
    for(let i=0;i<rows.length;i++){
      const state=String(rows[i][5]||"");
      const stamp=rows[i][7] instanceof Date?rows[i][7].getTime():new Date(rows[i][7]).getTime();
      if(state==="SENDING"&&isFinite(stamp)&&now-stamp>15*60*1000){
        sh.getRange(i+2,6).setValue("PENDING");
        sh.getRange(i+2,8).setValue(new Date(now));
      }
    }
    for(let i=0;i<rows.length;i++){
      const r=rows[i], state=String(r[5]||"");
      const due=r[7] instanceof Date?r[7].getTime():new Date(r[7]).getTime();
      if(state!=="PENDING"||(isFinite(due)&&due>now))continue;
      if(!mailQuotaOk_(30))return;
      const attempts=Math.max(0,Number(r[6])||0)+1;
      sh.getRange(i+2,6,1,3).setValues([["SENDING",attempts,new Date(now)]]);
      claim={eventKey:String(r[0]),appId:String(r[1]),recipient:String(r[2]),name:String(r[3]),attempts:attempts};
      break;
    }
  } catch(err) {
    try{logAdminActivity_("payment_email_claim_error",String(err&&err.message||err).slice(0,180));}catch(_){}
    return;
  } finally {if(held)try{lock.releaseLock();}catch(_){}}
  if(!claim)return;
  let outcome="sent", errorText="";
  try {
    const main=getMainSheet(), found=findUniqueMainApplicationRowById_(main,claim.appId);
    if(!found.success||String(main.getRange(found.row,22).getValue()||"").trim()!=="ভেরিফাইড")outcome="cancelled";
    else MailApp.sendEmail(claim.recipient,
      "আপনার আবেদনের পেমেন্ট যাচাই হয়েছে — "+claim.appId,
      "প্রিয় "+claim.name+",\n\nআপনার আবেদনের পেমেন্ট যাচাই হয়েছে। আবেদনটি এখন আমাদের কাজের তালিকায় আছে।\n\n"+
      "আবেদন নম্বর: "+claim.appId+"\n\nআবেদনের অবস্থা যেকোনো সময় দেখতে: "+SITE_URL+"\n"+
      "দ্রুত যোগাযোগের জন্য হোয়াটসঅ্যাপ: 01764324313\n\nধন্যবাদ,\nমোঃ আলামিন ইসলাম");
  } catch(err){outcome="failed";errorText=String(err&&err.message||err).slice(0,300);}
  const finish=LockService.getScriptLock();let finishHeld=false;
  try {
    finish.waitLock(15000);finishHeld=true;
    const sh=getPaymentEmailOutboxSheet_(),last=sh.getLastRow();
    if(last<2)return;
    const keys=sh.getRange(2,1,last-1,1).getDisplayValues();
    let row=0;for(let i=0;i<keys.length;i++)if(String(keys[i][0])===claim.eventKey){row=i+2;break;}
    if(!row)return;
    if(outcome==="sent"){
      sh.getRange(row,6).setValue("SENT");sh.getRange(row,9).clearContent();sh.getRange(row,10).setValue(new Date());
    }else if(outcome==="cancelled"){
      sh.getRange(row,6).setValue("DEAD");sh.getRange(row,9).setValue("payment no longer verified");
    }else{
      const dead=claim.attempts>=5;
      const delay=Math.min(6*60*60*1000,Math.pow(2,claim.attempts-1)*5*60*1000);
      sh.getRange(row,6,1,4).setValues([[dead?"DEAD":"PENDING",claim.attempts,new Date(Date.now()+delay),errorText]]);
    }
  }catch(err){
    // A crash after MailApp accepts the message but before SENT is saved can cause a duplicate after lease recovery.
    try{logAdminActivity_("payment_email_finish_error",String(err&&err.message||err).slice(0,180));}catch(_){}
  }finally{if(finishHeld)try{finish.releaseLock();}catch(_){}}
}

// আবেদন স্ট্যাটাসে পুরো নাম না দেখিয়ে আংশিক ঢাকা (প্রথম শব্দ পুরো, বাকি শব্দের শুধু প্রথম অক্ষর)
function maskName_(v) {
  const s = String(v == null ? "" : v).trim();
  if (!s) return "";
  const words = s.split(/\s+/);
  if (words.length === 1) {
    const ch = Array.from(words[0]);
    return ch.length <= 2 ? words[0] : ch.slice(0, 2).join("") + "***";
  }
  return words.map(function (w, i) {
    if (i === 0) return w;
    const ch = Array.from(w);
    return ch[0] + (ch.length > 1 ? "***" : "");
  }).join(" ");
}
function normalizeIdLink_(v) {
  const t = String(v == null ? "" : v).trim().slice(0, 300);
  return /^\s*(javascript|data|vbscript|file):/i.test(t) ? "" : t;
}
function stripMarkup_(v, max) {
  return String(v == null ? "" : v).replace(/[<>"'`]/g, "").trim().slice(0, max);
}
function sniffImageType_(bytes) {
  function h(i) { return i < bytes.length ? (bytes[i] + 256) % 256 : -1; }
  if (h(0) === 0xFF && h(1) === 0xD8 && h(2) === 0xFF) return "image/jpeg";
  if (h(0) === 0x89 && h(1) === 0x50 && h(2) === 0x4E && h(3) === 0x47) return "image/png";
  if (h(0) === 0x47 && h(1) === 0x49 && h(2) === 0x46 && h(3) === 0x38) return "image/gif";
  if (h(0) === 0x52 && h(1) === 0x49 && h(2) === 0x46 && h(3) === 0x46 && h(8) === 0x57 && h(9) === 0x45 && h(10) === 0x42 && h(11) === 0x50) return "image/webp";
  return "";
}

// ============ Trash/Restore + Apps + অ্যাপ আইডি সহায়ক ফাংশন ============
const ISO_DATE_RE_ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
function reviveTrashPayload_(arr) {
  return arr.map(function(v) {
    if (typeof v === "string" && ISO_DATE_RE_.test(v)) {
      const d = new Date(v);
      return isNaN(d.getTime()) ? v : d;
    }
    return v;
  });
}
function moveToTrash_(type, originalRow, rowValues) {
  // আগে Trash-এ লেখা হয়; লিখতে ব্যর্থ হলে এক্সেপশন যায় এবং মূল row মোছা হয় না
  getTrashSheet_().appendRow([new Date(), type, originalRow, JSON.stringify(rowValues)]);
}
function isAppHidden_(v) { return v === true || String(v).toLowerCase() === "true" || String(v) === "1"; }

// ============ অ্যাপ শেয়ার পেজ: সোশ্যাল মিডিয়ায় অ্যাপের নাম ও ছবির প্রিভিউ দেখানোর জন্য ============
function renderAppSEOPage_(appId) {
  const sh = getAppsSheet_();
  const vals = sh.getDataRange().getValues();
  let found = null;
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0]) === String(appId) && !isAppHidden_(vals[i][9])) { found = vals[i]; break; }
  }
  if (!found) {
    return HtmlService.createHtmlOutput('<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=' + escapeForHtmlAttr(SITE_URL) + '"><title>লিংক পাওয়া যায়নি</title></head><body>লিংক পাওয়া যায়নি — <a target="_top" href="' + escapeForHtmlAttr(SITE_URL) + '">হোমপেজে যান</a></body></html>');
  }
  const destUrl = SITE_URL + "?app=" + encodeURIComponent(appId);
  const title = stripHtmlForSEO(found[1]) + (found[2] ? " v" + String(found[2]).replace(/^v/i, "") : "");
  const description = (stripHtmlForSEO(found[5]) || "ডাউনলোড ও দরকারি লিংক — সোশ্যাল মিডিয়া সমস্যা সমাধান সেবা").slice(0, 160);
  const icon = /^https?:\/\//i.test(String(found[4] || "")) ? String(found[4]) : "";
  const imageUrl = icon ? toThumbnailUrl(icon) : (SITE_URL + "profile.jpg");
  const html =
    '<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeForHtmlAttr(title) + '</title>' +
    '<meta name="description" content="' + escapeForHtmlAttr(description) + '">' +
    '<meta name="robots" content="noindex">' +
    '<link rel="canonical" href="' + escapeForHtmlAttr(destUrl) + '">' +
    '<meta property="og:type" content="website">' +
    '<meta property="og:title" content="' + escapeForHtmlAttr(title) + '">' +
    '<meta property="og:description" content="' + escapeForHtmlAttr(description) + '">' +
    '<meta property="og:image" content="' + escapeForHtmlAttr(imageUrl) + '">' +
    '<meta property="og:url" content="' + escapeForHtmlAttr(destUrl) + '">' +
    '<meta name="twitter:card" content="summary">' +
    '<meta name="twitter:title" content="' + escapeForHtmlAttr(title) + '">' +
    '<meta name="twitter:description" content="' + escapeForHtmlAttr(description) + '">' +
    '<meta name="twitter:image" content="' + escapeForHtmlAttr(imageUrl) + '">' +
    '<base target="_top">' +
    '<script>try{window.top.location.replace(' + JSON.stringify(destUrl) + ');}catch(e){}</' + 'script>' +
    '</head><body style="font-family:sans-serif; text-align:center; padding:40px 16px;">' +
    '<p style="font-size:18px;">' + escapeForHtmlAttr(title) + '</p>' +
    '<p><a target="_top" href="' + escapeForHtmlAttr(destUrl) + '" style="display:inline-block;padding:14px 28px;background:#1F3B2C;color:#fff;border-radius:8px;text-decoration:none;font-size:18px;">ডাউনলোড পেজ খুলুন</a></p>' +
    '</body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title);
}

// ============ snapshot.json স্বয়ংক্রিয়ভাবে GitHub-এ আপডেট ============
const GITHUB_REPO_ = "alamingazi533/alamingazi533.github.io";
function buildSnapshotJson_() {
  const get = function (action) {
    const out = doGet_internal({ parameter: { action: action } });
    return JSON.parse(out.getContent());
  };
  const pd = get("getPosts");
  if (!pd || !pd.success || !Array.isArray(pd.posts)) throw new Error("posts failed");
  const snap = { success: true, generated: new Date().toISOString(), posts: pd.posts };
  try {
    const hd = get("getHomeData");
    if (hd && hd.success) snap.home = { stats: hd.stats, reviews: hd.reviews };
  } catch (err) {}
  return JSON.stringify(snap);
}
function publishSnapshotToGithub_() {
  const token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  if (!token) return { ok: false, error: "no token" };
  const body = buildSnapshotJson_();
  const api = "https://api.github.com/repos/" + GITHUB_REPO_ + "/contents/snapshot.json";
  const headers = { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  let sha = "";
  const g = UrlFetchApp.fetch(api, { method: "get", headers: headers, muteHttpExceptions: true });
  if (g.getResponseCode() === 200) sha = JSON.parse(g.getContentText()).sha || "";
  else if (g.getResponseCode() !== 404) return { ok: false, error: "GitHub read " + g.getResponseCode() };
  const payload = { message: "Auto-update snapshot.json", content: Utilities.base64Encode(Utilities.newBlob(body).getBytes()) };
  if (sha) payload.sha = sha;
  const r = UrlFetchApp.fetch(api, { method: "put", headers: headers, contentType: "application/json", payload: JSON.stringify(payload), muteHttpExceptions: true });
  const code = r.getResponseCode();
  if (code === 200 || code === 201) {
    PropertiesService.getScriptProperties().setProperty("SNAPSHOT_LAST", new Date().toISOString());
    return { ok: true };
  }
  return { ok: false, error: "GitHub " + code };
}

// ============ প্রতিটি পোস্টের আলাদা HTML পেজ GitHub-এ স্বয়ংক্রিয়ভাবে তৈরি/আপডেট (Google ইনডেক্সের জন্য) ============
// ===== STATIC_PAGES_BEGIN (Google ইনডেক্সের জন্য প্রতিটি পোস্টের আলাদা HTML পেজ; Node ও Apps Script দুই জায়গাতেই চলে) =====
var SG_SITE = "https://alamingazi533.github.io/";
var SG_BRAND = "সোশ্যাল মিডিয়া সমস্যা সমাধান সেবা";
var SG_WA = "8801764324313";
var SG_MIN_CHARS = 300;

function sgEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function sgStrip(s) {
  return String(s || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/^[-•]\s+/gm, "")
    .replace(/[​‌‍﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
function sgSlug(post) { return String(post.id).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toLowerCase(); }
function sgUrl(post) { return SG_SITE + "p/" + sgSlug(post) + ".html"; }
// তারিখ ঠিক করা: "09/09/2026" ঠিকই থাকে; "Wed Sep 09 2026 17:12:55 GMT+0600 (...)" এর মতো কাঁচা তারিখ হলে dd/MM/yyyy করে দেয়
function sgNiceDate(d) {
  var t = String(d || "").trim();
  if (!t) return "";
  if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(t)) return t;
  var dt = new Date(t);
  if (isNaN(dt.getTime())) return "";
  return Utilities.formatDate(dt, "Asia/Dhaka", "dd/MM/yyyy");
}
function sgIso(d) {
  var m = sgNiceDate(d).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return "";
  return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
}
function sgSafeUrl(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : ""; }
var SG_BRAND_EN = "Social Media Help";
// ভাষা শনাক্ত: শিরোনামে বাংলা অক্ষর নেই এবং লেখায় ১০%-এর কম বাংলা হলে ইংরেজি পোস্ট
function sgIsEn(p) {
  var tt = String(p && p.title || ""), cc = sgStrip(p && p.content || "");
  var bnT = (tt.match(/[\u0980-\u09FF]/g) || []).length;
  if (bnT > 0) return false;
  var bnC = (cc.match(/[\u0980-\u09FF]/g) || []).length;
  var lat = (cc.match(/[A-Za-z]/g) || []).length;
  return lat > 80 && bnC / Math.max(1, bnC + lat) < 0.1;
}
function sgEligible(posts) {
  var seen = {}, out = [];
  (posts || []).forEach(function (p) {
    if (!p || !p.id || !p.title) return;
    if (sgStrip(p.content).length < SG_MIN_CHARS) return; // খুব ছোট পোস্ট ইনডেক্সে দেওয়া হয় না
    var key = sgStrip(p.title) + "|" + sgStrip(p.content).slice(0, 200);
    if (seen[key]) return; // একই পোস্ট দুইবার থাকলে একটাই
    seen[key] = 1;
    out.push(p);
  });
  return out;
}
function sgInline(t) {
  return sgEsc(t).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/(?<!!)\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*|\?[^\s)]*)\)/g, '<a href="$2" rel="noopener">$1</a>');
}
function sgRenderContent(content) {
  var lines = String(content || "").replace(/\r/g, "").split("\n");
  var html = "", para = [], list = [], h2n = 0;
  function flushPara() { if (para.length) { html += "<p>" + sgInline(para.join(" ")) + "</p>"; para = []; } }
  function flushList() { if (list.length) { html += "<ul>" + list.map(function (x) { return "<li>" + sgInline(x) + "</li>"; }).join("") + "</ul>"; list = []; } }
  lines.forEach(function (raw) {
    var l = raw.trim();
    var img = l.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/);
    if (!l) { flushPara(); flushList(); return; }
    if (img) {
      flushPara(); flushList();
      html += '<figure><img src="' + sgEsc(img[2]) + '" alt="' + sgEsc(img[1] || "") + '" loading="lazy" decoding="async">' + (img[1] ? "<figcaption>" + sgEsc(img[1]) + "</figcaption>" : "") + "</figure>";
      return;
    }
    if (/^##\s+/.test(l)) { flushPara(); flushList(); h2n++; html += '<h2 id="s' + h2n + '">' + sgInline(l.replace(/^##\s+/, "")) + "</h2>"; return; }
    if (/^[-•]\s+/.test(l)) { flushPara(); list.push(l.replace(/^[-•]\s+/, "")); return; }
    flushList(); para.push(l);
  });
  flushPara(); flushList();
  return html;
}
// "প্রশ্ন: ... উত্তর: ..." লাইন থেকে FAQ ডেটা (গুগলের জন্য FAQPage স্কিমা)
function sgFaq(content) {
  var lines = String(content || "").replace(/\r/g, "").split("\n"), out = [], q = null, a = null, m;
  function push() { if (q && a) out.push({ q: q, a: a }); q = null; a = null; }
  lines.forEach(function (l) {
    l = l.trim();
    if ((m = l.match(/^(?:\*\*)?(?:প্রশ্ন|Question|Q)\s*[:：]\s*(.+)$/i))) { push(); q = m[1].replace(/\*\*/g, "").trim(); a = null; }
    else if (q && a === null && (m = l.match(/^(?:\*\*)?(?:উত্তর|Answer|A)\s*[:：]\s*(.+)$/i))) { a = m[1].replace(/\*\*/g, "").trim(); }
    else if (q && a !== null && l && !/^##/.test(l)) { a += " " + l.replace(/\*\*/g, ""); }
    else if (!l) { if (q && a) push(); }
  });
  push();
  return out.slice(0, 10);
}
function sgFaqLd(content) {
  var f = sgFaq(content);
  if (f.length < 2) return "";
  return '<script type="application/ld+json">' + JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: f.map(function (x) { return { "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } }; }) }).replace(/</g, "\\u003c") + "</" + "script>";
}
// সূচিপত্র: ৩টা বা বেশি "## " শিরোনাম থাকলেই দেখায়
function sgToc(content, en) {
  var hs = [];
  String(content || "").replace(/\r/g, "").split("\n").forEach(function (l) { l = l.trim(); if (/^##\s+/.test(l)) hs.push(l.replace(/^##\s+/, "").replace(/\*\*/g, "")); });
  if (hs.length < 3) return "";
  return '<nav class="toc"><b>' + (en ? "In this article" : "এই লেখায় যা আছে") + "</b><ol>" + hs.map(function (h, i) { return '<li><a href="#s' + (i + 1) + '">' + sgEsc(h) + "</a></li>"; }).join("") + "</ol></nav>";
}
// শেয়ার বাটন + "কাজে লেগেছে?" + লেখকের পরিচিতি (বাংলা ও ইংরেজি পোস্ট পেজে)
function sgPostExtras(post, title, url, en) {
  var u = encodeURIComponent(url), t = encodeURIComponent(title);
  var edgeQuestionUrl = PropertiesService.getScriptProperties().getProperty("EDGE_QUESTION_URL") || "";
  var pid = JSON.stringify(String(post.id || "")).replace(/</g, "\\u003c");
  var share = '<div class="sharebar"><span>' + (en ? "Share:" : "শেয়ার করুন:") + '</span>' +
    '<a class="sb wa" href="https://wa.me/?text=' + t + "%20" + u + '" target="_blank" rel="noopener">WhatsApp</a>' +
    '<a class="sb fb" href="https://www.facebook.com/sharer/sharer.php?u=' + u + '" target="_blank" rel="noopener">Facebook</a>' +
    '<button type="button" class="sb cp" id="sgCopy">' + (en ? "Copy link" : "লিংক কপি") + "</button></div>";
  var helpful = '<div class="helpful"><span>' + (en ? "Was this article helpful?" : "এই লেখাটি কি কাজে লেগেছে?") + '</span>' +
    '<button type="button" id="sgYes">👍 ' + (en ? "Yes" : "হ্যাঁ") + '</button><button type="button" id="sgNo">👎 ' + (en ? "No" : "না") + '</button><em id="sgThanks"></em></div>';
  var author = '<div class="author"><img src="' + SG_SITE + 'profile.jpg" alt="" width="64" height="64" loading="lazy" decoding="async"><div><b>' +
    '<a href="' + SG_SITE + 'author.html" style="color:inherit;text-decoration:none">' + (en ? "Md Alamin Islam" : "মোঃ আলামিন ইসলাম") + "</a></b><br><small>" +
    (en ? "Helping people with Facebook, Instagram, TikTok and YouTube account problems from Keshabpur, Jessore, Bangladesh." : "কেশবপুর, যশোর থেকে ফেসবুক, ইনস্টাগ্রাম, টিকটক ও ইউটিউব অ্যাকাউন্টের সমস্যায় মানুষকে সাহায্য করছি।") + "</small></div></div>";
  var ask = '<details class="ask"><summary>' + (en ? "❓ Have a question? Ask here" : "❓ আপনার প্রশ্ন আছে? এখানে লিখুন") + '</summary>' +
    '<textarea id="sgQ" aria-label="' + (en ? "Write your question" : "আপনার প্রশ্ন লিখুন") + '" maxlength="600" rows="3" placeholder="' + (en ? "Write your question (at least 10 characters)" : "আপনার প্রশ্ন লিখুন (কমপক্ষে ১০ অক্ষর)") + '"></textarea>' +
    '<input id="sgQc" aria-label="' + (en ? "WhatsApp or email (optional)" : "WhatsApp বা ইমেইল (ঐচ্ছিক)") + '" maxlength="100" placeholder="' + (en ? "WhatsApp or email (optional)" : "WhatsApp বা ইমেইল (ঐচ্ছিক)") + '">' +
    '<input id="sgQh" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">' +
    '<button type="button" id="sgQs">' + (en ? "Send" : "পাঠান") + '</button><em id="sgQm"></em>' +
    '<small>' + (en ? "Do not write passwords, OTP or login codes." : "পাসওয়ার্ড, OTP বা লগইন কোড এখানে লিখবেন না।") + '</small></details>';
  var qThanks = en ? "Thank you! We received your question." : "ধন্যবাদ! আপনার প্রশ্ন পেয়েছি।";
  var qShort = en ? "Please write at least 10 characters." : "কমপক্ষে ১০ অক্ষর লিখুন।";
  var qLimit = en ? "Too many questions today. Please try later." : "আজ অনেক প্রশ্ন পাঠানো হয়েছে, পরে চেষ্টা করুন।";
  var ptitle = JSON.stringify(String(title || "")).replace(/</g, "\\u003c");
  var thanks = en ? "Thank you for your feedback!" : "ধন্যবাদ, আপনার মতামত জানালেন!";
  var copied = en ? "Copied!" : "কপি হয়েছে!";
  var script = "<script>(function(){var id=" + pid + ",SU='https://script.google.com/macros/s/AKfycbw2FzjW0j1KP9rGUtiRO73WcUWXvajeSej5yVfBN0aH7gj7cfJRirwgX6DlyrAKxb3U/exec',EQ=" + JSON.stringify(edgeQuestionUrl).replace(/</g, "\\u003c") + ";" +
    "function $(i){return document.getElementById(i)}" +
    "var c=$('sgCopy');if(c)c.onclick=function(){var l=location.href;function ok(){c.textContent='" + copied + "';}if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(l).then(ok,ok)}else{try{var x=document.createElement('input');x.value=l;document.body.appendChild(x);x.select();document.execCommand('copy');document.body.removeChild(x)}catch(e){}ok()}};" +
    "var k='sgH_'+id;function done(){var y=$('sgYes'),n=$('sgNo'),t=$('sgThanks');if(y)y.disabled=true;if(n)n.disabled=true;if(t)t.textContent='" + thanks + "'}" +
    "try{if(localStorage.getItem(k))done()}catch(e){}" +
    "var y=$('sgYes');if(y)y.onclick=function(){done();try{localStorage.setItem(k,'1')}catch(e){}try{fetch(SU,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'likePost',postId:id})})}catch(e){}};" +
    "var n=$('sgNo');if(n)n.onclick=function(){done();try{localStorage.setItem(k,'1')}catch(e){}};" +
    "var qs=$('sgQs');if(qs)qs.onclick=function(){var q=($('sgQ').value||'').trim(),m=$('sgQm');if(q.length<10){m.textContent='" + qShort + "';return}if(!EQ){m.textContent='" + (en ? "Question service is not configured yet." : "প্রশ্ন পাঠানোর সেবা এখনো চালু করা হয়নি।") + "';return}var dk='sgQd_'+new Date().toISOString().slice(0,10),n=0;try{n=parseInt(localStorage.getItem(dk)||'0',10)}catch(e){}if(n>=3){m.textContent='" + qLimit + "';return}qs.disabled=true;var payload={action:'askQuestion',postId:id,postTitle:" + ptitle + ",question:q,contact:($('sgQc').value||'').trim(),hp:$('sgQh').value};fetch(EQ,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).then(function(r){if(!r.ok)throw new Error('request_failed');return r.json()}).then(function(o){if(!o||!o.success)throw new Error('request_failed');try{localStorage.setItem(dk,String(n+1))}catch(e){}m.textContent='" + qThanks + "';$('sgQ').value=''}).catch(function(){m.textContent='" + (en ? "Could not send. Please try again later." : "পাঠানো যায়নি। পরে আবার চেষ্টা করুন।") + "'}).then(function(){qs.disabled=false})};" +
    "var fs=1;try{fs=parseFloat(localStorage.getItem('sgFs'))||1}catch(e){}function sf(v){fs=Math.max(.85,Math.min(1.5,v));document.documentElement.style.setProperty('--fs',fs);try{localStorage.setItem('sgFs',fs)}catch(e){}}" +
    "var SVU=" + JSON.stringify(url) + ",SVT=" + JSON.stringify(title).replace(/</g, "\\u003c") + ",SVK='savedPosts';function svl(){try{return JSON.parse(localStorage.getItem(SVK)||'[]')}catch(e){return[]}}function svp(){var b=$('sgSave');if(!b)return;var on=svl().some(function(x){return x.u===SVU});b.textContent=on?'" + (en ? "✅ Saved" : "✅ সেভ করা আছে") + "':'🔖 " + (en ? "Save for later" : "পরে পড়ব") + "'}" +
    "var sv=$('sgSave');if(sv){svp();sv.onclick=function(){var a=svl(),i=-1;a.forEach(function(x,k){if(x.u===SVU)i=k});if(i>=0)a.splice(i,1);else a.unshift({u:SVU,t:SVT});try{localStorage.setItem(SVK,JSON.stringify(a.slice(0,50)))}catch(e){}svp()}}" +
    "var fm=$('sgFsM'),fp=$('sgFsP'),pr=$('sgPrint');if(fm)fm.onclick=function(){sf(fs-.1)};if(fp)fp.onclick=function(){sf(fs+.1)};if(pr)pr.onclick=function(){window.print()};" +
    // ভিউ/ভিজিটর গণনা (স্ট্যাটিক পেজে): বট ও মালিকের ডিভাইস বাদ; আসল মানুষ নড়াচড়া করলে তবেই গোনা হয়
    "var ua=navigator.userAgent||'',sk=false;try{if(localStorage.getItem('noTrack')==='1')sk=true}catch(e){}" +
    "if(navigator.webdriver||/bot|crawl|spider|slurp|preview|facebookexternalhit|facebot|headless|lighthouse|pagespeed|gtmetrix|python|curl|wget|httpclient|monitor/i.test(ua))sk=true;" +
    "if(!sk){var ev=['scroll','touchstart','mousemove','click','keydown'],dn=false;" +
    "function tv(){try{var K='sgV_'+id;if(sessionStorage.getItem(K))return;sessionStorage.setItem(K,'1')}catch(e){}" +
    "try{fetch(SU,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'trackPostView',postId:id})})}catch(e){}" +
    "try{if(sessionStorage.getItem('sgVisit'))return;sessionStorage.setItem('sgVisit','1')}catch(e){}" +
    "var r=(document.referrer||'').toLowerCase(),s='সরাসরি';if(r&&r.indexOf(location.hostname.toLowerCase())<0){s=/facebook|fb\\.com|fb\\.me|fbcdn/.test(r)?'Facebook':/instagram/.test(r)?'Instagram':/youtube|youtu\\.be/.test(r)?'YouTube':/whatsapp/.test(r)?'WhatsApp':/tiktok/.test(r)?'TikTok':/t\\.co\\/|twitter\\.com|x\\.com/.test(r)?'X/Twitter':/bing\\./.test(r)?'Bing':/google\\./.test(r)?'Google':'অন্যান্য'}" +
    "var rt='';try{var sn=localStorage.getItem('fbh_seen_v1');localStorage.setItem('fbh_seen_v1',String(Date.now()));rt=sn?'1':'0'}catch(e){}" +
    "var d=/iPad|Tablet/i.test(ua)?'ট্যাবলেট':/Mobi|Android|iPhone|iPod/i.test(ua)?'মোবাইল':'ডেস্কটপ';" +
    "try{fetch(SU+'?action=trackVisit&device='+encodeURIComponent(d)+'&src='+encodeURIComponent(s)+'&ret='+rt,{mode:'no-cors',keepalive:true}).catch(function(){})}catch(e){}}" +
    "function go(){if(dn)return;dn=true;ev.forEach(function(e){window.removeEventListener(e,go,true)});setTimeout(tv,1500)}" +
    "ev.forEach(function(e){window.addEventListener(e,go,{capture:true,passive:true})})}" +
    "})();</" + "script>";
  return share + helpful + ask + author + script;
}
var SG_CSS = ":root{--paper:#FBF6EA;--card:#fff;--ink:#22281F;--forest:#1F3B2C;--gold:#B8863B;--line:#DED0AE;--muted:#6B6752}" +
  "*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:'Hind Siliguri',sans-serif;line-height:1.8;font-size:16px}" +
  "header{background:var(--forest);color:#fff;padding:14px 16px;text-align:center}header a{color:#fff;text-decoration:none;font-weight:700;font-size:17px}" +
  "nav.top{background:#fff;border-bottom:1px solid var(--line);text-align:center;padding:8px 10px;font-size:14px}nav.top a{color:var(--forest);text-decoration:none;margin:0 9px;font-weight:600}" +
  ".wrap{max-width:760px;margin:0 auto;padding:22px 16px 50px}.crumb{font-size:13px;color:var(--muted);margin-bottom:10px}.crumb a{color:var(--forest)}" +
  "h1{font-family:'Noto Serif Bengali',serif;color:var(--forest);font-size:26px;line-height:1.5;margin:6px 0 10px}" +
  ".meta{font-size:13.5px;color:var(--muted);margin-bottom:16px}.cat{display:inline-block;background:#F2EBDA;border:1px solid var(--line);color:var(--forest);border-radius:20px;padding:2px 12px;font-size:13px;text-decoration:none;margin-bottom:6px}" +
  "article img{max-width:100%;height:auto;border-radius:10px;display:block;margin:0 auto}figure{margin:16px 0;text-align:center}figcaption{font-size:13px;color:var(--muted);margin-top:6px}" +
  "article h2{font-size:20px;color:var(--forest);margin:26px 0 8px}article p{margin:0 0 14px}article ul{margin:0 0 14px;padding-left:22px}article li{margin-bottom:6px}" +
  ".cta{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin:28px 0;text-align:center}.cta p{margin:0 0 12px;font-weight:700}" +
  ".btn{display:inline-block;background:#25D366;color:#fff;text-decoration:none;font-weight:700;padding:11px 22px;border-radius:10px}.btn2{background:var(--forest);margin-left:6px}.btn3{background:#B8863B;margin:0 6px 8px 0}" +
  ".more h2{font-size:18px;color:var(--forest);margin:26px 0 8px}.more ul{list-style:none;padding:0;margin:0}.more li{border-top:1px solid var(--line);padding:9px 0}.more a{color:var(--ink);text-decoration:none;font-weight:600}.more a:hover{color:var(--forest)}" +
  "footer{background:var(--forest);color:#e9e4d2;text-align:center;padding:20px 14px;font-size:14px}footer a{color:#fff;margin:0 8px;text-decoration:none}" +
  ".disc{font-size:13px;color:var(--muted);margin-top:18px}" +
  ".toc{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin:0 0 18px;font-size:15px}.toc ol{margin:6px 0 0;padding-left:22px}.toc a{color:var(--forest);text-decoration:none}" +
  ".sharebar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:22px 0 6px;font-weight:600}.sb{border:0;cursor:pointer;font:inherit;font-size:14px;font-weight:600;color:#fff;text-decoration:none;padding:6px 14px;border-radius:8px}.sb.wa{background:#25D366}.sb.fb{background:#1877F2}.sb.cp{background:var(--forest)}" +
  ".helpful{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:12px 0;font-weight:600}.helpful button{border:1px solid var(--line);background:#F2EBDA;border-radius:8px;padding:5px 14px;font:inherit;font-size:14px;cursor:pointer}.helpful button:disabled{opacity:.5;cursor:default}.helpful em{font-style:normal;color:var(--forest);font-size:14px}" +
  ".author{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:12px 0}.author img{border-radius:50%;object-fit:cover;flex:none}.author small{color:var(--muted);line-height:1.5}" +
  ".ask{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:12px 0}.ask summary{cursor:pointer;font-weight:600}.ask textarea,.ask input{width:100%;margin-top:8px;padding:8px;border:1px solid var(--line);border-radius:8px;font:inherit;font-size:14px;background:var(--card);color:var(--ink)}.ask button{margin-top:8px;border:0;background:var(--forest);color:#fff;border-radius:8px;padding:6px 16px;font:inherit;font-weight:600;cursor:pointer}.ask em{font-style:normal;margin-left:8px;font-size:13px;color:var(--forest)}.ask small{display:block;margin-top:6px;color:var(--muted)}" +
  "[data-theme=dark] .ask{background:var(--card)}" +
  "article{font-size:calc(16px * var(--fs,1))}article h2{font-size:1.25em}" +
  ".tools{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.tools button,.tbtn{border:1px solid var(--line);background:#F2EBDA;color:var(--forest);border-radius:8px;padding:4px 12px;font:inherit;font-size:14px;cursor:pointer}nav.top .tbtn{padding:1px 9px;margin-left:6px}" +
  "[data-theme=dark]{--paper:#171b17;--card:#222820;--ink:#e9e6da;--forest:#8fcf9e;--line:#3b4337;--muted:#a9a58f}" +
  "[data-theme=dark] header,[data-theme=dark] footer{background:#10241a}[data-theme=dark] header a,[data-theme=dark] footer a,[data-theme=dark] footer{color:#e9e4d2}" +
  "[data-theme=dark] nav.top,[data-theme=dark] .toc,[data-theme=dark] .cta,[data-theme=dark] .helpful,[data-theme=dark] .author,[data-theme=dark] .cnav a{background:var(--card)}" +
  "[data-theme=dark] .cat,[data-theme=dark] .helpful button,[data-theme=dark] .tools button,[data-theme=dark] .tbtn,[data-theme=dark] .pl img{background:#2c332a}" +
  "[data-theme=dark] .btn2,[data-theme=dark] .sb.cp,[data-theme=dark] .cnav a.on{background:#2f5a43;color:#fff}" +
  "@media print{header,nav.top,footer,.sharebar,.helpful,.ask,.cta,.more,.tools,.author,.toc{display:none!important}body{background:#fff!important;color:#000!important;font-size:12pt}h1,article h2{color:#000!important}.wrap{max-width:none;padding:0}a{color:#000;text-decoration:none}}";
var SG_EARLY = "<script>try{var d=document.documentElement,t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))d.setAttribute('data-theme','dark');var f=parseFloat(localStorage.getItem('sgFs'));if(f>=.85&&f<=1.5)d.style.setProperty('--fs',f)}catch(e){}</" + "script>";
var SG_THEME_JS = "<script>(function(){var b=document.getElementById('sgTheme');if(!b)return;var d=document.documentElement;function ic(){b.textContent=d.getAttribute('data-theme')==='dark'?'\u2600\uFE0F':'\uD83C\uDF19'}ic();b.onclick=function(){var dk=d.getAttribute('data-theme')==='dark';if(dk)d.removeAttribute('data-theme');else d.setAttribute('data-theme','dark');try{localStorage.setItem('theme',dk?'light':'dark')}catch(e){}ic()}})();</" + "script>";
function sgWords(t) { return sgStrip(t).toLowerCase().split(/[^\u0980-\u09FFa-z0-9]+/).filter(function (w) { return w.length > 2; }); }
// সম্পর্কিত পোস্ট: একই ক্যাটাগরি + শিরোনামের মিল শব্দ দেখে সাজানো
function sgRelated(post, eligible, en, n) {
  var tw = {}; sgWords(post.title).forEach(function (w) { tw[w] = 1; });
  var cat = sgCat(post);
  var arr = eligible.filter(function (p) { return p.id !== post.id && !!sgIsEn(p) === en; }).map(function (p, i) {
    var sc = 0; sgWords(p.title).forEach(function (w) { if (tw[w]) sc += 2; });
    if (!en && sgCat(p) === cat) sc += 3;
    return { p: p, s: sc, i: i };
  });
  arr.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
  return arr.slice(0, n).map(function (x) { return x.p; });
}
function sgUpd(post, en) { return (post.updated && post.updated !== post.date && post.updated !== sgNiceDate(post.date)) ? " · " + (en ? "Updated: " : "আপডেট: ") + sgEsc(post.updated) : ""; }
function sgTools(en) {
  return '<div class="tools"><button type="button" id="sgPrint">🖨 ' + (en ? "Print / PDF" : "প্রিন্ট / PDF") + '</button><button type="button" id="sgSave">🔖 ' + (en ? "Save for later" : "পরে পড়ব") + '</button><button type="button" id="sgFsM" aria-label="' + (en ? "Smaller text" : "লেখা ছোট") + '">A−</button><button type="button" id="sgFsP" aria-label="' + (en ? "Larger text" : "লেখা বড়") + '">A+</button></div>';
}
function sgHead(title, desc, canonical, extra) {
  return '<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9446828545506016" crossorigin="anonymous"></script><meta name="viewport" content="width=device-width, initial-scale=1">' + SG_EARLY +
    "<title>" + sgEsc(title) + "</title>" +
    '<meta name="description" content="' + sgEsc(desc) + '">' +
    '<link rel="canonical" href="' + sgEsc(canonical) + '">' + (extra || "") +
    '<link rel="alternate" type="application/rss+xml" title="RSS" href="' + SG_SITE + 'feed.xml">' +
    '<link rel="icon" href="' + SG_SITE + 'profile.jpg">' +
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=swap" rel="stylesheet">' +
    "<style>" + SG_CSS + "</style></head><body>" +
    '<header><a href="' + SG_SITE + '">' + SG_BRAND + "</a></header>" +
    '<nav class="top"><a href="' + SG_SITE + '">হোম</a><a href="' + SG_SITE + 'posts.html">সব পোস্ট</a><a href="' + SG_SITE + 'about.html">আমাদের সম্পর্কে</a><a href="' + SG_SITE + '#contactSection">যোগাযোগ</a><button type="button" class="tbtn" id="sgTheme" aria-label="ডার্ক/লাইট মোড">🌙</button></nav>';
}
function sgHeadEn(title, desc, canonical, extra) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9446828545506016" crossorigin="anonymous"></script><meta name="viewport" content="width=device-width, initial-scale=1">' + SG_EARLY +
    "<title>" + sgEsc(title) + "</title>" +
    '<meta name="description" content="' + sgEsc(desc) + '">' +
    '<link rel="canonical" href="' + sgEsc(canonical) + '">' + (extra || "") +
    '<link rel="alternate" type="application/rss+xml" title="RSS" href="' + SG_SITE + 'feed.xml">' +
    '<link rel="icon" href="' + SG_SITE + 'profile.jpg">' +
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=swap" rel="stylesheet">' +
    "<style>" + SG_CSS + "h1{font-family:Georgia,'Noto Serif Bengali',serif}</style></head><body>" +
    '<header><a href="' + SG_SITE + 'en.html">' + SG_BRAND_EN + "</a></header>" +
    '<nav class="top"><a href="' + SG_SITE + 'en.html">English Articles</a><a href="' + SG_SITE + 'posts.html">বাংলা</a><a href="' + SG_SITE + 'about.html">About</a><button type="button" class="tbtn" id="sgTheme" aria-label="Dark/Light mode">🌙</button></nav>';
}
function sgFootEn() {
  return '<footer><p>© ' + SG_BRAND_EN + '</p><p><a href="' + SG_SITE + 'en.html">All English articles</a><a href="' + SG_SITE + 'privacy.html">Privacy</a><a href="' + SG_SITE + 'terms.html">Terms</a></p></footer>' + SG_THEME_JS + '</body></html>';
}
function sgFoot() {
  return '<footer><p>© ' + SG_BRAND + " — কেশবপুর, যশোর</p><p>" +
    '<a href="' + SG_SITE + 'posts.html">সব পোস্ট</a><a href="' + SG_SITE + 'about.html">আমাদের সম্পর্কে</a><a href="' + SG_SITE + 'author.html">লেখক</a><a href="' + SG_SITE + 'editorial.html">সম্পাদকীয় নীতি</a><a href="' + SG_SITE + 'disclaimer.html">দাবিত্যাগ</a><a href="' + SG_SITE + 'contact.html">যোগাযোগ</a><a href="' + SG_SITE + 'safety-check.html">নিরাপত্তা কুইজ</a><a href="' + SG_SITE + 'scam-check.html">প্রতারণা চেকার</a><a href="' + SG_SITE + 'problem-finder.html">সমস্যা খুঁজুন</a><a href="' + SG_SITE + 'glossary.html">শব্দকোষ</a><a href="' + SG_SITE + 'search.html">সার্চ</a><a href="' + SG_SITE + 'whats-new.html">সাইটে নতুন কী</a><a href="' + SG_SITE + 'privacy.html">গোপনীয়তা নীতি</a><a href="' + SG_SITE + 'terms.html">শর্তাবলী ও রিফান্ড নীতি</a></p></footer>' + SG_THEME_JS + '</body></html>';
}
function sgPostPageEn(post, eligible) {
  var url = sgUrl(post), title = sgStrip(post.title);
  var desc = seoWordSafeTruncate(sgStrip(post.content), 155);
  var img = sgSafeUrl(post.imageUrl) || (SG_SITE + "profile.jpg");
  var iso = sgIso(post.date);
  var cat = (post.category && !/[\u0980-\u09FF]/.test(post.category)) ? post.category : "Help";
  var fullTitle = title.length > 55 ? title : (title + " | " + SG_BRAND_EN);
  var ld = JSON.stringify({
    "@context": "https://schema.org", "@type": "BlogPosting", headline: title, description: desc, image: img,
    datePublished: iso || undefined, dateModified: sgIso(post.updated) || iso || undefined, mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: "en", author: { "@type": "Person", name: "Md Alamin Islam" },
    publisher: { "@type": "Organization", name: SG_BRAND_EN, logo: { "@type": "ImageObject", url: SG_SITE + "profile.jpg" } }
  }).replace(/</g, "\\u003c");
  var crumbLd = JSON.stringify({
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SG_SITE },
      { "@type": "ListItem", position: 2, name: "English Articles", item: SG_SITE + "en.html" },
      { "@type": "ListItem", position: 3, name: title, item: url }
    ]
  }).replace(/</g, "\\u003c");
  var extra =
    '<meta property="og:type" content="article"><meta property="og:title" content="' + sgEsc(title) + '"><meta property="og:description" content="' + sgEsc(desc) + '">' +
    '<meta property="og:image" content="' + sgEsc(img) + '"><meta property="og:url" content="' + sgEsc(url) + '"><meta property="og:locale" content="en_US">' +
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + sgEsc(title) + '"><meta name="twitter:description" content="' + sgEsc(desc) + '"><meta name="twitter:image" content="' + sgEsc(img) + '">' +
    '<script type="application/ld+json">' + ld + "</" + "script>" +
    '<script type="application/ld+json">' + crumbLd + "</" + "script>" + sgFaqLd(post.content);
  var related = sgRelated(post, eligible, true, 6);
  var heroImg = sgSafeUrl(post.imageUrl) ? '<figure><img src="' + sgEsc(post.imageUrl) + '" alt="' + sgEsc(title) + '" fetchpriority="high" decoding="async"></figure>' : "";
  var waMsg = encodeURIComponent('Hello, I read your article "' + title.slice(0, 120) + '" and need help with my problem: ');
  return sgHeadEn(fullTitle, desc, url, extra) +
    '<main id="main-content" class="wrap"><div class="crumb"><a href="' + SG_SITE + 'en.html">English Articles</a> › ' + sgEsc(cat) + "</div>" +
    "<article><h1>" + sgEsc(title) + "</h1>" +
    '<div class="meta">By Md Alamin Islam' + (sgNiceDate(post.date) ? " · " + sgEsc(sgNiceDate(post.date)) : "") + sgUpd(post, true) + "</div>" + sgTools(true) +
    heroImg + sgToc(post.content, true) + sgRenderContent(post.content) + "</article>" + sgPostExtras(post, title, url, true) +
    '<div class="cta"><p>Need help with a similar problem? Message us.</p>' +
    '<a class="btn btn3" href="' + SG_SITE + '?form=1">📝 Apply Now</a>' +
    '<a class="btn" href="https://wa.me/' + SG_WA + "?text=" + waMsg + '" target="_blank" rel="noopener">Contact on WhatsApp</a></div>' +
    '<p class="disc">This article is for general information only. We are not official representatives of Meta, Facebook, Instagram, WhatsApp, TikTok or Google, and we cannot guarantee any account recovery or approval. Menu names may change over time.</p>' +
    (related.length ? '<div class="more"><h2>Read more</h2><ul>' + related.map(function (p) { return '<li><a href="' + sgUrl(p) + '">' + sgEsc(sgStrip(p.title)) + "</a></li>"; }).join("") + "</ul></div>" : "") +
    "</main>" + sgFootEn();
}
function sgEnHubPage(en) {
  var title = "English Articles — Social Media Problems & Solutions | " + SG_BRAND_EN;
  var desc = "Simple step-by-step English guides for Facebook, Instagram, WhatsApp, YouTube and TikTok account problems and error messages.";
  var body = "<ul>" + en.map(function (p) {
    return '<li><a href="' + sgUrl(p) + '">' + sgEsc(sgStrip(p.title)) + "</a><br><small>" + sgEsc(sgStrip(p.content).slice(0, 120)) + "…</small></li>";
  }).join("") + "</ul>";
  return sgHeadEn(title, desc, SG_SITE + "en.html", "") +
    '<div class="wrap more"><div class="crumb">English Articles</div><h1>English Articles</h1>' + body + "</div>" + sgFootEn();
}
function sgPostPage(post, eligible) {
  if (sgIsEn(post)) return sgPostPageEn(post, eligible);
  var url = sgUrl(post), title = sgStrip(post.title);
  var desc = seoWordSafeTruncate(sgStrip(post.content), 155);
  var img = sgSafeUrl(post.imageUrl) || (SG_SITE + "profile.jpg");
  var iso = sgIso(post.date);
  var cat = sgCat(post);
  var fullTitle = (title + " — " + SG_BRAND).length > 62 ? title : (title + " — " + SG_BRAND); // শিরোনাম লম্বা হলে সাইটের নাম বাদ, যেন সার্চে না কাটে
  var ld = JSON.stringify({
    "@context": "https://schema.org", "@type": "BlogPosting", headline: title, description: desc, image: img,
    datePublished: iso || undefined, dateModified: sgIso(post.updated) || iso || undefined, mainEntityOfPage: { "@type": "WebPage", "@id": url },
    articleSection: cat, inLanguage: "bn",
    author: { "@type": "Person", name: "মোঃ আলামিন ইসলাম" },
    publisher: { "@type": "Organization", name: SG_BRAND, logo: { "@type": "ImageObject", url: SG_SITE + "profile.jpg" } }
  }).replace(/</g, "\\u003c");
  var crumbLd = JSON.stringify({
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "হোম", item: SG_SITE },
      { "@type": "ListItem", position: 2, name: "সব পোস্ট", item: SG_SITE + "posts.html" },
      { "@type": "ListItem", position: 3, name: cat, item: sgCatUrl(cat) },
      { "@type": "ListItem", position: 4, name: title, item: url }]
  }).replace(/</g, "\\u003c");
  var extra =
    '<meta property="og:type" content="article"><meta property="og:title" content="' + sgEsc(title) + '"><meta property="og:description" content="' + sgEsc(desc) + '">' +
    '<meta property="og:image" content="' + sgEsc(img) + '"><meta property="og:url" content="' + sgEsc(url) + '"><meta property="og:locale" content="bn_BD">' +
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + sgEsc(title) + '"><meta name="twitter:description" content="' + sgEsc(desc) + '"><meta name="twitter:image" content="' + sgEsc(img) + '">' +
    '<script type="application/ld+json">' + ld + "</" + "script>" + '<script type="application/ld+json">' + crumbLd + "</" + "script>" + sgFaqLd(post.content);
  var related = sgRelated(post, eligible, false, 6);
  var heroImg = sgSafeUrl(post.imageUrl) ? '<figure><img src="' + sgEsc(post.imageUrl) + '" alt="' + sgEsc(title) + '" fetchpriority="high" decoding="async"></figure>' : "";
  var waMsg = encodeURIComponent('আসসালামু আলাইকুম, আপনাদের সাইটের "' + title.slice(0, 120) + '" পোস্টটি পড়ে যোগাযোগ করছি। আমার সমস্যা: ');
  var html = sgHead(fullTitle, desc, url, extra) +
    '<main id="main-content" class="wrap"><div class="crumb"><a href="' + SG_SITE + '">হোম</a> › <a href="' + SG_SITE + 'posts.html">সব পোস্ট</a> › <a href="' + sgCatUrl(cat) + '">' + sgEsc(cat) + "</a></div>" +
    "<article>" +
    '<a class="cat" href="' + sgCatUrl(cat) + '">' + sgEsc(cat) + "</a>" +
    "<h1>" + sgEsc(title) + "</h1>" +
    '<div class="meta">লেখক: মোঃ আলামিন ইসলাম' + (sgNiceDate(post.date) ? " · " + sgEsc(sgNiceDate(post.date)) : "") + sgUpd(post, false) + "</div>" + sgTools(false) +
    heroImg + sgToc(post.content, false) + sgRenderContent(post.content) +
    "</article>" + sgPostExtras(post, title, url, false) +
    '<div class="cta"><p>আপনার সমস্যাও কি এমন? আমাদের জানান — সমাধানে সাহায্য করব।</p>' +
    '<a class="btn btn3" href="' + SG_SITE + '?form=1">📝 আবেদন করুন</a>' +
    '<a class="btn" href="https://wa.me/' + SG_WA + "?text=" + waMsg + '" target="_blank" rel="noopener">WhatsApp-এ সমস্যা জানান</a>' +
    '<a class="btn btn2" href="' + SG_SITE + "?post=" + encodeURIComponent(post.id) + '">লাইক ও মন্তব্য করুন</a></div>' +
    '<p class="disc">এই লেখা শুধু সাধারণ তথ্যের জন্য। আমরা Meta, Facebook বা Google-এর অফিসিয়াল প্রতিনিধি নই; কোনো অ্যাকাউন্ট ফেরত পাওয়ার নিশ্চয়তা দিই না।</p>' +
    (related.length ? '<div class="more"><h2>আরও পড়ুন</h2><ul>' + related.map(function (p) { return '<li><a href="' + sgUrl(p) + '">' + sgEsc(sgStrip(p.title)) + "</a></li>"; }).join("") + "</ul></div>" : "") +
    "</main>" + sgFoot();
  return html;
}
// ===== ক্যাটাগরি পেজ (c/<slug>.html) =====
var SG_CAT_ORDER = ["রিকভারি", "মনিটাইজেশন", "টিপস", "সতর্কতা", "আয়কর ও টিআইএন", "সাধারণ আপডেট"];
var SG_CAT_SLUG = { "রিকভারি": "recovery", "মনিটাইজেশন": "monetization", "টিপস": "tips", "সতর্কতা": "alerts", "আয়কর ও টিআইএন": "tax", "সাধারণ আপডেট": "updates" };
var SG_CAT_DESC = {
  "রিকভারি": "ফেসবুক, ইনস্টাগ্রাম, হোয়াটসঅ্যাপসহ সোশ্যাল মিডিয়া আইডি হ্যাক, ডিজেবল, লক বা লগইন সমস্যা থেকে অ্যাকাউন্ট ফিরে পাওয়ার ধাপে ধাপে বাংলা গাইড।",
  "মনিটাইজেশন": "ফেসবুক ও ইউটিউব মনিটাইজেশন অনুমোদন, রিজেক্ট, রিউজড কনটেন্টসহ আয় সংক্রান্ত সমস্যার কারণ ও সমাধান।",
  "টিপস": "সোশ্যাল মিডিয়া অ্যাকাউন্ট নিরাপদ রাখা, সেটিংস ঠিক করা ও কাজে লাগার মতো সহজ টিপস।",
  "সতর্কতা": "প্রতারণা, রিস্ট্রিকশন ও ঝুঁকি থেকে বাঁচতে সোশ্যাল মিডিয়া ব্যবহারকারীদের জন্য সতর্কবার্তা ও করণীয়।",
  "আয়কর ও টিআইএন": "টিআইএন সার্টিফিকেট, ই-টিআইএন নিবন্ধন, আয়কর রিটার্ন ও অনলাইন আয়ের কর সংক্রান্ত সহজ বাংলা গাইড। এটি সাধারণ তথ্য, কর পরামর্শ নয়।",
  "সাধারণ আপডেট": "ফেসবুক, ইনস্টাগ্রাম, হোয়াটসঅ্যাপসহ সোশ্যাল মিডিয়ার সাধারণ সমস্যা, এরর মেসেজ ও আপডেটের সমাধান।"
};
function sgCat(p) {
  var c = p && p.category ? String(p.category) : "সাধারণ আপডেট";
  return SG_CAT_SLUG[c] ? c : "সাধারণ আপডেট";
}
function sgCatUrl(c) { return SG_SITE + "c/" + SG_CAT_SLUG[c] + ".html"; }
function sgCats(posts) {
  var out = [];
  SG_CAT_ORDER.forEach(function (c) {
    var ps = (posts || []).filter(function (p) { return sgCat(p) === c; });
    if (ps.length) out.push({ name: c, slug: SG_CAT_SLUG[c], posts: ps });
  });
  return out;
}
function sgCatPage(cat, posts, cats) {
  var url = sgCatUrl(cat);
  var title = cat + " — সমস্যা ও সমাধান | " + SG_BRAND;
  var desc = SG_CAT_DESC[cat] || SG_CAT_DESC["সাধারণ আপডেট"];
  var ld = JSON.stringify({
    "@context": "https://schema.org", "@type": "CollectionPage", name: cat, description: desc, url: url, inLanguage: "bn",
    mainEntity: { "@type": "ItemList", itemListElement: posts.slice(0, 30).map(function (p, i) { return { "@type": "ListItem", position: i + 1, url: sgUrl(p), name: sgStrip(p.title) }; }) }
  }).replace(/</g, "\\u003c");
  var crumbLd = JSON.stringify({
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "হোম", item: SG_SITE },
      { "@type": "ListItem", position: 2, name: "সব পোস্ট", item: SG_SITE + "posts.html" },
      { "@type": "ListItem", position: 3, name: cat, item: url }]
  }).replace(/</g, "\\u003c");
  var extra = '<meta property="og:type" content="website"><meta property="og:title" content="' + sgEsc(cat + " — " + SG_BRAND) + '"><meta property="og:description" content="' + sgEsc(desc) + '"><meta property="og:url" content="' + sgEsc(url) + '"><meta property="og:locale" content="bn_BD">' +
    "<style>.cnav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 18px}.cnav a{border:1px solid var(--line);background:#fff;border-radius:20px;padding:3px 14px;font-size:14px;color:var(--forest);text-decoration:none;font-weight:600}.cnav a.on{background:var(--forest);color:#fff;border-color:var(--forest)}" +
    ".pl{list-style:none;padding:0;margin:0}.pl li{border-top:1px solid var(--line);padding:12px 0}.pl a{display:flex;gap:12px;text-decoration:none;color:var(--ink)}.pl img{width:112px;height:74px;object-fit:contain;background:#F2EBDA;border-radius:8px;flex:none}.pl b{display:block;font-family:'Noto Serif Bengali',serif;color:var(--forest);line-height:1.5;font-size:16.5px}.pl a:hover b{text-decoration:underline}.pl small{display:block;color:var(--muted);line-height:1.6;margin-top:2px}.pl .d{font-size:12.5px}.intro{color:var(--muted);margin:0 0 4px}</style>" +
    '<script type="application/ld+json">' + ld + "</" + "script>" + '<script type="application/ld+json">' + crumbLd + "</" + "script>";
  var nav = '<div class="cnav">' + cats.map(function (c) {
    return '<a href="' + sgCatUrl(c.name) + '"' + (c.name === cat ? ' class="on"' : "") + ">" + sgEsc(c.name) + "</a>";
  }).join("") + "</div>";
  var list = '<ul class="pl">' + posts.map(function (p) {
    var im = sgSafeUrl(p.imageUrl);
    return '<li><a href="' + sgUrl(p) + '">' + (im ? '<img src="' + sgEsc(im) + '" alt="' + sgEsc(sgStrip(p.title)) + '" loading="lazy" decoding="async">' : "") +
      "<span><b>" + sgEsc(sgStrip(p.title)) + "</b><small>" + sgEsc(sgStrip(p.content).slice(0, 130)) + '…</small><small class="d">' + sgEsc(p.date || "") + "</small></span></a></li>";
  }).join("") + "</ul>";
  return sgHead(title, desc, url, extra) +
    '<main id="main-content" class="wrap"><div class="crumb"><a href="' + SG_SITE + '">হোম</a> › <a href="' + SG_SITE + 'posts.html">সব পোস্ট</a> › ' + sgEsc(cat) + "</div>" +
    "<h1>" + sgEsc(cat) + "</h1><p class=\"intro\">" + sgEsc(desc) + "</p>" + nav + list + "</main>" + sgFoot();
}
function sgHubPage(eligible, hasEn) {
  var groups = {}, order = [];
  eligible.forEach(function (p) {
    var c = sgCat(p);
    if (!groups[c]) { groups[c] = []; order.push(c); }
    groups[c].push(p);
  });
  order.sort(function (x, y) { return SG_CAT_ORDER.indexOf(x) - SG_CAT_ORDER.indexOf(y); });
  var title = "সব পোস্ট — ফেসবুক, ইনস্টাগ্রাম সমস্যা ও সমাধান | " + SG_BRAND;
  var desc = "ফেসবুক, ইনস্টাগ্রাম, মনিটাইজেশন, আইডি হ্যাক, ডিজেবল ও রিস্ট্রিকশন সমস্যার সহজ বাংলা সমাধান — সব পোস্টের তালিকা।";
  var body = order.map(function (c) {
    return '<h2><a href="' + sgCatUrl(c) + '">' + sgEsc(c) + " →</a></h2><ul>" + groups[c].map(function (p) {
      return '<li><a href="' + sgUrl(p) + '">' + sgEsc(sgStrip(p.title)) + "</a><br><small>" + sgEsc(sgStrip(p.content).slice(0, 110)) + "…</small></li>";
    }).join("") + "</ul>";
  }).join("");
  return sgHead(title, desc, SG_SITE + "posts.html", "") +
    '<div class="wrap more"><div class="crumb"><a href="' + SG_SITE + '">হোম</a> › সব পোস্ট</div><h1>সব পোস্ট ও সমাধান</h1><p>বিভাগ অনুযায়ী দেখুন: ' + order.map(function (c) { return '<a href="' + sgCatUrl(c) + '"><strong>' + sgEsc(c) + "</strong></a>"; }).join(" · ") + "</p>" + (hasEn ? '<p><a href="' + SG_SITE + 'en.html"><strong>English Articles →</strong></a></p>' : '') + body + "</div>" + sgFoot();
}
function sgSitemap(eligible, today, hasEn) {
  var fixed = [["", "weekly", "1.0", today], ["posts.html", "daily", "0.9", today], ["about.html", "monthly", "0.6", "2026-09-30"], ["error-meanings.html", "monthly", "0.7", "2026-12-06"], ["privacy.html", "yearly", "0.3", "2026-09-30"], ["terms.html", "yearly", "0.3", "2026-10-04"], ["author.html", "monthly", "0.5", "2026-10-24"], ["editorial.html", "monthly", "0.5", "2026-10-24"], ["disclaimer.html", "yearly", "0.4", "2026-10-24"], ["contact.html", "monthly", "0.5", "2026-10-24"], ["safety-check.html", "monthly", "0.6", "2026-10-25"], ["scam-check.html", "monthly", "0.6", "2026-10-25"], ["checklist-hacked.html", "monthly", "0.6", "2026-10-25"], ["glossary.html", "monthly", "0.6", "2026-10-25"], ["problem-finder.html", "monthly", "0.6", "2026-10-26"], ["search.html", "monthly", "0.5", "2026-10-25"], ["whats-new.html", "weekly", "0.5", today], ["guide-download.html", "monthly", "0.5", "2026-10-25"]];
  sgCats(eligible.filter(function (p) { return !sgIsEn(p); })).forEach(function (c) { fixed.push(["c/" + c.slug + ".html", "weekly", "0.7", today]); });
  if (hasEn) fixed.splice(2, 0, ["en.html", "daily", "0.8", today]);
  var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  fixed.forEach(function (f) {
    xml += "  <url><loc>" + SG_SITE + f[0] + "</loc><lastmod>" + f[3] + "</lastmod><changefreq>" + f[1] + "</changefreq><priority>" + f[2] + "</priority></url>\n";
  });
  eligible.forEach(function (p) {
    var iso = sgIso(p.date);
    xml += "  <url><loc>" + sgUrl(p) + "</loc>" + (iso ? "<lastmod>" + iso + "</lastmod>" : "") + "<changefreq>monthly</changefreq><priority>0.8</priority></url>\n";
  });
  return xml + "</urlset>\n";
}
function sgXml(s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function sgFeed(eligible) {
  var items = eligible.slice().map(function (p) { return { p: p, iso: sgIso(p.date) || "2026-10-01" }; });
  items.sort(function (a, b) { return a.iso < b.iso ? 1 : (a.iso > b.iso ? -1 : 0); });
  items = items.slice(0, 40);
  var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n' +
    "<title>" + sgXml(SG_BRAND) + "</title><link>" + SG_SITE + "</link>" +
    "<description>ফেসবুক, ইনস্টাগ্রাম ও সোশ্যাল মিডিয়া সমস্যার সহজ সমাধান</description><language>bn</language>" +
    '<atom:link href="' + SG_SITE + 'feed.xml" rel="self" type="application/rss+xml"/>\n';
  items.forEach(function (it) {
    var d = new Date(it.iso + "T06:00:00Z");
    xml += "<item><title>" + sgXml(sgStrip(it.p.title)) + "</title><link>" + sgUrl(it.p) + "</link><guid isPermaLink=\"true\">" + sgUrl(it.p) + "</guid>" +
      (isNaN(d.getTime()) ? "" : "<pubDate>" + d.toUTCString() + "</pubDate>") +
      "<description>" + sgXml(sgStrip(it.p.content).slice(0, 220)) + "</description></item>\n";
  });
  return xml + "</channel></rss>\n";
}
function sgHash(post) {
  var s = ["feat7", post.title, post.content, post.imageUrl, sgNiceDate(post.date), post.category, post.updated].join("\u0001"), h = 5381;
  for (var i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) | 0; }
  return (h >>> 0).toString(36) + "." + s.length.toString(36);
}
// সম্পর্কিত-পোস্ট তালিকার ছাপ: কোনো পোস্ট মোছা/যোগ হলে অন্য পেজের "সম্পর্কিত লেখা" বদলায়, তখন সেই পেজ নতুন করে লেখা হয়
function sgRelSig(post, eligible) {
  var ids = sgRelated(post, eligible, !!sgIsEn(post), 6).map(function (p) { return sgSlug(p); }).join(","), h = 5381;
  for (var i = 0; i < ids.length; i++) { h = ((h << 5) + h + ids.charCodeAt(i)) | 0; }
  return (h >>> 0).toString(36);
}
// Template version bump: force existing static post pages to regenerate with current accessibility/performance markup.
function sgHashR(post, eligible) { return "tpl9." + sgHash(post) + "." + sgRelSig(post, eligible); }
// ===== STATIC_PAGES_END =====

function ghApi_(path, method, payload) {
  const token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  const opt = { method: method || "get", headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, muteHttpExceptions: true };
  if (payload) { opt.contentType = "application/json"; opt.payload = JSON.stringify(payload); }
  const r = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB_REPO_ + "/contents/" + path, opt);
  let body = null;
  try { body = JSON.parse(r.getContentText()); } catch (e) {}
  return { code: r.getResponseCode(), body: body };
}
function ghPutFile_(path, text, msg) {
  const cur = ghApi_(path, "get");
  const payload = { message: msg, content: Utilities.base64Encode(Utilities.newBlob(text).getBytes()) };
  if (cur.code === 200 && cur.body && cur.body.sha) payload.sha = cur.body.sha;
  const r = ghApi_(path, "put", payload);
  return r.code === 200 || r.code === 201;
}
function syncStaticPages_() {
  const pr = PropertiesService.getScriptProperties();
  if (!pr.getProperty("GITHUB_TOKEN")) return { ok: false, error: "no token" };
  const pd = JSON.parse(doGet_internal({ parameter: { action: "getPosts" } }).getContent());
  if (!pd || !pd.success || !Array.isArray(pd.posts)) return { ok: false, error: "posts failed" };

  // সব প্রকাশিত/পাবলিক পোস্টের জন্য ছোট /p/<৮-অক্ষর>.html পেজ তৈরি হবে।
  // তবে SEO sitemap ও পোস্ট-ইনডেক্সে আগের ৩০০ অক্ষরের মানদণ্ড বজায় থাকবে।
  const allPublished = pd.posts.filter(function (p) {
    return p && p.id && p.title && !p.isDraft && !p.draft;
  });
  const eligible = sgEligible(allPublished);
  const enPosts = eligible.filter(function (p) { return sgIsEn(p); });
  const bnPosts = eligible.filter(function (p) { return !sgIsEn(p); });

  const listing = ghApi_("p", "get");
  const existing = {};
  if (listing.code === 200 && Array.isArray(listing.body)) listing.body.forEach(function (f) { existing[f.name] = f.sha; });
  else if (listing.code !== 404) return { ok: false, error: "GitHub list " + listing.code };

  let hashes = {};
  try { hashes = JSON.parse(pr.getProperty("SG_HASHES") || "{}"); } catch (e) { hashes = {}; }

  const want = {};
  allPublished.forEach(function (p) { want[sgSlug(p) + ".html"] = p; });
  const hmap = {};
  Object.keys(want).forEach(function (n) { hmap[n] = sgHashR(want[n], allPublished); });

  // Never assume an existing page already has the current template. A new template
  // version must cause a real rewrite even when SG_HASHES was previously empty.

  let writes = 0, budget = 12, changed = false;
  const newUrls_ = [];
  Object.keys(want).forEach(function (name) {
    if (writes >= budget) return;
    const post = want[name], h = hmap[name];
    if (existing[name] && hashes[name] === h) return;
    const payload = {
      message: "Auto share page: " + name,
      content: Utilities.base64Encode(Utilities.newBlob(sgPostPage(post, allPublished)).getBytes())
    };
    if (existing[name]) payload.sha = existing[name];
    const r = ghApi_("p/" + name, "put", payload);
    if (r.code === 200 || r.code === 201) {
      hashes[name] = h;
      writes++;
      changed = true;
      if (!existing[name]) newUrls_.push(SG_SITE + "p/" + name);
    }
  });

  try { indexNowPing_(newUrls_); } catch (eIN) {}

  // Safety: do not automatically delete old static pages that are not present
  // in the current Sheets post list. Preserve them for manual review instead.

  const keep = {};
  Object.keys(hashes).forEach(function (n) { if (want[n]) keep[n] = hashes[n]; });
  pr.setProperty("SG_HASHES", JSON.stringify(keep));

  // Hub, sitemap ও RSS-এ আগের মতো কেবল মানসম্মত (৩০০+ অক্ষর) পোস্ট থাকবে।
  const sigNow = "hub6|" + Object.keys(want).sort().map(function (n) { return n + ":" + hmap[n]; }).join("|");
  const sigOld = pr.getProperty("SG_INDEX_SIG") || "";
  if (changed || sigNow !== sigOld) {
    const today = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd");
    const ok1 = ghPutFile_("posts.html", sgHubPage(bnPosts, enPosts.length > 0), "Auto update posts list");
    const ok2 = ghPutFile_("sitemap.xml", sgSitemap(eligible, today, enPosts.length > 0), "Auto update sitemap");
    const ok3 = enPosts.length ? ghPutFile_("en.html", sgEnHubPage(enPosts), "Auto update English list") : true;
    const ok4 = ghPutFile_("feed.xml", sgFeed(eligible), "Auto update RSS feed");
    const indexFailures = [];
    if (!ok1) indexFailures.push("posts.html");
    if (!ok2) indexFailures.push("sitemap.xml");
    if (!ok3) indexFailures.push("en.html");
    if (!ok4) indexFailures.push("feed.xml");
    const catsList = sgCats(bnPosts);
    catsList.forEach(function (c) {
      if (!ghPutFile_("c/" + c.slug + ".html", sgCatPage(c.name, c.posts, catsList), "Auto update category: " + c.slug)) {
        indexFailures.push("c/" + c.slug + ".html");
      }
    });
    if (!indexFailures.length) pr.setProperty("SG_INDEX_SIG", sigNow);
    else pr.setProperty("SYNC_INDEX_FAILURES", JSON.stringify(indexFailures));
    if (!indexFailures.length) pr.deleteProperty("SYNC_INDEX_FAILURES");
    // Do not report success when any hub/index write failed: deferred sync must retry.
    if (indexFailures.length) {
      const pendingNow = Object.keys(want).filter(function (n) { return keep[n] !== hmap[n]; }).length;
      return { ok: false, pending: pendingNow, error: "index update failed: " + indexFailures.join(", ") };
    }
  }

  const pending = Object.keys(want).filter(function (n) { return keep[n] !== hmap[n]; }).length;
  return { ok: true, pending: pending };
}
// পোস্ট বদলালে চুপচাপ চেষ্টা করে; ব্যর্থ হলে মূল কাজ আটকায় না
// সেভ/এডিটের সময় GitHub-এ অনেক ফাইল লেখা সেভ ধীর করছিল।
// এখন সেভ সঙ্গে সঙ্গে শেষ হয়; GitHub আপডেট ~১ মিনিট পরে ব্যাকগ্রাউন্ডে হয়।
function claimSyncRun_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return {ok:false,error:"sync guard busy"};
  try {
    const pr = PropertiesService.getScriptProperties();
    const running = Number(pr.getProperty("SYNC_RUNNING") || 0);
    if (running && Date.now() - running < 5 * 60 * 1000) return {ok:false,error:"sync already running"};
    const owner = Utilities.getUuid();
    pr.setProperty("SYNC_OWNER", owner);
    pr.setProperty("SYNC_RUNNING", String(Date.now()));
    return {ok:true,owner:owner};
  } finally { lock.releaseLock(); }
}
function refreshSyncRun_(owner) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return false;
  try {
    const pr = PropertiesService.getScriptProperties();
    if (pr.getProperty("SYNC_OWNER") !== owner) return false;
    pr.setProperty("SYNC_RUNNING", String(Date.now()));
    return true;
  } finally { lock.releaseLock(); }
}
function releaseSyncRun_(owner) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return false;
  try {
    const pr = PropertiesService.getScriptProperties();
    if (pr.getProperty("SYNC_OWNER") !== owner) return false;
    pr.deleteProperty("SYNC_OWNER");
    pr.deleteProperty("SYNC_RUNNING");
    return true;
  } finally { lock.releaseLock(); }
}
function logSyncScheduleFailure_(context, ms, error) {
  const detail = String(context || "sync") + "; delayMs=" + Number(ms || 0) + "; triggerError=" + String(error || "unknown").slice(0, 120);
  try { PropertiesService.getScriptProperties().setProperty("SYNC_LAST_ERROR", detail.slice(0, 180)); } catch (e0) {}
  try { logAdminActivity_("sync_retry_schedule_failed", detail); } catch (e1) {}
}
function queueSyncRetry_(context, error) {
  const pr = PropertiesService.getScriptProperties();
  const retry = Number(pr.getProperty("SYNC_RETRY_COUNT") || 0) + 1;
  pr.setProperty("SYNC_RETRY_COUNT", String(retry));
  const failure = String(context || "sync") + ": " + String(error || "unknown").slice(0, 140);
  pr.setProperty("SYNC_LAST_ERROR", failure.slice(0, 180));
  if (retry <= 3) {
    const delay = Math.min(5 * 60000 * retry, 30 * 60000);
    if (scheduleSync_(delay)) return true;
    try { logAdminActivity_("deferred_sync_retry_unqueued", failure + "; retry=" + retry); } catch (e0) {}
    return false;
  }
  try { logAdminActivity_("deferred_sync_failed", "retry limit reached: " + failure); } catch (e1) {}
  return false;
}
function scheduleSync_(ms) {
  try {
    const trs = ScriptApp.getProjectTriggers();
    for (let i = 0; i < trs.length; i++) {
      if (trs[i].getHandlerFunction() === "runDeferredSync_") return true;
    }
    ScriptApp.newTrigger("runDeferredSync_").timeBased().after(ms).create();
    return true;
  } catch (e) {
    logSyncScheduleFailure_("runDeferredSync_", ms, e);
    return false;
  }
}
function autoSnapshot_() {
  let hasToken = false;
  try { hasToken = !!PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN"); } catch (e0) {}
  if (!hasToken) return;
  try { PropertiesService.getScriptProperties().deleteProperty("SYNC_CHAIN"); } catch (e1) {}
  if (scheduleSync_(5000)) return;
  try {
    const snap = publishSnapshotToGithub_();
    if (!snap || !snap.ok) throw new Error("snapshot: " + ((snap && snap.error) || "unknown"));
    const sync = syncStaticPages_();
    if (!sync || !sync.ok) throw new Error("static sync: " + ((sync && sync.error) || "unknown"));
    const pr = PropertiesService.getScriptProperties();
    pr.deleteProperty("SYNC_LAST_ERROR");
    pr.deleteProperty("SYNC_RETRY_COUNT");
    if ((sync.pending || 0) > 0 && !scheduleSync_(60000)) {
      queueSyncRetry_("autoSnapshot pending pages", "follow-up trigger could not be queued");
    }
  } catch (err) {
    queueSyncRetry_("autoSnapshot fallback", err);
  }
}
function runDeferredSync_() {
  const pr = PropertiesService.getScriptProperties();
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === "runDeferredSync_") ScriptApp.deleteTrigger(t);
    });
  } catch (e0) {}
  const claim = claimSyncRun_();
  if (!claim.ok) {
    if (!scheduleSync_(60000)) {
      try { pr.setProperty("SYNC_LAST_ERROR", "sync claim unavailable and retry trigger could not be queued"); } catch (e1) {}
    }
    return;
  }
  const owner = claim.owner;
  let pending = 0, failure = "";
  try {
    const snap = publishSnapshotToGithub_();
    if (!snap || !snap.ok) throw new Error("snapshot: " + ((snap && snap.error) || "unknown"));
    const r = syncStaticPages_();
    if (!r || !r.ok) throw new Error("static sync: " + ((r && r.error) || "unknown"));
    pending = r.pending || 0;
    pr.deleteProperty("SYNC_LAST_ERROR");
    pr.deleteProperty("SYNC_RETRY_COUNT");
  } catch (err) {
    failure = String(err).slice(0, 180);
    pr.setProperty("SYNC_LAST_ERROR", failure);
  } finally { releaseSyncRun_(owner); }
  if (failure) {
    queueSyncRetry_("runDeferredSync", failure);
    return;
  }
  const chain = Number(pr.getProperty("SYNC_CHAIN") || 0);
  if (pending > 0 && chain < 12) {
    pr.setProperty("SYNC_CHAIN", String(chain + 1));
    if (!scheduleSync_(60000)) queueSyncRetry_("runDeferredSync pending pages", "follow-up trigger could not be queued");
  } else { pr.deleteProperty("SYNC_CHAIN"); }
}

function getAppsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("Apps");
  if (!sh) { sh = ss.insertSheet("Apps"); sh.appendRow(["Id","Title","Version","Url","Icon","Description","CreatedAt","UpdatedAt","Clicks","Hidden","Shares"]); }
  try {
    if (sh.getLastColumn() < 11 || !sh.getRange(1, 9).getValue()) sh.getRange(1, 9, 1, 3).setValues([["Clicks","Hidden","Shares"]]);
  } catch (err) {}
  return sh;
}
function findAppRowById_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) { if (String(ids[i][0]) === String(id)) return i + 2; }
  return 0;
}
// আবেদন নম্বর সম্পূর্ণ সার্ভারে তৈরি হবে; ক্লায়েন্ট-প্রদত্ত ID কখনো গ্রহণ করা হবে না।
// পুরোনো APP-XXXXXXXX ফরম্যাট অক্ষুণ্ণ, যাতে রশিদ/পুরোনো রেকর্ড সামঞ্জস্য থাকে।
function ensureUniqueAppId_(sheet, requestedId) {
  // Registration calls this while holding ScriptLock, so Main + Trash checks
  // and the subsequent append are serialized against other registrations.
  const used = Object.create(null);
  const last = sheet.getLastRow();
  if (last > 1) {
    sheet.getRange(2, 15, last - 1, 1).getValues().forEach(function(r) {
      const existingId = String(r[0] || "").trim();
      if (existingId) used[existingId] = true;
    });
  }

  // A trashed application still owns its ID: reusing it would make restore fail.
  const trashSheet = getTrashSheet_();
  const trashValues = trashSheet.getDataRange().getValues();
  for (let i = 1; i < trashValues.length; i++) {
    if (String(trashValues[i][1] || "") !== "application") continue;
    try {
      const payload = reviveTrashPayload_(JSON.parse(String(trashValues[i][3] || "[]")));
      if (Array.isArray(payload)) {
        const trashedId = String(payload[14] || "").trim();
        if (trashedId) used[trashedId] = true;
      }
    } catch (e) {
      // Corrupt Trash payloads cannot safely contribute an ID; restore remains fail-closed.
    }
  }

  for (let n = 0; n < 100; n++) {
    const num = parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 8), 16) % 100000000;
    const id = "APP-" + ("00000000" + num).slice(-8);
    if (!used[id]) return id;
  }
  throw new Error("Unable to allocate a unique application ID");
}

function findRegistrationDuplicate_(sheet, data) {
  // ============ ব্লক লিস্ট: অ্যাডমিনের আটকানো ফোন/ইমেইল/ট্রানজেকশন আইডি ============
  try {
    if (blockedMatch_(data)) return jsonOut({status: "error", error: "এই তথ্য দিয়ে এখন আবেদন নেওয়া যাচ্ছে না। প্রয়োজনে সরাসরি WhatsApp-এ যোগাযোগ করুন।"});
  } catch (eBl) {}
  // ============ ডুপ্লিকেট ট্রানজেকশন আইডি চেক ============
  const existingValues = sheet.getDataRange().getValues();
  for (let i = 1; i < existingValues.length; i++) {
    if (existingValues[i][12] && data.txnId && String(existingValues[i][12]).trim() === String(data.txnId).trim()) {
      return jsonOut({status: "duplicate", error: "\u098f\u0987 \u099f\u09cd\u09b0\u09be\u09a8\u099c\u09c7\u0995\u09b6\u09a8 \u0986\u0987\u09a1\u09bf \u09a6\u09bf\u09df\u09c7 \u0987\u09a4\u09bf\u09ae\u09a7\u09cd\u09af\u09c7 \u098f\u0995\u099f\u09bf \u0986\u09ac\u09c7\u09a6\u09a8 \u099c\u09ae\u09be \u09b9\u09df\u09c7\u099b\u09c7\u0964"});
    }
  }

  // ============ ফোন/ইমেইল দিয়ে ডুপ্লিকেট (অপেক্ষমান) আবেদন চেক ============
  // একই নম্বর/ইমেইলে ইতিমধ্যে "অপেক্ষমান" আবেদন থাকলে নতুন আবেদন আটকানো হয়,
  // যাতে একজন বারবার ভুয়া/আলাদা txnId দিয়ে স্প্যাম না করতে পারে। তবে আগের
  // আবেদন সমাধান/বাতিল হয়ে গেলে সেই নম্বর/ইমেইল দিয়ে আবার আবেদন করা যাবে।
  const pendingStatus = "\u0985\u09aa\u09c7\u0995\u09cd\u09b7\u09ae\u09be\u09a8";
  for (let i = 1; i < existingValues.length; i++) {
    const rowStatus = existingValues[i][15] || pendingStatus;
    if (rowStatus !== pendingStatus) continue;
    const rowPhone = existingValues[i][2] ? String(existingValues[i][2]).trim() : "";
    const rowEmail = existingValues[i][5] ? String(existingValues[i][5]).trim().toLowerCase() : "";
    const newPhone = data.phone ? String(data.phone).trim() : "";
    const newEmail = data.email ? String(data.email).trim().toLowerCase() : "";
    if ((newPhone && rowPhone === newPhone) || (newEmail && rowEmail === newEmail)) {
      return jsonOut({status: "duplicate", error: "\u098f\u0987 \u09ae\u09cb\u09ac\u09be\u0987\u09b2/\u0987\u09ae\u09c7\u0987\u09b2 \u09a6\u09bf\u09df\u09c7 \u0987\u09a4\u09bf\u09ae\u09a7\u09cd\u09af\u09c7 \u098f\u0995\u099f\u09bf \u0986\u09ac\u09c7\u09a6\u09a8 \u0985\u09aa\u09c7\u0995\u09cd\u09b7\u09ae\u09be\u09a8 \u0986\u099b\u09c7\u0964 \u09b8\u09c7\u099f\u09bf \u09b8\u09ae\u09be\u09a7\u09be\u09a8 \u09b9\u09ac\u09be\u09b0 \u0986\u0997\u09c7 \u09a8\u09a4\u09c1\u09a8 \u0986\u09ac\u09c7\u09a6\u09a8 \u0995\u09b0\u09be \u09af\u09be\u09ac\u09c7 \u09a8\u09be\u0964"});
    }
  }

  return null;
}

function securityHash_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value || ""), Utilities.Charset.UTF_8);
  return bytes.map(function(b){ const n=b<0?b+256:b; return (n<16?"0":"")+n.toString(16); }).join("");
}
function registrationRateLimit_(data) {
  // সব আবেদন মিলিয়ে ঘণ্টায় সর্বোচ্চ ৬০টি — স্প্যাম/ফ্লাডে শিট, Drive ও মেইল ভরে যাওয়া ঠেকাতে
  if (globalRateLimited_("registration", 60, 3600)) return jsonOut({status:"error",error:"এই মুহূর্তে অনেক আবেদন জমা পড়ছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।"});
  const phone=String(data.phone||"").replace(/\D/g,"");
  const email=String(data.email||"").trim().toLowerCase();
  if(!reserveRegistrationIdentityAttempt_(phone,email)) return jsonOut({status:"error",error:"অনেকবার চেষ্টা হয়েছে অথবা সাময়িক সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।"});
  return null;
}
function validateRegistrationInput_(data) {
  const fullName=String(data.fullName||"").trim(), phone=String(data.phone||"").trim(), email=String(data.email||"").trim(), txnId=String(data.txnId||"").trim();
  if(fullName.length<2||fullName.length>100) return "নাম সঠিক নয়।";
  if(phone.length<8||phone.length>25) return "মোবাইল নম্বর সঠিক নয়।";
  if(email&&(email.length>160||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return "ইমেইল সঠিক নয়।";
  if(txnId.length>100) return "Transaction ID সঠিক নয়।";
  if(String(data.comment||"").length>3000) return "সমস্যার বিবরণ অনেক বড়।";
  if(String(data.areaDetail||"").length>500) return "ঠিকানার তথ্য অনেক বড়।";
  if(String(data.idLink||"").length>300) return "প্রোফাইল/আইডি লিংক অনেক বড়।";
  return "";
}
function validateUpload_(base64Value,fileName,mimeType,maxBytes,allowedTypes) {
  if(!base64Value||!fileName) return null;
  const type=String(mimeType||"").toLowerCase();
  if(allowedTypes.indexOf(type)===-1) throw new Error("unsupported file type");
  const name=String(fileName).slice(0,180), raw=String(base64Value), comma=raw.indexOf(",");
  const encoded=(comma>=0?raw.slice(comma+1):raw).replace(/\s/g,"");
  if(!encoded||!/^[A-Za-z0-9+/=]+$/.test(encoded)) throw new Error("invalid file data");
  const decoded=Utilities.base64Decode(encoded); if(decoded.length>maxBytes) throw new Error("file too large");
  // ফাইলের ভেতরের আসল ধরন দেখা হয় (ক্লায়েন্টের দেওয়া MIME-এর উপর ভরসা না করে)
  const detected=sniffImageType_(decoded);
  if(!detected||allowedTypes.indexOf(detected)===-1) throw new Error("ছবির ফাইলটি সঠিক নয় — অনুগ্রহ করে JPG বা PNG ছবি দিন।");
  return {decoded:decoded,name:name,type:detected};
}
function ensureMainWorkflowColumns_(sheet) {
  // Existing Main columns are preserved. Workflow fields use columns 22-25.
  if (sheet.getRange(1, 22).getValue() !== "PaymentStatus") sheet.getRange(1, 22).setValue("PaymentStatus");
  if (sheet.getRange(1, 23).getValue() !== "FollowupDate") sheet.getRange(1, 23).setValue("FollowupDate");
  if (sheet.getRange(1, 24).getValue() !== "Country") sheet.getRange(1, 24).setValue("Country");
  if (sheet.getRange(1, 25).getValue() !== "Upazila_Locality") sheet.getRange(1, 25).setValue("Upazila_Locality");
  if (sheet.getRange(1, 26).getValue() !== "SourcePost") sheet.getRange(1, 26).setValue("SourcePost");
}
function validMainSheetRow_(sheet,row) { const n=Number(row); return Number.isInteger(n)&&n>=2&&n<=sheet.getLastRow(); }
// Stable application lookup: never trust a client-supplied Sheet row number.
// Duplicate or missing IDs fail closed rather than updating an arbitrary record.
function findUniqueMainApplicationRowById_(sheet, applicationId) {
  const id = String(applicationId == null ? "" : applicationId).trim();
  if (!id || id === "N/A" || id.length > 100 || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return {success:false,error:"invalid application id"};
  const last = sheet.getLastRow();
  if (last < 2) return {success:false,error:"application not found"};
  const values = sheet.getRange(2, 15, last - 1, 1).getDisplayValues();
  let found = 0, row = 0;
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0] || "").trim() === id) { found++; row = i + 2; if (found > 1) break; }
  }
  if (found !== 1) return {success:false,error:found > 1 ? "duplicate application id" : "application not found"};
  return {success:true,row:row,id:id};
}
function parseFollowupDate_(value) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw) return {success:true,date:null};

  // Legacy date-only values remain supported.
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    const year=Number(m[1]), month=Number(m[2]), day=Number(m[3]);
    const date = new Date(year, month - 1, day);
    if (year < 2020 || year > 2100 || date.getFullYear() !== year ||
        date.getMonth() !== month - 1 || date.getDate() !== day) {
      return {success:false,date:null};
    }
    return {success:true,date:date};
  }

  // The admin datetime-local control converts its value to an ISO UTC timestamp.
  m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?Z$/.exec(raw);
  if (!m) return {success:false,date:null};
  const year=Number(m[1]), month=Number(m[2]), day=Number(m[3]);
  const hour=Number(m[4]), minute=Number(m[5]), second=Number(m[6] || 0);
  const millis=Number(String(m[7] || "").padEnd(3, "0") || 0);
  if (year < 2020 || year > 2100 || hour > 23 || minute > 59 ||
      second > 59 || millis > 999) return {success:false,date:null};
  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second, millis);
  const date = new Date(timestamp);
  if (!Number.isFinite(timestamp) || date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day ||
      date.getUTCHours() !== hour || date.getUTCMinutes() !== minute ||
      date.getUTCSeconds() !== second || date.getUTCMilliseconds() !== millis) {
    return {success:false,date:null};
  }
  return {success:true,date:date};
}

function isAllowedApplicationStatus_(status) { return ["অপেক্ষমান","কাজ চলছে","সম্পন্ন","বাতিল"].indexOf(String(status == null ? "" : status)) !== -1; }


function consumeQuestionNonceDurably_(timestamp, nonce) {
  const props = PropertiesService.getScriptProperties();
  const endpoint = String(props.getProperty("EDGE_QUESTION_CONSUME_URL") || "");
  const questionEndpoint = String(props.getProperty("EDGE_QUESTION_URL") || "");
  const endpointMatch = /^https:\/\/([a-z0-9.-]+)\/internal\/consume-question$/.exec(endpoint);
  const questionMatch = /^https:\/\/([a-z0-9.-]+)\/api\/question$/.exec(questionEndpoint);
  const secret = String(props.getProperty("EDGE_HMAC_SECRET") || "");
  if (!endpointMatch || !questionMatch || endpointMatch[1] !== questionMatch[1] ||
      secret.length < 32 || !/^\d{13}$/.test(String(timestamp)) ||
      !/^[a-f0-9]{32}$/.test(String(nonce))) return false;
  const bytes = Utilities.computeHmacSha256Signature(
    String(timestamp) + String.fromCharCode(10) + String(nonce), secret, Utilities.Charset.UTF_8
  );
  const signature = bytes.map(function(b) {
    const n = b < 0 ? b + 256 : b;
    return (n < 16 ? "0" : "") + n.toString(16);
  }).join("");
  try {
    const response = UrlFetchApp.fetch(endpoint, {
      method: "post", contentType: "application/json",
      payload: JSON.stringify({timestamp:String(timestamp), nonce:String(nonce), signature:signature}),
      muteHttpExceptions: true, followRedirects: false
    });
    if (response.getResponseCode() !== 200) return false;
    const result = JSON.parse(response.getContentText() || "{}");
    return !!(result && result.consumed === true);
  } catch (err) {
    return false;
  }
}

function verifyEdgeQuestionEnvelope_(envelope) {
  try {
    if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) return null;
    const edge = envelope.__edge;
    if (!edge || typeof edge !== "object" || Array.isArray(edge)) return null;
    const timestamp = String(edge.timestamp || "");
    const visitor = String(edge.visitor || "");
    const nonce = String(edge.nonce || "");
    const body = edge.body;
    const signature = String(edge.signature || "").toLowerCase();
    if (!/^\d{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(visitor) ||
        !/^[a-f0-9]{32}$/.test(nonce) || typeof body !== "string" ||
        body.length > 8192 || !/^[a-f0-9]{64}$/.test(signature)) return null;
    const age = Date.now() - Number(timestamp);
    if (!isFinite(age) || age < -5000 || age > 30000) return null;
    const secret = PropertiesService.getScriptProperties().getProperty("EDGE_HMAC_SECRET") || "";
    if (String(secret).length < 32) return null;
    const digestBytes = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256, body, Utilities.Charset.UTF_8
    );
    const bodyHash = digestBytes.map(function(b) {
      const n = b < 0 ? b + 256 : b;
      return (n < 16 ? "0" : "") + n.toString(16);
    }).join("");
    const canonical = timestamp + String.fromCharCode(10) + visitor +
      String.fromCharCode(10) + nonce + String.fromCharCode(10) + bodyHash;
    const macBytes = Utilities.computeHmacSha256Signature(
      canonical, String(secret), Utilities.Charset.UTF_8
    );
    const expected = macBytes.map(function(b) {
      const n = b < 0 ? b + 256 : b;
      return (n < 16 ? "0" : "") + n.toString(16);
    }).join("");
    if (expected.length !== signature.length) return null;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
    }
    if (diff !== 0) return null;
    const data = JSON.parse(body);
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        data.action !== "askQuestion" || data.__edge) return null;
    return data;
  } catch (err) {
    return null;
  }
}

function doPost_internal(e) {
  let data = JSON.parse(e.postData.contents);
  if (data && data.__edge) {
    const edgeEnvelope = data.__edge;
    const verifiedQuestion = verifyEdgeQuestionEnvelope_(data);
    if (!verifiedQuestion) return jsonOut({success:false,error:"edge_auth_required"});
    if (!consumeQuestionNonceDurably_(edgeEnvelope.timestamp, edgeEnvelope.nonce)) {
      return jsonOut({success:false,error:"edge_nonce_invalid_or_unavailable"});
    }
    data = verifiedQuestion;
    // Any integration-test marker must terminate here: never let a disabled or
    // malformed sentinel fall through into normal question storage.
    if (Object.prototype.hasOwnProperty.call(data, "__integrationTest")) {
      if (data.__integrationTest !== "question-bridge-v1" ||
          PropertiesService.getScriptProperties().getProperty("EDGE_INTEGRATION_TEST_MODE") !== "on") {
        return jsonOut({success:false,error:"integration_test_disabled"});
      }
      // Nonce was consumed above; acknowledge without touching Sheets.
      return jsonOut({success:true,testOnly:true,nonceConsumed:true});
    }
  } else if (data && data.action === "askQuestion") {
    return jsonOut({success:false,error:"edge_auth_required"});
  }

  // অ্যাডমিন প্যানেল পাসওয়ার্ড URL-এ না পাঠিয়ে POST-এর বডিতে পাঠায়: {__get: true, params: {...}}
  if (data.__get) {
    return doGet_internal({parameter: data.params || {}});
  }
  const rawAuthPost = data.password;
  const authDeniedPost = authCheckValue_(rawAuthPost);
  if (authDeniedPost) return authDeniedPost;
  if (rawAuthPost && typeof rawAuthPost === "string" && rawAuthPost.indexOf("tk_") !== 0 && twoFactorOn_()) {
    return jsonOut({success: false, error: "session expired"});
  }
  if (isValidAdminToken_(rawAuthPost)) {
    data.password = getAdminPassword();
  }

  const sheet = getMainSheet();

  if (data.action === "updateStatus") {
    if (data.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    if (!isAllowedApplicationStatus_(data.status)) return jsonOut({success:false,error:"invalid status"});
    const uLock = LockService.getScriptLock();
    let notificationRow = null, statusChanged = false, statusActivity = "";
    try {
      uLock.waitLock(15000);
      const resolved = findUniqueMainApplicationRowById_(sheet, data.id);
      if (!resolved.success) return jsonOut(resolved);
      const rowNum = resolved.row;
      const previousStatus = String(sheet.getRange(rowNum,16).getValue() || "");
      statusChanged = previousStatus !== String(data.status);
      if (statusChanged) {
        sheet.getRange(rowNum,16).setValue(String(data.status));
        markCompletedAt(sheet,rowNum,String(data.status));
        notificationRow = sheet.getRange(rowNum,1,1,18).getValues()[0];
        statusActivity = "appId="+resolved.id+", status="+String(data.status);
        // Keep history row lookup serialized with the application sheet mutation.
        logApplicationHistory_(rowNum,"স্ট্যাটাস পরিবর্তন","স্ট্যাটাস: "+String(data.status));
      }
    } catch (err) { return jsonOut({success:false,error:"update busy or failed"}); }
    finally { try { uLock.releaseLock(); } catch (_) {} }
    if (statusChanged) {
      clearCache(["cache_getStats","cache_getHomeData"]);
      logAdminActivity_("update_status",statusActivity);
    }
    if (notificationRow) {
      maybeSendReviewRequest(sheet,0,String(data.status),notificationRow);
      sendStatusPushNotification(sheet,0,String(data.status),notificationRow);
    }
    return jsonOut({success:true,changed:statusChanged});
  }

  if (data.action === "updatePaymentStatus") {
    if (data.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    ensureMainWorkflowColumns_(sheet);
    const allowed=["অযাচাইকৃত","যাচাই হচ্ছে","ভেরিফাইড","বাতিল","ফেরত প্রক্রিয়াধীন","ফেরত দেওয়া হয়েছে"];
    if(allowed.indexOf(String(data.paymentStatus||""))===-1) return jsonOut({success:false,error:"invalid payment status"});
    const payLock=LockService.getScriptLock(); let rowNum=0, prevPay="", appData=null, paymentActivity="";
    try {
      payLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,data.id);
      if(!resolved.success) return jsonOut(resolved);
      rowNum=resolved.row;
      prevPay=String(sheet.getRange(rowNum,22).getValue()||"").trim();
      sheet.getRange(rowNum,22).setValue(String(data.paymentStatus));
      appData=sheet.getRange(rowNum,1,1,15).getValues()[0];
      paymentActivity="appId="+resolved.id+", status="+String(data.paymentStatus);
      logApplicationHistory_(rowNum,"পেমেন্ট স্ট্যাটাস","পেমেন্ট: "+String(data.paymentStatus));
    } catch(err) { return jsonOut({success:false,error:"update busy or failed"}); }
    finally { try { payLock.releaseLock(); } catch (_) {} }
    if(paymentActivity) try{logAdminActivity_("payment_status",paymentActivity);}catch(_){}
    let payQueued=false, queueError="";
    if(String(data.paymentStatus)==="ভেরিফাইড") {
      const queueResult=enqueuePaymentVerifiedEmail_(String(appData&&appData[14]||data.id));
      payQueued=!!queueResult.queued;
      queueError=queueResult.error||"";
    }
    return jsonOut({success:true,paymentStatus:String(data.paymentStatus),emailed:false,emailQueued:payQueued,emailQueueError:queueError});
  }

  if (data.action === "updateFollowup") {
    if (data.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    ensureMainWorkflowColumns_(sheet);
    const raw = String(data.followupDate || "").trim();
    const parsedFollowup = parseFollowupDate_(raw);
    if (!parsedFollowup.success) return jsonOut({success:false,error:"invalid date"});
    const dateValue = parsedFollowup.date;
    const fLock=LockService.getScriptLock(); let followupActivity="", followupSuccess=false;
    try {
      fLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,data.id);
      if(!resolved.success) return jsonOut(resolved);
      if(dateValue) sheet.getRange(resolved.row,23).setValue(dateValue); else sheet.getRange(resolved.row,23).clearContent();
      followupActivity="appId="+resolved.id+", date="+(raw||"cleared");
      logApplicationHistory_(resolved.row,"ফলো-আপ তারিখ",raw?"ফলো-আপ: "+raw:"ফলো-আপ তারিখ মুছে দেওয়া হয়েছে");
      followupSuccess=true;
    } catch(err) { return jsonOut({success:false,error:"update busy or failed"}); }
    finally { try { fLock.releaseLock(); } catch (_) {} }
    if(followupActivity) try{logAdminActivity_("followup_update",followupActivity);}catch(_){}
    if(followupSuccess) return jsonOut({success:true,followupDate:raw});
  }

  if (data.action === "submitReview") {
    const rating = parseInt(data.rating, 10);
    const text = (data.text || "").trim();
    const name = (data.name || "").trim() || "\u0985\u099c\u09cd\u099e\u09be\u09a4";
    if (!rating || rating < 1 || rating > 5 || !text || text.length > 2000 || name.length > 100) {
      return jsonOut({success: false, error: "invalid"});
    }
    if (globalRateLimited_("review", 10, 3600)) {
      return jsonOut({success: false, error: "too many"});
    }
    const reviewSheet = getReviewSheet();
    reviewSheet.appendRow(sanitizeRow([new Date(), name, rating, text, "pending"]));
    try {
      if (!mailQuotaOk_(30) || globalRateLimited_("reviewmail", 10, 3600)) throw new Error("mail skipped");
      MailApp.sendEmail(
        ADMIN_EMAIL,
        "নতুন রিভিউ জমা পড়েছে",
        "নাম: " + name + "\nরেটিং: " + rating + " / 5\nমতামত: " + text.slice(0, 500) +
        "\n\nএটি অনুমোদনের অপেক্ষায় আছে (pending)। অ্যাডমিন প্যানেল থেকে দেখুন:\n" + SITE_URL + "admin.html"
      );
    } catch (err) {
      // ইমেইল ব্যর্থ হলেও রিভিউ সাবমিশন প্রভাবিত হবে না
    }
    sendTelegramMessage(
      "নতুন রিভিউ জমা পড়েছে\n\nনাম: " + name + "\nরেটিং: " + rating + " / 5\nমতামত: " + text.slice(0, 500)
    );
    return jsonOut({success: true});
  }

  // ============ অ্যাডমিন: নতুন পোস্ট যোগ করা (ছবি/ভিডিওসহ) ============
  // ছবি ও ভিডিও base64 আকারে আসে বলে এটা POST দিয়ে হ্যান্ডেল করা হয় (GET-এ
  // এত বড় ডেটা পাঠানো যায় না)। ফাইল থাকলে Drive-এ সেভ হয়ে "anyone with link"
  // শেয়ারিং সেট হয়, তারপর সেই ফাইল আইডি পোস্ট সারিতে সংরক্ষণ করা হয়।
  if (data.action === "updatePostImage") {
    if (data.password !== getAdminPassword()) return jsonOut({success: false, error: "wrong password"});
    const rowIdx = parseInt(data.row, 10);
    // Decode and prepare the payload before taking the project-wide lock.
    // The duplicate re-check, Drive create, and Sheet reference write remain atomic.
    let uHash = "", blob = null, folder = null;
    if (!data.removeImage) {
      if (!(data.imageBase64 && data.imageName)) return jsonOut({success: false, error: "no image"});
      let decoded;
      try { decoded = Utilities.base64Decode(String(data.imageBase64).split(",")[1] || data.imageBase64); }
      catch (err) { return jsonOut({success: false, error: "bad image"}); }
      if (decoded.length > 6 * 1024 * 1024) return jsonOut({success: false, error: "image too large"});
      uHash = imgDigest_(decoded);
      blob = Utilities.newBlob(decoded, data.imageType || "image/jpeg", data.imageName);
      folder = getOrCreateFolder("Blog Post Media");
    }
    const pSheet = getPostSheet();
    const uLock = LockService.getScriptLock();
    try {
      uLock.waitLock(15000);
      if (!rowIdx || rowIdx < 2 || rowIdx > pSheet.getLastRow()) return jsonOut({success: false, error: "not found"});
      ensurePostCategoryColumn(pSheet);
      ensurePostExtraColumns(pSheet);
      if (data.removeImage) {
        pSheet.getRange(rowIdx, 5).setValue("");
      } else {
        if (!data.allowDupImage) {
          const uDup = imgFindDup_(uHash);
          if (uDup && uDup.fileId !== String(pSheet.getRange(rowIdx, 5).getValue() || "")) {
            return jsonOut({success: false, error: "duplicate_image", usedIn: uDup.label});
          }
        }
        const f = folder.createFile(blob);
        f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        pSheet.getRange(rowIdx, 5).setValue(f.getId());
        imgRecord_(uHash, f.getId(), String(pSheet.getRange(rowIdx, 2).getValue() || ""));
      }
    } finally {
      uLock.releaseLock();
    }
    // Cache invalidation, Drive-backed snapshot and activity logging do not need the post-row lock.
    clearCache(["cache_getPosts", "cache_approvedCommentCounts"]);
    autoSnapshot_();
    logAdminActivity_("update_post_image", "Post row " + rowIdx);
    return jsonOut({success: true});
  }

  if (data.action === "addPost") {
    if (data.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const title = (data.title || "").trim();
    const content = (data.content || "").trim();
    const category = (data.category || "").trim() || "সাধারণ আপডেট";
    if (!title || !content) {
      return jsonOut({success: false, error: "invalid"});
    }

    let imageFileId = "";
    if (data.imageBase64 && data.imageName) {
      try {
        const imgDecoded = Utilities.base64Decode(data.imageBase64.split(",")[1] || data.imageBase64);
        if (imgDecoded.length > 6 * 1024 * 1024) {
          return jsonOut({success: false, error: "image too large"});
        }
        const aHash = imgDigest_(imgDecoded);
        if (!data.allowDupImage) {
          const aDup = imgFindDup_(aHash);
          if (aDup) return jsonOut({success: false, error: "duplicate_image", usedIn: aDup.label});
        }
        const imgFolder = getOrCreateFolder("Blog Post Media");
        const imgBlob = Utilities.newBlob(imgDecoded, data.imageType || "image/jpeg", data.imageName);
        const imgFile = imgFolder.createFile(imgBlob);
        imgFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        imageFileId = imgFile.getId();
        imgRecord_(aHash, imageFileId, title);
      } catch (err) {
        return jsonOut({success: false, error: "image upload failed: " + String(err)});
      }
    }

    let videoFileId = "";
    if (data.videoBase64 && data.videoName) {
      try {
        const vidDecoded = Utilities.base64Decode(data.videoBase64.split(",")[1] || data.videoBase64);
        if (vidDecoded.length > 30 * 1024 * 1024) {
          return jsonOut({success: false, error: "video too large"});
        }
        const vidFolder = getOrCreateFolder("Blog Post Media");
        const vidBlob = Utilities.newBlob(vidDecoded, data.videoType || "video/mp4", data.videoName);
        const vidFile = vidFolder.createFile(vidBlob);
        vidFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        videoFileId = vidFile.getId();
      } catch (err) {
        return jsonOut({success: false, error: "video upload failed: " + String(err)});
      }
    }

    // ============ সিডিউল করা তারিখ-সময় (ঐচ্ছিক) — ফাঁকা রাখলে সাথে সাথেই প্রকাশিত হবে ============
    let publishAtValue = "";
    let isScheduledForFuture = false;
    if (data.publishAt) {
      const parsedPublishAt = new Date(data.publishAt);
      if (!isNaN(parsedPublishAt.getTime())) {
        publishAtValue = parsedPublishAt;
        isScheduledForFuture = parsedPublishAt.getTime() > Date.now();
      }
    }
    // ============ খসড়া হিসেবে সেভ করা হচ্ছে কিনা — খসড়া কখনো পাবলিক সাইটে দেখানো হয় না, নোটিফিকেশনও যায় না ============
    const newStatus = normPostStatus_(data.status);
    const isDraft = newStatus !== "";

    const id = Utilities.getUuid();
    const postSheet = getPostSheet();
    ensurePostCategoryColumn(postSheet);
    ensurePostExtraColumns(postSheet);
    const addLock = LockService.getScriptLock();
    try {
      addLock.waitLock(15000);
      // একই পোস্ট দুইবার হওয়া আটকানো: একই শিরোনাম + একই শুরুর লেখা থাকলে নতুন পোস্ট হবে না
      const normDup_ = function (s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase(); };
      const lastRow = postSheet.getLastRow();
      if (lastRow > 1) {
        const existing = postSheet.getRange(2, 2, lastRow - 1, 2).getValues();
        const nt = normDup_(title), nc = normDup_(content).slice(0, 200);
        for (let i = 0; i < existing.length; i++) {
          if (normDup_(existing[i][0]) === nt && normDup_(existing[i][1]).slice(0, 200) === nc) {
            return jsonOut({success: false, error: "duplicate", message: "একই শিরোনাম ও লেখার পোস্ট আগে থেকেই আছে।"});
          }
        }
      }
      postSheet.appendRow(sanitizeRow([new Date(), title, content, id, imageFileId, videoFileId, "", category, publishAtValue, 0, 0, isScheduledForFuture ? "" : "yes", newStatus]));
    } finally {
      addLock.releaseLock();
    }
    clearCache(["cache_getPosts", "cache_approvedCommentCounts"]);
    autoSnapshot_();
    // ভবিষ্যতে সিডিউল করা বা খসড়া পোস্টের জন্য এখনই নোটিফিকেশন পাঠানো হচ্ছে না —
    // সিডিউল করা পোস্ট সময় হলে publishScheduledPosts() নোটিফিকেশন পাঠাবে; খসড়া প্রকাশ করলে তখন পাঠানো হবে (নিচে editPost দেখুন)
    if (!isScheduledForFuture && !isDraft) {
      sendPushNotificationForPost(title, content, id);
      sendBlogSubscriberEmails(title, content, id);
    }
    return jsonOut({success: true, id: id, scheduled: isScheduledForFuture, draft: isDraft});
  }

  // ============ পাবলিক: পোস্ট ডিটেইল পেজ কতবার দেখা হয়েছে তার হিসাব (পোস্ট খোলা হলেই +1) ============
  if (data.action === "trackPostView") {
    const postId = String(data.postId || "").trim();
    if (!postId) return jsonOut({success: false, error: "invalid"});
    // ভিউ বাড়ানোর ফ্লাড ঠেকাতে মিনিটে সর্বোচ্চ ২০০টা
    if (globalRateLimited_("postview", 200, 60)) return jsonOut({success: false, error: "too many"});
    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(10000);
      const postSheet = getPostSheet();
      ensurePostExtraColumns(postSheet);
      const resolved = findUniquePostCounterRow_(postSheet, postId);
      if (!resolved.success) return jsonOut(resolved);
      const counterCell = postSheet.getRange(resolved.row, 10);
      const updated = (Number(counterCell.getValue()) || 0) + 1;
      counterCell.setValue(updated);
      return jsonOut({success: true, views: updated});
    } finally {
      lock.releaseLock();
    }
  }

  // ============ পাবলিক: তালিকা/কার্ড থেকে পোস্টে ক্লিক করলে তার হিসাব (Views থেকে আলাদা — শুধু সাইটের ভেতরের ক্লিক গোনে) ============
  if (data.action === "trackPostClick") {
    const postId = String(data.postId || "").trim();
    if (!postId) return jsonOut({success: false, error: "invalid"});
    if (globalRateLimited_("postclick", 200, 60)) return jsonOut({success: false, error: "too many"});
    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(10000);
      const postSheet = getPostSheet();
      ensurePostExtraColumns(postSheet);
      const resolved = findUniquePostCounterRow_(postSheet, postId);
      if (!resolved.success) return jsonOut(resolved);
      const counterCell = postSheet.getRange(resolved.row, 11);
      const updated = (Number(counterCell.getValue()) || 0) + 1;
      counterCell.setValue(updated);
      return jsonOut({success: true, clicks: updated});
    } finally {
      lock.releaseLock();
    }
  }

  // ============ পাবলিক: পোস্টে লাইক দেওয়া (এক ক্লিকে +1, ব্রাউজারে localStorage দিয়ে ডুপ্লিকেট ঠেকানো হয়) ============
  if (data.action === "likePost") {
    const postId = String(data.postId || "").trim();
    if (!postId) {
      return jsonOut({success: false, error: "invalid"});
    }
    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(10000);
      const postSheet = getPostSheet();
      ensurePostLikesColumn(postSheet);
      const resolved = findUniquePostCounterRow_(postSheet, postId);
      if (!resolved.success) return jsonOut(resolved);
      const counterCell = postSheet.getRange(resolved.row, 7);
      const updated = (Number(counterCell.getValue()) || 0) + 1;
      counterCell.setValue(updated);
      return jsonOut({success: true, likes: updated});
    } finally {
      lock.releaseLock();
    }
  }

  // ============ পাবলিক: পোস্টে কমেন্ট করা (স্প্যাম ঠেকাতে অ্যাডমিন অনুমোদন লাগে) ============
  if (data.action === "askQuestion") {
    if (data.hp) return jsonOut({success: true}); // হানিপট পূরণ থাকলে বট
    const aq = String(data.question || "").trim();
    if (aq.length < 10 || aq.length > 600) return jsonOut({success: false, error: "invalid"});
    if (isLikelySpamComment(aq)) return jsonOut({success: true});
    // Per-visitor 15/hour quota is enforced by the trusted Worker Durable Object.
    // Do not add a project-wide 15/hour cap here: it would block every reader after
    // the first 15 questions, defeating the per-visitor quota and fairness model.
    const qsh = getQuestionSheet_(), qlast = qsh.getLastRow();
    if (qlast > 1) {
      const qprev = qsh.getRange(Math.max(2, qlast - 29), 4, Math.min(30, qlast - 1), 1).getValues();
      for (let qi = 0; qi < qprev.length; qi++) { if (String(qprev[qi][0]).trim() === aq) return jsonOut({success: true}); }
    }
    qsh.appendRow(sanitizeRow([new Date(), String(data.postId || "").slice(0, 80), String(data.postTitle || "").slice(0, 200), aq, String(data.contact || "").trim().slice(0, 100), "নতুন"]));
    try {
      if (mailQuotaOk_(30) && !globalRateLimited_("askqmail", 5, 3600)) {
        MailApp.sendEmail(ADMIN_EMAIL, "পাঠকের নতুন প্রশ্ন", "পোস্ট: " + String(data.postTitle || "").slice(0, 120) + "\n\nপ্রশ্ন: " + aq + "\n\nযোগাযোগ: " + String(data.contact || "—").slice(0, 100) + "\n\nঅ্যাডমিন প্যানেলের \"পাঠকের প্রশ্ন\" থেকে দেখুন।");
      }
    } catch (qmErr) {}
    return jsonOut({success: true});
  }

  if (data.action === "addComment") {
    if (data.hp) {
      // হানিপট ফিল্ড পূরণ থাকলে এটা বট — নীরবে বাতিল
      return jsonOut({success: true});
    }
    if (!checkCaptcha_(data)) {
      return jsonOut({success: false, error: "captcha"});
    }
    const postId = String(data.postId || "").trim();
    const name = (String(data.name || "").trim() || "\u0985\u099c\u09cd\u099e\u09be\u09a4").slice(0, 60);
    const text = String(data.comment || "").trim();
    if (!postId || !text) {
      return jsonOut({success: false, error: "invalid"});
    }
    if (isLikelySpamComment(text)) {
      // স্প্যামের লক্ষণযুক্ত কমেন্ট নীরবে বাতিল — বট/স্প্যামারকে বোঝানো হয় না
      // যে ফিল্টার করা হয়েছে, তাই সফল বার্তাই ফেরত দেওয়া হয়
      return jsonOut({success: true});
    }
    // সব কমেন্টের জন্য মোট সীমা: ১০ মিনিটে ৩০টি (ফ্লাডিং ঠেকাতে)
    if (globalRateLimited_("comment", 30, 600)) {
      return jsonOut({success: false, error: "too many"});
    }
    if (!verifyAndConsumeCaptcha_(data)) return jsonOut({success: false, error: "captcha_or_temporarily_unavailable"});
    const commentSheet = getCommentSheet();
    // ফিল্টারগুলো পাস করলে সরাসরি "approved" — অটো-পাবলিশ
    // (আগে অনুমোদন চাইলে Script Properties-এ COMMENTS_REQUIRE_APPROVAL = on দিন; তখন কমেন্ট "pending" হয়ে অ্যাডমিন প্যানেলে অনুমোদনের অপেক্ষায় থাকবে)
    const commentStatus = PropertiesService.getScriptProperties().getProperty("COMMENTS_REQUIRE_APPROVAL") === "on" ? "pending" : "approved";
    commentSheet.appendRow(sanitizeRow([new Date(), postId, name, text.slice(0, 1000), commentStatus]));
    try {
      if (!mailQuotaOk_(30) || globalRateLimited_("commentmail", 10, 3600)) throw new Error("mail skipped");
      MailApp.sendEmail(
        ADMIN_EMAIL,
        "\u09a8\u09a4\u09c1\u09a8 \u0995\u09ae\u09c7\u09a8\u09cd\u099f \u09aa\u09be\u09ac\u09b2\u09bf\u09b6 \u09b9\u09df\u09c7\u099b\u09c7",
        "\u09aa\u09cb\u09b8\u09cd\u099f ID: " + postId + "\n\u09a8\u09be\u09ae: " + name + "\n\u0995\u09ae\u09c7\u09a8\u09cd\u099f: " + text.slice(0, 500) + "\n\n\u098f\u099f\u09bf \u0985\u099f\u09cb\u09ae\u09c7\u099f\u09bf\u0995\u09ad\u09be\u09ac\u09c7 \u09aa\u09be\u09ac\u09b2\u09bf\u09b6 \u09b9\u09df\u09c7 \u0997\u09c7\u099b\u09c7\u0964 \u0985\u09aa\u09cd\u09b0\u09df\u09cb\u099c\u09a8\u09c0\u09df/\u0986\u09aa\u09a4\u09cd\u09a4\u09bf\u0995\u09b0 \u09ae\u09a8\u09c7 \u09b9\u09b2\u09c7 \u0985\u09cd\u09af\u09be\u09a1\u09ae\u09bf\u09a8 \u09aa\u09cd\u09af\u09be\u09a8\u09c7\u09b2 \u09a5\u09c7\u0995\u09c7 \u09ae\u09c1\u099b\u09c7 \u09ab\u09c7\u09b2\u09c1\u09a8:\n" + SITE_URL + "admin.html"
      );
    } catch (err) {
      // ইমেইল ব্যর্থ হলেও কমেন্ট সাবমিশন প্রভাবিত হবে না
    }
    sendTelegramMessage(
      "নতুন কমেন্ট পাবলিশ হয়েছে\n\nপোস্ট ID: " + postId + "\nনাম: " + name + "\nকমেন্ট: " + text.slice(0, 500)
    );
    return jsonOut({success: true});
  }

  // ============ সার্ভার-সাইড রেজিস্ট্রেশন ইনপুট/রেট-লিমিট ============
  const registrationValidationError=validateRegistrationInput_(data);
  if(registrationValidationError) return jsonOut({status:"error",error:registrationValidationError});
  data.idLink = normalizeIdLink_(data.idLink); // javascript:/data: লিংক বাদ, দৈর্ঘ্য সীমা

  // ============ সার্ভার-সাইড ক্যাপচা ও হানিপট যাচাই (মূল রেজিস্ট্রেশন) ============
  // ফ্রন্টএন্ডের ক্যাপচা/হানিপট শুধু ব্রাউজারে দেখানো হয় — কেউ যদি সরাসরি এই
  // এন্ডপয়েন্টে API কল করে ফর্ম এড়িয়ে যায়, তাহলে এই চেকগুলোই একমাত্র সুরক্ষা।
  if (data.hp) {
    // হানিপট ফিল্ড পূরণ থাকলে এটা বট — নীরবে বাতিল, কোনো তথ্য না দিয়ে
    return jsonOut({status: "success"});
  }
  if (!checkCaptcha_(data)) {
    return jsonOut({status: "error", error: "\u09af\u09be\u099a\u09be\u0987 \u0998\u09b0\u09c7\u09b0 \u0989\u09a4\u09cd\u09a4\u09b0\u099f\u09bf \u09b8\u0983\u0995 \u09a8\u09df\u0964"});
  }

  // ডুপ্লিকেট চেক (দ্রুত, আপলোডের আগে) — এরপর রেট-লিমিট। চূড়ান্ত গ্রহণের আগে
  // verifyAndConsumeCaptcha_ একই Lock-এ পুনরায় যাচাই করে token replay বন্ধ করবে।
  const dupDenied = findRegistrationDuplicate_(sheet, data);
  if (dupDenied) return dupDenied;
  const rateDenied = registrationRateLimit_(data);
  if (rateDenied) return rateDenied;
  if (!verifyAndConsumeCaptcha_(data)) return jsonOut({status: "error", error: "captcha_or_temporarily_unavailable"});

  let screenshotUrl = "";
  let photoUrl = "";
  const createdUploadIds = [];
  let applicationSaved = false;
  // ডুপ্লিকেট পুনরায় যাচাইয়ের পরেই Drive upload; এতে অনাথ ফাইল কমে।
  const regLock = LockService.getScriptLock();
  try { regLock.waitLock(20000); } catch (lockErr) {
    return jsonOut({status: "error", error: "সার্ভার এখন ব্যস্ত। কিছুক্ষণ পরে আবার চেষ্টা করুন।"});
  }
  try {
    const dupDenied2 = findRegistrationDuplicate_(sheet, data);
    if (dupDenied2) return dupDenied2;

    if (data.screenshotBase64 && data.screenshotName) {
      const upload = validateUpload_(data.screenshotBase64, data.screenshotName, data.screenshotType, 5*1024*1024, ["image/jpeg","image/png","image/webp","image/gif"]);
      const folder = getOrCreatePrivateUploadFolder_("Registration Screenshots");
      const file = folder.createFile(Utilities.newBlob(upload.decoded, upload.type, upload.name));
      createdUploadIds.push(file.getId());
      file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
      screenshotUrl = "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000";
    }
    if (data.photoBase64 && data.photoName) {
      const upload = validateUpload_(data.photoBase64, data.photoName, data.photoType, 5*1024*1024, ["image/jpeg","image/png","image/webp"]);
      const photoFolder = getOrCreatePrivateUploadFolder_("Applicant Photos");
      const photoFile = photoFolder.createFile(Utilities.newBlob(upload.decoded, upload.type, upload.name));
      createdUploadIds.push(photoFile.getId());
      photoFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
      photoUrl = "https://drive.google.com/thumbnail?id=" + photoFile.getId() + "&sz=w1000";
    }
    data.appId = ensureUniqueAppId_(sheet, data.appId);
    initCountersIfNeeded(sheet);
    ensureMainWorkflowColumns_(sheet);
    sheet.appendRow(sanitizeRow([new Date(), data.fullName, data.phone, data.dob, data.gender, data.email, data.division, data.district, data.areaDetail, data.comment, screenshotUrl, data.paymentMethod, data.txnId, data.senderNumber, data.appId, "\u09aa\u09cd\u09b0\u09a4\u09c0\u0995\u09cd\u09b7\u09ae\u09be\u09a8", photoUrl, data.idLink || "", "", "", data.platform || "", "\u0985\u09af\u09be\u099a\u09be\u0987", "", data.country || "", data.upazila || "", String(data.sourcePost || "").replace(/[^A-Za-z0-9_:.\/-]/g, "").slice(0, 80)]));
    applicationSaved = true;
    logApplicationHistory_(sheet.getLastRow(), "আবেদন জমা", "নতুন আবেদন জমা হয়েছে");
    bumpCounter("TOTAL_APPLICATIONS", 1);
    clearCache(["cache_getStats", "cache_getHomeData"]);
  } catch (registrationErr) {
    if (!applicationSaved) createdUploadIds.forEach(function(id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (cleanupErr) {} });
    logUnexpectedError_("registration_upload_or_save", registrationErr);
    return jsonOut({status: "error", error: "আবেদনটি সংরক্ষণ করা যায়নি। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।"});
  } finally {
    try { regLock.releaseLock(); } catch (relErr) {}
  }
  const to = "alamingazi533@gmail.com";
  const subject = "notun registration: " + data.fullName;
  let body = "";
  body = body + "App ID: " + data.appId + "\n";
  body = body + "Nam: " + data.fullName + "\n";
  body = body + "Mobile: " + data.phone + "\n";
  body = body + "Jonmo tarikh: " + data.dob + "\n";
  body = body + "Ling: " + data.gender + "\n";
  body = body + "Email: " + data.email + "\n";
  body = body + "Country: " + (data.country || "deoya hoyni") + "\n";
  body = body + "Division/State: " + data.division + "\n";
  body = body + "District/City: " + data.district + "\n";
  body = body + "Upazila/Locality: " + (data.upazila || "deoya hoyni") + "\n";
  body = body + "Village/Area: " + data.areaDetail + "\n\n";
  body = body + "Somossha: " + data.comment + "\n\n";
  body = body + "Screenshot: " + (screenshotUrl || "deoya hoyni") + "\n";
  body = body + "Applicant Photo: " + (photoUrl || "deoya hoyni") + "\n";
  body = body + "Platform: " + (data.platform || "deoya hoyni") + "\n";
  body = body + "Profile/ID Link: " + (data.idLink || "deoya hoyni") + "\n\n";
  body = body + "Payment Method: " + data.paymentMethod + "\n";
  body = body + "Transaction ID: " + data.txnId + "\n";
  body = body + "Sender Number: " + data.senderNumber;
  // একটি notification ব্যর্থ হলেও আবেদন সফল থাকবে এবং অন্য notification চেষ্টা করা হবে।
  try { MailApp.sendEmail(to, subject, body); } catch (err) { logAdminActivity_("registration_email_error", String(err)); }
  try { sendTelegramMessage(subject + "\n\n" + body); } catch (err) { logAdminActivity_("registration_telegram_error", String(err)); }

  // ============ আবেদনকারীকে কনফার্মেশন ইমেইল ============
  if (data.email) {
    try {
      if (!mailQuotaOk_(30) || globalRateLimited_("applicantmail", 30, 3600)) throw new Error("mail skipped");
      const applicantSubject = "আপনার আবেদন গৃহীত হয়েছে — " + data.appId;
      const applicantBody =
        "প্রিয় " + data.fullName + ",\n\n" +
        "আপনার ফেসবুক সমস্যা সমাধান সেবার আবেদনটি সফলভাবে জমা হয়েছে।\n\n" +
        "আবেদন নম্বর: " + data.appId + "\n\n" +
        "এই নম্বরটি সংরক্ষণ করুন — আবেদনের অবস্থা যাচাই করতে বা পরবর্তীতে যোগাযোগের সময় এটি প্রয়োজন হবে।\n\n" +
        "যাচাই করতে ভিজিট করুন:\n" + SITE_URL + "\n\n" +
        "দ্রুত যোগাযোগের জন্য হোয়াটসঅ্যাপ: 01764324313\n\n" +
        "ধন্যবাদ,\nমোঃ আলামিন ইসলাম";
      MailApp.sendEmail(data.email, applicantSubject, applicantBody);
    } catch (err) {
      // ভুল ইমেইল ঠিকানার কারণে পাঠাতে ব্যর্থ হলে মূল রেজিস্ট্রেশন প্রভাবিত হবে না
    }
  }

  return jsonOut({status: "success", appId: data.appId});
}

function doGet_internal(e) {
  const p = e.parameter;

  // পাবলিক রিকোয়েস্টে প্রথমেই Main শিট খুলতে হবে না। Main শিটে কোনো সমস্যা/ধীরগতি থাকলেও
  // ব্লগ, sitemap ও health endpoint যেন কাজ করতে পারে — তাই sheet প্রয়োজনের ঠিক আগে নেওয়া হবে।

  // টোকেন এলে (tk_...) সেটা বৈধ হলে ভেতরে আসল পাসওয়ার্ডের জায়গায় বসিয়ে দেওয়া হয়, তাই নিচের সব পুরনো চেক আগের মতোই কাজ করে
  const rawAuth = p.password;
  const authDenied = authCheckValue_(rawAuth);
  if (authDenied) return authDenied;
  // দুই ধাপের লগইন চালু থাকলে সরাসরি পাসওয়ার্ড দিয়ে অ্যাডমিন কাজ চলবে না, শুধু লগইনে পাওয়া টোকেন চলবে
  if (rawAuth && typeof rawAuth === "string" && rawAuth.indexOf("tk_") !== 0 && p.action !== "login" && twoFactorOn_()) {
    return jsonOut({success: false, error: "session expired"});
  }
  if (isValidAdminToken_(rawAuth)) {
    p.password = getAdminPassword();
  }

  // ============ নিরাপদে Security Properties-এর অবস্থা দেখা (কোনো secret ফেরত দেয় না) ============
  if (p.action === "securityConfigStatus") {
    // This endpoint exposes admin security configuration; never allow anonymous reads.
    // authCheckValue_ above has already validated a supplied password or session token.
    if (!rawAuth) return jsonOut({success: false, error: "unauthorized"});
    try {
      const props = PropertiesService.getScriptProperties();
      const legacyCaptcha = props.getProperty("CAPTCHA_LEGACY") === "on";
      const totpOn = props.getProperty("TOTP_ON") === "1";
      const totpSecret = !!props.getProperty("TOTP_SECRET");
      let totpState = "off";
      if (totpOn && totpSecret) totpState = "enabled";
      else if (totpOn && !totpSecret) totpState = "misconfigured_missing_secret";
      else if (!totpOn && totpSecret) totpState = "secret_present_but_disabled";
      return jsonOut({
        success: true,
        captchaLegacyEnabled: legacyCaptcha,
        totpState: totpState,
        totpEnabled: totpOn && totpSecret,
        checkedAt: new Date().toISOString()
      });
    } catch (err) {
      return jsonOut({success: false, error: "security_status_unavailable"});
    }
  }

  // ============ অ্যাডমিন লগইন: সঠিক পাসওয়ার্ড দিলে ১৪ দিনের টোকেন ফেরত দেয় ============
  if (p.action === "login") {
    if (!p.password || p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    if (twoFactorOn_()) {
      const authProps = PropertiesService.getScriptProperties();
      if (!p.otp) return jsonOut({success: false, error: "otp required"});
      // The epoch scopes the durable bucket; rotate it only after a valid TOTP,
      // preserving the old behavior of clearing failures after successful login.
      let totpEpoch = String(authProps.getProperty("TOTP_FAILURE_EPOCH") || "");
      if (!/^[a-f0-9-]{16,64}$/i.test(totpEpoch)) {
        totpEpoch = Utilities.getUuid();
        authProps.setProperty("TOTP_FAILURE_EPOCH", totpEpoch);
      }
      if (!totpVerify_(authProps.getProperty("TOTP_SECRET"), p.otp)) {
        const totpQuota = consumeDurableCountersStatusCandidate_([
          { policyId: "totp_failure", identity: "admin-totp:" + totpEpoch }
        ]);
        if (totpQuota === "limited") return jsonOut({success: false, error: "locked"});
        if (totpQuota !== "allowed") return jsonOut({success: false, error: "temporarily unavailable"});
        return jsonOut({success: false, error: "wrong otp"});
      }
      try {
        authProps.setProperty("TOTP_FAILURE_EPOCH", Utilities.getUuid());
      } catch (epochErr) {
        return jsonOut({success: false, error: "temporarily unavailable"});
      }
    }
    logAdminActivity_("admin_login_success", twoFactorOn_() ? "TOTP verified" : "Password verified");
    return jsonOut({success: true, token: issueAdminToken_()});
  }
  if (p.action === "logout") {
    revokeAdminToken_(String(rawAuth || ""));
    return jsonOut({success: true});
  }

  // ============ পাবলিক: পোস্ট শেয়ার প্রিভিউ (Open Graph) ============
  // GitHub Pages স্ট্যাটিক হওয়ায় index.html-এর ?post=id লিংক শেয়ার করলে
  // ফেসবুক/হোয়াটসঅ্যাপ ক্রলার আসল টাইটেল/ছবি দেখতে পায় না (JS দিয়ে বসানো হয়
  // বলে)। তাই শেয়ার করার সময় এই লিংকটা ব্যবহার করা হয় — এটা সার্ভার-সাইডে
  // আসল og:title/og:description/og:image সহ HTML রেন্ডার করে, এবং সাধারণ
  // ভিজিটরকে সাথে সাথে আসল পোস্ট পেজে পাঠিয়ে দেয়।
  if (p.action === "appSEO" && p.id) {
    return renderAppSEOPage_(p.id);
  }
  if (p.action === "postSEO" && p.id) {
    return renderPostSEOPage(p.id);
  }

  // ============ হালকা Health Check — Apps Script/Web App সংযোগ পরীক্ষা ============
  // কোনো Spreadsheet access ছাড়াই উত্তর দেয়। Frontend-এ ব্লগ লোড ব্যর্থ হলে এটি দিয়ে
  // বোঝা যায় সমস্যা Web App-এ নাকি Posts/Spreadsheet data-তে।
  if (p.action === "ping") {
    return jsonOut({success:true, service:"facebook-help-api", time:new Date().toISOString(), version:"posts-v4"});
  }

  // ============ Sitemap.xml — Google-এর জন্য, robots.txt থেকে লিংক করা ============
  if (p.action === "sitemap") {
    return renderSitemapXml();
  }

  // ============ পাবলিক: সই-করা ক্যাপচা প্রশ্ন ============
  if (p.action === "getCaptcha") {
    // Shared rolling 60-second issuance limit; no dependable client IP is exposed here.
    // Lock/cache failures fail closed for CAPTCHA issuance only.
    if (!reserveCaptchaIssue_()) {
      return jsonOut({success:false, error:"captcha_rate_limited", rateLimited:true});
    }
    return jsonOut(issueCaptcha_());
  }

  // এখান থেকে Main শিটের ডেটা প্রয়োজন হতে পারে।
  const sheet = getMainSheet();

  if (p.action === "status" && p.id) {
    const statusId = String(p.id || "").trim().toUpperCase();
    if (!/^APP-\d{8}$/.test(statusId)) return jsonOut({found: false});
    // Status lookup-এ প্রতিটি চেষ্টার জন্য signed, one-time CAPTCHA আবশ্যক।
    // Lock/Cache ব্যর্থতা বা পুনর্ব্যবহৃত token হলে কোনো আবেদন-তথ্য ফেরত যাবে না।
    if (!p.captchaToken || !verifyAndConsumeCaptcha_(p)) return jsonOut({found: false, error: "captcha_or_temporarily_unavailable"});
    // প্রতি আবেদন নম্বরের আলাদা সীমা; একটি ID-র অতিরিক্ত চেষ্টা অন্য আবেদনকারীদের
    // Status lookup বন্ধ করতে পারবে না। Cache ব্যর্থ হলে এই endpoint fail closed।
    const statusBucket = "status_" + statusId;
    if (globalRateLimited_(statusBucket, 10, 60, true)) {
      return jsonOut({found: false, rateLimited: true});
    }
    const values = sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][14] || "").trim().toUpperCase() === statusId) {
        const note = readStatusNote_(statusId) || {};
        return jsonOut({
          found: true,
          name: maskName_(values[i][1]),
          date: values[i][0],
          status: values[i][15] || "\u0985\u09aa\u0995\u09cd\u09b7\u09ae\u09be\u09a8",
          message: note.message || "",
          messageDate: note.updatedAt || ""
        });
      }
    }
    return jsonOut({found: false});
  }

  // ============ PUBLIC: minimal receipt data for re-download ============
  if (p.action === "getReceipt" && p.id && p.phone) {
    const rid = String(p.id).trim().toUpperCase().slice(0, 20);
    const dg = function (x) { return String(x || "").replace(/\D/g, "").slice(-10); };
    const ph = dg(p.phone);
    if (!/^APP-\d{8}$/.test(rid) || ph.length < 10) {
      return jsonOut({success: false, error: "invalid"});
    }

    // Signed CAPTCHA validation and one-time consumption are atomic to prevent
    // concurrent replay of the same token against the receipt endpoint.
    if (!p.captchaToken || !verifyAndConsumeCaptcha_(p)) return jsonOut({success: false, error: "captcha_or_temporarily_unavailable"});

    // Preserve the existing per-application receipt rate limit.
    if (!reserveReceiptAttempt_(rid)) {
      return jsonOut({success: false, error: "too many"});
    }

    const vals = sheet.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      const r = vals[i];
      if (String(r[14]) !== rid) continue;
      if (dg(r[2]) !== ph) break;

      // Allowlist only the four fields needed to create the receipt.
      return jsonOut({
        success: true,
        receipt: {
          id: rid,
          date: (r[0] instanceof Date) ? r[0].toISOString() : String(r[0] || ""),
          fullName: String(r[1] || ""),
          platform: String(r[20] || "")
        }
      });
    }
    return jsonOut({success: false, error: "not found"});
  }

  // ============ পাবলিক: রেজিস্ট্রেশন ফর্মের জন্য আসল পরিসংখ্যান ============
  // - সমাধান হয়েছে: স্ট্যাটাস "সম্পন্ন" থাকা এন্ট্রির সংখ্যা
  // - গড় রেসপন্স টাইম: আবেদনের সময় ও "সম্পন্ন" হওয়ার সময়ের গড় পার্থক্য (মিনিটে)
  // - মোট ভিজিট: trackVisit দিয়ে গণনা করা সংখ্যা
  // এই এন্ডপয়েন্ট পাসওয়ার্ড ছাড়া কাজ করে (রেজিস্ট্রেশন পেজে পাবলিকলি দেখানো হয়) এবং
  // শুধু সংখ্যা ফেরত দেয় — কোনো ব্যক্তিগত তথ্য (নাম, ফোন, ইমেইল ইত্যাদি) ফেরত দেয় না।
  if (p.action === "getStats") {
    return cachedJsonOut("cache_getStats", 3, function () {
      initCountersIfNeeded(sheet);

      const visitorCount = getVisitorTotalCount(getVisitSheet());
      const totalApplications = getPersistentCount("TOTAL_APPLICATIONS");
      const solvedCount = getPersistentCount("SOLVED_COUNT");
      const responseTotalMs = getCounter("RESPONSE_TOTAL_MS");
      const responseCount = getCounter("RESPONSE_COUNT");
      const avgResponseMinutes = responseCount > 0 ? Math.round((responseTotalMs / responseCount) / 60000) : 0;

      return {
        success: true,
        solvedCount: solvedCount,
        totalApplications: totalApplications,
        avgResponseMinutes: avgResponseMinutes,
        visitorCount: visitorCount
      };
    });
  }

  if (p.action === "getReviews") {
    return cachedJsonOut("cache_getReviews", 120, function () {
      const reviewSheet = getReviewSheet();
      const values = reviewSheet.getDataRange().getValues();
      const reviews = [];
      let totalRating = 0;
      let approvedCount = 0;
      for (let i = values.length - 1; i >= 1; i--) {
        const r = values[i];
        if (r[4] === "approved") {
          approvedCount++;
          totalRating += Number(r[2]) || 0;
          if (reviews.length < 20) {
            reviews.push({
              name: r[1],
              rating: r[2],
              text: r[3],
              date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy") : r[0]
            });
          }
        }
      }
      const avgRating = approvedCount > 0 ? Math.round((totalRating / approvedCount) * 10) / 10 : 0;
      return {success: true, reviews: reviews, avgRating: avgRating, totalCount: approvedCount};
    });
  }

  // ============ পাবলিক: সর্বশেষ আপডেট/পোস্ট দেখানো ============
  if (p.action === "getPosts") {
    return cachedJsonOut("cache_getPosts", 300, function () {
      const postSheet = getPostSheet();
      ensurePostCategoryColumn(postSheet);
      ensurePostExtraColumns(postSheet);
      const values = postSheet.getDataRange().getValues();
      // পোস্ট লিস্ট দ্রুত ফেরত দেওয়ার জন্য এখানে Comments শিট পড়া হবে না।
      // কমেন্ট সংখ্যা আলাদা API থেকে লোড হয়; ফলে পুরনো/বড় Comments শিট ব্লগকে আটকে দিতে পারবে না।
      const posts = [];
      for (let i = values.length - 1; i >= 1; i--) {
        const r = values[i];
        if (!r[1]) continue;
        if (isPostDraft(r[12])) continue; // খসড়া পাবলিক সাইটে কখনো দেখানো হয় না
        if (!isPostPublished(r[8])) continue; // সিডিউল করা কিন্তু সময় এখনো হয়নি এমন পোস্ট পাবলিকলি দেখানো হবে না
        const id = getPostId(r, i + 1);
        posts.push({
          id: id,
          title: r[1],
          content: r[2],
          date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy") : r[0],
          imageUrl: blogImageUrl(r[4]),
          videoUrl: blogVideoEmbedUrl(r[5]),
          likes: Number(r[6]) || 0,
          views: Number(r[9]) || 0,
          updated: r[13] instanceof Date ? Utilities.formatDate(r[13], Session.getScriptTimeZone(), "dd/MM/yyyy") : "",
          commentCount: 0,
          category: r[7] || "সাধারণ আপডেট"
        });
      }
      return {success: true, posts: posts};
    });
  }

  // ============ পাবলিক: অ্যাপের ক্লিক/শেয়ার গণনা ============
  if (p.action === "trackAppClick" && p.id) {
    const kind = p.t === "share" ? "share" : "click";
    const tLock = LockService.getScriptLock();
    try {
      if (!tLock.tryLock(3000)) return jsonOut({success: false});
      const sh = getAppsSheet_();
      const row = findAppRowById_(sh, String(p.id));
      if (!row) return jsonOut({success: false});
      const col = kind === "share" ? 11 : 9;
      const cell = sh.getRange(row, col);
      cell.setValue((Number(cell.getValue()) || 0) + 1);
      return jsonOut({success: true});
    } catch (err) {
      return jsonOut({success: false});
    } finally {
      try { tLock.releaseLock(); } catch (e2) {}
    }
  }

  // ============ পাবলিক: সাইটের "ডাউনলোড ও লিংক" তালিকা (অ্যাডমিনের Apps / Download Links থেকে) ============
  if (p.action === "getPublicApps") {
    return cachedJsonOut("cache_getPublicApps", 120, function () {
      const sh = getAppsSheet_(), vals = sh.getDataRange().getValues(), apps = [];
      for (let i = vals.length - 1; i >= 1; i--) {
        if (!vals[i][0]) continue;
        const url = String(vals[i][3] || "");
        if (!/^https?:\/\//i.test(url)) continue;
        if (isAppHidden_(vals[i][9])) continue;
        apps.push({
          id: String(vals[i][0]),
          title: String(vals[i][1] || ""),
          version: String(vals[i][2] || ""),
          url: url,
          icon: /^https?:\/\//i.test(String(vals[i][4] || "")) ? String(vals[i][4]) : "",
          description: String(vals[i][5] || "").slice(0, 200)
        });
        if (apps.length >= 20) break;
      }
      return {success: true, apps: apps};
    });
  }

  // ============ পাবলিক: ব্লগ সাবস্ক্রাইবারের সংখ্যা ============
  if (p.action === "getSubscriberCount") {
    return cachedJsonOut("cache_getSubscriberCount", 30, function () {
      const subSheet = getSubscribeSheet();
      let count = 0;
      if (subSheet.getLastRow() > 1) subSheet.getRange(2, 1, subSheet.getLastRow() - 1, 3).getValues().forEach(function (r) { if (r[1] && String(r[2] || "") !== "pending") count++; });
      return {success: true, count: count};
    });
  }

  // ============ পাবলিক: ইমেইলের নিশ্চিতকরণ লিংক ============
  if (p.action === "confirmSubscription") {
    if (globalRateLimited_("confirm_subscription", 12, 60, true)) return HtmlService.createHtmlOutput("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।");
    const ce = String(p.e || "").trim().toLowerCase();
    const okTok = ce.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ce) && String(p.t || "") === subToken_(ce);
    let done = false;
    if (okTok) {
      const csh = getSubscribeSheet(), cv = csh.getDataRange().getValues();
      for (let i = 1; i < cv.length; i++) {
        if (String(cv[i][1] || "").trim().toLowerCase() === ce) {
          if (String(cv[i][2] || "") === "pending") { csh.getRange(i + 1, 3).setValue("confirmed"); try { sendTelegramMessage("নতুন নিশ্চিত ব্লগ সাবস্ক্রাইবার: " + ce); } catch (eT) {} }
          done = true; break;
        }
      }
      clearCache(["cache_getSubscriberCount", "cache_listSubscribers"]);
    }
    const mm = done ? "✅ আপনার ইমেইল নিশ্চিত হয়েছে। এখন থেকে নতুন পোস্টের খবর পাবেন।" : "লিংকটি সঠিক নয় বা মেয়াদ শেষ। সাইট থেকে আবার সাবস্ক্রাইব করুন।";
    return HtmlService.createHtmlOutput('<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>সাবস্ক্রিপশন</title></head><body style="font-family:sans-serif;max-width:480px;margin:60px auto;padding:0 18px;text-align:center;line-height:1.7;"><h2 style="color:#1f4d3a;">' + mm + '</h2><p><a target="_top" href="' + escapeForHtmlAttr(SITE_URL) + '" style="color:#1f4d3a;font-weight:700;">সাইটে ফিরে যান →</a></p></body></html>');
  }
  // ============ পাবলিক: ব্লগ সাবস্ক্রাইব করা — ইমেইল সেভ করা, ডুপ্লিকেট হলে already:true ============
  if (p.action === "subscribeToBlog") {
    const email = String(p.email || "").trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (email.length > 254 || !emailPattern.test(email)) {
      return jsonOut({success: false, error: "invalid email"});
    }
    // স্প্যাম সাবস্ক্রাইব ঠেকাতে ঘণ্টায় সর্বোচ্চ ৩০টা
    if (globalRateLimited_("subscribe", 30, 3600)) {
      return jsonOut({success: false, error: "too many"});
    }
    const subSheet = getSubscribeSheet();
    const values = subSheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][1] || "").trim().toLowerCase() === email) {
        return jsonOut({success: true, already: true});
      }
    }
    subSheet.appendRow(sanitizeRow([new Date(), email, "pending"]));
    clearCache(["cache_getSubscriberCount"]);
    let confMailed = false;
    try {
      if (mailQuotaOk_(15)) {
        const cu = ScriptApp.getService().getUrl() + "?action=confirmSubscription&e=" + encodeURIComponent(email) + "&t=" + subToken_(email);
        MailApp.sendEmail(email, "ইমেইল নিশ্চিত করুন — সোশ্যাল মিডিয়া সমস্যা সমাধান",
          "আসসালামু আলাইকুম,\n\nআপনি আমাদের ব্লগের নতুন পোস্টের ইমেইল পেতে সাবস্ক্রাইব করেছেন। নিশ্চিত করতে নিচের লিংকে একবার চাপুন:\n\n" + cu +
          "\n\nআপনি যদি এটা না করে থাকেন, ইমেইলটি উপেক্ষা করুন। নিশ্চিত না করলে কোনো ইমেইল যাবে না।\n\nধন্যবাদ,\nমোঃ আলামিন ইসলাম\n" + SITE_URL);
        confMailed = true;
      }
    } catch (eConf) {}
    return jsonOut({success: true, already: false, pending: true, mailed: confMailed});
  }

  // ============ অ্যাডমিন: গোপন (private) ছবি দেখানো — শুধু অ্যাডমিন টোকেন/পাসওয়ার্ড থাকলে ============
  if (p.action === "adminImage") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const imgId = String(p.id || "").replace(/[^\w-]/g, "").slice(0, 80);
    const w = Math.max(80, Math.min(1000, parseInt(p.w || "300", 10) || 300));
    if (!imgId) return jsonOut({success:false,error:"invalid"});
    try {
      const f = DriveApp.getFileById(imgId);
      // শুধু আবেদনের দুই ফোল্ডারের ফাইল দেখানো যাবে, অন্য কোনো Drive ফাইল না
      let okFolder = false;
      const par = f.getParents();
      while (par.hasNext()) { const nm = par.next().getName(); if (nm === "Registration Screenshots" || nm === "Applicant Photos") okFolder = true; }
      if (!okFolder) return jsonOut({success:false,error:"not allowed"});
      let blob = null;
      try {
        const tr = UrlFetchApp.fetch("https://drive.google.com/thumbnail?id=" + imgId + "&sz=w" + w, {muteHttpExceptions: true, headers: {Authorization: "Bearer " + ScriptApp.getOAuthToken()}});
        if (tr.getResponseCode() === 200) blob = tr.getBlob();
      } catch (te) {}
      if (!blob) { const b = f.getBlob(); if (b.getBytes().length < 1500000) blob = b; }
      if (!blob) return jsonOut({success:false,error:"no image"});
      return jsonOut({success:true, data: "data:" + (blob.getContentType() || "image/jpeg") + ";base64," + Utilities.base64Encode(blob.getBytes())});
    } catch (ie) { return jsonOut({success:false,error:"not found"}); }
  }

  // ============ অ্যাডমিন: আগের সব আবেদনের ছবি/স্ক্রিনশট "শুধু মালিক" করা (একবার চালালেই হয়) ============
  if (p.action === "lockOldUploads") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const result = {attempted:0, changed:0, alreadyPrivate:0, failed:0, failedFolders:0};
    ["Registration Screenshots", "Applicant Photos"].forEach(function(fn) {
      let folders;
      try {
        folders = DriveApp.getFoldersByName(fn);
      } catch (folderLookupErr) {
        result.failed++;
        result.failedFolders++;
        return;
      }
      while (true) {
        let folder;
        try {
          if (!folders.hasNext()) break;
          folder = folders.next();
        } catch (folderIterErr) {
          result.failed++;
          result.failedFolders++;
          break;
        }
        let files;
        try {
          files = folder.getFiles();
        } catch (fileListErr) {
          result.failed++;
          result.failedFolders++;
          continue;
        }
        while (true) {
          let fl;
          try {
            if (!files.hasNext()) break;
            fl = files.next();
          } catch (fileIterErr) {
            result.failed++;
            result.failedFolders++;
            break;
          }
          result.attempted++;
          try {
            if (fl.getSharingAccess() === DriveApp.Access.PRIVATE) {
              result.alreadyPrivate++;
              continue;
            }
            fl.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
            if (fl.getSharingAccess() === DriveApp.Access.PRIVATE) {
              result.changed++;
            } else {
              result.failed++;
            }
          } catch (permissionErr) {
            result.failed++;
          }
        }
      }
    });
    result.success = result.failed === 0;
    result.partial = result.failed > 0 && (result.changed + result.alreadyPrivate) > 0;
    result.status = result.success ? "complete" : (result.partial ? "partial" : "failed");
    return jsonOut(result);
  }

  // ============ অ্যাডমিন: ব্লগ সাবস্ক্রাইবার তালিকা ============
  if (p.action === "listSubscribers") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    return cachedJsonOut("cache_listSubscribers", 30, function () {
      const subSheet = getSubscribeSheet();
      const values = subSheet.getDataRange().getValues();
      const subscribers = [];
      for (let i = values.length - 1; i >= 1; i--) {
        const email = String(values[i][1] || "").trim();
        if (!email) continue;
        subscribers.push({ rowIndex: i + 1, date: values[i][0] instanceof Date ? Utilities.formatDate(values[i][0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : values[i][0], email: email });
      }
      return {success: true, subscribers: subscribers};
    });
  }

  // ============ অ্যাডমিন: সাবস্ক্রাইবার মুছে ফেলা ============
  if (p.action === "deleteSubscriber") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const row = parseInt(p.row, 10);
    if (!row || row < 2) return jsonOut({success: false, error: "invalid row"});
    const subSheet = getSubscribeSheet();
    if (row > subSheet.getLastRow()) return jsonOut({success: false, error: "not found"});
    subSheet.deleteRow(row);
    clearCache(["cache_getSubscriberCount", "cache_listSubscribers"]);
    return jsonOut({success: true});
  }


  // ============ অ্যাডমিন: সাইট সেটিংস ============
  if (p.action === "getSiteSettings") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const props = PropertiesService.getScriptProperties();
    const defaults = {siteTitle:"Facebook Help", whatsapp:"01764324313", facebook:"https://www.facebook.com/AlaminIslamAi13", youtube:"", telegram:"", waChannel:"", contactEmail:ADMIN_EMAIL};
    const settings = {};
    Object.keys(defaults).forEach(function(k){ settings[k] = props.getProperty("SITE_" + k.toUpperCase()) || defaults[k]; });
    return jsonOut({success:true, settings:settings});
  }
  if (p.action === "saveSiteSettings") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const props = PropertiesService.getScriptProperties();
    ["siteTitle","whatsapp","facebook","youtube","telegram","waChannel","contactEmail"].forEach(function(k){ if (p[k] !== undefined) props.setProperty("SITE_" + k.toUpperCase(), String(p[k] || "").trim().slice(0,500)); });
    clearCache(["cache_siteSettings"]);
    return jsonOut({success:true});
  }
  if (p.action === "getPublicSiteSettings") {
    return cachedJsonOut("cache_siteSettings", 300, function(){
      const props=PropertiesService.getScriptProperties();
      return {success:true,settings:{siteTitle:props.getProperty("SITE_SITETITLE")||"Facebook Help",whatsapp:props.getProperty("SITE_WHATSAPP")||"01764324313",facebook:props.getProperty("SITE_FACEBOOK")||"https://www.facebook.com/AlaminIslamAi13",youtube:props.getProperty("SITE_YOUTUBE")||"",telegram:props.getProperty("SITE_TELEGRAM")||"",waChannel:props.getProperty("SITE_WACHANNEL")||"",contactEmail:props.getProperty("SITE_CONTACTEMAIL")||ADMIN_EMAIL}};
    });
  }
  // ============ অ্যাডমিন: এক ক্লিকে Google Drive-এ ডেটা ব্যাকআপ ============
  if (p.action === "backupNow") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    try { const result=createSiteBackup_(); return jsonOut({success:true,folderName:result.folderName,files:result.files}); }
    catch(err) { return jsonOut({success:false,error:String(err&&err.message?err.message:err)}); }
  }
  if (p.action === "setupDailyBackup") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    try { setupDailyBackupTrigger_(); logAdminActivity_("setup_daily_backup","Daily backup trigger enabled"); return jsonOut({success:true,message:"Daily backup enabled"}); }
    catch(err) { return jsonOut({success:false,error:String(err&&err.message?err.message:err)}); }
  }
  if (p.action === "getApplicationHistory") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const rowNum=parseInt(p.row,10);
    if(!validMainSheetRow_(sheet,rowNum)) return jsonOut({success:false,error:"not found"});
    ensureMainWorkflowColumns_(sheet);
    const r=sheet.getRange(rowNum,1,1,Math.max(23,sheet.getLastColumn())).getValues()[0];
    const tz=Session.getScriptTimeZone();
    const fmt=function(v){ if(!v) return ""; const d=v instanceof Date?v:new Date(v); return isNaN(d.getTime())?String(v):Utilities.formatDate(d,tz,"dd/MM/yyyy HH:mm"); };
    const events=[];
    if(r[0]) events.push({date:fmt(r[0]),action:"আবেদন জমা",details:"নতুন আবেদন জমা হয়েছে"});
    try { const hs=getApplicationHistorySheet_(), hv=hs.getDataRange().getValues(); for(let i=hv.length-1;i>=1;i--){ if(Number(hv[i][1])===rowNum) events.push({date:fmt(hv[i][0]),action:String(hv[i][3]||""),details:String(hv[i][4]||"")}); } } catch(e) {}
    try { const as=getAdminActivitySheet_(), av=as.getDataRange().getValues(); for(let i=av.length-1;i>=1;i--){ const d=String(av[i][2]||""),m=d.match(/(?:^|\b)row=(\d+)\b/); if(!m||Number(m[1])!==rowNum) continue; const a=String(av[i][1]||""); const mapped=a==="update_status"?"স্ট্যাটাস পরিবর্তন":a==="payment_status"?"পেমেন্ট স্ট্যাটাস":a==="followup_update"?"ফলো-আপ তারিখ":a==="update_note"?"প্রাইভেট নোট":a; events.push({date:fmt(av[i][0]),action:mapped,details:d}); } } catch(e) {}
    const seen={}; const unique=events.filter(function(ev){const k=ev.date+"|"+ev.action+"|"+ev.details;if(seen[k])return false;seen[k]=1;return true;}).sort(function(a,b){return String(b.date).localeCompare(String(a.date));});
    return jsonOut({success:true,row:rowNum,appId:String(r[14]||"N/A"),current:{status:String(r[15]||"অপেক্ষমান"),paymentStatus:String(r[21]||"অযাচাইকৃত"),followupDate:fmt(r[22]),completedAt:fmt(r[19])},events:unique.slice(0,100)});
  }

  if (p.action === "listAdminActivity") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const sh=getAdminActivitySheet_(), vals=sh.getDataRange().getDisplayValues(), rows=[];
    for(let i=vals.length-1;i>=1 && rows.length<100;i--) rows.push({date:vals[i][0],action:vals[i][1],details:vals[i][2]});
    return jsonOut({success:true,rows:rows});
  }
  if (p.action === "listTrash") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const sh = getTrashSheet_(), vals = sh.getDataRange().getDisplayValues(), rows = [];
    const labels = {post: "পোস্ট", application: "আবেদন", app: "অ্যাপ/লিংক"};
    for (let i = vals.length - 1; i >= 1; i--) {
      const type = String(vals[i][1] || "");
      let title = "", appId = "";
      try {
        const pl = JSON.parse(String(vals[i][3] || "[]"));
        title = String(pl[1] || "");
        if (type === "application") appId = String(pl[14] || "");
      } catch (e) {}
      rows.push({rowIndex: i + 1, date: vals[i][0], type: type, label: labels[type] || type, title: title, appId: appId, originalRow: vals[i][2]});
    }
    return jsonOut({success:true,rows:rows});
  }
  if (p.action === "restoreTrash") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const rLock = LockService.getScriptLock();
    let restoredType = "", restoredLabel = "";
    try {
      rLock.waitLock(15000);
      const tr = getTrashSheet_();
      let row = parseInt(p.row, 10), tv = null, type = "", payload = null;
      if (String(p.type || "") === "application" || p.appId) {
        const appId=String(p.appId||"").trim();
        if(!appId||appId==="N/A"||appId.length>100||!/^[A-Za-z0-9_-]{1,100}$/.test(appId))return jsonOut({success:false,error:"invalid application id"});
        const trashValues=tr.getDataRange().getValues(), matches=[];
        for(let ti=1;ti<trashValues.length;ti++){
          if(String(trashValues[ti][1]||"")!=="application")continue;
          try{const candidate=reviveTrashPayload_(JSON.parse(String(trashValues[ti][3]||"[]")));if(Array.isArray(candidate)&&String(candidate[14]||"").trim()===appId)matches.push(ti+1);}catch(_){ }
        }
        if(matches.length!==1)return jsonOut({success:false,error:matches.length>1?"duplicate trashed application id":"trashed application not found"});
        row=matches[0];
      }
      if (!row || row < 2 || row > tr.getLastRow()) return jsonOut({success:false,error:"not found"});
      tv = tr.getRange(row, 1, 1, 4).getValues()[0]; type = String(tv[1]);
      try { payload = reviveTrashPayload_(JSON.parse(String(tv[3]))); } catch (e) { return jsonOut({success:false,error:"corrupt trash item"}); }
      if (!Array.isArray(payload)) return jsonOut({success:false,error:"corrupt trash item"});
      if (type === "post") {
        const ps = getPostSheet(); ensurePostCategoryColumn(ps); ensurePostExtraColumns(ps);
        ps.appendRow(sanitizeRow(payload));
        restoredLabel = "Restored post " + (payload[1] || "");
      } else if (type === "application") {
        ensureMainWorkflowColumns_(sheet);
        const restoreAppId = String(payload[14] || "").trim();
        if (!restoreAppId || restoreAppId === "N/A" || !/^[A-Za-z0-9_-]{1,100}$/.test(restoreAppId)) {
          return jsonOut({success:false,error:"invalid trashed application id"});
        }
        const existingApplication = findUniqueMainApplicationRowById_(sheet, restoreAppId);
        if (existingApplication.success || existingApplication.error === "duplicate application id") {
          return jsonOut({success:false,error:"application id already exists"});
        }
        if (existingApplication.error !== "application not found") {
          return jsonOut({success:false,error:"application id could not be verified"});
        }
        sheet.appendRow(sanitizeRow(payload));
        restoredLabel = "Restored application " + (payload[1] || "") + " (" + restoreAppId + ")";
      } else if (type === "app") {
        const appId = String(payload[0] || "").trim();
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(appId)) return jsonOut({success:false,error:"invalid app id"});
        const appsSheet = getAppsSheet_();
        if (findAppRowById_(appsSheet, appId)) return jsonOut({success:false,error:"app id already exists"});
        appsSheet.appendRow(sanitizeRow(payload));
        restoredLabel = "Restored app " + (payload[1] || "") + " (" + appId + ")";
      } else {
        return jsonOut({success:false,error:"unsupported type"});
      }
      // Keep the restored row and Trash deletion atomic. All secondary work runs after lock release.
      tr.deleteRow(row);
      restoredType = type;
    } finally {
      try { rLock.releaseLock(); } catch (_) {}
    }
    if (restoredType === "post") {
      clearCache(["cache_getPosts","cache_approvedCommentCounts"]);
      autoSnapshot_();
      logAdminActivity_("restore_post", restoredLabel);
    } else if (restoredType === "application") {
      clearCache(["cache_getStats","cache_getHomeData"]);
      logAdminActivity_("restore_application", restoredLabel);
    } else if (restoredType === "app") {
      clearCache(["cache_getPublicApps"]);
      logAdminActivity_("restore_app", restoredLabel);
    }
    return jsonOut({success:true,type:restoredType});
  }

  // ============ গুগল ইন্ডেক্স অটো-চেক (আলাদা Checker স্ক্রিপ্টের মাধ্যমে) ============
  if (p.action === "checkGoogleIndex") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const CHECKER_URL = PropertiesService.getScriptProperties().getProperty("CHECKER_URL") || "";
    const CHECKER_KEY = PropertiesService.getScriptProperties().getProperty("CHECKER_KEY") || "";
    if (!CHECKER_URL) return jsonOut({success:false,error:"checker not configured"});
    const cSlugs = String(p.slugs || "").split(",").map(function (s) { return s.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8); }).filter(Boolean).slice(0, 25);
    if (!cSlugs.length) return jsonOut({success:false,error:"কোনো বৈধ পোস্ট ID পাওয়া যায়নি"});
    const cUrls = cSlugs.map(function (s) { return "https://alamingazi533.github.io/p/" + s + ".html"; });
    let cResp;
    let cLastEx = "";
    for (let cTry = 0; cTry < 2 && !cResp; cTry++) {
      try {
        cResp = JSON.parse(UrlFetchApp.fetch(CHECKER_URL + "?key=" + encodeURIComponent(CHECKER_KEY) + "&urls=" + encodeURIComponent(cUrls.join("\n")), {muteHttpExceptions: true, followRedirects: true}).getContentText());
      } catch (e) { cResp = null; cLastEx = String(e && e.message || e).slice(0, 120); Utilities.sleep(1500); }
    }
    if (!cResp) return jsonOut({success:false,error:"checker unreachable: " + cLastEx});
    if (!cResp || !cResp.success) return jsonOut({success:false,error:(cResp && cResp.error) || "checker failed"});
    // Network retry and wait happen BEFORE acquiring the project-wide lock.
    // This keeps unrelated admin/public operations responsive while the checker is slow.
    try {
      const cBad = cUrls.filter(function (u) { const r0 = (cResp.results || {})[u]; return r0 && r0.error; });
      if (cBad.length) {
        Utilities.sleep(2500);
        const cR2 = JSON.parse(UrlFetchApp.fetch(CHECKER_URL + "?key=" + encodeURIComponent(CHECKER_KEY) + "&urls=" + encodeURIComponent(cBad.join("\n")), {muteHttpExceptions: true, followRedirects: true}).getContentText());
        if (cR2 && cR2.success && cR2.results) {
          cBad.forEach(function (u) { if (cR2.results[u] && !cR2.results[u].error) cResp.results[u] = cR2.results[u]; });
        }
      }
    } catch (e) {}
    const cProps = PropertiesService.getScriptProperties();
    const cLock = LockService.getScriptLock();
    let cLocked = false, cMap = {}, cErr = "", cOk = 0, cFailed = 0, cMissing = 0;
    try { cLocked = cLock.tryLock(20000); } catch (eLock) { cLocked = false; }
    if (!cLocked) return jsonOut({success:false,error:"index status is busy; try again"});
    try {
      // Re-read the latest map only after locking, then merge this request's results.
      try {
        const rawMap = cProps.getProperty("GOOGLE_STATUS");
        cMap = rawMap ? (JSON.parse(rawMap) || {}) : {};
        if (!cMap || typeof cMap !== "object" || Array.isArray(cMap)) cMap = {};
      } catch (eMap) { cMap = {}; }
      cSlugs.forEach(function (s, i) {
        const r = (cResp.results || {})[cUrls[i]];
        if (!r) { cMissing++; return; }
        if (r.error) { cErr = String(r.error).slice(0, 160); cFailed++; return; }
        if (r.verdict === "PASS") { cMap[s] = "indexed"; cOk++; }
        else if (r.verdict === "FAIL") { if (cMap[s] === "indexed") delete cMap[s]; cOk++; }
        else { cFailed++; cErr = "unknown checker verdict"; }
      });
      cProps.setProperty("GOOGLE_STATUS", JSON.stringify(cMap));
    } finally {
      try { cLock.releaseLock(); } catch (eRel) {}
    }
    return jsonOut({success:cFailed === 0 && cMissing === 0,status:cMap,checked:cOk,failed:cFailed,missing:cMissing,partial:cFailed > 0 || cMissing > 0,error:cErr});
  }
  // ============ গুগল সার্চ রিপোর্ট (Search Console, গত ২৮ দিন) — ৬ ঘণ্টা ক্যাশ ============
  if (p.action === "getSearchReport") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const srCache = CacheService.getScriptCache();
    if (String(p.fresh || "") === "1" && globalRateLimited_("search_report_force_refresh", 1, 600, true)) {
      return jsonOut({success:false,error:"রিপোর্ট নতুন করে আনার অনুরোধ সীমিত। ১০ মিনিট পরে আবার চেষ্টা করুন।"});
    }
    if (String(p.fresh || "") !== "1") {
      const hit = srCache.get("searchReport");
      if (hit) { try { const o = JSON.parse(hit); o.cached = true; return jsonOut(o); } catch (eC) {} }
    }
    const SR_URL = PropertiesService.getScriptProperties().getProperty("CHECKER_URL") || "";
    const SR_KEY = PropertiesService.getScriptProperties().getProperty("CHECKER_KEY") || "";
    let sr = null, srEx = "";
    for (let t = 0; t < 2 && !sr && SR_URL && SR_KEY; t++) {
      try { sr = JSON.parse(UrlFetchApp.fetch(SR_URL + "?key=" + encodeURIComponent(SR_KEY) + "&report=1", {muteHttpExceptions: true, followRedirects: true}).getContentText()); }
      catch (e) { sr = null; srEx = String(e && e.message || e).slice(0, 120); Utilities.sleep(1200); }
    }
    if (!sr) return jsonOut({success:false,error:"checker unreachable: " + srEx});
    if (!sr.success) return jsonOut({success:false,error:sr.error || "report failed (চেকার স্ক্রিপ্ট নতুন করে ডিপ্লয় করেছেন?)"});
    if (!Array.isArray(sr.queries)) return jsonOut({success:false,error:"চেকার স্ক্রিপ্ট পুরোনো সংস্করণে আছে। checker.gs-এর নতুন কোড সেই প্রজেক্টে বসিয়ে Deploy → Manage deployments → Edit → New version করুন।"});
    if (sr.queries.length > 100) sr.queries = sr.queries.slice(0, 100);
    const srText = JSON.stringify(sr);
    if (srText.length > 90000) return jsonOut({success:false,error:"সার্চ রিপোর্টের আকার নিরাপদ সীমার বেশি; রিপোর্ট সংক্ষিপ্ত করে আবার চেষ্টা করুন।"});
    try { srCache.put("searchReport", srText, 21600); } catch (eP) {}
    return jsonOut(sr);
  }
  // ============ গুগল ইন্ডেক্স স্ট্যাটাস (slug -> "indexed" | "submitted") ============
  if (p.action === "getGoogleStatus" || p.action === "setGoogleStatus") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const gLock = LockService.getScriptLock();
    let gLocked = false;
    try { gLocked = gLock.tryLock(15000); } catch (eLock) { gLocked = false; }
    if (!gLocked) return jsonOut({success:false,error:"Google status is busy; try again"});
    try {
    const gProps = PropertiesService.getScriptProperties();
    let gMap = {};
    const gRaw = gProps.getProperty("GOOGLE_STATUS");
    if (gRaw) { try { gMap = JSON.parse(gRaw) || {}; } catch (e) { gMap = {}; } }
    else { ["6ecf7f09","7839cc81","34a4c70e","8ff98368","992abb34","6536b57d","c5a48939","4a69f0cb","6cae20df","411c670d","3de61ecf","36923db2","ec80e8ab","3320f7cd","d4d1d775","b38e47f6","a0bffbee","1b62d3c0","dbfc012d","d791e0d3","88252990","91957b7b","41453083","8bb5d20a","e2b1ef39","259fd7ca"].forEach(function (s) { gMap[s] = "indexed"; }); gProps.setProperty("GOOGLE_STATUS", JSON.stringify(gMap)); }
    if (p.action === "setGoogleStatus") {
      const gSlug = String(p.slug || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
      const gState = String(p.state == null ? "" : p.state);
      if (!/^[a-z0-9]{8}$/.test(gSlug) || ["indexed","submitted",""].indexOf(gState) === -1) return jsonOut({success:false,error:"invalid status"});
      if (gState === "indexed" || gState === "submitted") gMap[gSlug] = gState; else delete gMap[gSlug];
      gProps.setProperty("GOOGLE_STATUS", JSON.stringify(gMap));
    }
    return jsonOut({success:true,status:gMap});
    } finally { if (gLocked) { try { gLock.releaseLock(); } catch (_) {} } }
  }
  if (p.action === "emptyTrash") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const eLock = LockService.getScriptLock();
    try {
      eLock.waitLock(15000);
      const tr = getTrashSheet_(), last = tr.getLastRow();
      const n = last > 1 ? last - 1 : 0;
      if (n > 0) tr.deleteRows(2, n);
      logAdminActivity_("empty_trash", "Emptied Trash (" + n + " items)");
      return jsonOut({success:true,count:n});
    } finally {
      eLock.releaseLock();
    }
  }
  if (p.action === "getStatusMessages") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const rawOffset = p.offset == null || p.offset === "" ? "0" : String(p.offset);
    const rawLimit = p.limit == null || p.limit === "" ? "200" : String(p.limit);
    if (!/^\d{1,9}$/.test(rawOffset) || !/^\d{1,3}$/.test(rawLimit)) return jsonOut({success:false,error:"invalid pagination"});
    const offset = Number(rawOffset), limit = Number(rawLimit);
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(limit) || limit < 1 || limit > 200) return jsonOut({success:false,error:"invalid pagination"});
    const sh = getStatusNotesSheet_(), last = sh.getLastRow(), total = Math.max(0, last - 1), map = {};
    if (offset > total) return jsonOut({success:false,error:"pagination offset out of range",total:total});
    const count = Math.min(limit, total - offset);
    if (count > 0) {
      // Newest-first. First occurrence wins, so the newest note for a duplicate AppId is retained.
      const firstRow = last - offset - count + 1;
      const rows = sh.getRange(firstRow, 1, count, 2).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        const id = String(rows[i][0] || "").trim();
        if (id && !Object.prototype.hasOwnProperty.call(map, id)) map[id] = String(rows[i][1] || "");
      }
    }
    const nextOffset = offset + count;
    return jsonOut({success:true,messages:map,offset:offset,limit:limit,total:total,nextOffset:nextOffset < total ? nextOffset : null,hasMore:nextOffset < total});
  }
  if (p.action === "setStatusMessage") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const smId = String(p.id || "").trim();
    const smMsg = String(p.message || "").trim().slice(0, 500);
    if (!smId || smId === "N/A") return jsonOut({success:false,error:"no id"});
    const smLock = LockService.getScriptLock();
    try {
      smLock.waitLock(15000);
      const sh = getStatusNotesSheet_(), last = sh.getLastRow();
      let found = 0;
      if (last > 1) {
        const ids = sh.getRange(2, 1, last - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) { if (String(ids[i][0]) === smId) { found = i + 2; break; } }
      }
      const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
      if (!smMsg) { if (found) sh.deleteRow(found); }
      else if (found) { sh.getRange(found, 2, 1, 2).setValues([[smMsg, stamp]]); }
      else { sh.appendRow([smId, smMsg, stamp]); }
    } finally {
      smLock.releaseLock();
    }
    logAdminActivity_("status_message", "id=" + smId);
    return jsonOut({success:true});
  }
  if (p.action === "deleteTrash") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const dLock = LockService.getScriptLock();
    let deletedTrashLabel = "";
    try {
      dLock.waitLock(15000);
      const tr = getTrashSheet_(), row = parseInt(p.row, 10);
      if (!row || row < 2 || row > tr.getLastRow()) return jsonOut({success:false,error:"not found"});
      deletedTrashLabel = String(tr.getRange(row, 2).getValue() || "");
      tr.deleteRow(row);
    } finally {
      dLock.releaseLock();
    }
    logAdminActivity_("delete_trash_permanent", "Permanently deleted from Trash: " + deletedTrashLabel);
    return jsonOut({success:true});
  }

  // ============ হোমপেজে একসাথে stats+reviews আনতে একটা মাত্র রিকোয়েস্ট (আগে ২টা আলাদা কল লাগতো) ============
  if (p.action === "getHomeData") {
    return cachedJsonOut("cache_getHomeData", 60, function () {
      return {
        success: true,
        stats: computeStatsData(),
        reviews: computeReviewsData()
      };
    });
  }

  function computeStatsData() {
    const mainSheet = getMainSheet();
    initCountersIfNeeded(mainSheet);
    const visitorCount = getVisitorTotalCount(getVisitSheet());
    const totalApplications = getPersistentCount("TOTAL_APPLICATIONS");
    const solvedCount = getPersistentCount("SOLVED_COUNT");
    const responseTotalMs = getCounter("RESPONSE_TOTAL_MS");
    const responseCount = getCounter("RESPONSE_COUNT");
    const avgResponseMinutes = responseCount > 0 ? Math.round((responseTotalMs / responseCount) / 60000) : 0;
    return {solvedCount: solvedCount, totalApplications: totalApplications, avgResponseMinutes: avgResponseMinutes, visitorCount: visitorCount};
  }

  function computeReviewsData() {
    const reviewSheet = getReviewSheet();
    const values = reviewSheet.getDataRange().getValues();
    const reviews = [];
    let totalRating = 0;
    let approvedCount = 0;
    for (let i = values.length - 1; i >= 1; i--) {
      const r = values[i];
      if (r[4] === "approved") {
        approvedCount++;
        totalRating += Number(r[2]) || 0;
        if (reviews.length < 20) {
          reviews.push({
            name: r[1],
            rating: r[2],
            text: r[3],
            date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy") : r[0]
          });
        }
      }
    }
    const avgRating = approvedCount > 0 ? Math.round((totalRating / approvedCount) * 10) / 10 : 0;
    return {reviews: reviews, avgRating: avgRating, totalCount: approvedCount};
  }

  // ============ পোস্ট আইডি ধরে অনুমোদিত কমেন্ট সংখ্যা গণনা (getPosts/listPosts এ ব্যবহৃত) ============
  function getApprovedCommentCounts() {
    const cache = CacheService.getScriptCache();
    const key = "cache_approvedCommentCounts";
    try {
      const cached = cache.get(key);
      if (cached) return JSON.parse(cached);
    } catch (err) {}
    const commentSheet = getCommentSheet();
    const values = commentSheet.getDataRange().getValues();
    const counts = {};
    for (let i = 1; i < values.length; i++) {
      const r = values[i];
      if (r[4] === "approved" && r[1]) {
        counts[r[1]] = (counts[r[1]] || 0) + 1;
      }
    }
    try { cache.put(key, JSON.stringify(counts), 300); } catch (err) {}
    return counts;
  }

  // ============ পাবলিক: একটি পোস্টের অনুমোদিত কমেন্টগুলো দেখানো ============
  if (p.action === "getComments") {
    const postId = String(p.postId || "").trim();
    const commentSheet = getCommentSheet();
    const values = commentSheet.getDataRange().getValues();
    const comments = [];
    for (let i = 1; i < values.length; i++) {
      const r = values[i];
      if (String(r[1]) === postId && r[4] === "approved") {
        comments.push({
          name: r[2],
          text: r[3],
          date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy") : r[0]
        });
      }
    }
    return jsonOut({success: true, comments: comments});
  }

  // ============ অ্যাডমিন: সব কমেন্ট তালিকা (মডারেশনের জন্য) ============
  if (p.action === "listComments") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const commentSheet = getCommentSheet();
    const values = commentSheet.getDataRange().getValues();
    const comments = [];
    for (let i = values.length - 1; i >= 1; i--) {
      const r = values[i];
      if (!r[3]) continue;
      comments.push({
        rowIndex: i + 1,
        date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : r[0],
        postId: r[1],
        name: r[2],
        text: r[3],
        status: r[4] || "pending"
      });
    }
    return jsonOut({success: true, comments: comments});
  }

  // ============ অ্যাডমিন: কমেন্ট অনুমোদন/বাতিল/মুছে ফেলা ============
  if (p.action === "commentAction") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const commentSheet = getCommentSheet();
    const row = parseInt(p.row, 10);
    if (!row) {
      return jsonOut({success: false, error: "no row"});
    }
    if (p.status === "delete") {
      commentSheet.deleteRow(row);
    } else {
      commentSheet.getRange(row, 5).setValue(p.status);
    }
    return jsonOut({success: true});
  }

  // ============ অ্যাডমিন: পোস্ট তালিকা (মুছে ফেলার rowIndex সহ) ============
  if (p.action === "listPosts") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const postSheet = getPostSheet();
    ensurePostExtraColumns(postSheet);
    const values = postSheet.getDataRange().getValues();
    const commentCounts = getApprovedCommentCounts();
    const posts = [];
    for (let i = values.length - 1; i >= 1; i--) {
      const r = values[i];
      if (!r[1]) continue;
      const id = getPostId(r, i + 1);
      const publishAtCell = r[8];
      const published = isPostPublished(publishAtCell);
      const draft = isPostDraft(r[12]);
      posts.push({
        rowIndex: i + 1,
        id: id,
        title: r[1],
        content: r[2],
        date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy") : r[0],
        imageUrl: blogImageUrl(r[4]),
        videoUrl: blogVideoEmbedUrl(r[5]),
        likes: Number(r[6]) || 0,
        commentCount: commentCounts[id] || 0,
        category: r[7] || "সাধারণ আপডেট",
        publishAt: (publishAtCell instanceof Date) ? publishAtCell.toISOString() : "",
        published: published,
        draft: draft,
        private: isPostPrivate(r[12]),
        views: Number(r[9]) || 0,
        clicks: Number(r[10]) || 0
      });
    }
    return jsonOut({success: true, posts: posts});
  }

  // ============ অ্যাডমিন: পোস্ট মুছে ফেলা (সাথে যুক্ত ছবি/ভিডিও ফাইলও Drive থেকে সরানো হয়) ============
  // ============ পোস্টের বর্তমান ছবি base64 হিসেবে দেয় (অ্যাডমিন প্যানেলের ছবি Edit-এর জন্য) ============
  if (p.action === "getPostImageData") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    try {
      const gRow = parseInt(p.row, 10), gSheet = getPostSheet();
      if (!gRow || gRow < 2 || gRow > gSheet.getLastRow()) return jsonOut({success:false,error:"not found"});
      const gFileId = String(gSheet.getRange(gRow, 5).getValue() || "").trim();
      if (!gFileId) return jsonOut({success:false,error:"no image"});
      const gBlob = DriveApp.getFileById(gFileId).getBlob();
      const gType = gBlob.getContentType() || "image/jpeg";
      return jsonOut({success:true,dataUrl:"data:" + gType + ";base64," + Utilities.base64Encode(gBlob.getBytes())});
    } catch (gErr) {
      return jsonOut({success:false,error:"image read failed"});
    }
  }
  if (p.action === "deletePost") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const requestedPostId = String(p.id || "").trim();
    if (!p.row && !requestedPostId) return jsonOut({success:false,error:"no row or post id"});
    const dpLock = LockService.getScriptLock();
    let deletedTitle = "";
    try {
      dpLock.waitLock(15000);
      const postSheet = getPostSheet();
      let rowIndex = parseInt(p.row, 10);
      if (requestedPostId) {
        const resolved = findUniquePostRowByStableId_(postSheet, requestedPostId);
        if (!resolved.success) return jsonOut(resolved);
        rowIndex = resolved.row;
      }
      if (!rowIndex || rowIndex < 2 || rowIndex > postSheet.getLastRow()) return jsonOut({success:false,error:"not found"});
      const row = postSheet.getRange(rowIndex, 1, 1, Math.max(13, postSheet.getLastColumn())).getValues()[0];
      deletedTitle = String(row[1] || "");
      moveToTrash_("post", rowIndex, row);
      postSheet.deleteRow(rowIndex);
    } finally {
      dpLock.releaseLock();
    }
    // Keep the trash move and row deletion atomic; perform secondary work after releasing the lock.
    clearCache(["cache_getPosts","cache_approvedCommentCounts"]);
    autoSnapshot_();
    logAdminActivity_("trash_post", "Moved post to Trash: " + deletedTitle);
    return jsonOut({success:true,trashed:true});
  }

  // ============ বিদ্যমান পোস্ট এডিট করা (টাইটেল/কনটেন্ট/ক্যাটাগরি) — id অপরিবর্তিত থাকে, তাই লাইক-কমেন্ট-শেয়ার করা লিংক সব ঠিক থাকে ============
  if (p.action === "editPost") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const requestedPostId = String(p.id || "").trim();
    if (!p.row && !requestedPostId) {
      return jsonOut({success: false, error: "no row or post id"});
    }
    let rowIndex = parseInt(p.row, 10);
    const postSheet = getPostSheet();
    let notifyItem = null;
    const epLock = LockService.getScriptLock();
    try {
      epLock.waitLock(15000);
      if (requestedPostId) {
        const resolved = findUniquePostRowByStableId_(postSheet, requestedPostId);
        if (!resolved.success) return jsonOut(resolved);
        rowIndex = resolved.row;
      }
      if (!rowIndex || rowIndex < 2 || rowIndex > postSheet.getLastRow()) return jsonOut({success: false, error: "not found"});
      ensurePostCategoryColumn(postSheet);
      ensurePostExtraColumns(postSheet);
      const prevRow = postSheet.getRange(rowIndex, 1, 1, 13).getValues()[0];
      const wasDraft = isPostDraft(prevRow[12]);
      const wasScheduledDate = prevRow[8] instanceof Date; // পুরনো (PublishAt ছাড়া) পোস্টে এডিট করলে ভুল করে নোটিফিকেশন যাবে না
      if (p.title !== undefined) postSheet.getRange(rowIndex, 2).setValue(sanitizeCell(p.title));
      if (p.content !== undefined) postSheet.getRange(rowIndex, 3).setValue(sanitizeCell(p.content));
      if (p.category !== undefined) postSheet.getRange(rowIndex, 8).setValue(sanitizeCell(p.category));
      // শিরোনাম বা লেখা সত্যিই বদলালে "আপডেট" তারিখ বসে (শুধু পাবলিক/প্রাইভেট বদলালে নয়)
      if ((p.title !== undefined && String(sanitizeCell(p.title)) !== String(prevRow[1])) || (p.content !== undefined && String(sanitizeCell(p.content)) !== String(prevRow[2]))) {
        postSheet.getRange(rowIndex, 14).setValue(new Date());
        savePostRevision_(getPostId(prevRow, rowIndex), prevRow[1], prevRow[2], prevRow[7]);
      }
      // status="draft" পাঠালে খসড়া; status="" বা "published" পাঠালে প্রকাশ
      if (p.status !== undefined) {
        postSheet.getRange(rowIndex, 13).setValue(normPostStatus_(p.status));
      }
      // publishAt পাঠানো হলে (খালি স্ট্রিং সহ) সিডিউল সময় বদলানো হচ্ছে — খালি মানে "এখনই প্রকাশ করুন"
      if (p.publishAt !== undefined) {
        if (p.publishAt === "" || p.publishAt === null) {
          postSheet.getRange(rowIndex, 9).setValue("");
        } else {
          const parsedPublishAt = new Date(p.publishAt);
          if (!isNaN(parsedPublishAt.getTime())) {
            postSheet.getRange(rowIndex, 9).setValue(parsedPublishAt);
            if (parsedPublishAt.getTime() > Date.now()) {
              postSheet.getRange(rowIndex, 12).setValue(String(p.nonotify || "") === "1" ? "silent" : ""); // ভবিষ্যতে সিডিউল হলে সময় হলে নোটিফিকেশন যাবে (nonotify=1 হলে যাবে না)
            }
          }
        }
      }
      // এখন প্রকাশিত অবস্থায় এসে থাকলে এবং আগে নোটিফাই না হয়ে থাকলে (খসড়া থেকে প্রকাশ / সিডিউল থেকে "এখনই প্রকাশ") — পুশ + ইমেইল দুটোই যাবে
      const fresh = postSheet.getRange(rowIndex, 1, 1, 13).getValues()[0];
      const freshNotified = String(fresh[11] || "").trim() === "yes";
      if (!isPostDraft(fresh[12]) && isPostPublished(fresh[8]) && (wasDraft || (wasScheduledDate && !freshNotified))) {
        postSheet.getRange(rowIndex, 12).setValue("yes");
        notifyItem = {id: getPostId(fresh, rowIndex), title: fresh[1], content: fresh[2]};
      }
    } finally {
      epLock.releaseLock();
    }
    // Cache invalidation and Drive-backed snapshot are secondary work; never hold the project-wide lock for them.
    clearCache(["cache_getPosts", "cache_approvedCommentCounts"]);
    autoSnapshot_();
    if (notifyItem && String(p.silent || "") !== "1") {
      sendPushNotificationForPost(notifyItem.title, notifyItem.content, notifyItem.id);
      sendBlogSubscriberEmails(notifyItem.title, notifyItem.content, notifyItem.id);
    }
    return jsonOut({success: true});
  }

  // ============ অ্যাডমিন: ভবিষ্যতে সিডিউল করা পোস্টের তালিকা ============
  // ============ আগের সব পোস্টের ছবি মিলিয়ে একই ছবি খোঁজা (কয়েকটা করে, ক্লায়েন্ট বারবার ডাকে) ============
  if (p.action === "scanPostImages") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const sSheet = getPostSheet();
    const last = sSheet.getLastRow();
    const start = Math.max(2, parseInt(p.start, 10) || 2);
    const lim = Math.min(60, Math.max(1, parseInt(p.limit, 10) || 40));
    const end = Math.min(last, start + lim - 1);
    const items = [];
    if (last >= start) {
      const rows = sSheet.getRange(start, 1, end - start + 1, 5).getValues();
      // আগে রেকর্ড করা ছাপ থাকলে ImageHashes-এর পুরো শিট মেমরিতে না তুলে
      // প্রতিটি প্রয়োজনীয় fileId-র জন্য শুধু B কলামে exact TextFinder ব্যবহার করি।
      const known = {};
      try {
        const hs = getImageHashSheet_();
        const hn = hs.getLastRow();
        if (hn > 1) {
          const fileIdRange = hs.getRange(2, 2, hn - 1, 1);
          const fileIds = [];
          rows.forEach(function (r) {
            const fid = String(r[4] || "").trim();
            if (r[1] && fid && fileIds.indexOf(fid) < 0) fileIds.push(fid);
          });
          fileIds.forEach(function (fid) {
            const finder = fileIdRange.createTextFinder(fid).matchCase(true).matchEntireCell(true);
            let match = finder.findNext(), latest = match;
            while (match) { latest = match; match = finder.findNext(); }
            if (latest) {
              const hash = String(hs.getRange(latest.getRow(), 1).getValue() || "").toLowerCase();
              if (/^[0-9a-f]{32}$/.test(hash)) known[fid] = hash;
            }
          });
        }
      } catch (e) {}
      const need = [];
      rows.forEach(function (r) { const f = String(r[4] || "").trim(); if (r[1] && f && !known[f] && need.indexOf(f) < 0) need.push(f); });
      const fresh = driveMd5Batch_(need);
      const newRecs = [];
      for (let i = 0; i < rows.length; i++) {
        const fid = String(rows[i][4] || "").trim();
        if (!rows[i][1] || !fid) continue;
        let hash = known[fid] || fresh[fid] || "";
        if (!hash) {
          try { hash = imgDigest_(DriveApp.getFileById(fid).getBlob().getBytes()); } catch (e) { hash = ""; }
        }
        if (hash && !known[fid]) { newRecs.push([hash, fid, String(rows[i][1] || "").slice(0, 120), new Date()]); known[fid] = hash; }
        const d = rows[i][0];
        items.push({
          row: start + i,
          title: String(rows[i][1] || ""),
          fileId: fid,
          hash: hash,
          date: d instanceof Date ? Utilities.formatDate(d, Session.getScriptTimeZone(), "dd/MM/yyyy") : String(d || "")
        });
      }
      if (newRecs.length) {
        try {
          const hs2 = getImageHashSheet_();
          hs2.getRange(hs2.getLastRow() + 1, 1, newRecs.length, 4).setValues(newRecs);
        } catch (e) {}
      }
    }
    return jsonOut({success: true, total: last, next: end + 1, done: end >= last, items: items});
  }

  if (p.action === "listQuestions") {
    if (p.password !== getAdminPassword()) return jsonOut({success: false, error: "wrong password"});
    const lq = getQuestionSheet_(), ll = lq.getLastRow(), qs = [];
    let cursor = ll, scannedRows = 0;
    const maxScanRows = 2000, batchSize = 200;
    while (cursor > 1 && qs.length < 100 && scannedRows < maxScanRows) {
      const take = Math.min(batchSize, cursor - 1, maxScanRows - scannedRows);
      const startRow = cursor - take + 1;
      const lv = lq.getRange(startRow, 1, take, 6).getValues();
      for (let i = lv.length - 1; i >= 0 && qs.length < 100; i--) {
        qs.push({row: startRow + i, time: lv[i][0] instanceof Date ? Utilities.formatDate(lv[i][0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : String(lv[i][0]), postId: lv[i][1], postTitle: lv[i][2], question: lv[i][3], contact: lv[i][4], status: lv[i][5] || "নতুন"});
      }
      scannedRows += take;
      cursor = startRow - 1;
    }
    return jsonOut({success: true, questions: qs, scannedRows:scannedRows, partial:cursor>1, hasMore:cursor>1});
  }
  if (p.action === "questionAction") {
    if (p.password !== getAdminPassword()) return jsonOut({success: false, error: "wrong password"});
    const qop = String(p.op || "");
    if (["delete", "done", "new"].indexOf(qop) === -1) return jsonOut({success: false, error: "bad op"});
    const qtime = String(p.qtime || ""), qpost = String(p.qpost || ""), qtitle = String(p.qtitle || "");
    const qtext = String(p.qtext || ""), qcontact = String(p.qcontact || ""), qstatus = String(p.qstatus || "");
    if (!qtime || !qtext || !["নতুন", "দেখা হয়েছে"].includes(qstatus) ||
        qtime.length > 40 || qpost.length > 120 || qtitle.length > 300 || qtext.length > 1200 || qcontact.length > 254) {
      return jsonOut({success: false, error: "প্রশ্নের তথ্য অসম্পূর্ণ বা অবৈধ; তালিকা রিফ্রেশ করুন"});
    }
    const qLock = LockService.getScriptLock();
    try {
      qLock.waitLock(15000);
      const qa = getQuestionSheet_(), qlast = qa.getLastRow();
      if (qlast < 2) return jsonOut({success: false, error: "not found"});
      const qrows = qa.getRange(2, 1, qlast - 1, 6).getValues(), matches = [];
      for (let i = 0; i < qrows.length; i++) {
        const qr = qrows[i], qt = qr[0] instanceof Date ? Utilities.formatDate(qr[0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : String(qr[0] || "");
        const qs = String(qr[5] || "নতুন");
        if (qt === qtime && String(qr[1] || "") === qpost && String(qr[2] || "") === qtitle &&
            String(qr[3] || "") === qtext && String(qr[4] || "") === qcontact && qs === qstatus) matches.push(i + 2);
      }
      if (matches.length !== 1) return jsonOut({success: false, error: matches.length ? "একাধিক একই প্রশ্ন পাওয়া গেছে; নিরাপত্তার জন্য পরিবর্তন করা হয়নি" : "প্রশ্নটি বদলে গেছে বা পাওয়া যায়নি; তালিকা রিফ্রেশ করুন"});
      const target = matches[0];
      if (qop === "delete") qa.deleteRow(target);
      else qa.getRange(target, 6).setValue(qop === "done" ? "দেখা হয়েছে" : "নতুন");
      return jsonOut({success: true});
    } catch (err) { return jsonOut({success: false, error: "প্রশ্নের তালিকা ব্যস্ত বা পরিবর্তন ব্যর্থ"}); }
    finally { try { qLock.releaseLock(); } catch (_) {} }
  }
  if (p.action === "listRevisions") {
    if (p.password !== getAdminPassword()) return jsonOut({success: false, error: "wrong password"});
    const postId = String(p.id || "").trim();
    if (!postId || postId.length > 100) return jsonOut({success:false,error:"invalid post id"});
    const hs = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("PostHistory");
    const revs = [];
    let cursor = hs ? hs.getLastRow() : 1;
    let scannedRows = 0;
    const maxScanRows = 3000, batchSize = 500;
    while (cursor > 1 && revs.length < 10 && scannedRows < maxScanRows) {
      const take = Math.min(batchSize, cursor - 1, maxScanRows - scannedRows);
      const startRow = cursor - take + 1;
      const batch = hs.getRange(startRow, 1, take, 5).getValues();
      for (let i = batch.length - 1; i >= 0 && revs.length < 10; i--) {
        const row = batch[i];
        if (String(row[1] || "") !== postId) continue;
        const ts = row[0] instanceof Date && !isNaN(row[0].getTime()) ? row[0].toISOString() : String(row[0] || "");
        revs.push({ts:ts,title:row[2],content:row[3],category:row[4]});
      }
      scannedRows += take;
      cursor = startRow - 1;
    }
    const partial = cursor > 1 && revs.length < 10;
    return jsonOut({success:true,revisions:revs,scannedRows:scannedRows,partial:partial,hasMore:cursor>1});
  }

  // ============ অ্যাডমিন: পোস্টের ভেতরের বাইরের লিংক কাজ করছে কিনা দেখা (একবারে সর্বোচ্চ ৮টা) ============
  if (p.action === "checkLinks") {
    if (p.password !== getAdminPassword()) return jsonOut({success: false, error: "wrong password"});
    let urls = [];
    try { urls = JSON.parse(p.urls || "[]"); } catch (e) {}
    if (!Array.isArray(urls)) return jsonOut({success:false,error:"invalid URL list"});
    const results = urls.slice(0, 8).map(function (u) {
      u = String(u || "").trim();
      const authorityMatch = u.match(/^(https?):\/\/([^\/?#]+)(?:[\/?#]|$)/i);
      if (!authorityMatch || /[\\\\\s\x00-\x1f]/.test(u)) return {url:u,code:0,error:"bad url"};
      const protocol = authorityMatch[1].toLowerCase();
      const authority = authorityMatch[2];
      if (authority.indexOf("@") >= 0 || authority.charAt(0) === "[") return {url:u,code:0,error:"destination not allowed"};
      const colonAt = authority.lastIndexOf(":");
      const host = (colonAt >= 0 ? authority.slice(0, colonAt) : authority).toLowerCase().replace(/\.$/, "");
      const port = colonAt >= 0 ? authority.slice(colonAt + 1) : "";
      const isIpLiteral = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
        /^(?:(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+))*)$/i.test(host) ||
        authority.indexOf(":") >= 0;
      const localHost = !host || host === "localhost" || host.endsWith(".localhost") ||
        host.endsWith(".local") || host.endsWith(".internal") ||
        host === "metadata.google.internal" || host === "metadata";
      if (!/^[a-z0-9.-]+$/.test(host) || (port && !["80","443"].includes(port)) ||
          (protocol !== "http" && protocol !== "https") || isIpLiteral || localHost) {
        return {url:u,code:0,error:"destination not allowed"};
      }
      try {
        const r = UrlFetchApp.fetch(u, {muteHttpExceptions: true, followRedirects: false, method: "get", headers: {"User-Agent": "Mozilla/5.0 (compatible; LinkCheck)"}});
        return {url:u, code:r.getResponseCode(), redirectNotFollowed:[301,302,303,307,308].includes(r.getResponseCode())};
      } catch (e) { return {url:u,code:0,error:String(e).slice(0,80)}; }
    });
    return jsonOut({success: true, results: results, redirectsFollowed:false});
  }

  if (p.action === "listScheduledPosts") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const offsetText = String(p.offset == null ? "0" : p.offset).trim();
    const limitText = String(p.limit == null ? "50" : p.limit).trim();
    if (!/^\d{1,7}$/.test(offsetText) || !/^\d{1,3}$/.test(limitText)) {
      return jsonOut({success:false,error:"invalid pagination"});
    }
    const offset = Number(offsetText), limit = Number(limitText);
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return jsonOut({success:false,error:"invalid pagination"});
    }
    const postSheet = getPostSheet();
    ensurePostExtraColumns(postSheet);
    const lastRow = postSheet.getLastRow();
    const values = lastRow >= 2 ? postSheet.getRange(2, 1, lastRow - 1, 13).getValues() : [];
    const posts = [];
    for (let i = 0; i < values.length; i++) {
      const r = values[i];
      if (!r[1] || isPostDraft(r[12])) continue;
      const pa = r[8];
      if (!(pa instanceof Date) || !Number.isFinite(pa.getTime()) || pa.getTime() <= Date.now()) continue;
      posts.push({
        rowIndex: i + 2,
        id: getPostId(r, i + 2),
        title: String(r[1] || "").slice(0, 180),
        category: String(r[7] || "সাধারণ আপডেট").slice(0, 80),
        imageUrl: blogImageUrl(r[4]),
        publishAt: pa.toISOString()
      });
    }
    posts.sort(function(a, b) { return new Date(a.publishAt).getTime() - new Date(b.publishAt).getTime(); });
    const total = posts.length;
    const page = posts.slice(offset, offset + limit);
    return jsonOut({success:true,posts:page,total:total,offset:offset,limit:limit,nextOffset:offset + page.length,hasMore:offset + page.length < total});
  }

function configuredApplicationFee_() {
  const raw = PropertiesService.getScriptProperties().getProperty("FEE_PER_APPLICATION");
  if (raw == null || String(raw).trim() === "") return {value:20, valid:true};
  const text = String(raw).trim();
  if (!/^\d{1,7}$/.test(text)) return {value:20, valid:false};
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value > 1000000) return {value:20, valid:false};
  return {value:value, valid:true};
}

  // ============ অ্যাডমিন: ভেরিফাইড পেমেন্ট ভিত্তিক আয় (ফি Script Property FEE_PER_APPLICATION, ডিফল্ট ২০ টাকা) ============
  if (p.action === "getRevenue") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    ensureMainWorkflowColumns_(sheet);
    const lastRow = sheet.getLastRow();
    let verifiedCount = 0;
    if (lastRow >= 2) {
      const vals = sheet.getRange(2, 1, lastRow - 1, 22).getValues();
      for (let i = 0; i < vals.length; i++) {
        if (vals[i][1] && String(vals[i][21] || "").trim() === "ভেরিফাইড") verifiedCount++;
      }
    }
    const feeInfo = configuredApplicationFee_();
    const fee = feeInfo.value;
    return jsonOut({success: true, verifiedCount: verifiedCount, feePerApplication: fee, verifiedRevenue: verifiedCount * fee, feeConfigValid: feeInfo.valid});
  }

  // ============ অ্যাডমিন: মাসভিত্তিক সারাংশ ও বারবার আবেদনকারী ফোন নম্বর (শুধু পড়ে, কিছু বদলায় না) ============
  if (p.action === "getMonthlySummary") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    try {
      const lastRowM = sheet.getLastRow();
      const feeInfoM = configuredApplicationFee_();
      const feeM = feeInfoM.value;
      const tz = Session.getScriptTimeZone();
      const months = {}, phones = {};
      if (lastRowM >= 2) {
        const valsM = sheet.getRange(2, 1, lastRowM - 1, Math.max(22, sheet.getLastColumn())).getValues();
        for (let i = 0; i < valsM.length; i++) {
          const r = valsM[i];
          if (!r[1]) continue;
          let d = r[0] instanceof Date ? r[0] : new Date(r[0]);
          if (isNaN(d.getTime())) continue;
          const key = Utilities.formatDate(d, tz, "yyyy-MM");
          if (!months[key]) months[key] = {month: key, total: 0, solved: 0, verified: 0};
          months[key].total++;
          if (String(r[15] || "").trim() === "\u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8") months[key].solved++;
          if (String(r[21] || "").trim() === "\u09ad\u09c7\u09b0\u09bf\u09ab\u09be\u0987\u09a1") months[key].verified++;
          const ph = String(r[2] || "").replace(/\D/g, "").slice(-10);
          if (ph.length === 10) {
            if (!phones[ph]) phones[ph] = {phone: String(r[2] || ""), count: 0, name: String(r[1] || ""), appIds: []};
            phones[ph].count++;
            if (phones[ph].appIds.length < 5) phones[ph].appIds.push(String(r[14] || ""));
          }
        }
      }
      const monthList = Object.keys(months).sort().reverse().slice(0, 12).map(function(k) {
        const m = months[k]; m.revenue = m.verified * feeM; return m;
      });
      const repeats = Object.keys(phones).map(function(k) { return phones[k]; })
        .filter(function(x) { return x.count > 1; })
        .sort(function(a, b) { return b.count - a.count; }).slice(0, 15);
      return jsonOut({success: true, months: monthList, repeatPhones: repeats, feePerApplication: feeM, feeConfigValid: feeInfoM.valid});
    } catch (err) {
      return jsonOut({success: false, error: "summary failed"});
    }
  }

  // ============ অ্যাডমিন: Apps / Download Links ম্যানেজার ============
  if (p.action === "listApps") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const sh = getAppsSheet_(), vals = sh.getDataRange().getValues(), apps = [];
    for (let i = vals.length - 1; i >= 1; i--) {
      if (!vals[i][0]) continue;
      apps.push({id: String(vals[i][0]), title: String(vals[i][1] || ""), version: String(vals[i][2] || ""), url: String(vals[i][3] || ""), icon: String(vals[i][4] || ""), description: String(vals[i][5] || ""), clicks: Number(vals[i][8]) || 0, shares: Number(vals[i][10]) || 0, hidden: isAppHidden_(vals[i][9])});
    }
    return jsonOut({success: true, apps: apps});
  }
  if (p.action === "saveApp") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const title = String(p.title || "").trim().slice(0, 120);
    const version = String(p.version || "").trim().slice(0, 40);
    const url = String(p.url || "").trim();
    const icon = String(p.icon || "").trim();
    const description = String(p.description || "").trim().slice(0, 1000);
    if (!title) return jsonOut({success:false,error:"নাম দিন।"});
    if (!/^https?:\/\//i.test(url) || url.length > 2000) return jsonOut({success:false,error:"সঠিক http/https লিংক দিন।"});
    if (icon && (!/^https?:\/\//i.test(icon) || icon.length > 2000)) return jsonOut({success:false,error:"Icon URL সঠিক নয়।"});
    const saLock = LockService.getScriptLock();
    const editId = String(p.id || "").trim();
    let activityAction = editId ? "update_app" : "add_app";
    try {
      saLock.waitLock(15000);
      const sh = getAppsSheet_();
      if (editId) {
        const row = findAppRowById_(sh, editId);
        if (!row) return jsonOut({success:false,error:"not found"});
        sh.getRange(row, 2, 1, 5).setValues([sanitizeRow([title, version, url, icon, description])]);
        sh.getRange(row, 8).setValue(new Date());
      } else {
        sh.appendRow(sanitizeRow([Utilities.getUuid(), title, version, url, icon, description, new Date(), new Date(), 0, "", 0]));
      }
    } finally {
      saLock.releaseLock();
    }
    // Cache invalidation and audit logging are secondary work outside the project-wide lock.
    clearCache(["cache_getPublicApps"]);
    logAdminActivity_(activityAction, title);
    return jsonOut({success: true});
  }
  if (p.action === "setAppHidden") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const shLock = LockService.getScriptLock();
    let hide = false, appTitle = "";
    try {
      shLock.waitLock(15000);
      const sh = getAppsSheet_();
      const row = findAppRowById_(sh, String(p.id || ""));
      if (!row) return jsonOut({success:false,error:"not found"});
      hide = String(p.hidden) === "1" || String(p.hidden) === "true";
      appTitle = String(sh.getRange(row, 2).getValue() || "");
      sh.getRange(row, 10).setValue(hide ? "1" : "");
    } finally {
      shLock.releaseLock();
    }
    clearCache(["cache_getPublicApps"]);
    logAdminActivity_(hide ? "hide_app" : "show_app", appTitle);
    return jsonOut({success: true, hidden: hide});
  }
  // ============ অ্যাডমিন: snapshot.json স্বয়ংক্রিয় আপডেটের সেটিং ============
  if (p.action === "snapshotStatus") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const pr = PropertiesService.getScriptProperties();
    return jsonOut({success: true, hasToken: !!pr.getProperty("GITHUB_TOKEN"), last: pr.getProperty("SNAPSHOT_LAST") || ""});
  }
  if (p.action === "saveGithubToken") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const tk = String(p.token || "").trim();
    const pr = PropertiesService.getScriptProperties();
    if (!tk) { pr.deleteProperty("GITHUB_TOKEN"); logAdminActivity_("github_token_removed", ""); return jsonOut({success:true, hasToken:false}); }
    if (!/^[A-Za-z0-9_\-]{20,300}$/.test(tk)) return jsonOut({success:false,error:"টোকেনের ফরম্যাট ঠিক নয়।"});
    pr.setProperty("GITHUB_TOKEN", tk);
    logAdminActivity_("github_token_saved", "");
    return jsonOut({success:true, hasToken:true});
  }
  // ============ অ্যাডমিন: ব্লক লিস্ট ============
  if (p.action === "listBlocked") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const bs = getBlocklistSheet_(), bv = bs.getDataRange().getDisplayValues(), rows = [];
    for (let i = bv.length - 1; i >= 1 && rows.length < 300; i--) rows.push({row: i + 1, type: bv[i][0], value: bv[i][1], note: bv[i][2], at: bv[i][3]});
    return jsonOut({success:true, rows: rows});
  }
  if (p.action === "addBlocked") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const bt = String(p.type || ""), bval = blockNorm_(bt, p.value);
    if (["phone","email","txn"].indexOf(bt) === -1 || !bval) return jsonOut({success:false,error:"ধরন বা মান ঠিক নয়"});
    const bLock = LockService.getScriptLock();
    let added = false;
    try {
      bLock.waitLock(15000);
      const bs2 = getBlocklistSheet_(), bv2 = bs2.getDataRange().getValues();
      for (let i = 1; i < bv2.length; i++) { if (String(bv2[i][0]) === bt && blockNorm_(bt, bv2[i][1]) === bval) return jsonOut({success:false,error:"এটা আগেই ব্লক করা আছে"}); }
      bs2.appendRow([bt, "'" + bval, String(p.note || "").slice(0, 200), Utilities.formatDate(new Date(), "Asia/Dhaka", "dd/MM/yyyy HH:mm")]);
      added = true;
    } catch (err) { return jsonOut({success:false,error:"block list busy or failed"}); }
    finally { try { bLock.releaseLock(); } catch (_) {} }
    if (added) logAdminActivity_("block_add", bt + ": " + bval);
    return jsonOut({success:true});
  }
  if (p.action === "removeBlocked") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const bt = String(p.type || "");
    const bval = blockNorm_(bt, String(p.value || "").replace(/^'/, ""));
    if (["phone","email","txn"].indexOf(bt) === -1 || !bval) return jsonOut({success:false,error:"ব্লক তালিকার মান ঠিক নয়"});
    const bRemoveLock = LockService.getScriptLock();
    let removed = false;
    try {
      bRemoveLock.waitLock(15000);
      const bs3 = getBlocklistSheet_(), last = bs3.getLastRow();
      if (last < 2) return jsonOut({success:false,error:"not found"});
      const rows = bs3.getRange(2, 1, last - 1, 2).getValues();
      const matches = [];
      for (let i = 0; i < rows.length; i++) {
        const rowType = String(rows[i][0] || "");
        const rowValue = blockNorm_(rowType, String(rows[i][1] || "").replace(/^'/, ""));
        if (rowType === bt && rowValue === bval) matches.push(i + 2);
      }
      if (matches.length !== 1) return jsonOut({success:false,error:matches.length ? "একাধিক মিল পাওয়া গেছে; তালিকা রিফ্রেশ করুন" : "not found"});
      bs3.deleteRow(matches[0]);
      removed = true;
    } catch (err) { return jsonOut({success:false,error:"block list busy or failed"}); }
    finally { try { bRemoveLock.releaseLock(); } catch (_) {} }
    if (removed) logAdminActivity_("block_remove", bt + ": " + bval);
    return jsonOut({success:true});
  }
  // ============ অ্যাডমিন: পুরোনো আবেদনের ব্যক্তিগত তথ্য আর্কাইভ (সারি থাকে, গণনা বদলায় না; আসল তথ্য Trash-এ ১টা কপি থাকে) ============
  if (p.action === "archiveOldApps") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const dys = Math.max(30, parseInt(p.days, 10) || 180);
    const lockA = LockService.getScriptLock();
    let archiveResult = null;
    try {
      lockA.waitLock(20000);
      archiveResult = archiveOldApps_(dys, String(p.apply || "") === "1");
    } catch (eA) {
      return jsonOut({success:false,error:String(eA && eA.message || eA).slice(0, 150)});
    } finally {
      try { lockA.releaseLock(); } catch (eL) {}
    }
    // Keep cache and activity-log work outside the project-wide lock.
    if (archiveResult && archiveResult.success && archiveResult.done > 0) {
      clearCache(["cache_getStats", "cache_getHomeData"]);
      logAdminActivity_("archive_old_apps", "days=" + dys + ", archived=" + archiveResult.done);
    }
    return jsonOut(archiveResult);
  }
  // ============ অ্যাডমিন: দুই ধাপের লগইন (TOTP) ============
  if (p.action === "totpStatus") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    return jsonOut({success:true, on: twoFactorOn_()});
  }
  if (p.action === "totpSetup") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    if (twoFactorOn_()) return jsonOut({success:false,error:"আগেই চালু আছে"});
    const sec = randomBase32_();
    PropertiesService.getScriptProperties().setProperty("TOTP_PENDING", sec);
    return jsonOut({success:true, secret: sec, uri: "otpauth://totp/" + encodeURIComponent("Facebook Help Admin") + "?secret=" + sec + "&issuer=" + encodeURIComponent("Facebook Help")});
  }
  if (p.action === "totpEnable") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const tpr = PropertiesService.getScriptProperties(), pend = tpr.getProperty("TOTP_PENDING");
    if (!pend) return jsonOut({success:false,error:"আগে সেটআপ শুরু করুন"});
    if (!totpVerify_(pend, p.otp)) return jsonOut({success:false,error:"কোড মেলেনি, আবার দিন"});
    tpr.setProperty("TOTP_SECRET", pend); tpr.setProperty("TOTP_ON", "1"); tpr.deleteProperty("TOTP_PENDING");
    logAdminActivity_("totp_enabled", "");
    return jsonOut({success:true});
  }
  if (p.action === "totpDisable") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const tpr2 = PropertiesService.getScriptProperties();
    if (!twoFactorOn_()) return jsonOut({success:true});
    if (!totpVerify_(tpr2.getProperty("TOTP_SECRET"), p.otp)) return jsonOut({success:false,error:"কোড মেলেনি"});
    tpr2.deleteProperty("TOTP_ON"); tpr2.deleteProperty("TOTP_SECRET");
    logAdminActivity_("totp_disabled", "");
    return jsonOut({success:true});
  }
  // ============ অ্যাডমিন: ব্যাকআপ তালিকা ও ফেরানো (আসল শিট ছোঁয়া হয় না, নতুন ট্যাবে বসে) ============
  if (p.action === "listBackups") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const bl = [];
    try {
      const itB = { hasNext: function(){return true;}, next: backupRoot_ };
      if (itB.hasNext()) { const kids = itB.next().getFolders(); while (kids.hasNext()) bl.push(kids.next().getName()); }
    } catch (eB) { return jsonOut({success:false,error:"Drive পড়া যায়নি"}); }
    bl.sort(); bl.reverse();
    return jsonOut({success:true, backups: bl.slice(0, 30), sheets: ["Main","Posts","Reviews","Comments","Subscribers","Visits","AdminActivity","Trash"]});
  }
  if (p.action === "previewBackupSheet") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    try {
      const bname=String(p.backup||""), sname=String(p.sheet||"");
      const integrity=verifyBackupSheetIntegrity_(bname,sname);
      const preview=inspectBackupSheet_(bname,sname,true,integrity.csvText);
      return jsonOut(Object.assign(preview,{integrityVerified:true,sha256:integrity.sha256,
        sourceRevision:integrity.sourceRevision || null}));
    } catch (eP) { return jsonOut({success:false,error:String(eP && eP.message || eP).slice(0,150)}); }
  }
  if (p.action === "verifyBackup") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    try { return jsonOut(verifyBackupFolder_(String(p.backup||""))); }
    catch (eV) { return jsonOut({success:false,error:String(eV && eV.message || eV).slice(0,150)}); }
  }
  if (p.action === "restoreBackupSheet") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const bname = String(p.backup || ""), sname = String(p.sheet || "");
    if (!/^Backup_[0-9_\-]{10,25}$/.test(bname) || ["Main","Posts","Reviews","Comments","Subscribers","Visits","AdminActivity","Trash"].indexOf(sname) === -1) return jsonOut({success:false,error:"নাম ঠিক নয়"});
    try { return jsonOut(Object.assign({success:true}, restoreBackupSheet_(bname, sname))); }
    catch (eR) { return jsonOut({success:false,error:String(eR && eR.message || eR).slice(0, 150)}); }
  }
  // ============ অ্যাডমিন: সাইট-স্বাস্থ্য (শুধু পড়ে, কিছু বদলায় না) ============
  if (p.action === "appSources") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const ms = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Main");
    const counts = {}; let total = 0, tracked = 0;
    if (ms && ms.getLastRow() > 1 && ms.getLastColumn() >= 26) {
      const col = ms.getRange(2, 26, ms.getLastRow() - 1, 1).getValues();
      total = col.length;
      col.forEach(function (r) { const k = String(r[0] || "").trim(); if (k) { tracked++; counts[k] = (counts[k] || 0) + 1; } });
    } else if (ms) { total = Math.max(0, ms.getLastRow() - 1); }
    const titles = {};
    try {
      const ps = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Posts");
      if (ps && ps.getLastRow() > 1) ps.getRange(2, 1, ps.getLastRow() - 1, 3).getValues().forEach(function (r) { const tt = String(r[2] || r[1] || "").slice(0, 80); titles[String(r[0])] = tt; titles["s:" + String(r[0]).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toLowerCase()] = tt; });
    } catch (eT) {}
    const list = Object.keys(counts).map(function (k) { const id = k.replace(/^post:/, ""); const sl = k.indexOf("slug:") === 0 ? titles["s:" + k.slice(5)] : ""; return { source: k, title: titles[id] || sl || "", count: counts[k] }; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 30);
    return jsonOut({success:true,total:total,tracked:tracked,list:list});
  }
  if (p.action === "adminHealth") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const pr = PropertiesService.getScriptProperties();
    const out = {success:true, hasToken: !!pr.getProperty("GITHUB_TOKEN"), snapshotLast: pr.getProperty("SNAPSHOT_LAST") || "", backupLast: pr.getProperty("BACKUP_LAST") || "", pending: null, total: null, running: false, mailQuota: null, dailyBackup: false, syncQueued: false};
    try { const run = Number(pr.getProperty("SYNC_RUNNING") || 0); out.running = !!(run && Date.now() - run < 5 * 60 * 1000); } catch (e1) {}
    try { out.mailQuota = MailApp.getRemainingDailyQuota(); } catch (e2) {}
    try {
      ScriptApp.getProjectTriggers().forEach(function (t) {
        const f = t.getHandlerFunction();
        if (f === "dailySiteBackup") out.dailyBackup = true;
        if (f === "runDeferredSync_") out.syncQueued = true;
      });
    } catch (e3) {}
    try {
      if (!out.backupLast) {
        const it = { hasNext: function(){return true;}, next: backupRoot_ };
        if (it.hasNext()) {
          const kids = it.next().getFolders(); let best = "";
          while (kids.hasNext()) { const n = kids.next().getName(); if (n > best) best = n; }
          out.backupLast = best ? best.replace("Backup_", "") : "";
          out.backupLastIsName = true;
        }
      }
    } catch (e4) {}
    try {
      const pd = JSON.parse(doGet_internal({ parameter: { action: "getPosts" } }).getContent());
      if (pd && pd.success && Array.isArray(pd.posts)) {
        const eligible = sgEligible(pd.posts);
        let hashes = null;
        try { hashes = JSON.parse(pr.getProperty("SG_HASHES") || ""); } catch (e5) { hashes = null; }
        out.total = eligible.length;
        if (hashes) out.pending = eligible.filter(function (q) { return hashes[sgSlug(q) + ".html"] !== sgHashR(q, eligible); }).length;
      }
    } catch (e6) {}
    return jsonOut(out);
  }
  // ============ অ্যাডমিন: "সব পেজ আপডেট করুন" — Apps Script না খুলেই সিঙ্ক (প্রায় ১০০ সেকেন্ড চলে, বাকি থাকলে নিজে চালিয়ে যায়) ============
  if (p.action === "adminSyncAll") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const pr = PropertiesService.getScriptProperties();
    if (!pr.getProperty("GITHUB_TOKEN")) return jsonOut({success:false,error:"আগে GitHub টোকেন সেভ করুন।"});
    const claim = claimSyncRun_();
    if (!claim.ok) return jsonOut({success:false,error:"সিঙ্ক আগে থেকেই চলছে বা guard ব্যস্ত, কিছুক্ষণ পরে দেখুন।"});
    const owner = claim.owner;
    let pending = 0, rounds = 0, err = "";
    const t0 = Date.now();
    try {
      const snapshotResult = publishSnapshotToGithub_();
      if (!snapshotResult || !snapshotResult.ok) throw new Error("snapshot publish failed: " + ((snapshotResult && snapshotResult.error) || "unknown"));
      do {
        const r = syncStaticPages_(); rounds++;
        if (!r || !r.ok) { err = (r && r.error) || "failed"; pending = 0; break; }
        pending = r.pending || 0;
        if (!refreshSyncRun_(owner)) throw new Error("sync ownership lost or guard busy");
      } while (pending > 0 && Date.now() - t0 < 100000);
    } catch (e2) { err = String(e2).slice(0, 120); }
    finally { releaseSyncRun_(owner); }
    let retryQueued = true;
    if (pending > 0) retryQueued = scheduleSync_(30000);
    logAdminActivity_("admin_sync_all", "pending=" + pending + " rounds=" + rounds + (err ? " err=" + err : "") + (!retryQueued ? " retry trigger failed" : ""));
    if (err) return jsonOut({success:false, error:"সিঙ্ক ব্যর্থ: " + err, pending: pending});
    if (!retryQueued) {
      const retryError = "adminSyncAll: pending pages remain but retry trigger could not be queued";
      try { pr.setProperty("SYNC_LAST_ERROR", retryError); } catch (e4) {}
      try { logAdminActivity_("admin_sync_all_retry_failed", retryError); } catch (e5) {}
      return jsonOut({success:false, error:"সিঙ্ক আংশিক হয়েছে; বাকি পেজের স্বয়ংক্রিয় Retry নির্ধারণ করা যায়নি।", pending:pending, retryScheduled:false});
    }
    return jsonOut({success:true, pending: pending, rounds: rounds, retryScheduled: pending > 0});
  }
  if (p.action === "publishSnapshot") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    clearCache(["cache_getPosts","cache_getHomeData"]);
    try {
      const r = publishSnapshotToGithub_();
      if (!r.ok) return jsonOut({success:false, error: r.error === "no token" ? "আগে GitHub টোকেন সেভ করুন।" : ("আপডেট হয়নি: " + r.error)});
      let sr;
      try { sr = syncStaticPages_(); }
      catch (e3) { return jsonOut({success:false,partial:true,snapshotPublished:true,error:"snapshot published but static sync failed: "+String(e3).slice(0,120)}); }
      if (!sr || !sr.ok) return jsonOut({success:false,partial:true,snapshotPublished:true,error:"snapshot published but static sync failed: "+((sr&&sr.error)||"unknown")});
      return jsonOut({success:true, pending: sr.pending||0, snapshotPublished:true});
    } catch (err) {
      return jsonOut({success:false, error:"আপডেট হয়নি: " + String(err).slice(0, 120)});
    }
  }
  if (p.action === "deleteApp") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const daLock = LockService.getScriptLock();
    let appTitle = "";
    try {
      daLock.waitLock(15000);
      const sh = getAppsSheet_();
      const row = findAppRowById_(sh, String(p.id || ""));
      if (!row) return jsonOut({success:false,error:"not found"});
      const vals = sh.getRange(row, 1, 1, Math.max(8, sh.getLastColumn())).getValues()[0];
      appTitle = String(vals[1] || "");
      // Trash append and source-row deletion remain one atomic critical section.
      moveToTrash_("app", row, vals);
      sh.deleteRow(row);
    } finally {
      daLock.releaseLock();
    }
    clearCache(["cache_getPublicApps"]);
    logAdminActivity_("trash_app", appTitle);
    return jsonOut({success: true, trashed: true});
  }

  if (p.action === "listReviews") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const reviewSheet = getReviewSheet();
    const values = reviewSheet.getDataRange().getValues();
    const reviews = [];
    for (let i = values.length - 1; i >= 1; i--) {
      const r = values[i];
      if (!r[1]) continue;
      reviews.push({
        rowIndex: i + 1,
        date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : r[0],
        name: r[1],
        rating: r[2],
        text: r[3],
        status: r[4] || "pending"
      });
    }
    return jsonOut({success: true, reviews: reviews});
  }

  if (p.action === "reviewAction") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const reviewSheet = getReviewSheet();
    const row = parseInt(p.row, 10);
    if (!row) {
      return jsonOut({success: false, error: "no row"});
    }
    if (p.status === "delete") {
      reviewSheet.deleteRow(row);
    } else {
      reviewSheet.getRange(row, 5).setValue(p.status);
    }
    clearCache(["cache_getReviews", "cache_getHomeData"]);
    return jsonOut({success: true});
  }

  if (p.action === "list") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    ensureMainWorkflowColumns_(sheet);
    const values = sheet.getDataRange().getValues();
    const rows = [];
    for (let i = values.length - 1; i >= 1; i--) {
      const r = values[i];
      if (!r[1]) continue;
      rows.push({
        rowIndex: i + 1,
        date: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : r[0],
        fullName: r[1],
        phone: r[2],
        dob: r[3],
        gender: r[4],
        email: r[5],
        division: r[6],
        district: r[7],
        areaDetail: r[8],
        comment: r[9],
        screenshotUrl: toThumbnailUrl(r[10]),
        paymentMethod: r[11],
        txnId: r[12],
        senderNumber: r[13],
        appId: r[14] || "N/A",
        status: r[15] || "\u0985\u09aa\u09c7\u0995\u09cd\u09b7\u09ae\u09be\u09a8",
        photoUrl: toThumbnailUrl(r[16]),
        idLink: r[17] || "",
        note: r[18] || "",
        completedAt: r[19] || "",
        platform: r[20] || "",
        paymentStatus: r[21] || "অযাচাইকৃত",
        followupDate: r[22] || "",
        country: r[23] || "",
        upazila: r[24] || ""
      });
    }
    return jsonOut({success: true, rows: rows});
  }

  // ============ অ্যাডমিন: Payment Status আপডেট ============
  if (p.action === "updatePaymentStatus") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    ensureMainWorkflowColumns_(sheet);
    const allowed=["অযাচাইকৃত","যাচাই হচ্ছে","ভেরিফাইড","বাতিল","ফেরত প্রক্রিয়াধীন","ফেরত দেওয়া হয়েছে"];
    if(allowed.indexOf(String(p.paymentStatus||""))===-1) return jsonOut({success:false,error:"invalid payment status"});
    const payLock=LockService.getScriptLock(); let paymentActivity="", paymentSuccess=false;
    try {
      payLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,p.id);
      if(!resolved.success) return jsonOut(resolved);
      sheet.getRange(resolved.row,22).setValue(String(p.paymentStatus));
      paymentActivity="appId="+resolved.id+", status="+String(p.paymentStatus);
      logApplicationHistory_(resolved.row,"পেমেন্ট স্ট্যাটাস","পেমেন্ট: "+String(p.paymentStatus));
      paymentSuccess=true;
    } catch(err) { return jsonOut({success:false,error:"update busy or failed"}); }
    finally { try { payLock.releaseLock(); } catch (_) {} }
    if(paymentActivity) try{logAdminActivity_("payment_status",paymentActivity);}catch(_){}
    if(paymentSuccess) return jsonOut({success:true,paymentStatus:String(p.paymentStatus)});
  }

  // ============ অ্যাডমিন: Follow-up Date সেট/মুছুন ============
  if (p.action === "updateFollowup") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    ensureMainWorkflowColumns_(sheet);
    const raw = String(p.followupDate || "").trim();
    const parsedFollowup = parseFollowupDate_(raw);
    if (!parsedFollowup.success) return jsonOut({success:false,error:"invalid date"});
    const dateValue = parsedFollowup.date;
    const fLock=LockService.getScriptLock(); let followupActivity="", followupSuccess=false;
    try {
      fLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,p.id);
      if(!resolved.success)return jsonOut(resolved);
      if(dateValue)sheet.getRange(resolved.row,23).setValue(dateValue);else sheet.getRange(resolved.row,23).clearContent();
      followupActivity="appId="+resolved.id+", date="+(raw||"cleared");
      logApplicationHistory_(resolved.row,"ফলো-আপ তারিখ",raw?"ফলো-আপ: "+raw:"ফলো-আপ তারিখ মুছে দেওয়া হয়েছে");
      followupSuccess=true;
    } catch(err){return jsonOut({success:false,error:"update busy or failed"});}
    finally{try{fLock.releaseLock();}catch(_){}}
    if(followupActivity) try{logAdminActivity_("followup_update",followupActivity);}catch(_){}
    if(followupSuccess) return jsonOut({success:true,followupDate:raw});
  }

  // ============ অ্যাডমিন: একসাথে একাধিক এন্ট্রি স্ট্যাটাস আপডেট ============
  if (p.action === "bulkUpdateStatus") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const allowedStatuses=["অপেক্ষমান","কাজ চলছে","সম্পন্ন","বাতিল"];
    if(allowedStatuses.indexOf(String(p.status||""))===-1)return jsonOut({success:false,error:"invalid status"});
    let ids=[];try{ids=JSON.parse(String(p.appIds||"[]"));}catch(_){return jsonOut({success:false,error:"invalid application id list"});}
    if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(id=>typeof id!=="string"||!id.trim()||id.trim()==="N/A"||id.length>100))return jsonOut({success:false,error:"invalid application id list"});
    ids=ids.map(id=>id.trim());
    if(new Set(ids).size!==ids.length)return jsonOut({success:false,error:"duplicate application id in request"});
    const bLock=LockService.getScriptLock();
    let notificationRows=[], bulkActivities=[];
    let updatedCount=0, changedCount=0;
    try {
      bLock.waitLock(15000);
      const resolved=[];
      for(const id of ids){const r=findUniqueMainApplicationRowById_(sheet,id);if(!r.success)return jsonOut(r);resolved.push({id:id,row:r.row});}
      resolved.forEach(item=>{
        const previousStatus=String(sheet.getRange(item.row,16).getValue()||"");
        if(previousStatus===String(p.status)) return;
        sheet.getRange(item.row,16).setValue(String(p.status));
        markCompletedAt(sheet,item.row,p.status);
        notificationRows.push(sheet.getRange(item.row,1,1,18).getValues()[0]);
        bulkActivities.push("appId="+item.id+", status="+String(p.status));
        logApplicationHistory_(item.row,"স্ট্যাটাস পরিবর্তন","স্ট্যাটাস: "+String(p.status));
        changedCount++;
      });
      updatedCount=resolved.length;
      }catch(err){return jsonOut({success:false,error:"bulk update busy or failed"});}
    finally{try{bLock.releaseLock();}catch(_){}}
    if(changedCount) clearCache(["cache_getStats","cache_getHomeData"]);
    bulkActivities.forEach(function(detail){try{logAdminActivity_("update_status",detail);}catch(_){}});
    notificationRows.forEach(function(row){
      maybeSendReviewRequest(sheet,0,String(p.status),row);
      sendStatusPushNotification(sheet,0,String(p.status),row);
    });
    return jsonOut({success:true,updated:updatedCount,changed:changedCount});
  }

  // ============ অ্যাডমিন: প্রাইভেট নোট সেভ ============
  if (p.action === "updateNote") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const note=String(p.note||"").slice(0,2000);
    const nLock=LockService.getScriptLock(); let noteActivity="", noteSuccess=false;
    try {
      nLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,p.id);
      if(!resolved.success)return jsonOut(resolved);
      sheet.getRange(resolved.row,19).setValue(sanitizeCell(note));
      noteActivity="appId="+resolved.id+", private note updated";
      logApplicationHistory_(resolved.row,"প্রাইভেট নোট","প্রাইভেট নোট আপডেট করা হয়েছে");
      noteSuccess=true;
    }catch(err){return jsonOut({success:false,error:"update busy or failed"});}
    finally{try{nLock.releaseLock();}catch(_){}}
    if(noteActivity) try{logAdminActivity_("update_note",noteActivity);}catch(_){}
    if(noteSuccess) return jsonOut({success:true});
    return jsonOut({success:false,error:"update busy or failed"});
  }

  // ============ পাবলিক: ভিজিট ট্র্যাক করা (সময় ও ডিভাইস টাইপসহ লগ) ============
  // দুই জায়গায় ভিজিট গোনা হয় (Sheet row + Script Property) — একটা ব্যর্থ হলেও যেন
  // অন্যটা ঠিকমতো গোনা চলতে থাকে, তাই আলাদা try/catch-এ রাখা হয়েছে।
  if (p.action === "trackVisit") {
    // ভিজিট ফ্লাড ঠেকাতে সর্বোচ্চ ১৫০ প্রতি মিনিট
    const visitLimited = globalRateLimited_("visit", 150, 60);
    if (visitLimited) {
      return jsonOut({success: false, rateLimited: true, counterUpdated: false, logged: false, error: "visit rate limited"});
    }

    let counterUpdated = false;
    let logSaved = false;
    let newVisitId = "";
    try {
      // কাউন্টার read-modify-write কেবল lock পাওয়ার পরেই হবে।
      const visitLock = LockService.getScriptLock();
      let visitLockAcquired = false;
      try {
        visitLockAcquired = visitLock.tryLock(3000);
        if (!visitLockAcquired) throw new Error("visit counter lock busy");
        const props = PropertiesService.getScriptProperties();
        const rawCount = props.getProperty("VISITOR_COUNT") || "0";
        const current = Number(rawCount);
        if (!Number.isSafeInteger(current) || current < 0) throw new Error("invalid visitor counter");
        props.setProperty("VISITOR_COUNT", String(current + 1));
        counterUpdated = true;
      } finally {
        if (visitLockAcquired) { try { visitLock.releaseLock(); } catch (relErr) {} }
      }
    } catch (counterErr) {
      // কাউন্টার ব্যর্থ হলেও আলাদা sheet log চেষ্টা করা হবে; ফলাফলে ব্যর্থতা জানানো হবে।
    }

    try {
      const rawDeviceType = stripMarkup_(p.device || "", 30);
      const deviceType = ["মোবাইল", "ট্যাবলেট", "ডেস্কটপ"].indexOf(rawDeviceType) >= 0 ? rawDeviceType : "অজানা";
      const location = stripMarkup_(p.location, 60);
      // ভিজিটর কোথা থেকে এল (Google/Facebook...) এবং আগে এসেছে কি না; শিটে সূত্র (formula) ঢোকা ঠেকাতে শুরুর =,+,-,@ বাদ
      const srcVal = stripMarkup_(p.src, 80).replace(/^[=+\-@\s]+/, "").slice(0, 40);
      const retVal = p.ret === "1" ? "1" : (p.ret === "0" ? "0" : "");
      const visitSheet = getVisitSheet();
      ensureVisitLocationColumn(visitSheet);
      ensureVisitExtraColumns(visitSheet);
      newVisitId = Utilities.getUuid().replace(/-/g, "").slice(0, 8);
      visitSheet.appendRow([new Date(), deviceType, location, newVisitId, "", srcVal, retVal, ""]);
      trimVisitSheetIfNeeded(visitSheet);
      logSaved = true;
    } catch (logErr) {
      // শিটে সংরক্ষণ ব্যর্থ হলে success হিসেবে দেখানো হবে না।
    }

    return jsonOut({
      success: counterUpdated || logSaved,
      id: newVisitId,
      counterUpdated: counterUpdated,
      logged: logSaved,
      partial: counterUpdated !== logSaved,
      error: counterUpdated || logSaved ? undefined : "visit persistence failed"
    });
  }

  // ============ পাবলিক: ভিজিটর কত সময় সক্রিয় ছিলেন তা রেকর্ড করা ============
  // সাইট থেকে বের হওয়ার সময় (বা ব্যাকগ্রাউন্ডে গেলে) ব্রাউজার এই রিকোয়েস্ট পাঠায়।
  // শুধু সর্বশেষ ৪০০টা ভিজিটের মধ্যে আইডি খোঁজা হয় এবং বড় মানটাই রাখা হয়।
  if (p.action === "trackDuration") {
    const vid = String(p.id || "");
    const secText = String(p.sec == null ? "" : p.sec).trim();
    if (!/^[a-f0-9]{8}$/.test(vid) || !/^\d{1,5}$/.test(secText)) {
      return jsonOut({success:false,error:"invalid visit duration"});
    }
    const sec = Math.min(Number(secText), 4 * 60 * 60);
    if (sec <= 0) return jsonOut({success:false,error:"invalid visit duration"});
    if (globalRateLimited_("visit_duration_" + vid, 8, 60, true)) {
      return jsonOut({success:false,rateLimited:true});
    }
    const durationLock = LockService.getScriptLock();
    let durationLocked = false;
    try {
      durationLocked = durationLock.tryLock(3000);
      if (!durationLocked) return jsonOut({success:false,error:"temporarily unavailable"});
      const vSheet = getVisitSheet();
      const lastRow = vSheet.getLastRow();
      if (lastRow >= 2) {
        const startRow = Math.max(2, lastRow - 400);
        const ids = vSheet.getRange(startRow, 4, lastRow - startRow + 1, 1).getValues();
        for (let n = ids.length - 1; n >= 0; n--) {
          if (String(ids[n][0]) === vid) {
            const cell = vSheet.getRange(startRow + n, 5);
            const prev = parseInt(cell.getValue(), 10) || 0;
            if (sec > prev) cell.setValue(sec);
            return jsonOut({success:true,updated:sec > prev});
          }
        }
      }
      return jsonOut({success:false,error:"visit not found"});
    } catch (err) {
      return jsonOut({success:false,error:"duration update failed"});
    } finally {
      if (durationLocked) { try { durationLock.releaseLock(); } catch (relErr) {} }
    }
  }
  // ============ পাবলিক: ফর্ম ফানেল (১ = ফর্ম খুলেছে, ২ = লেখা শুরু, ৩ = জমা দিয়েছে) ============
  if (p.action === "trackFormStage") {
    try {
      const vid2 = String(p.id || "");
      const stage = Math.min(Math.max(parseInt(p.stage, 10) || 0, 0), 3);
      if (/^[a-f0-9]{8}$/.test(vid2) && stage > 0) {
        const vs = getVisitSheet();
        const rowNum = findVisitRowById(vs, vid2);
        if (rowNum > 0) {
          const cell2 = vs.getRange(rowNum, 8);
          const prev2 = parseInt(cell2.getValue(), 10) || 0;
          if (stage > prev2) cell2.setValue(stage);
        }
      }
    } catch (err) {
      // ফানেল রেকর্ড ব্যর্থ হলে চুপচাপ থাকা হবে
    }
    return jsonOut({success: true});
  }


  // ============ অ্যাডমিন: ভিজিটর কাউন্ট দেখা (পুরনো সাধারণ কাউন্টার — সামঞ্জস্যের জন্য রাখা) ============
  if (p.action === "getVisitorCount") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    const count = getVisitorTotalCount(getVisitSheet());
    return jsonOut({success: true, count: count});
  }

  // ============ অ্যাডমিন: বিস্তারিত ভিজিটর অ্যানালিটিক্স (সময়, ডিভাইস ব্রেকডাউন, লাইভ) ============
  if (p.action === "getVisitStats") {
    if (p.password !== getAdminPassword()) {
      return jsonOut({success: false, error: "wrong password"});
    }
    return cachedJsonOut("cache_getVisitStats", 10, function () {
    const visitSheet = getVisitSheet();
    const values = visitSheet.getDataRange().getValues();
    const tz = Session.getScriptTimeZone();
    const now = new Date();
    const todayStr = Utilities.formatDate(now, tz, "yyyy-MM-dd");

    let total = 0;
    let mobileCount = 0;
    let tabletCount = 0;
    let desktopCount = 0;
    let todayCount = 0;
    let liveNowCount = 0; // গত ৫ মিনিটের মধ্যে ভিজিট — "এখন অনলাইন" এর কাছাকাছি হিসাব
    const locationCounts = {};
    const recent = [];
    let durSum = 0, durCount = 0, durSumToday = 0, durCountToday = 0;
    const sourceCounts = {};
    const hourly = new Array(24).fill(0);
    let newVisitors = 0, returningVisitors = 0;
    let fVisits = 0, fOpened = 0, fStarted = 0, fSubmitted = 0;

    // ============ গত ১৪ দিনের দৈনিক ভিজিট ট্রেন্ড (অ্যাডমিন প্যানেলে গ্রাফ দেখানোর জন্য) ============
    const dailyCounts = {};
    const trendDays = [];
    for (let d = 13; d >= 0; d--) {
      const day = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
      const key = Utilities.formatDate(day, tz, "yyyy-MM-dd");
      dailyCounts[key] = 0;
      trendDays.push(key);
    }

    for (let i = 1; i < values.length; i++) {
      const r = values[i];
      if (!r[0]) continue;
      const ts = r[0] instanceof Date ? r[0] : new Date(r[0]);
      const tsMs = ts.getTime();
      if (!isFinite(tsMs) || tsMs > now.getTime() + 60000) continue;
      const device = String(r[1] || "অজানা");
      const location = String(r[2] || "").trim();
      total++;

      if (device === "মোবাইল") mobileCount++;
      else if (device === "ট্যাবলেট") tabletCount++;
      else if (device === "ডেস্কটপ") desktopCount++;

      if (location) {
        locationCounts[location] = (locationCounts[location] || 0) + 1;
      }

      const dayKey = Utilities.formatDate(ts, tz, "yyyy-MM-dd");
      if (dayKey === todayStr) todayCount++;
      const durSec = parseInt(r[4], 10) || 0;
      if (durSec > 0) {
        durSum += durSec; durCount++;
        if (dayKey === todayStr) { durSumToday += durSec; durCountToday++; }
      }
      const srcCell = String(r[5] || "").trim();
      if (srcCell) sourceCounts[srcCell] = (sourceCounts[srcCell] || 0) + 1;
      // শিট "0" কে সংখ্যা ০ বানিয়ে ফেলে; (r[6] || "") লিখলে ০ ফাঁকা হয়ে যেত বলে নতুন ভিজিটর গোনা হতো না
      const retCell = (r[6] === null || r[6] === undefined) ? "" : String(r[6]).trim();
      if (retCell === "1") returningVisitors++;
      else if (retCell === "0") newVisitors++;
      // গত ৩০ দিনের ভিজিট ঘণ্টা অনুযায়ী (বাংলাদেশ সময়, UTC+6)
      if (tsMs <= now.getTime() && (now.getTime() - tsMs) <= 30 * 24 * 60 * 60 * 1000) {
        hourly[(ts.getUTCHours() + 6) % 24]++;
      }
      if (String(r[3] || "").trim()) {
        fVisits++;
        const stg = parseInt(r[7], 10) || 0;
        if (stg >= 1) fOpened++;
        if (stg >= 2) fStarted++;
        if (stg >= 3) fSubmitted++;
      }
      if (Object.prototype.hasOwnProperty.call(dailyCounts, dayKey)) {
        dailyCounts[dayKey]++;
      }
      if (tsMs <= now.getTime() && (now.getTime() - tsMs) <= 5 * 60 * 1000) liveNowCount++;
    }

    const dailyTrend = trendDays.map(function(key) {
      const d = new Date(key + "T00:00:00");
      return {
        date: Utilities.formatDate(d, tz, "dd/MM"),
        count: dailyCounts[key]
      };
    });

    const topLocations = Object.keys(locationCounts)
      .map(function(loc) { return {location: loc, count: locationCounts[loc]}; })
      .sort(function(a, b) { return b.count - a.count; })
      .slice(0, 8);

    for (let i = values.length - 1; i >= 1 && recent.length < 20; i--) {
      const r = values[i];
      if (!r[0]) continue;
      const ts = r[0] instanceof Date ? r[0] : new Date(r[0]);
      if (!isFinite(ts.getTime()) || ts.getTime() > now.getTime() + 60000) continue;
      recent.push({
        time: Utilities.formatDate(ts, tz, "dd/MM/yyyy hh:mm a"),
        device: String(r[1] || "অজানা"),
        location: String(r[2] || ""),
        duration: parseInt(r[4], 10) || 0,
        source: String(r[5] || "")
      });
    }

    return {
      success: true,
      total: getVisitorTotalCount(visitSheet),
      mobile: mobileCount,
      tablet: tabletCount,
      desktop: desktopCount,
      today: todayCount,
      liveNow: liveNowCount,
      avgDuration: durCount ? Math.round(durSum / durCount) : 0,
      avgDurationToday: durCountToday ? Math.round(durSumToday / durCountToday) : 0,
      durationCount: durCount,
      topSources: Object.keys(sourceCounts)
        .map(function(k2) { return {source: k2, count: sourceCounts[k2]}; })
        .sort(function(a, b) { return b.count - a.count; })
        .slice(0, 8),
      hourly: hourly,
      newVisitors: newVisitors,
      returningVisitors: returningVisitors,
      funnel: {visits: fVisits, opened: fOpened, started: fStarted, submitted: fSubmitted},
      topLocations: topLocations,
      dailyTrend: dailyTrend,
      recent: recent
    };
    });
  }

  if (p.action === "updateStatus") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    if (!isAllowedApplicationStatus_(p.status)) return jsonOut({success:false,error:"invalid status"});
    const uLock=LockService.getScriptLock();
    let notificationRow=null, statusChanged=false;
    try {
      uLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,p.id);
      if(!resolved.success)return jsonOut(resolved);
      const previousStatus=String(sheet.getRange(resolved.row,16).getValue()||"");
      statusChanged=previousStatus!==String(p.status);
      if(statusChanged){
        sheet.getRange(resolved.row,16).setValue(String(p.status));
        markCompletedAt(sheet,resolved.row,String(p.status));
        notificationRow=sheet.getRange(resolved.row,1,1,18).getValues()[0];
        clearCache(["cache_getStats","cache_getHomeData"]);
        logAdminActivity_("update_status","appId="+resolved.id+", status="+String(p.status));
        logApplicationHistory_(resolved.row,"স্ট্যাটাস পরিবর্তন","স্ট্যাটাস: "+String(p.status));
      }
    }catch(err){return jsonOut({success:false,error:"update busy or failed"});}
    finally{try{uLock.releaseLock();}catch(_){}}
    if(notificationRow){
      maybeSendReviewRequest(sheet,0,String(p.status),notificationRow);
      sendStatusPushNotification(sheet,0,String(p.status),notificationRow);
    }
    return jsonOut({success:true,changed:statusChanged});
  }

  if (p.action === "deleteRow") {
    if (p.password !== getAdminPassword()) return jsonOut({success:false,error:"wrong password"});
    const delLock=LockService.getScriptLock();
    let deletedId = "", deletedDetails = "";
    try {
      delLock.waitLock(15000);
      const resolved=findUniqueMainApplicationRowById_(sheet,p.id);
      if(!resolved.success)return jsonOut(resolved);
      const delRow=resolved.row;
      const rowVals=sheet.getRange(delRow,1,1,Math.max(25,sheet.getLastColumn())).getValues()[0];
      deletedId = resolved.id;
      deletedDetails = "Moved application to Trash: "+(rowVals[1]||"")+" ("+(rowVals[14]||"")+")";
      // Trash append and source-row deletion remain atomic under the shared lock.
      moveToTrash_("application",delRow,rowVals);
      sheet.deleteRow(delRow);
    }catch(err){return jsonOut({success:false,error:"delete busy or failed"});}
    finally{try{delLock.releaseLock();}catch(_){}}
    clearCache(["cache_getStats","cache_getHomeData"]);
    logAdminActivity_("trash_application",deletedDetails);
    return jsonOut({success:true,trashed:true,appId:deletedId});
  }

  if (p.action === "sendResetCode") {
    // TOTP চালু থাকলে শুধু ইমেইল OTP দিয়ে পাসওয়ার্ড বদলানো যাবে না।
    if (resetBlockedByTwoFactor_()) return jsonOut({success: false, error: "two-factor recovery required"});
    // Password reset must require a signed CAPTCHA token. Never allow the
    // legacy unsigned CAPTCHA fallback on this sensitive anonymous endpoint.
    // CAPTCHA validation/consumption is performed under resetLock below so
    // concurrent requests cannot reuse the same signed token.
    if (!p.captchaToken) return jsonOut({success: false, error: "captcha"});
    const props = PropertiesService.getScriptProperties();
    const resetLock = LockService.getScriptLock();
    let locked = false;
    let otp = "";
    try {
      // শুধু reset request-এ lock; সাধারণ visitor traffic এই lock ব্যবহার করে না।
      locked = resetLock.tryLock(5000);
      if (!locked) return jsonOut({success: false, error: "temporarily busy"});
      if (!checkCaptcha_(p)) return jsonOut({success: false, error: "captcha"});
      const now = Date.now();
      const lastSent = parseInt(props.getProperty("RESET_OTP_TIME") || "0", 10);
      const otpCreated = parseInt(props.getProperty("RESET_OTP_CREATED") || props.getProperty("RESET_OTP_TIME") || "0", 10);
      if (lastSent > 0 && now - lastSent < 60 * 1000) {
        return jsonOut({success: false, error: "too soon"});
      }
      // CAPTCHA one-time marker is consumed before reserving the durable send quota.
      if (!consumeCaptcha_(p)) return jsonOut({success: false, error: "temporarily unavailable"});
      const resetQuota = consumeDurableCountersStatusCandidate_([
        { policyId: "password_reset_send", identity: "global-reset-code" }
      ]);
      if (resetQuota === "limited") return jsonOut({success: false, error: "too many"});
      if (resetQuota !== "allowed") return jsonOut({success: false, error: "temporarily unavailable"});
      // The Worker enforces the fixed 5-per-hour quota atomically; no CacheService fallback.
      const existingOtp = props.getProperty("RESET_OTP");
      const existingTries = parseInt(props.getProperty("RESET_OTP_TRIES") || "0", 10);
      const reuseOtp = !!existingOtp && otpCreated > 0 && (now - otpCreated) < 10 * 60 * 1000 && existingTries < 5;
      // Math.random-এর বদলে UUID (নিরাপদ র‍্যান্ডম) থেকে ৬ অঙ্কের কোড
      otp = reuseOtp ? existingOtp : String(100000 + (parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 12), 16) % 900000));
      if (!reuseOtp) {
        props.setProperty("RESET_OTP", otp);
        props.setProperty("RESET_OTP_TIME", String(now));
        props.setProperty("RESET_OTP_CREATED", String(now));
        props.setProperty("RESET_OTP_TRIES", "0");
      } else {
        // OTP-এর ১০ মিনিটের মেয়াদ বাড়ানো হবে না; শুধু resend cooldown আপডেট হবে।
        props.setProperty("RESET_OTP_TIME", String(now));
        if (!props.getProperty("RESET_OTP_CREATED")) props.setProperty("RESET_OTP_CREATED", String(otpCreated));
      }
    } catch (resetErr) {
      return jsonOut({success: false, error: "temporarily unavailable"});
    } finally {
      if (locked) { try { resetLock.releaseLock(); } catch (releaseErr) {} }
    }
    // ইমেইল পাঠানো lock-এর বাইরে, যাতে project lock অপ্রয়োজনীয় সময় ধরে না থাকে।
    try {
      MailApp.sendEmail(
        ADMIN_EMAIL,
        "অ্যাডমিন পাসওয়ার্ড রিসেট কোড",
        "আপনার পাসওয়ার্ড রিসেট কোড: " + otp + "\n\nএই কোডটি ১০ মিনিটের জন্য বৈধ। আপনি যদি এই রিকোয়েস্ট না করে থাকেন, এই ইমেইলটি উপেক্ষা করুন।"
      );
      sendTelegramMessage("🔐 অ্যাডমিন পাসওয়ার্ড রিসেট কোড চাওয়া হয়েছে। আপনি না চাইলে সতর্ক থাকুন।");
      return jsonOut({success: true});
    } catch (mailErr) {
      return jsonOut({success: false, error: "email failed"});
    }
  }

  if (p.action === "resetPassword") {
    // পুরোনো/আগে পাঠানো ইমেইল OTP-ও TOTP চালু থাকলে গ্রহণ করা হবে না।
    if (resetBlockedByTwoFactor_()) return jsonOut({success: false, error: "two-factor recovery required"});
    const props = PropertiesService.getScriptProperties();
    const resetLock = LockService.getScriptLock();
    let locked = false;
    let resetSucceeded = false;
    let resetError = "";
    let notifyWrongOtp = false;
    try {
      // OTP যাচাই, ভুল-চেষ্টার কাউন্টার এবং পাসওয়ার্ড বদল একই critical section-এ।
      locked = resetLock.tryLock(5000);
      if (!locked) return jsonOut({success: false, error: "temporarily busy"});
      const savedOtp = props.getProperty("RESET_OTP");
      const savedTime = parseInt(props.getProperty("RESET_OTP_CREATED") || props.getProperty("RESET_OTP_TIME") || "0", 10);
      const submittedOtp = String(p.otp || "");
      const newPassword = String(p.newPassword || "");

      if (!savedOtp || !savedTime || Date.now() - savedTime > 10 * 60 * 1000) {
        return jsonOut({success: false, error: "expired"});
      }
      // ৫ বার ভুল কোড দিলে ওই কোড বাতিল হয়ে যায়।
      const tries = parseInt(props.getProperty("RESET_OTP_TRIES") || "0", 10);
      if (tries >= 5) {
        props.deleteProperty("RESET_OTP");
        props.deleteProperty("RESET_OTP_TIME");
        props.deleteProperty("RESET_OTP_CREATED");
        props.deleteProperty("RESET_OTP_TRIES");
        return jsonOut({success: false, error: "expired"});
      }
      if (submittedOtp !== savedOtp) {
        props.setProperty("RESET_OTP_TRIES", String(tries + 1));
        notifyWrongOtp = (tries + 1) >= 3;
        resetError = "wrong otp";
      } else if (!newPassword || newPassword.length < 10) {
        resetError = "weak password";
      } else {
        setAdminPassword(newPassword);
        try { CacheService.getScriptCache().remove("adm_fail"); } catch (err) {}
        props.deleteProperty("RESET_OTP");
        props.deleteProperty("RESET_OTP_TIME");
        props.deleteProperty("RESET_OTP_CREATED");
        props.deleteProperty("RESET_OTP_TRIES");
        resetSucceeded = true;
      }
    } catch (resetErr) {
      return jsonOut({success: false, error: "temporarily unavailable"});
    } finally {
      if (locked) { try { resetLock.releaseLock(); } catch (releaseErr) {} }
    }
    // তৃতীয় ভুল OTP থেকে Telegram সতর্কবার্তা—লক ছেড়ে দেওয়ার পর পাঠানো হয়।
    if (notifyWrongOtp) {
      try { sendTelegramMessage("⚠️ পাসওয়ার্ড রিসেটে ভুল OTP দেওয়া হচ্ছে (৩ বা তার বেশি বার)। কেউ অনুমান করার চেষ্টা করতে পারে।"); } catch (alertErr) {}
    }
    if (resetSucceeded) {
      sendTelegramMessage("✅ অ্যাডমিন পাসওয়ার্ড বদলানো হয়েছে। আপনি না করে থাকলে দ্রুত ইমেইলের পাসওয়ার্ড বদলান ও লগইন কার্যকলাপ দেখুন।");
      try { MailApp.sendEmail(ADMIN_EMAIL, "অ্যাডমিন পাসওয়ার্ড বদলানো হয়েছে", "আপনার সাইটের অ্যাডমিন পাসওয়ার্ড এইমাত্র রিসেট হয়েছে। আপনি না করে থাকলে এখনই ব্যবস্থা নিন।"); } catch (mailErr) {}
      return jsonOut({success: true});
    }
    return jsonOut({success: false, error: resetError || "reset failed"});
  }

  return jsonOut({error: "invalid request"});
}

// নির্দিষ্ট আবেদনকারীকে (যিনি ফর্ম সাবমিটের পর তার আবেদন নম্বর দিয়ে OneSignal-এ লগইন হয়েছেন)
// স্ট্যাটাস পরিবর্তনের পুশ নোটিফিকেশন পাঠানো হয়। ব্যর্থ হলেও স্ট্যাটাস আপডেট থেমে যাবে না।
function sendStatusPushNotification(sheet, rowIndex, newStatus, applicationRow) {
  try {
    const row = Array.isArray(applicationRow) ? applicationRow : sheet.getRange(rowIndex, 1, 1, 18).getValues()[0];
    const appId = row[14];
    if (!appId) return;
    const payload = {
      app_id: ONESIGNAL_APP_ID,
      include_aliases: { external_id: [String(appId)] },
      target_channel: "push",
      headings: { "en": "আবেদনের স্ট্যাটাস আপডেট হয়েছে" },
      contents: { "en": "আবেদন নম্বর " + appId + " — নতুন অবস্থা: " + newStatus },
      url: SITE_URL
    };
    UrlFetchApp.fetch("https://onesignal.com/api/v1/notifications", {
      method: "post",
      contentType: "application/json",
      headers: { "Authorization": "Basic " + getOneSignalKey() },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (err) {
    // পুশ পাঠাতে ব্যর্থ হলেও কিছু করার দরকার নেই
  }
}

function maybeSendReviewRequest(sheet, rowIndex, newStatus, applicationRow) {
  if (newStatus !== "\u09b8\u09ae\u09cd\u09aa\u09a8\u09cd\u09a8") return; // শুধু "সম্পন্ন" স্ট্যাটাসে
  let reservation = "", appId = "";
  const props = PropertiesService.getScriptProperties();
  try {
    const row = Array.isArray(applicationRow) ? applicationRow : sheet.getRange(rowIndex, 1, 1, 18).getValues()[0];
    const applicantEmail = String(row[5] || "").trim();
    const applicantName = String(row[1] || "");
    appId = String(row[14] || "").trim();
    if (!applicantEmail || !appId || appId.length > 100) return;
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(3000)) return;
    try {
      if (props.getProperty("REVIEW_SENT_" + appId)) return;
      const stateKey = "REVIEW_STATE_" + appId;
      const state = String(props.getProperty(stateKey) || "");
      if (state.indexOf("SENT:") === 0) return;
      if (state.indexOf("SENDING:") === 0) {
        const parts = state.split(":");
        const started = Number(parts[1] || 0);
        if (started && Date.now() - started < 15 * 60 * 1000) return;
      }
      reservation = "SENDING:" + Date.now() + ":" + Utilities.getUuid();
      props.setProperty(stateKey, reservation);
    } finally { lock.releaseLock(); }
    const subject = "আপনার সমস্যাটি সমাধান হয়েছে — একটি রিভিউ দিন";
    const body =
      "প্রিয় " + applicantName + ",\n\n" +
      "সুখবর! আপনার আবেদনটি (" + appId + ") সমাধান করা হয়েছে।\n\n" +
      "আমাদের সেবা কেমন লেগেছে জানাতে একটা ছোট রিভিউ দিলে খুব উপকার হয়:\n" + SITE_URL + "\n\n" +
      "ধন্যবাদ,\nমোঃ আলামিন ইসলাম";
    MailApp.sendEmail(applicantEmail, subject, body);
    const doneLock = LockService.getScriptLock();
    if (!doneLock.tryLock(3000)) return;
    try {
      const stateKey = "REVIEW_STATE_" + appId;
      if (props.getProperty(stateKey) === reservation) {
        props.setProperty(stateKey, "SENT:" + Date.now());
        props.setProperty("REVIEW_SENT_" + appId, "1");
      }
    } finally { doneLock.releaseLock(); }
  } catch (err) {
    if (reservation && appId) {
      const failLock = LockService.getScriptLock();
      if (failLock.tryLock(3000)) {
        try {
          const stateKey = "REVIEW_STATE_" + appId;
          if (props.getProperty(stateKey) === reservation) props.setProperty(stateKey, "FAILED:" + Date.now());
        } finally { failLock.releaseLock(); }
      }
    }
    // ইমেইল পাঠাতে ব্যর্থ হলেও স্ট্যাটাস আপডেট প্রভাবিত হবে না
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ============ পুনঃপঠন দ্রুত করতে ক্যাশিং (একই ডেটা বারবার Sheet থেকে না পড়ে ক্যাশ থেকে দেওয়া হয়) ============
// এটা সাইট লোড হতে দেরি হওয়ার একটা বড় কারণ কমায়: getPosts/getStats/getReviews বারবার
// পুরো Sheet স্ক্যান না করে, ttlSeconds সময় পর্যন্ত আগের ফলাফলই দ্রুত ফেরত দেয়।
function cachedJsonOut(cacheKey, ttlSeconds, computeFn) {
  const cache = CacheService.getScriptCache();
  try {
    const cached = cache.get(cacheKey);
    if (cached) {
      return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
    }
  } catch (err) {
    // ক্যাশ পড়তে ব্যর্থ হলে সরাসরি হিসাব করে দেওয়া হবে
  }
  const obj = computeFn();
  const text = JSON.stringify(obj);
  try { cache.put(cacheKey, text, ttlSeconds); } catch (err) {}
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

// ============ আবেদনকারীকে লিখে জানানো স্ট্যাটাস বার্তা (আলাদা "StatusNotes" শিট) ============
function getStatusNotesSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("StatusNotes");
  if (!sh) { sh = ss.insertSheet("StatusNotes"); sh.appendRow(["AppId", "Message", "UpdatedAt"]); }
  return sh;
}
function readStatusNote_(appId) {
  try {
    const sh = getStatusNotesSheet_(), last = sh.getLastRow();
    if (last < 2) return null;
    const vals = sh.getRange(2, 1, last - 1, 3).getDisplayValues();
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][0]) === String(appId)) return {message: vals[i][1], updatedAt: vals[i][2]};
    }
  } catch (e) {}
  return null;
}

function clearCache(keys) {
  try { CacheService.getScriptCache().removeAll(keys); } catch (err) {}
}

function toThumbnailUrl(url) {
  if (!url) return "";
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match) {
    return "https://drive.google.com/thumbnail?id=" + match[1] + "&sz=w1000";
  }
  return url;
}

function getOrCreateFolder(name) {
  const folders = DriveApp.getFoldersByName(name);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(name);
}
// আবেদনকারীর ব্যক্তিগত ফাইলের ফোল্ডার আলাদা করে private রাখা হয়।
function getOrCreatePrivateUploadFolder_(name) {
  const folder = getOrCreateFolder(name);
  folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return folder;
}

// অ্যাডমিন/হাতে চালানোর বাটন: Run মেনু থেকে syncNow বেছে চালান
function syncNow() {
  runDeferredSync_();
}

// হাতে চালানো: Run মেনু থেকে syncAll বেছে চালালে সব পোস্ট পেজ একসাথে নতুন করে লেখা হয়
function syncAll() {
  const pr = PropertiesService.getScriptProperties();
  pr.setProperty("SYNC_RUNNING", String(Date.now()));
  const start = Date.now();
  let pending = 999;
  try {
    while (pending > 0 && Date.now() - start < 270000) {
      const r = syncStaticPages_();
      pending = (r && r.ok) ? (r.pending || 0) : 0;
      Logger.log(JSON.stringify(r));
      pr.setProperty("SYNC_RUNNING", String(Date.now()));
    }
  } finally {
    pr.deleteProperty("SYNC_RUNNING");
  }
}

function subToken_(email) {
  return securityHash_("sub|" + String(email || "").trim().toLowerCase() + "|" + getAdminPassword()).slice(0, 24);
}
// ============ ব্লক লিস্ট সহায়ক ============
function getBlocklistSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("Blocklist");
  if (!sh) { sh = ss.insertSheet("Blocklist"); sh.appendRow(["Type", "Value", "Note", "AddedAt"]); sh.getRange("B:B").setNumberFormat("@"); }
  return sh;
}
function blockNorm_(type, v) {
  v = String(v == null ? "" : v).trim();
  if (type === "phone") { const d = v.replace(/\D/g, ""); return d.length >= 8 ? d.slice(-10) : ""; }
  if (type === "email") { v = v.toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : ""; }
  if (type === "txn") { v = v.toUpperCase().replace(/\s+/g, ""); return v.length >= 4 ? v : ""; }
  return "";
}
function blockedMatch_(data) {
  const sh = getBlocklistSheet_(), last = sh.getLastRow();
  if (last < 2) return false;
  const rows = sh.getRange(2, 1, last - 1, 2).getValues();
  const phones = [blockNorm_("phone", data.phone), blockNorm_("phone", data.senderNumber)].filter(Boolean);
  const email = blockNorm_("email", data.email), txn = blockNorm_("txn", data.txnId);
  for (let i = 0; i < rows.length; i++) {
    const t = String(rows[i][0]), v = blockNorm_(t, String(rows[i][1]).replace(/^'/, ""));
    if (!v) continue;
    if (t === "phone" && phones.indexOf(v) > -1) return true;
    if (t === "email" && email && email === v) return true;
    if (t === "txn" && txn && txn === v) return true;
  }
  return false;
}
// ============ পুরোনো আবেদনের ব্যক্তিগত তথ্য আর্কাইভ ============
function archiveOldApps_(days, apply) {
  const sheet = getMainSheet(); ensureMainWorkflowColumns_(sheet);
  const last = sheet.getLastRow();
  if (last < 2) return {success:true, count:0, done:0, remaining:0};
  const width = Math.max(25, sheet.getLastColumn());
  const vals = sheet.getRange(2, 1, last - 1, width).getValues();
  const cutoff = Date.now() - days * 86400000, targets = [];
  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    if (!(r[0] instanceof Date) || r[0].getTime() > cutoff) continue;
    const st = String(r[15] || "অপেক্ষমান"), pay = String(r[21] || "");
    if (st !== "সম্পন্ন" && st !== "বাতিল") continue;
    if (pay === "যাচাই হচ্ছে" || pay === "ফেরত প্রক্রিয়াধীন") continue;
    if (String(r[1]) === "আর্কাইভ করা আবেদন") continue;
    if (!(r[2] || r[5] || r[9] || r[12])) continue;
    targets.push(i + 2);
  }
  if (!apply) return {success:true, count:targets.length, done:0, remaining:targets.length};
  const batch = targets.slice(0, 80);
  batch.forEach(function (row) {
    const rv = vals[row - 2];
    moveToTrash_("application_archive", row, rv);
    sheet.getRange(row, 2).setValue("আর্কাইভ করা আবেদন");
    sheet.getRange(row, 3, 1, 12).clearContent();          // ফোন, জন্মতারিখ, লিঙ্গ, ইমেইল, ঠিকানা, বিবরণ, স্ক্রিনশট, পেমেন্ট, txn, প্রেরক
    sheet.getRange(row, 17, 1, 2).clearContent();          // ছবি, আইডি লিংক
    sheet.getRange(row, 25).clearContent();
  });
  // Cache invalidation and activity logging are secondary work; the caller runs them after releasing ScriptLock.
  return {success:true, count:targets.length, done:batch.length, remaining:targets.length - batch.length};
}
// ============ দুই ধাপের লগইন (TOTP, Google Authenticator ইত্যাদি) ============
function twoFactorOn_() {
  // Fail closed: property-read errors or incomplete TOTP configuration must never bypass OTP.
  try {
    const pr = PropertiesService.getScriptProperties();
    return pr.getProperty("TOTP_ON") === "1";
  } catch (e) {
    return true;
  }
}
// Password-reset path must fail closed if Script Properties cannot be read.
function resetBlockedByTwoFactor_() {
  try { return PropertiesService.getScriptProperties().getProperty("TOTP_ON") === "1"; }
  catch (e) { return true; }
}
function b32decode_(str) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  str = String(str || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = "", out = [];
  for (let i = 0; i < str.length; i++) bits += ("00000" + A.indexOf(str.charAt(i)).toString(2)).slice(-5);
  for (let j = 0; j + 8 <= bits.length; j += 8) out.push(parseInt(bits.substr(j, 8), 2));
  return out;
}
function randomBase32_() {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now());
  let s = "";
  for (let i = 0; i < 32; i++) s += A.charAt((d[i] < 0 ? d[i] + 256 : d[i]) & 31);
  return s;
}
function totpAt_(secret, step) {
  const key = b32decode_(secret).map(function (b) { return b > 127 ? b - 256 : b; });
  const msg = []; let c = step;
  for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
  const m = msg.map(function (b) { return b > 127 ? b - 256 : b; });
  const h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, m, key).map(function (b) { return b < 0 ? b + 256 : b; });
  const o = h[19] & 15;
  const bin = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return ("000000" + (bin % 1000000)).slice(-6);
}
function totpVerify_(secret, code) {
  code = String(code || "").replace(/\D/g, "");
  if (!secret || code.length !== 6) return false;
  const st = Math.floor(Date.now() / 30000);
  for (let d = -1; d <= 1; d++) { if (totpAt_(secret, st + d) === code) return true; }
  return false;
}
// জরুরি: ফোন হারালে/কোড না মিললে Apps Script এডিটর থেকে এই ফাংশন Run করলে দুই ধাপের লগইন বন্ধ হবে
function disableTwoFactor() {
  const pr = PropertiesService.getScriptProperties();
  pr.deleteProperty("TOTP_ON"); pr.deleteProperty("TOTP_SECRET"); pr.deleteProperty("TOTP_PENDING");
  Logger.log("দুই ধাপের লগইন বন্ধ হয়েছে।");
}
// ============ Backup CSV: read-only inspection helpers ============
function backupSheetFile_(bname, sname) {
  if (!/^Backup_[0-9_-]{10,25}$/.test(String(bname || ""))) throw new Error("ব্যাকআপের নাম ঠিক নয়");
  const allowed = ["Main","Posts","Reviews","Comments","Subscribers","Visits","AdminActivity","Trash"];
  if (allowed.indexOf(String(sname || "")) === -1) throw new Error("শিটের নাম ঠিক নয়");
  const root = backupRoot_();
  const folders = root.getFoldersByName(String(bname));
  if (!folders.hasNext()) throw new Error("এই ব্যাকআপ পাওয়া যায়নি");
  const files = folders.next().getFilesByName(String(sname) + ".csv");
  if (!files.hasNext()) throw new Error(String(sname) + ".csv পাওয়া যায়নি");
  return files.next();
}

function verifyBackupSheetIntegrity_(bname, sname) {
  const backupFile = backupSheetFile_(bname, sname);
  const root = backupRoot_(), folders = root.getFoldersByName(String(bname));
  if (!folders.hasNext()) throw new Error("এই ব্যাকআপ পাওয়া যায়নি");
  const folder = folders.next(), manifestIt = folder.getFilesByName("backup-manifest.json");
  if (!manifestIt.hasNext()) throw new Error("পুরোনো Manifest-বিহীন ব্যাকআপ Preview/Restore বন্ধ; Integrity নিশ্চিত করা যায় না");
  let manifest;
  try { manifest = JSON.parse(manifestIt.next().getBlob().getDataAsString("UTF-8")); }
  catch (e) { throw new Error("Backup Manifest পড়া যাচ্ছে না; Preview/Restore বন্ধ"); }
  if (!manifest || (manifest.version !== 1 && manifest.version !== 2) ||
      manifest.backup !== String(bname) || !Array.isArray(manifest.files) ||
      !Array.isArray(manifest.requiredCsv)) throw new Error("Backup Manifest-এর গঠন সঠিক নয়");
  if (manifest.missingSheets && manifest.missingSheets.length) {
    throw new Error("অসম্পূর্ণ ব্যাকআপ; Preview/Restore বন্ধ: " + manifest.missingSheets.join(", "));
  }
  if (manifest.missingArtifacts && manifest.missingArtifacts.length) {
    throw new Error("ব্যাকআপে প্রয়োজনীয় ফাইল অনুপস্থিত; Preview/Restore বন্ধ");
  }
  if (manifest.requiredCsv.indexOf(String(sname)) === -1) throw new Error("Manifest-এ এই শিটটি নেই");
  const record = manifest.files.filter(function(x){return x && x.name === String(sname)+".csv";})[0];
  if (!record) throw new Error("Manifest-এ CSV checksum record নেই");
  const blob = backupFile.getBlob(), bytes = blob.getBytes(), size = backupFile.getSize();
  const hash = backupSha256Hex_(bytes);
  const csvText = blob.getDataAsString("UTF-8");
  if (Number(record.size) !== size || record.sha256 !== hash) {
    throw new Error("ব্যাকআপের SHA-256 মেলেনি; Preview/Restore বন্ধ করা হয়েছে");
  }
  return {verified:true,sha256:hash,csvText:csvText,sourceRevision:manifest.sourceRevision || null,
    rows:manifest.sheets && manifest.sheets.filter(function(x){return x.sheet===sname;})[0]};
}

function inspectBackupSheet_(bname, sname, previewOnly, verifiedCsvText) {
  const file = backupSheetFile_(bname, sname);
  const fileSize = file.getSize();
  if (previewOnly && (!isFinite(fileSize) || fileSize > 3 * 1024 * 1024)) throw new Error("CSV ফাইল ৩ MB-এর বেশি; Preview সীমার কারণে পড়া বন্ধ করা হয়েছে।");
  const csvText = typeof verifiedCsvText === "string" ? verifiedCsvText : file.getBlob().getDataAsString("UTF-8");
  if (!String(csvText || "").trim()) throw new Error("CSV ফাইল খালি");
  const rows = csvParse_(csvText);
  if (!rows.length || !rows[0] || !rows[0].some(function(v){ return String(v || "").trim(); })) {
    throw new Error("CSV-এর header পাওয়া যায়নি");
  }
  const cols = rows.reduce(function(m, r){ return Math.max(m, r.length); }, 0);
  const header = rows[0].slice(0, 20).map(function(v){ return String(v == null ? "" : v).slice(0, 80); });
  return { success:true, backup:String(bname), sheet:String(sname), fileName:file.getName(), bytes:file.getSize(),
    rows:Math.max(0, rows.length - 1), columns:cols, header:header, readable:true };
}

// Read-only integrity check: file presence + CSV read/parse, not a cryptographic checksum.
function backupSha256Hex_(bytes) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return digest.map(function(b){ const v = (b + 256) % 256; return (v < 16 ? "0" : "") + v.toString(16); }).join("");
}
function verifyBackupFolder_(bname) {
  if (!/^Backup_[0-9_-]{10,25}$/.test(String(bname || ""))) throw new Error("ব্যাকআপের নাম ঠিক নয়");
  const root = backupRoot_(), folders = root.getFoldersByName(String(bname));
  if (!folders.hasNext()) throw new Error("এই ব্যাকআপ পাওয়া যায়নি");
  const folder = folders.next(), names = ["Main","Posts","Reviews","Comments","Subscribers","Visits","AdminActivity","Trash"];
  const manifestIt = folder.getFilesByName("backup-manifest.json");
  if (!manifestIt.hasNext()) {
    return {success:false, backup:String(bname), checked:names.length, passed:0, missing:names.slice(), unreadable:[],
      verified:false, legacy:true, error:"পুরোনো ব্যাকআপে SHA-256 Manifest নেই; নিরাপত্তার জন্য Preview ও Restore বন্ধ"};
  }
  let manifest;
  try { manifest = JSON.parse(manifestIt.next().getBlob().getDataAsString("UTF-8")); }
  catch (me) { throw new Error("Backup Manifest পড়া যাচ্ছে না"); }
  if (!manifest || (manifest.version !== 1 && manifest.version !== 2) || manifest.backup !== String(bname) || !Array.isArray(manifest.files) || !Array.isArray(manifest.requiredCsv)) {
    throw new Error("Backup Manifest-এর গঠন সঠিক নয়");
  }
  const out = [], missing = [], unreadable = [], mismatched = [];
  const expected = {};
  manifest.files.forEach(function(x){ if (x && typeof x.name === "string") expected[x.name] = x; });
  // CSV ছাড়াও posts JSON ও GitHub ZIP থাকলে সেগুলোর checksum-ও যাচাই।
  manifest.files.forEach(function(entry){
    try {
      const fit = folder.getFilesByName(entry.name);
      if (!fit.hasNext()) { mismatched.push(entry.name); return; }
      const f = fit.next(), size = f.getSize(), hash = backupSha256Hex_(f.getBlob().getBytes());
      if (size !== Number(entry.size) || hash !== entry.sha256) mismatched.push(entry.name);
    } catch (fileErr) { mismatched.push(entry.name); }
  });
  names.forEach(function(name){
    try {
      const d = inspectBackupSheet_(bname, name), entry = expected[name + ".csv"];
      if (!entry) throw new Error("Manifest-এ ফাইলের রেকর্ড নেই");
      const f = backupSheetFile_(bname, name), size = f.getSize();
      const ok = mismatched.indexOf(name + ".csv") === -1;
      out.push({sheet:name, exists:true, readable:true, rows:d.rows, columns:d.columns, bytes:size, checksumMatch:ok});
    } catch (err) {
      const message = String(err && err.message || err).slice(0,120);
      const absent = /পাওয়া যায়নি/.test(message);
      out.push({sheet:name, exists:!absent, readable:false, error:message});
      if (absent) missing.push(name); else unreadable.push(name);
    }
  });
  const required = names.every(function(n){ return manifest.requiredCsv.indexOf(n) !== -1; });
  const missingArtifacts = Array.isArray(manifest.missingArtifacts) ? manifest.missingArtifacts.slice() : [];
  const verified = required && missing.length===0 && unreadable.length===0 && mismatched.length===0 &&
    (!manifest.missingSheets || manifest.missingSheets.length===0) && missingArtifacts.length===0;
  return {success:verified, backup:String(bname), checked:names.length,
    passed:out.filter(function(x){return x.readable && x.checksumMatch;}).length, missing:missing, unreadable:unreadable,
    missingArtifacts:missingArtifacts, checksumMismatch:mismatched, items:out, verified:verified, legacy:false};
}

// ============ ব্যাকআপ থেকে নতুন ট্যাবে ফেরানো ============
function csvParse_(text) {
  text = String(text || "").replace(/^\uFEFF/, "");
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (q) {
      if (ch === '"') { if (text.charAt(i + 1) === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (ch !== "\r") cur += ch;
  }
  if (q) throw new Error("CSV-এর quotation অসম্পূর্ণ; Restore বন্ধ করা হয়েছে");
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function restoreBackupSheet_(bname, sname) {
  const itR = { hasNext: function(){return true;}, next: backupRoot_ };
  const fi = itR.next().getFoldersByName(bname);
  if (!fi.hasNext()) throw new Error("এই ব্যাকআপ পাওয়া যায়নি");
  const backupFolder = fi.next();
  const files = backupFolder.getFilesByName(sname + ".csv");
  if (!files.hasNext()) throw new Error(sname + ".csv পাওয়া যায়নি");
  const backupFile = files.next();
  // Legacy and partial backups are blocked; only manifest-verified CSV data may be staged.
  const integrity = verifyBackupSheetIntegrity_(bname,sname);
  const rows = csvParse_(integrity.csvText);
  if (!rows.length) throw new Error("ফাইল খালি");
  const w = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
  const data = rows.map(function (r) { const x = r.slice(); while (x.length < w) x.push(""); return x; });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error("Restore tab তৈরি করার জন্য নিরাপদ Lock পাওয়া যায়নি; কোনো ডেটা লেখা হয়নি");
  let tab="", sh=null;
  try {
    const stamp=Utilities.formatDate(new Date(), "Asia/Dhaka", "MMdd_HHmmss");
    const base="Restore_" + sname + "_" + stamp + "_" + Utilities.getUuid().replace(/-/g,"").slice(0,8);
    tab=base;
    let suffix=1;
    while (ss.getSheetByName(tab)) {
      tab=base + "_" + suffix;
      suffix++;
      if (suffix > 100) throw new Error("নতুন Restore tab-এর অনন্য নাম তৈরি করা যায়নি");
    }
    sh=ss.insertSheet(tab);
  } finally {
    lock.releaseLock();
  }
  sh.getRange(1, 1, data.length, w).setNumberFormat("@");
  for (let st = 0; st < data.length; st += 500) {
    const part = data.slice(st, st + 500);
    sh.getRange(st + 1, 1, part.length, w).setValues(part);
  }
  logAdminActivity_("backup_restore_tab", bname + " / " + sname + " → " + tab);
  return {tab: tab, rows: data.length - 1};
}


// ============ Bing/Yandex ইত্যাদিকে IndexNow-এ নতুন পেজের খবর দেওয়া (গুগলকে নয়) ============
// চালু করতে: Script Properties-এ INDEXNOW_KEY = f3ecbb15d39060c460c205bd44e03b76 (সাইটের রুটে একই নামের .txt ফাইল থাকতে হবে)
function indexNowPing_(urls) {
  const key = PropertiesService.getScriptProperties().getProperty("INDEXNOW_KEY");
  if (!key || !urls || !urls.length) return false;
  const r = UrlFetchApp.fetch("https://api.indexnow.org/indexnow", {
    method: "post", contentType: "application/json; charset=utf-8", muteHttpExceptions: true,
    payload: JSON.stringify({ host: "alamingazi533.github.io", key: key, keyLocation: SG_SITE + key + ".txt", urlList: urls.slice(0, 10) })
  });
  return r.getResponseCode() === 200 || r.getResponseCode() === 202;
}

// ============ Telegram অ্যালার্ট ============
// Script Properties: TG_BOT_TOKEN, TG_CHAT_ID (টোকেন কখনো চ্যাটে দেবেন না)
function tgSend_(msg) {
  const pr = PropertiesService.getScriptProperties();
  const tk = pr.getProperty("TG_BOT_TOKEN"), ch = pr.getProperty("TG_CHAT_ID");
  if (!tk || !ch) return false;
  const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + tk + "/sendMessage", { method: "post", muteHttpExceptions: true, payload: { chat_id: ch, text: String(msg).slice(0, 3500) } });
  return r.getResponseCode() === 200;
}
function testTelegram() { return tgSend_("✅ টেস্ট: অ্যালার্ট কাজ করছে।"); }
function alertOnce_(key, msg, hours) {
  const pr = PropertiesService.getScriptProperties();
  const last = Number(pr.getProperty("ALERT_" + key) || 0);
  if (last && Date.now() - last < (hours || 20) * 3600 * 1000) return;
  if (tgSend_(msg)) pr.setProperty("ALERT_" + key, String(Date.now()));
}
function checkAlerts() {
  const pr = PropertiesService.getScriptProperties();
  try { const run = Number(pr.getProperty("SYNC_RUNNING") || 0); if (run && Date.now() - run > 15 * 60 * 1000) alertOnce_("sync", "⚠️ পেজ সিঙ্ক ১৫ মিনিটের বেশি আটকে আছে বলে মনে হচ্ছে। অ্যাডমিন > সেটিংসে সাইট-স্বাস্থ্য দেখুন।"); } catch (e1) {}
  try { const q = MailApp.getRemainingDailyQuota(); if (q < 20) alertOnce_("mail", "⚠️ আজকের ইমেইল কোটা মাত্র " + q + "টি বাকি।"); } catch (e2) {}
  try {
    const pd = JSON.parse(doGet_internal({ parameter: { action: "getPosts" } }).getContent());
    if (pd && pd.success && Array.isArray(pd.posts)) {
      const eligible = sgEligible(pd.posts);
      let hashes = null; try { hashes = JSON.parse(pr.getProperty("SG_HASHES") || ""); } catch (e3) {}
      if (hashes && typeof hashes === "object" && !Array.isArray(hashes)) {
        pr.deleteProperty("SG_HASHES_UNAVAILABLE");
        const pending = eligible.filter(function (q) { return hashes[sgSlug(q) + ".html"] !== sgHashR(q, eligible); }).length;
        if (pending > 0) {
          let since = Number(pr.getProperty("PENDING_SINCE") || 0);
          if (!since) { since = Date.now(); pr.setProperty("PENDING_SINCE", String(since)); }
          if (Date.now() - since > 3 * 24 * 3600 * 1000) alertOnce_("pending", "⚠️ " + pending + "টি পেজ ৩ দিনের বেশি আপডেট বাকি। অ্যাডমিন থেকে 'সব পেজ আপডেট করুন' চাপুন।");
        } else { pr.deleteProperty("PENDING_SINCE"); }
      } else {
        alertOnce_("hashmap", "⚠️ স্ট্যাটিক পেজের SG_HASHES যাচাই করা যাচ্ছে না; পেজ আপডেটের অবস্থা নিশ্চিত নয়।", 24);
      }
    }
  } catch (e4) {}
  try { if (!pr.getProperty("GITHUB_TOKEN")) alertOnce_("token", "⚠️ GitHub টোকেন সেভ করা নেই, স্ট্যাটিক পেজ আপডেট হবে না।", 48); } catch (e5) {}
}
// একবার চালান: প্রতি ৬ ঘণ্টায় অ্যালার্ট পরীক্ষা চালু করে
function setupAlerts() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "checkAlerts") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("checkAlerts").timeBased().everyHours(6).create();
}

// ============ সাপ্তাহিক ইমেইল (একবার setupWeeklyEmails Run করলে ট্রিগার বসে যাবে) ============
function setupWeeklyEmails() {
  ScriptApp.getProjectTriggers().forEach(function (t) { const f = t.getHandlerFunction(); if (f === "sendWeeklyDigest" || f === "sendWeeklyReport") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("sendWeeklyDigest").timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(17).create();
  ScriptApp.newTrigger("sendWeeklyReport").timeBased().onWeekDay(ScriptApp.WeekDay.SATURDAY).atHour(9).create();
}
function weeklyPosts_() {
  const pd = JSON.parse(doGet_internal({ parameter: { action: "getPosts" } }).getContent());
  return (pd && pd.success && Array.isArray(pd.posts)) ? pd.posts : [];
}
function sgDaysAgo_(dateStr) {
  const iso = sgIso(dateStr);
  if (!iso) return 9999;
  return (Date.now() - new Date(iso + "T00:00:00+06:00").getTime()) / 86400000;
}
// প্রতি শুক্রবার: গত ৭ দিনের নতুন পোস্টের সারসংক্ষেপ সাবস্ক্রাইবারদের ইমেইলে
function sendWeeklyDigest() {
  const pr = PropertiesService.getScriptProperties();
  const lastSent = Number(pr.getProperty("DIGEST_LAST") || 0);
  if (Date.now() - lastSent < 5 * 86400000) return { skipped: "recent" };
  const eligible = sgEligible(weeklyPosts_());
  const fresh = eligible.filter(function (p) { return sgDaysAgo_(p.date) <= 7; }).slice(0, 10);
  if (!fresh.length) return { skipped: "no new posts" };
  const lines = fresh.map(function (p, i) { return (i + 1) + ". " + sgStrip(p.title) + "\n   " + sgUrl(p); });
  const subject = "এই সপ্তাহের নতুন পোস্ট (" + fresh.length + "টি) — " + SG_BRAND;
  const body = "আসসালামু আলাইকুম,\n\nএই সপ্তাহে সাইটে যেসব নতুন লেখা এসেছে:\n\n" + lines.join("\n\n") + "\n\nসব পোস্ট: " + SG_SITE + "posts.html\n\nনিজের সমস্যা জানাতে: " + SG_SITE + "?form=1\n\n---\nআপনি আমাদের ব্লগে ইমেইল সাবস্ক্রাইব করেছিলেন বলে এই ইমেইলটি পেয়েছেন।";
  const values = getSubscribeSheet().getDataRange().getValues(), seen = {};
  let sent = 0, quota = 0;
  try { quota = MailApp.getRemainingDailyQuota() - 5; } catch (e) { quota = 50; }
  for (let i = 1; i < values.length && sent < quota; i++) {
    const em = String(values[i][1] || "").trim().toLowerCase();
    if (String(values[i][2] || "") === "pending") continue;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || seen[em]) continue;
    seen[em] = 1;
    try { MailApp.sendEmail(em, subject, body); sent++; } catch (err) {}
  }
  pr.setProperty("DIGEST_LAST", String(Date.now()));
  return { sent: sent, posts: fresh.length };
}
// প্রতি শনিবার: অ্যাডমিনের ইমেইলে সাপ্তাহিক রিপোর্ট
function sendWeeklyReport() {
  const cut = Date.now() - 7 * 86400000, pend = "অপেক্ষমান";
  let newApps = 0, pending = 0;
  const mv = getMainSheet().getDataRange().getValues();
  for (let i = 1; i < mv.length; i++) {
    const r = mv[i]; if (!r[1]) continue;
    if (r[0] instanceof Date && r[0].getTime() >= cut) newApps++;
    if ((r[15] || pend) === pend) pending++;
  }
  const posts = weeklyPosts_();
  const wc = function (t) { const x = sgStrip(t); return x ? x.split(/\s+/).length : 0; };
  const fresh = posts.filter(function (p) { return sgDaysAgo_(p.date) <= 7; });
  const long = posts.filter(function (p) { return wc(p.content) >= (sgIsEn(p) ? 500 : 400); }).length;
  const top = posts.slice().sort(function (a, b) { return (b.views || 0) - (a.views || 0); }).slice(0, 5);
  let sr = "";
  try {
    const sp_ = PropertiesService.getScriptProperties(); const cu_ = sp_.getProperty("CHECKER_URL"), ck_ = sp_.getProperty("CHECKER_KEY");
    const rr = (cu_ && ck_) ? JSON.parse(UrlFetchApp.fetch(cu_ + "?key=" + encodeURIComponent(ck_) + "&report=1", { muteHttpExceptions: true, followRedirects: true }).getContentText()) : null;
    if (rr && rr.success) {
      sr = "\n\nগুগল সার্চ (গত ২৮ দিন): ক্লিক " + rr.total.c + ", ইমপ্রেশন " + rr.total.i + ", গড় অবস্থান " + (rr.total.pos || 0).toFixed(1) +
        "\nশীর্ষ সার্চ শব্দ:\n" + (rr.queries || []).slice(0, 5).map(function (q) { return "• " + q.k + " (ক্লিক " + q.c + ", ইমপ্রেশন " + q.i + ")"; }).join("\n");
    }
  } catch (e) {}
  const body = "সাপ্তাহিক রিপোর্ট\n\n" +
    "নতুন আবেদন (৭ দিনে): " + newApps + "\nএখনো অপেক্ষমান আবেদন: " + pending +
    "\n\nপাবলিক পোস্ট মোট: " + posts.length + "\nএই সপ্তাহে নতুন: " + fresh.length + "\n৪০০+ শব্দের (ইংরেজি ৫০০+) পোস্ট: " + long + "/" + posts.length +
    "\n\nসবচেয়ে বেশি ভিউ (মোট):\n" + top.map(function (p) { return "• " + (p.views || 0) + " — " + sgStrip(p.title).slice(0, 70); }).join("\n") + sr +
    "\n\nঅ্যাডমিন: " + SG_SITE + "admin.html";
  MailApp.sendEmail(ADMIN_EMAIL, "সাপ্তাহিক রিপোর্ট — " + SG_BRAND, body);
  return { ok: true };
}