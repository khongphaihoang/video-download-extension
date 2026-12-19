/**
 * src/social/ig/background.js — Xử lý dữ liệu Instagram trong Background Service Worker.
 */

function isIgSourceList(sources) {
  return Array.isArray(sources) && sources.some((s) => /^(?:ig-json|inject:ig-)/i.test(s));
}

function isIgAudioOnly(url) {
  if (typeof url !== 'string') return false;
  try {
    const efg = new URL(url).searchParams.get('efg');
    if (!efg) return false;
    const parsed = JSON.parse(atob(efg.replace(/_/g, '/').replace(/-/g, '+')));
    const vtag = String((parsed && parsed.vencode_tag) || '').toLowerCase();
    return /(?:^|[_.-])(?:audio|heaac|aac)(?:$|[_.-])/.test(vtag) || vtag.includes('audio');
  } catch {
    return false;
  }
}

function extractIgCodeFromPageUrl(pageUrl) {
  if (!pageUrl) return null;
  try {
    const u = new URL(pageUrl);
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/(?:^|\/)(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)(?:\/|$)/i)
      || u.pathname.match(/\/stories\/[^/]+\/([0-9]+)(?:\/|$)/i);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

export function isInstagramUrl(url) {
  try {
    const host = new URL(url).hostname;
    return /(^|\.)cdninstagram\.com$/i.test(host) || /^instagram\.[^/]*\.fbcdn\.net$/i.test(host);
  } catch {
    return false;
  }
}

function isInstagramContext(url, meta) {
  try {
    if (meta && meta.pageUrl) {
      const pageHost = new URL(meta.pageUrl).hostname;
      if (/(^|\.)instagram\.com$/i.test(pageHost)) return true;
      if (/(^|\.)(facebook\.com|fb\.com|tiktok\.com|x\.com|twitter\.com|youtube\.com|youtu\.be)$/i.test(pageHost)) {
        return false;
      }
    }
  } catch { /* bỏ qua pageUrl lỗi */ }
  if (url && isInstagramUrl(url)) return true;
  if (meta && isIgSourceList(meta.sources)) return true;
  return false;
}

export function igMediaKey(item) {
  try {
    // Chỉ tạo key cho item thực sự thuộc Instagram, tránh cướp key của FB/TikTok/X
    if (!item || !isInstagramContext(item.url, item)) return item ? item.url : '';
    if (item.code) return `ig:${item.code}`;
    const pageCode = extractIgCodeFromPageUrl(item.pageUrl);
    if (pageCode) return `ig:${pageCode}`;
    const media = new URL(item.url);
    if (/(^|\.)(cdninstagram\.com|fbcdn\.net)$/i.test(media.hostname)) {
      return `ig:${media.pathname}`;
    }
  } catch { /* ignore */ }
  return item.url;
}

export const mediaKey = igMediaKey;

export function isIgnored(item) {
  try {
    if (!item || !item.url) return true;
    const media = new URL(item.url);

    // Chặn static fbcdn hoặc rsrc thuộc hạ tầng Meta
    if (/static[^.]*\.fbcdn\.net/i.test(media.hostname)
      || (/(^|\.)(cdninstagram\.com|fbcdn\.net|instagram\.com)$/i.test(media.hostname) && /\/rsrc\.php/i.test(media.pathname))) {
      return true;
    }

    // Các luật lọc đặc thù dưới đây chỉ áp dụng trong ngữ cảnh Instagram, tránh chặn nhầm web khác
    if (!isInstagramContext(item.url, item)) return false;

    // Chặn ảnh Instagram: t51, dst-jpg, dst-webp hoặc đuôi ảnh trên pathname
    if (/(\/v\/t51\.|\/t51\.2885|dst-jpg|dst-webp)/i.test(item.url)
      || /\.(avif|webp|jpe?g|png)$/i.test(media.pathname)) {
      return true;
    }
    // Chặn track chỉ có âm thanh (audio-only DASH) trên Instagram
    if (isIgAudioOnly(item.url)) {
      return true;
    }
    // Chặn các API telemetry / logging của IG
    if (/\/(?:graphql|api\/v1|ajax|logging_client_events)/i.test(media.pathname)
      && !/\.(mp4|m4v|webm|mov)(\?|#|$)/i.test(item.url)) {
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

export const ignoreItem = isIgnored;

export function updateExisting(existing, item, key) {
  // Chỉ cập nhật cho item thuộc Instagram
  if (!key || !key.startsWith('ig:')) return false;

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
  if (item.isCurrent && !existing.isCurrent) {
    existing.isCurrent = true;
    changed = true;
  }

  // Hợp nhất variants nếu có
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    existing.variants = existing.variants || [];
    for (const v of item.variants) {
      if (!v || !v.url || existing.variants.some((ex) => ex.url === v.url)) continue;
      existing.variants.push(v);
      changed = true;
    }
  }

  // Nguồn progressive từ JSON/GraphQL/Fiber ưu tiên cao hơn stream byte-range (tránh DASH không tiếng ghi đè)
  const PROGRESSIVE_SOURCES = [
    'inject:ig-single-post',
    'inject:shortcode-resolved',
    'inject:shortcode-match',
    'inject:react-fiber',
    'inject:ig-response',
    'ig-json',
  ];
  const hasProgressive = Array.isArray(item.sources) && item.sources.some((s) => PROGRESSIVE_SOURCES.includes(s));
  const existingProgressive = Array.isArray(existing.sources) && existing.sources.some((s) => PROGRESSIVE_SOURCES.includes(s));

  if ((hasProgressive && !existingProgressive)
    || (item.isCurrent && item.url && item.url !== existing.url && (!existingProgressive || hasProgressive))) {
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
  if (!isInstagramContext(url, meta)) return null;
  if (meta) {
    const code = meta.code || extractIgCodeFromPageUrl(meta.pageUrl);
    let title = meta.title || meta.pageTitle || '';
    title = title.replace(/\s*•\s*Instagram.*$/i, '').replace(/\s+on Instagram:\s*["“].+?["”]?$/i, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 80);
    if (title && code) return `instagram_${title}_${code}.mp4`;
    if (code) return `instagram_${code}.mp4`;
    if (title) return `instagram_${title}.mp4`;
  }
  return 'instagram_video.mp4';
}
