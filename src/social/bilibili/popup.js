/**
 * src/social/bilibili/popup.js — Logic hiển thị và định dạng Bilibili trong Popup.
 */

export function isBilibiliTab(tabUrl) {
  try {
    return /(^|\.)(bilibili\.com|b23\.tv)$/i.test(new URL(tabUrl).hostname);
  } catch {
    return false;
  }
}

export function isBilibiliItem(item) {
  if (!item || !item.url) return false;
  try {
    if (item.platform === 'bilibili') return true;
    const media = new URL(item.url);
    const host = media.hostname;

    if (/(^|\.)(bilivideo\.com|bilivideo\.cn|bilibili\.com)$/i.test(host)) return true;
    if (item.pageUrl && /(?:bilibili\.com|b23\.tv)/i.test(item.pageUrl)) return true;
    return false;
  } catch {
    return false;
  }
}

export function matchVideoCode(href) {
  if (!href) return null;
  const match = href.match(/(BV[a-zA-Z0-9]{10})/i) || href.match(/(av[0-9]+)/i);
  return match ? match[1] : null;
}

export function parseItemInfo(item) {
  if (!isBilibiliItem(item)) return null;

  const code = item.code || matchVideoCode(item.pageUrl) || matchVideoCode(item.url);
  let title = item.title || item.pageTitle || '';

  // Dọn dẹp tiêu đề Bilibili: "_哔哩哔哩_bilibili"
  title = title.replace(/\s*_[^-_]+_bilibili.*$/i, '').trim();

  if (!title || title.toLowerCase() === 'bilibili') {
    title = code ? `Bilibili [${code}]` : 'Bilibili Video';
  }

  let variants = [];
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    variants = item.variants.map((v) => ({
      url: v.url,
      quality: v.quality || 'HD MP4',
      score: v.score || 0,
      width: v.width || null,
      height: v.height || null,
    }));
  }

  let quality = item.label || 'HD MP4';
  if (variants.length > 0 && variants[0].quality) {
    quality = variants[0].quality;
  }

  return {
    matched: true,
    platform: 'bilibili',
    platformName: 'Bilibili',
    title,
    quality,
    code,
    thumbnail: item.poster || null,
    author: item.author || 'Bilibili',
    duration: item.duration || null,
    variants,
  };
}

export function filterAndDedupe(items, isCurrentBiliTab) {
  let list = items.filter((item) => {
    if (!item || !item.url) return false;
    if (isCurrentBiliTab && !isBilibiliItem(item)) return false;
    return true;
  });

  const byKey = new Map();
  list = list.filter((item) => {
    if (!isBilibiliItem(item)) return true;

    let key = item.code || matchVideoCode(item.url) || item.url;
    key = `bilibili:${key}`;

    const existing = byKey.get(key);
    if (existing) {
      if (item.isCurrent) existing.isCurrent = true;
      if (item.title && !existing.title) existing.title = item.title;
      if (item.poster && !existing.poster) existing.poster = item.poster;

      const allVariants = [...(existing.variants || []), ...(item.variants || [])];
      const seenUrls = new Set();
      const uniqueVariants = [];
      for (const v of allVariants) {
        if (!v || !v.url || seenUrls.has(v.url)) continue;
        seenUrls.add(v.url);
        uniqueVariants.push(v);
      }
      uniqueVariants.sort((a, b) => (b.score || 0) - (a.score || 0));
      existing.variants = uniqueVariants;

      if (uniqueVariants[0] && uniqueVariants[0].url) {
        existing.url = uniqueVariants[0].url;
      }
      return false;
    }

    byKey.set(key, item);
    return true;
  });

  return list;
}
