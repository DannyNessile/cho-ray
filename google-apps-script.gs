/**
 * Google Apps Script — Lưu & đồng bộ Lời chúc Xuân Đinh Mùi 2027 (Phòng Thiết Bị Y Tế — BV Chợ Rẫy)
 *
 * HƯỚNG DẪN CÀI ĐẶT (chỉ làm 1 lần, mất ~2 phút):
 * 1. Tạo 1 file Google Sheets mới (đặt tên ví dụ: "Loi chuc Tat nien 2026 - Phong TBYT").
 * 2. Trên thanh menu Google Sheets, chọn: Tiện ích mở rộng -> Apps Script.
 * 3. Xóa toàn bộ code mẫu trong khung soạn thảo, copy-paste toàn bộ file này vào và bấm Lưu (Ctrl + S).
 * 4. Bấm nút "Triển khai" (Deploy) góc trên phải -> "Tùy chọn triển khai mới" (New deployment):
 *      - Chọn loại (biểu tượng bánh răng): "Ứng dụng web" (Web app)
 *      - Thực thi dưới dạng (Execute as): "Tôi" (Me)
 *      - Người có quyền truy cập (Who has access): "Bất kỳ ai" (Anyone)
 *    -> Bấm "Triển khai" (Deploy) và cấp quyền (nếu hiện cảnh báo, chọn Nâng cao -> Đi tới dự án).
 * 5. Copy đường dẫn Web App (dạng https://script.google.com/macros/s/.../exec)
 *    và dán vào `googleSheetApiUrl` trong file `js/config.js`.
 */

const SHEET_NAME = "LoiChuc";
const MAX_WISHES_RETURN = 200;

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(["ID", "Thời gian", "Tên khách mời", "Lời chúc"]);
    sheet.setFrozenRows(1);
    sheet.getRange("A1:D1").setFontWeight("bold");
  }
  return sheet;
}

// Dấu ' ở đầu buộc Google Sheets lưu nguyên văn dạng chữ: khách gõ "=..." không thành công thức,
// và thời gian không bị tự đổi sang kiểu ngày. getValues() trả về chuỗi không kèm dấu ' này.
function asText_(value) {
  return "'" + value;
}

function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  try {
    const sheet = getOrCreateSheet_();
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonOutput_({ wishes: [] });
    }

    const startRow = Math.max(2, lastRow - MAX_WISHES_RETURN + 1);
    const numRows = lastRow - startRow + 1;
    const values = sheet.getRange(startRow, 1, numRows, 4).getValues();

    // Mới nhất lên trước
    const wishes = [];
    for (let i = values.length - 1; i >= 0; i--) {
      const [id, timeStr, author, text] = values[i];
      const cleanAuthor = String(author || "").trim();
      const cleanText = String(text || "").trim();
      if (!cleanAuthor || !cleanText) continue;
      wishes.push({
        id: String(id || `row_${startRow + i}`),
        author: cleanAuthor,
        text: cleanText,
        time: String(timeStr || "")
      });
    }

    return jsonOutput_({ wishes: wishes });
  } catch (err) {
    return jsonOutput_({ wishes: [], error: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    const author = String(data.author || "").trim().slice(0, 60);
    const text = String(data.text || "").trim().slice(0, 240);
    if (!author || !text) {
      return jsonOutput_({ ok: false, error: "Thiếu tên hoặc lời chúc." });
    }

    const sheet = getOrCreateSheet_();
    const id = String(data.id || (`w_${Date.now()}_${Math.floor(Math.random() * 10000)}`));
    const nowFormatted = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm:ss");

    // Lock để tránh ghi đè khi nhiều khách gửi cùng lúc
    const lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      sheet.appendRow([id, nowFormatted, author, text].map(asText_));
    } finally {
      lock.releaseLock();
    }

    return jsonOutput_({
      ok: true,
      wish: { id: id, author: author, text: text, time: nowFormatted }
    });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  }
}
