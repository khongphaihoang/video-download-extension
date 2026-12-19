/**
 * src/social/ig/popup.js — Logic hiển thị và định dạng Instagram trong Popup.
 */

export function isInstagramItem(item, facebookPage = false) {
  if (!item) return false;
  const host = item.host || '';
  const pageUrl = item.pageUrl || '';
  const url = item.url || '';
  const sources = Array.isArray(item.sources) ? item.sources : (item.source ? [item.source] : []);
  const label = item.label || '';
  const hasExplicitIgSource = sources.some((s) => /^(?:ig-json|ig-manifest|inject:ig-)/i.test(String(s)));

  let pageHost = '';
  try {
    if (pageUrl) pageHost = new URL(pageUrl).hostname;
  } catch { /* bỏ qua pageUrl lỗi */ }

  return (
    /(^|\.)instagram\.com$/i.test(pageHost) ||
    host.includes('instagram') ||
    label.includes('Instagram') ||
    hasExplicitIgSource ||
    (!facebookPage && (
      url.includes('/o1/v/t16/') ||
      url.includes('/v/t50.') ||
      url.includes('/v/t64.') ||
      url.includes('/o1/v/t24/') ||
      url.includes('/o1/v/t72/') ||
      url.includes('cdninstagram.com')
    ))
  );
}

export function matchVideoCode(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    // Yêu cầu đúng domain instagram.com để không khớp nhầm /reel/ của Facebook
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
    const match = u.pathname.match(/(?:^|\/)(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)(?:\/|$)/i)
      || u.pathname.match(/\/stories\/[^/]+\/([0-9]+)(?:\/|$)/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function parseItemInfo(item, facebookPage = false) {
  if (!isInstagramItem(item, facebookPage)) return null;

  const pageUrl = item.pageUrl || '';
  let shortcode = item.code || '';
  if (!shortcode) {
    const match = matchVideoCode(pageUrl);
    if (match) shortcode = match;
  }

  let title = item.title || null;
  let author = item.author || null;

  if (item.pageTitle && !title) {
    const igTitleMatch = item.pageTitle.match(/^(.+?)\s+on Instagram:\s*["“](.+?)["”]?$/i);
    if (igTitleMatch) {
      if (!author) author = igTitleMatch[1];
      title = `${igTitleMatch[1]}: ${igTitleMatch[2]}`;
    } else {
      title = item.pageTitle.replace(/\s*•\s*Instagram.*$/i, '').trim();
    }
  }

  if (!title && shortcode) {
    title = `Instagram Reel [${shortcode}]`;
  }
  if (!title) {
    title = 'Instagram Video';
  }

  return {
    matched: true,
    platform: 'instagram',
    platformName: 'Instagram',
    title,
    quality: item.quality || null,
    shortcode,
    variants: Array.isArray(item.variants) ? item.variants : undefined,
    thumbnail: item.poster || item.thumbnail || null,
    author: author || 'Instagram',
  };
}
