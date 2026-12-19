/**
 * src/social/tiktok/background.js — Xử lý dữ liệu TikTok trong Background Service Worker.
 */

const TIKTOK_CDN_HOST_RE = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktokv\.com|tiktokv\.us|tiktokv\.eu|byteoversea\.com|ibytedtos\.com|(v[0-9]+[^.]*|webapp[^.]*)(?:\.[^.]+)*\.tiktok\.com)$/i;

function isTikTokPageUrl(pageUrl) {
  if (!pageUrl || typeof pageUrl !== 'string') return false;
  try {
    return /(^|\.)tiktok\.com$/i.test(new URL(pageUrl).hostname);
  } catch {
    return false;
  }
}

export function isTikTokUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const host = new URL(url).hostname;
    return TIKTOK_CDN_HOST_RE.test(host);
  } catch {
    return false;
  }
}

export function tiktokMediaKey(item) {
  if (!item || !item.url) return item && item.url;
  // Chỉ gán key TikTok khi URL hoặc trang nguồn thực sự thuộc TikTok
  if (!isTikTokUrl(item.url) && !isTikTokPageUrl(item.pageUrl)) {
    return item.url;
  }
  try {
    const code = item.code || (item.pageUrl && item.pageUrl.match(/\/(?:video|v|photo|share\/video)\/([0-9]{15,25})/i)?.[1]);
    if (code) return `tiktok:${code}`;
    const media = new URL(item.url);
    if (TIKTOK_CDN_HOST_RE.test(media.hostname)) {
      return `tiktok:${media.pathname}`;
    }
  } catch { /* ignore */ }
  return item.url;
}

export const mediaKey = tiktokMediaKey;

export function isIgnored(item) {
  try {
    if (!item || !item.url) return true;
    const media = new URL(item.url);
    const isTtHost = TIKTOK_CDN_HOST_RE.test(media.hostname) || /(^|\.)tiktok\.com$/i.test(media.hostname);
    const isTtPage = isTikTokPageUrl(item.pageUrl);
    // Không lọc các item thuộc nền tảng/website khác (tránh chặn nhầm path /api/)
    if (!isTtHost && !isTtPage) return false;

    // Bỏ qua ảnh đại diện hoặc thumbnail nhỏ, ảnh cover photomode
    if (/(\/tos-[^/]+-avt|~tplv-tiktok-shrink|\/avatar\/|~tplv-photomode|\.avif|\.webp|\.jpe?g|\.png)/i.test(item.url)) {
      return true;
    }
    // Bỏ qua các API / telemetry của TikTok
    if (/(^|\.)(mssdk|analytics|log|mon|webcast|snssdk)[^.]*\.tiktok\.com/i.test(media.hostname)) {
      return true;
    }
    if (isTtHost && /\/(?:web\/(?:common|report|resource)|api\/|node-webapp\/|tiktok\/v1\/|community_notes\/|global-footer\/)/i.test(media.pathname)) {
      return true;
    }
    // Nếu là từ trang TikTok thì kiểm tra có phải video CDN hợp lệ không
    if (isTtPage) {
      const isTtCdn = TIKTOK_CDN_HOST_RE.test(media.hostname);
      const hasVideoSig = /\.(mp4|m4v|webm|mov)(\?|#|$)/i.test(item.url)
        || /\/(?:video\/tos|tos-[a-z0-9-]+|video\/mime|play|mp4|aweme\/v1\/play)/i.test(media.pathname)
        || /mime_type=video_mp4/i.test(item.url);
      if (!isTtCdn || !hasVideoSig) return true;
    }
  } catch { /* ignore */ }
  return false;
}

export const ignoreItem = isIgnored;

export function updateExisting(existing, item, key) {
  // Chỉ cập nhật cho item thuộc khóa TikTok để không ghi đè URL của nền tảng khác
  if (!key || !key.startsWith('tiktok:')) return false;
  let changed = false;
  if (item.title && (!existing.title || item.isCurrent)) {
    existing.title = item.title;
    changed = true;
  }
  if (item.code && !existing.code) {
    existing.code = item.code;
    changed = true;
  }
  if (item.pageUrl && (!existing.pageUrl || item.isCurrent)) {
    existing.pageUrl = item.pageUrl;
    changed = true;
  }
  if (item.isCurrent && !existing.isCurrent) {
    existing.isCurrent = true;
    changed = true;
  }

  // Nếu item mới đến từ nguồn xác thực của TikTok post và URL khác URL hiện tại
  const HIGH_PRIO_SOURCES = ['inject:tt-single-post', 'inject:shortcode-resolved', 'inject:react-fiber', 'tt-json', 'inject:tt-response'];
  const hasHighPrio = Array.isArray(item.sources) && item.sources.some((s) => HIGH_PRIO_SOURCES.includes(s));
  const existingHighPrio = Array.isArray(existing.sources) && existing.sources.some((s) => HIGH_PRIO_SOURCES.includes(s));

  if ((hasHighPrio && !existingHighPrio) || (item.isCurrent && item.url && item.url !== existing.url)) {
    existing.url = item.url;
    existing.observedUrl = item.observedUrl || item.url;
    if (item.title) existing.title = item.title;
    if (item.pageUrl) existing.pageUrl = item.pageUrl;
    existing.foundAt = item.foundAt || Date.now();
    changed = true;
  }
  return changed;
}

export const updateItem = updateExisting;

export function formatFilename(url, index, meta) {
  if (!isTikTokUrl(url) && !isTikTokPageUrl(meta && meta.pageUrl)) {
    return null;
  }
  if (meta) {
    const code = meta.code || (meta.pageUrl && meta.pageUrl.match(/\/(?:video|v|photo|share\/video)\/([0-9]{15,25})/i)?.[1]);
    let title = meta.title || meta.pageTitle || '';
    title = title.replace(/\s*\|\s*TikTok.*$/i, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 80);
    if (title && code) return `tiktok_${title}_${code}.mp4`;
    if (title) return `tiktok_${title}.mp4`;
    if (code) return `tiktok_${code}.mp4`;
  }
  return null;
}

/**
 * TikTok Akamai CDN chặn tải trực tiếp ngoài trình duyệt (HTTP 403 Forbidden trả về file HTML).
 * Hàm này điều hướng tải trực tiếp qua session của Tab (content:download-blob) để lấy file video mp4 thật.
 */
export async function handleDownload(item, filename, tabId, log) {
  const url = typeof item === 'string' ? item : item.url;
  if (!isTikTokUrl(url)) return null;

  if (tabId != null) {
    if (log) log.info(`[TikTok] Bắt đầu tải video qua tab session (blob): ${filename}`);
    try {
      const res = await chrome.tabs.sendMessage(
        tabId,
        {
          type: 'content:download-blob',
          url,
          filename,
        },
        { frameId: 0 }
      );
      if (res && res.ok) {
        if (log) log.info(`[TikTok] Tải qua tab session thành công: ${filename}`);
        return { ok: true, id: 'tab-blob', url };
      }
      if (log) log.warn(`[TikTok] Tải qua tab session báo lỗi:`, res?.error);
      // Nếu máy chủ trả lỗi rõ ràng (403/HTML), trả lỗi ngay để tránh chrome.downloads tải nhầm file HTML rác
      if (res && res.error && /(?:403|HTML|HTTP\s*[45]\d\d)/i.test(String(res.error))) {
        return { ok: false, url, error: String(res.error) };
      }
    } catch (err) {
      if (log) log.err(`[TikTok] Gửi lệnh tải qua tab thất bại:`, err);
    }
  }
  return null;
}

