/**
 * src/popup/elements.js — Cache DOM elements and UI utility helpers.
 */

export const $ = (sel) => document.querySelector(sel);

export const el = {
  // Navigation & Header
  count: $('#count'),
  rescan: $('#rescan'),
  clear: $('#clear'),
  btnToggleDiag: $('#btnToggleDiag'),
  btnToggleTheme: $('#btnToggleTheme'),
  themeIcon: $('#themeIcon'),
  themePicker: $('#themePicker'),
  filters: $('#filters'),

  // Views & Content
  mainContainer: $('#mainContainer'),
  detectingState: $('#detectingState'),
  empty: $('#empty'),
  btnEmptyRescan: $('#btnEmptyRescan'),
  resultsContainer: $('#resultsContainer'),
  heroCardWrap: $('#heroCardWrap'),
  otherSection: $('#otherSection'),
  otherCountBadge: $('#otherCountBadge'),
  list: $('#list'),

  // Footer & Bulk Actions
  footerBar: $('#footerBar'),
  downloadAll: $('#downloadAll'),
  copyAll: $('#copyAll'),

  // Diagnostics & Logs
  diagWrap: $('#diagWrap'),
  connStatus: $('#connStatus'),
  statContentVal: $('#statContentVal'),
  statInjectVal: $('#statInjectVal'),
  diag: $('#diag'),
  diagLogs: $('#diagLogs'),
  btnReloadExt: $('#btnReloadExt'),
  btnCopyDiag: $('#btnCopyDiag'),

  // Toast / Status
  status: $('#status'),
};

let statusTimeout = null;

export function setStatus(text, tone, duration = 3500) {
  if (!el.status) return;
  clearTimeout(statusTimeout);

  if (!text) {
    el.status.classList.add('hidden');
    el.status.textContent = '';
    el.status.className = 'status-toast hidden';
    return;
  }

  el.status.textContent = text;
  el.status.className = 'status-toast' + (tone ? ' ' + tone : '');
  el.status.classList.remove('hidden');

  if (duration > 0) {
    statusTimeout = setTimeout(() => {
      el.status.classList.add('hidden');
    }, duration);
  }
}

export function cleanUserError(errText) {
  if (!errText) return 'Đã có lỗi xảy ra. Vui lòng thử lại.';
  const str = String(errText);
  if (/yt-dlp exited with code/i.test(str)) {
    return 'Không thể tải video bằng yt-dlp. Vui lòng thử chất lượng khác hoặc kiểm tra lại link.';
  }
  if (/native host/i.test(str) || /com\.videograbber/i.test(str)) {
    return 'Chưa kết nối được Native Host. Hãy chạy native-host/install.ps1 để cài đặt.';
  }
  if (/403|Forbidden/i.test(str)) {
    return 'Máy chủ từ chối kết nối trực tiếp (HTTP 403). Tiện ích đang thử phương thức tải phụ...';
  }
  if (/không phản hồi|timeout/i.test(str)) {
    return 'Trang web phản hồi chậm. Hãy bấm Quét sâu để thử lại.';
  }
  return str;
}
