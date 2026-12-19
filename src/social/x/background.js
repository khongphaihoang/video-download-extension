/**
 * src/social/x/background.js — Xử lý dữ liệu X (Twitter) trong Background Service Worker.
 */

function isXPageUrl(pageUrl) {
  if (!pageUrl) return false;
  try {
    return /(^|\.)(x\.com|twitter\.com)$/i.test(new URL(pageUrl).hostname);
  } catch {
    return false;
  }
}

export function isXUrl(url) {
  try {
    const host = new URL(url).hostname;
    return /(^|\.)(twimg\.com|x\.com|twitter\.com)$/i.test(host);
  } catch {
    return false;
  }
}

function isXContext(url, meta) {
  if (url && isXUrl(url)) return true;
  if (meta && isXPageUrl(meta.pageUrl)) return true;
  return false;
}

export function xMediaKey(item) {
  try {
    // Chỉ tạo key x:... cho item thuộc X/Twitter, tránh cướp key nền tảng khác
    if (!item || !isXContext(item.url, item)) return item ? item.url : '';

    const code = item.code || (isXPageUrl(item.pageUrl) && item.pageUrl.match(/\/(?:status|statuses)\/([0-9]{5,25})/i)?.[1]);
    if (code) return `x:${code}`;

    const media = new URL(item.url);
    if (/(^|\.)(twimg\.com)$/i.test(media.hostname)) {
      // Loại bỏ hash/query để gom nhóm theo video id trong path
      const cleanPath = media.pathname.replace(/\/(?:pu|vid)\/.*$/, '');
      return `x:${cleanPath || media.pathname}`;
    }
  } catch { /* ignore */ }
  return item.url;
}

export const mediaKey = xMediaKey;

export function isIgnored(item) {
  try {
    if (!item || !item.url) return true;
    const media = new URL(item.url);
    const host = media.hostname;

    // 1. Bỏ qua ảnh avatar, banner, thumbnail thuần ảnh (pbs.twimg.com / profile_images / media)
    if (/(^|\.)pbs\.twimg\.com$/i.test(host) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(item.url)) {
      return true;
    }
    if (/(\/profile_images\/|\/profile_banners\/|\.avif|\.webp|\.jpe?g|\.png|\.svg|\.ico)/i.test(item.url)) {
      return true;
    }

    // 2. Bỏ qua telemetry, ads, analytics của X/Twitter
    if (/(^|\.)(analytics|ads-api|p|log|api-stream)\.(twitter|x)\.com$/i.test(host)) {
      return true;
    }
    if (/\/(?:1\.1\/jot|i\/jot|jot\/|badge_count|attribution_event)/i.test(media.pathname)) {
      return true;
    }

    // 3. Nếu là từ trang X/Twitter (kiểm tra hostname chuẩn, tránh khớp nhầm netflix.com/dropbox.com)
    if (item.pageUrl && isXPageUrl(item.pageUrl)) {
      const isVideoCdn = /(^|\.)video\.twimg\.com$/i.test(host);
      const hasVideoSig = /\.(mp4|m4v|webm|mov|m3u8)(\?|#|$)/i.test(item.url)
        || /\/(?:ext_tw_video|amplify_video|tweet_video|dce\/gfeed)/i.test(media.pathname);

      if (!isVideoCdn && !hasVideoSig) return true;
    }
  } catch { /* ignore */ }
  return false;
}

export const ignoreItem = isIgnored;

export function updateExisting(existing, item, key) {
  // Chỉ cập nhật cho item thuộc X/Twitter
  if (!key || !key.startsWith('x:')) return false;

  let changed = false;

  if (item.title && (!existing.title || item.isCurrent)) {
    existing.title = item.title;
    changed = true;
  }
  if (item.author && (!existing.author || item.isCurrent)) {
    existing.author = item.author;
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
  if (item.poster && !existing.poster) {
    existing.poster = item.poster;
    changed = true;
  }
  if (item.duration && !existing.duration) {
    existing.duration = item.duration;
    changed = true;
  }
  if (item.isCurrent && !existing.isCurrent) {
    existing.isCurrent = true;
    changed = true;
  }

  // Hợp nhất danh sách variants (các độ phân giải khác nhau: 1080p, 720p, 480p...)
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    existing.variants = existing.variants || [];
    for (const v of item.variants) {
      if (!v || !v.url) continue;
      const idx = existing.variants.findIndex((exV) => exV.url === v.url);
      if (idx === -1) {
        existing.variants.push(v);
        changed = true;
      }
    }
    existing.variants.sort((a, b) => (b.score || 0) - (a.score || 0));

    // Đặt url thành bản chất lượng cao nhất
    if (existing.variants[0] && existing.variants[0].url && existing.url !== existing.variants[0].url) {
      existing.url = existing.variants[0].url;
      changed = true;
    }
  }

  // Ưu tiên các nguồn dữ liệu xác thực từ GraphQL / Single Post
  const HIGH_PRIO_SOURCES = [
    'inject:x-single-post',
    'inject:x-graphql',
    'inject:x-fiber',
    'inject:x-id-match',
    'x-json',
    'inject:x-response',
  ];
  const hasHighPrio = Array.isArray(item.sources) && item.sources.some((s) => HIGH_PRIO_SOURCES.includes(s));
  const existingHighPrio = Array.isArray(existing.sources) && existing.sources.some((s) => HIGH_PRIO_SOURCES.includes(s));

  const hasVariants = Array.isArray(existing.variants) && existing.variants.length > 0;
  if (!hasVariants && ((hasHighPrio && !existingHighPrio) || (item.isCurrent && item.url && item.url !== existing.url))) {
    existing.url = item.url;
    existing.observedUrl = item.observedUrl || item.url;
    if (item.title) existing.title = item.title;
    if (item.author) existing.author = item.author;
    if (item.pageUrl) existing.pageUrl = item.pageUrl;
    existing.foundAt = item.foundAt || Date.now();
    changed = true;
  }

  return changed;
}

export const updateItem = updateExisting;

export function formatFilename(url, index, meta) {
  // Chỉ định dạng tên file cho item thuộc X/Twitter
  if (!isXContext(url, meta)) return null;
  if (meta) {
    const code = meta.code || (isXPageUrl(meta.pageUrl) && meta.pageUrl.match(/\/(?:status|statuses)\/([0-9]{5,25})/i)?.[1]);
    let author = meta.author ? meta.author.replace(/[@\s]+/g, '_').trim() : '';
    let title = meta.title || meta.pageTitle || '';

    // Lọc bớt đuôi tên trang hoặc URL t.co
    title = title.replace(/\s*\/ X$/i, '').replace(/\s*on X:?\s*["“].+?["”]?$/i, '').trim();
    title = title.replace(/https?:\/\/t\.co\/[A-Za-z0-9]+/g, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 70);
    author = author.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 30);

    const parts = ['x'];
    if (author) parts.push(author);
    if (title) parts.push(title);
    if (code) parts.push(code);

    if (parts.length > 1) {
      return parts.join('_') + '.mp4';
    }
  }
  return 'x_video.mp4';
}

/**
 * Xử lý tải video X: hỗ trợ fallback tải qua Tab blob nếu chrome.downloads bị chặn CORS/HTTP 403.
 */
export async function handleDownload(item, filename, tabId, log) {
  const url = typeof item === 'string' ? item : item.url;
  if (!isXUrl(url)) return null;

  // Nếu url là m3u8 (HLS master playlist) và có variant MP4, ưu tiên variant MP4
  if (typeof item === 'object' && /\.m3u8(\?|#|$)/i.test(url) && Array.isArray(item.variants)) {
    const mp4Variant = item.variants.find((v) => v.url && /\.mp4(\?|#|$)/i.test(v.url));
    if (mp4Variant) {
      if (log) log.info(`[X] Chuyển từ HLS m3u8 sang direct MP4 variant:`, mp4Variant.url);
      item.url = mp4Variant.url;
    }
  }

  return null; // Để background.js thử chrome.downloads trước; nếu lỗi sẽ fallback qua content:download-blob
}
