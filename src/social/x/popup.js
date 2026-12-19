
function detectXQuality(item) {
  const url = (item && item.url) || '';
  const dimMatch = url.match(/(?:vid\/(?:[a-zA-Z0-9_]+\/)?|pu\/vid\/)([0-9]{3,4})x([0-9]{3,4})/i)
    || url.match(/([0-9]{3,4})x([0-9]{3,4})/);
  if (dimMatch) {
    const w = Number(dimMatch[1]);
    const h = Number(dimMatch[2]);
    const p = Math.min(w, h);
    if (p >= 1080) return 'Full HD 1080p';
    if (p >= 720) return 'HD 720p';
    if (p >= 480) return 'SD 480p';
    if (p > 0) return `${p}p`;
  }
  return 'HD MP4';
}

/**
 * src/social/x/popup.js — Logic hiển thị và định dạng X (Twitter) trong Popup.
 */

export function isXTab(tabUrl) {
  try {
    return /(^|\.)(x\.com|twitter\.com)$/i.test(new URL(tabUrl).hostname);
  } catch {
    return false;
  }
}

export function isXItem(item) {
  if (!item || !item.url) return false;
  try {
    if (item.platform === 'x') return true;
    const media = new URL(item.url);
    const host = media.hostname;

    // Bỏ qua ảnh
    if (/(^|\.)pbs\.twimg\.com$/i.test(host) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(item.url)) {
      return false;
    }
    // Bỏ qua analytics / telemetry
    if (/(^|\.)(analytics|ads-api|p|log)\.(twitter|x)\.com$/i.test(host)) {
      return false;
    }

    // Kiểm tra hostname chuẩn để không khớp nhầm netflix.com, dropbox.com...
    if (item.pageUrl && isXTab(item.pageUrl)) {
      return true;
    }

    const isVideoCdn = /(^|\.)video\.twimg\.com$/i.test(host);
    const hasVideoSig = /\.(mp4|m4v|webm|mov|m3u8)(\?|#|$)/i.test(item.url)
      || /\/(?:ext_tw_video|amplify_video|tweet_video|dce\/gfeed)/i.test(media.pathname);

    return isVideoCdn && hasVideoSig;
  } catch {
    return false;
  }
}

export function matchVideoCode(href) {
  if (!href) return null;
  const match = href.match(/\/(?:status|statuses)\/([0-9]{5,25})/i);
  return match ? match[1] : null;
}

export function parseItemInfo(item) {
  if (!isXItem(item)) return null;

  const code = item.code || matchVideoCode(item.pageUrl);
  let title = item.title || item.pageTitle || '';

  // Dọn dẹp tiêu đề tweet
  title = title.replace(/\s*\/ X$/i, '').replace(/\s*on X:?\s*["“].+?["”]?$/i, '').trim();
  title = title.replace(/https?:\/\/t\.co\/[A-Za-z0-9]+\s*$/g, '').trim();

  if (!title || title.toLowerCase() === 'home' || title.toLowerCase() === 'x') {
    title = code ? `X Post [${code}]` : 'X Video';
  }

  let variants = [];
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    variants = item.variants.map((v) => ({
      url: v.url,
      quality: v.quality || 'MP4',
      score: v.score || 0,
      bitrate: v.bitrate || null,
      width: v.width || null,
      height: v.height || null,
    }));
  }

  // Xác định quality hiển thị mặc định
  let quality = 'HD MP4';
  if (variants.length > 0 && variants[0].quality) {
    quality = variants[0].quality;
  } else if (item.label && item.label !== 'X Video (MP4)' && item.label !== 'Đang xem' && !/^(xmlhttprequest|fetch|other|cdn|network-media)$/i.test(item.label.trim())) {
    quality = item.label;
  } else {
    quality = detectXQuality(item);
  }

  return {
    matched: true,
    platform: 'x',
    platformName: 'X (Twitter)',
    title,
    quality,
    code,
    thumbnail: item.poster || item.thumbnail || null,
    author: item.author || 'X (Twitter)',
    duration: item.duration || null,
    variants,
  };
}

export function filterAndDedupe(items, isXTab) {
  // 1. Lọc bỏ các URL không phải video
  let list = items.filter((item) => {
    if (!item || !item.url) return false;
    try {
      const u = new URL(item.url);
      if (/(^|\.)pbs\.twimg\.com$/i.test(u.hostname) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(item.url)) {
        return false;
      }
      if (/(^|\.)(analytics|ads-api|p|log)\.(twitter|x)\.com$/i.test(u.hostname)) {
        return false;
      }
    } catch { /* ignore */ }

    if (isXTab && !isXItem(item)) {
      return false;
    }
    return true;
  });

  // 2. Gom nhóm theo Tweet ID hoặc URL
  const byKey = new Map();
  const HIGH_PRIO_SOURCES = [
    'inject:x-single-post',
    'inject:x-graphql',
    'inject:x-fiber',
    'inject:x-id-match',
    'x-json',
    'inject:x-response',
  ];

  list = list.filter((item) => {
    if (!isXItem(item)) return true;

    let key = item.code;
    if (!key) {
      try {
        const u = new URL(item.url);
        // Gom theo path cơ sở bỏ đi độ phân giải /vid/...
        key = u.pathname.replace(/\/(?:pu|vid)\/.*$/, '') || u.pathname;
      } catch {
        key = item.url;
      }
    }
    key = `x:${key}`;

    const existing = byKey.get(key);
    if (existing) {
      const itemHasHighPrio = Array.isArray(item.sources) && item.sources.some((s) => HIGH_PRIO_SOURCES.includes(s));
      const existingHasHighPrio = Array.isArray(existing.sources) && existing.sources.some((s) => HIGH_PRIO_SOURCES.includes(s));

      if (item.isCurrent) existing.isCurrent = true;
      if (item.title && (!existing.title || itemHasHighPrio)) existing.title = item.title;
      if (item.author && (!existing.author || itemHasHighPrio)) existing.author = item.author;
      if (item.code && !existing.code) existing.code = item.code;
      if (item.pageUrl && (!existing.pageUrl || itemHasHighPrio)) existing.pageUrl = item.pageUrl;
      if (item.poster && !existing.poster) existing.poster = item.poster;
      if (item.duration && !existing.duration) existing.duration = item.duration;

      // Hợp nhất variants
      const allVariants = [...(existing.variants || []), ...(item.variants || [])];
      const seenVariantUrls = new Set();
      const uniqueVariants = [];

      for (const v of allVariants) {
        if (!v || !v.url || seenVariantUrls.has(v.url)) continue;
        seenVariantUrls.add(v.url);
        uniqueVariants.push(v);
      }
      uniqueVariants.sort((a, b) => (b.score || 0) - (a.score || 0));
      existing.variants = uniqueVariants;

      // Ưu tiên URL chất lượng cao nhất
      if (uniqueVariants.length > 0 && uniqueVariants[0].url) {
        existing.url = uniqueVariants[0].url;
      } else if ((itemHasHighPrio && !existingHighPrio) || (item.isCurrent && !existing.isCurrent)) {
        existing.url = item.url;
      }

      existing.foundAt = Math.max(existing.foundAt || 0, item.foundAt || 0);
      return false;
    }

    byKey.set(key, item);
    return true;
  });

  return list;
}
