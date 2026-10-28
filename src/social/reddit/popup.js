/**
 * src/social/reddit/popup.js — Logic hiển thị và định dạng Reddit trong Popup.
 */

export function isRedditTab(tabUrl) {
  try {
    return /(^|\.)reddit\.com$/i.test(new URL(tabUrl).hostname);
  } catch {
    return false;
  }
}

export function isRedditItem(item) {
  if (!item || !item.url) return false;
  try {
    if (item.platform === 'reddit') return true;
    const media = new URL(item.url);
    const host = media.hostname;

    if (/(^|\.)(v\.redd\.it|packaged-media\.redd\.it)$/i.test(host)) return true;
    if (item.pageUrl && /(?:reddit\.com)/i.test(item.pageUrl)) return true;
    return false;
  } catch {
    return false;
  }
}

export function matchVideoCode(href) {
  if (!href) return null;
  const match = href.match(/\/comments\/([a-z0-9]{5,10})/i)
    || href.match(/\/video\/([a-z0-9]{5,15})/i)
    || href.match(/v\.redd\.it\/([a-z0-9]{5,15})/i);
  return match ? match[1] : null;
}

export function parseItemInfo(item) {
  if (!isRedditItem(item)) return null;

  const code = item.code || matchVideoCode(item.pageUrl) || matchVideoCode(item.url);
  let title = item.title || item.pageTitle || '';

  // Dọn dẹp tiêu đề Reddit: "Post Title : r/subreddit"
  title = title.replace(/\s*:\s*r\/[a-zA-Z0-9_]+\s*$/i, '').replace(/\s*-\s*Reddit$/i, '').trim();

  if (!title || title.toLowerCase() === 'reddit') {
    title = code ? `Reddit Post [${code}]` : 'Reddit Video';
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
  } else if (item.url && /DASH_([0-9]{3,4})/i.test(item.url)) {
    const p = item.url.match(/DASH_([0-9]{3,4})/i)[1];
    quality = `${p}p`;
  }

  return {
    matched: true,
    platform: 'reddit',
    platformName: 'Reddit',
    title,
    quality,
    code,
    thumbnail: item.poster || null,
    author: item.author || 'Reddit',
    duration: item.duration || null,
    variants,
  };
}

export function filterAndDedupe(items, isCurrentRedditTab) {
  let list = items.filter((item) => {
    if (!item || !item.url) return false;
    if (isCurrentRedditTab && !isRedditItem(item)) return false;
    return true;
  });

  const byKey = new Map();
  list = list.filter((item) => {
    if (!isRedditItem(item)) return true;

    let key = item.code || matchVideoCode(item.url) || item.url;
    key = `reddit:${key}`;

    const existing = byKey.get(key);
    if (existing) {
      if (item.isCurrent) existing.isCurrent = true;
      if (item.title && !existing.title) existing.title = item.title;
      if (item.author && !existing.author) existing.author = item.author;
      if (item.poster && !existing.poster) existing.poster = item.poster;

      // Hợp nhất variants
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
