/**
 * Disposable-only Apps Script runtime checks for backup preview/restore.
 *
 * Upload this file ONLY into a separate disposable Apps Script project that also
 * contains Candidate-V6-CAPTCHA-rate-limit.gs from the same Draft PR branch.
 * Never add it to the production Apps Script project or Alamin-Isolated-Security-Test.
 *
 * Required Script Properties in the disposable project:
 *   BACKUP_RESTORE_TEST_MODE = on
 *   BACKUP_RESTORE_TEST_FOLDER_ID = ID of a Drive folder named BACKUP-RESTORE-TEST-ONLY
 *   BACKUP_RESTORE_TEST_SPREADSHEET_ID = ID of a disposable spreadsheet
 *
 * The test creates synthetic CSVs and Restore_* tabs only in that folder/spreadsheet.
 * It does not call createSiteBackup_(), production sheet getters, Gmail, Telegram,
 * GitHub, OneSignal, scheduled triggers, or any production endpoint.
 * It leaves synthetic test artifacts in place for inspection; it does not delete files.
 */

function runBackupRestoreDisposableTests_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("BACKUP_RESTORE_TEST_MODE") !== "on") {
    throw new Error("BLOCKED: BACKUP_RESTORE_TEST_MODE must be exactly 'on'");
  }
  var expectedFolderId = String(props.getProperty("BACKUP_RESTORE_TEST_FOLDER_ID") || "");
  var expectedSpreadsheetId = String(props.getProperty("BACKUP_RESTORE_TEST_SPREADSHEET_ID") || "");
  if (!expectedFolderId || !expectedSpreadsheetId) {
    throw new Error("BLOCKED: disposable Drive folder ID and spreadsheet ID are required");
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss || String(ss.getId()) !== expectedSpreadsheetId) {
    throw new Error("BLOCKED: active spreadsheet ID does not match the explicitly configured disposable spreadsheet");
  }
  var root = DriveApp.getFolderById(expectedFolderId);
  if (!root || root.getName() !== "BACKUP-RESTORE-TEST-ONLY") {
    throw new Error("BLOCKED: Drive folder must be named BACKUP-RESTORE-TEST-ONLY");
  }

  var originalLogger = logAdminActivity_;
  var results = [];
  function assert_(name, condition, detail) {
    results.push({name:name, pass:!!condition, detail:String(detail || "")});
    if (!condition) throw new Error("FAIL: " + name + (detail ? " — " + detail : ""));
  }
  var backupSequence = 0;
  function uniqueBackupName_() {
    backupSequence++;
    return "Backup_" + Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd_HH-mm-ss") + "_" + backupSequence;
  }
  function makeBackup_(suffix, csvText, manifestOptions, skipManifest) {
    var name = uniqueBackupName_(suffix);
    var folder = root.createFolder(name);
    var file = folder.createFile(Utilities.newBlob(csvText, "text/csv", "Main.csv"));
    var manifest = {
      version: 2,
      created: new Date().toISOString(),
      backup: name,
      requiredCsv: ["Main"],
      missingSheets: [],
      missingArtifacts: [],
      sheets: [{sheet:"Main", available:true, rows:2, columns:2, schemaSha256:"synthetic-test-schema"}],
      sourceRevision: "disposable-test",
      files: [{
        name:"Main.csv",
        size:file.getSize(),
        sha256:backupSha256Hex_(file.getBlob().getBytes())
      }]
    };
    if (manifestOptions) {
      Object.keys(manifestOptions).forEach(function(k) { manifest[k] = manifestOptions[k]; });
    }
    if (!skipManifest) folder.createFile(Utilities.newBlob(JSON.stringify(manifest), "application/json", "backup-manifest.json"));
    return {name:name, folder:folder, file:file};
  }

  logAdminActivity_ = function() {};
  try {
    var csv = "id,title\n001,Alpha\n002,Beta\n";
    var valid = makeBackup_("valid", csv);

    var integrity = verifyBackupSheetIntegrity_(valid.name, "Main");
    assert_("valid manifest and CSV checksum", integrity.verified === true && integrity.csvText === csv,
      "selected CSV bytes are verified before use");

    var preview = inspectBackupSheet_(valid.name, "Main", true, integrity.csvText);
    assert_("verified CSV preview parses", preview.success === true && preview.rows === 2 && preview.columns === 2,
      "expected 2 data rows and 2 columns");

    var tampered = makeBackup_("tampered", "id,title\n999,Changed\n", null, true);
    var tamperedManifest = {
      version:2,
      backup:tampered.name,
      requiredCsv:["Main"],
      missingSheets:[],
      missingArtifacts:[],
      files:[{name:"Main.csv",size:tampered.file.getSize(),sha256:"0".repeat(64)}]
    };
    tampered.folder.createFile(Utilities.newBlob(JSON.stringify(tamperedManifest), "application/json", "backup-manifest.json"));
    var tamperBlocked = false;
    try { verifyBackupSheetIntegrity_(tampered.name, "Main"); } catch (e) { tamperBlocked = /SHA-256/.test(String(e)); }
    assert_("tampered CSV checksum is blocked", tamperBlocked, "mismatch must stop before preview or restore");

    var incomplete = makeBackup_("partial", csv, {missingArtifacts:["github-site-files.zip"]});
    var incompleteBlocked = false;
    try { verifyBackupSheetIntegrity_(incomplete.name, "Main"); } catch (e) { incompleteBlocked = /অসম্পূর্ণ|অনুপস্থিত/.test(String(e)); }
    assert_("manifest-declared missing artifact is blocked", incompleteBlocked,
      "partial backup must not be previewed or restored");

    var legacyName = uniqueBackupName_("legacy");
    var legacyFolder = root.createFolder(legacyName);
    legacyFolder.createFile(Utilities.newBlob(csv, "text/csv", "Main.csv"));
    var legacyBlocked = false;
    try { verifyBackupSheetIntegrity_(legacyName, "Main"); } catch (e) { legacyBlocked = /Manifest-বিহীন/.test(String(e)); }
    assert_("manifest-free legacy backup is blocked", legacyBlocked,
      "legacy backup must not bypass checksum validation");

    var restored1 = restoreBackupSheet_(valid.name, "Main");
    var restored2 = restoreBackupSheet_(valid.name, "Main");
    assert_("restore creates separate staging tabs", !!restored1.tab && !!restored2.tab && restored1.tab !== restored2.tab,
      "repeated restore must not reuse a staging tab");
    var restoredSheet = ss.getSheetByName(restored1.tab);
    var values = restoredSheet.getRange(1, 1, 3, 2).getValues();
    assert_("restored synthetic values match source", values[1][0] === "001" && values[1][1] === "Alpha" &&
      values[2][0] === "002" && values[2][1] === "Beta",
      "leading zeroes and values must be preserved as text");

    return {
      success:true,
      testOnly:true,
      spreadsheetId:ss.getId(),
      driveFolderId:root.getId(),
      results:results,
      backupFoldersCreated:4,
      restoreTabsCreated:[restored1.tab, restored2.tab],
      note:"Synthetic test artifacts were retained for manual inspection; no cleanup or production action was performed."
    };
  } finally {
    logAdminActivity_ = originalLogger;
  }
}
