/**
 * src/social/dailymotion/popup.js — Logic hiển thị và định dạng Dailymotion trong Popup.
 */

export function isDailymotionTab(tabUrl) {
  try {
    return /(^|\.)(dailymotion\.com|geo\.dailymotion\.com)$/i.test(new URL(tabUrl).hostname);
  } catch {
    return false;
  }
}

export function isDailymotionItem(item) {
  if (!item || !item.url) return false;
  try {
    if (item.platform === 'dailymotion') return true;
    const media = new URL(item.url);
    const host = media.hostname;

    if (/(^|\.)(dailymotion\.com|dmcdn\.net)$/i.test(host)) return true;
    if (item.pageUrl && /(?:dailymotion\.com)/i.test(item.pageUrl)) return true;
    return false;
  } catch {
    return false;
  }
}

export function matchVideoCode(href) {
  if (!href) return null;
  const match = href.match(/dailymotion\.com\/video\/([a-zA-Z0-9]+)/i)
    || href.match(/geo\.dailymotion\.com\/player\/.*video=([a-zA-Z0-9]+)/i)
    || href.match(/\/([k|x][a-zA-Z0-9]{6})/);
  return match ? match[1] : null;
}

export function parseItemInfo(item) {
  if (!isDailymotionItem(item)) return null;

  const code = item.code || matchVideoCode(item.pageUrl) || matchVideoCode(item.url);
  let title = item.title || item.pageTitle || '';

  // Dọn dẹp tiêu đề: "Title - Dailymotion"
  title = title.replace(/\s*-\s*Dailymotion.*$/i, '').trim();

  if (!title || title.toLowerCase() === 'dailymotion') {
    title = code ? `Dailymotion [${code}]` : 'Dailymotion Video';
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
    platform: 'dailymotion',
    platformName: 'Dailymotion',
    title,
    quality,
    code,
    thumbnail: item.poster || null,
    author: item.author || 'Dailymotion',
    duration: item.duration || null,
    variants,
  };
}

export function filterAndDedupe(items, isCurrentDmTab) {
  let list = items.filter((item) => {
    if (!item || !item.url) return false;
    if (isCurrentDmTab && !isDailymotionItem(item)) return false;
    return true;
  });

  const byKey = new Map();
  list = list.filter((item) => {
    if (!isDailymotionItem(item)) return true;

    let key = item.code || matchVideoCode(item.url) || item.url;
    key = `dailymotion:${key}`;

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
