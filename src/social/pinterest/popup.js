/**
 * src/social/pinterest/popup.js — Logic hiển thị và định dạng Pinterest trong Popup.
 */

export function isPinterestTab(tabUrl) {
  try {
    return /(^|\.)pinterest\.(com|co\.uk|fr|de|ca|jp|es|it)$/i.test(new URL(tabUrl).hostname);
  } catch {
    return false;
  }
}

export function isPinterestItem(item) {
  if (!item || !item.url) return false;
  try {
    if (item.platform === 'pinterest') return true;
    const media = new URL(item.url);
    const host = media.hostname;

    if (/(^|\.)(v\.pinimg\.com|videos\.pinimg\.com)$/i.test(host)) return true;
    if (item.pageUrl && /(?:pinterest\.)/i.test(item.pageUrl)) return true;
    return false;
  } catch {
    return false;
  }
}

export function matchVideoCode(href) {
  if (!href) return null;
  const match = href.match(/\/pin\/([0-9]{15,25})/i) || href.match(/\/pin\/[a-zA-Z0-9_-]+--([0-9]{15,25})/i);
  return match ? match[1] : null;
}

export function parseItemInfo(item) {
  if (!isPinterestItem(item)) return null;

  const code = item.code || matchVideoCode(item.pageUrl) || matchVideoCode(item.url);
  let title = item.title || item.pageTitle || '';

  // Dọn dẹp tiêu đề Pinterest: "Title | Pinterest"
  title = title.replace(/\s*\|\s*Pinterest.*$/i, '').trim();

  if (!title || title.toLowerCase() === 'pinterest') {
    title = code ? `Pinterest Pin [${code}]` : 'Pinterest Video';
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
  } else if (item.url && /([0-9]{3,4})p/i.test(item.url)) {
    const p = item.url.match(/([0-9]{3,4})p/i)[1];
    quality = `${p}p`;
  }

  return {
    matched: true,
    platform: 'pinterest',
    platformName: 'Pinterest',
    title,
    quality,
    code,
    thumbnail: item.poster || null,
    author: item.author || 'Pinterest',
    duration: item.duration || null,
    variants,
  };
}

export function filterAndDedupe(items, isCurrentPinterestTab) {
  let list = items.filter((item) => {
    if (!item || !item.url) return false;
    if (isCurrentPinterestTab && !isPinterestItem(item)) return false;
    return true;
  });

  const byKey = new Map();
  list = list.filter((item) => {
    if (!isPinterestItem(item)) return true;

    let key = item.code || matchVideoCode(item.url) || item.url;
    key = `pinterest:${key}`;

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
