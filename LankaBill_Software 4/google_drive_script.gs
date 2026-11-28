// Paste this into https://script.google.com -> New Project
// 1. Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone
// 2. For Automatic Daily 9:00 PM Profit Email:
//    In script.google.com -> Triggers (Clock Icon) -> + Add Trigger ->
//    Function: sendDailyProfitEmail | Time-driven | Day timer | 9pm to 10pm
const FILE_NAME = "LankaBill_Data.json";

function doPost(e) {
  const raw = e.postData ? e.postData.contents : "{}";
  let payload = {};
  try { payload = JSON.parse(raw); } catch (err) {}

  // 1. Send Automated Customer / OTP Email via Gmail
  if (payload && payload.action === "sendEmail" && payload.to) {
    MailApp.sendEmail({
      to: payload.to,
      subject: payload.subject || "LankaBill Update",
      body: payload.body || ""
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true, emailed: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // 2. CORS-Free Server Relay for Notify.lk SMS & OTP
  if (payload && payload.action === "sendSms" && payload.user_id && payload.api_key && payload.to) {
    const url = "https://app.notify.lk/api/v1/send"
      + "?user_id=" + encodeURIComponent(payload.user_id)
      + "&api_key=" + encodeURIComponent(payload.api_key)
      + "&sender_id=" + encodeURIComponent(payload.sender_id || "NotifyDEMO")
      + "&to=" + encodeURIComponent(payload.to)
      + "&message=" + encodeURIComponent(payload.message || "");
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    return ContentService.createTextOutput(res.getContentText())
      .setMimeType(ContentService.MimeType.JSON);
  }

  // 3. Save Cloud Backup to Google Drive
  const files = DriveApp.getFilesByName(FILE_NAME);
  if (files.hasNext()) {
    files.next().setContent(raw);
  } else {
    DriveApp.createFile(FILE_NAME, raw, MimeType.PLAIN_TEXT);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  const files = DriveApp.getFilesByName(FILE_NAME);
  const text = files.hasNext() ? files.next().getBlob().getDataAsString() : "{}";
  return ContentService.createTextOutput(text)
    .setMimeType(ContentService.MimeType.JSON);
}

function sendDailyProfitEmail() {
  const files = DriveApp.getFilesByName(FILE_NAME);
  if (!files.hasNext()) return;
  const data = JSON.parse(files.next().getBlob().getDataAsString() || "{}");
  const settings = data.settings || {};
  const waybills = Array.isArray(data.waybills) ? data.waybills : [];
  const profit = data.profitSummary || {};
  const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  const todayOrders = waybills.filter(w => String(w.createdAt || "").indexOf(todayStr) === 0 && w.status !== "Returned");
  const recipient = settings.shopEmail || Session.getActiveUser().getEmail();
  if (!recipient) return;

  const subject = (settings.shopName || "LankaBill") + " — Daily Profit Report (" + todayStr + ")";
  const body =
    "Daily Business Summary for " + (settings.shopName || "LankaBill") + " (" + todayStr + ")\n" +
    "--------------------------------------------------\n" +
    "Today's Orders: " + todayOrders.length + "\n" +
    "Total Active Orders: " + (profit.activeOrders || waybills.length) + "\n" +
    "Gross Order Value: LKR " + Number(profit.grossValueLKR || 0).toLocaleString() + "\n" +
    "Delivery Charges: -LKR " + Number(profit.totalDeliveryFeesLKR || 0).toLocaleString() + "\n" +
    "Company Expenses: -LKR " + Number(profit.companyExpensesLKR || 0).toLocaleString() + "\n" +
    "Daily Auto-Deductions: -LKR " + Number(profit.dailyAutoDeductionsLKR || 0).toLocaleString() + "\n" +
    "--------------------------------------------------\n" +
    "TRUE NET PROFIT: LKR " + Number(profit.netProfitLKR || 0).toLocaleString() + "\n";

  MailApp.sendEmail(recipient, subject, body);
}
