/**
 * src/social/vimeo/popup.js — Logic hiển thị và định dạng Vimeo trong Popup.
 */

export function isVimeoTab(tabUrl) {
  try {
    return /(^|\.)(vimeo\.com|player\.vimeo\.com)$/i.test(new URL(tabUrl).hostname);
  } catch {
    return false;
  }
}

export function isVimeoItem(item) {
  if (!item || !item.url) return false;
  try {
    if (item.platform === 'vimeo') return true;
    const media = new URL(item.url);
    const host = media.hostname;

    if (/(^|\.)(vimeocdn\.com|vod-progressive\.akamaized\.net|vod-adaptive-ak\.vimeocdn\.com)$/i.test(host)) return true;
    if (item.pageUrl && /(?:vimeo\.com)/i.test(item.pageUrl)) return true;
    return false;
  } catch {
    return false;
  }
}

export function matchVideoCode(href) {
  if (!href) return null;
  const match = href.match(/vimeo\.com\/(?:video\/)?([0-9]{6,12})/i) || href.match(/([0-9]{6,12})/);
  return match ? match[1] : null;
}

export function parseItemInfo(item) {
  if (!isVimeoItem(item)) return null;

  const code = item.code || matchVideoCode(item.pageUrl) || matchVideoCode(item.url);
  let title = item.title || item.pageTitle || '';

  // Dọn dẹp tiêu đề Vimeo: "Title on Vimeo"
  title = title.replace(/\s*on Vimeo$/i, '').trim();

  if (!title || title.toLowerCase() === 'vimeo') {
    title = code ? `Vimeo Video [${code}]` : 'Vimeo Video';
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
    platform: 'vimeo',
    platformName: 'Vimeo',
    title,
    quality,
    code,
    thumbnail: item.poster || null,
    author: item.author || 'Vimeo',
    duration: item.duration || null,
    variants,
  };
}

export function filterAndDedupe(items, isCurrentVimeoTab) {
  let list = items.filter((item) => {
    if (!item || !item.url) return false;
    if (isCurrentVimeoTab && !isVimeoItem(item)) return false;
    return true;
  });

  const byKey = new Map();
  list = list.filter((item) => {
    if (!isVimeoItem(item)) return true;

    let key = item.code || matchVideoCode(item.url) || item.url;
    key = `vimeo:${key}`;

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
