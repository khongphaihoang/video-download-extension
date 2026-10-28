/**
 * src/social/reddit/background.js — Xử lý dữ liệu Reddit trong Background Service Worker.
 */

export function isRedditUrl(url) {
  try {
    const host = new URL(url).hostname;
    return /(^|\.)(reddit\.com|redd\.it)$/i.test(host);
  } catch {
    return false;
  }
}

export function redditMediaKey(item) {
  try {
    const code = item.code || (item.pageUrl && item.pageUrl.match(/\/comments\/([a-z0-9]{5,10})/i)?.[1])
      || (item.url && item.url.match(/v\.redd\.it\/([a-z0-9]{5,15})/i)?.[1]);
    if (code) return `reddit:${code}`;
  } catch { /* ignore */ }
  return item.url;
}

export const mediaKey = redditMediaKey;

export function isIgnored(item) {
  try {
    if (!item || !item.url) return true;
    const u = new URL(item.url);
    const host = u.hostname;

    // Bỏ qua ảnh thumbnail/preview thuần ảnh
    if (/(^|\.)(preview\.redd\.it|external-preview\.redd\.it|styles\.redditmedia\.com)$/i.test(host)
      && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(item.url)) {
      return true;
    }
    // Bỏ qua telemetry
    if (/(^|\.)(events\.reddit\.com|v\.reddit\.com\/tracking)/i.test(host)) return true;
  } catch { /* ignore */ }
  return false;
}

export const ignoreItem = isIgnored;

export function updateExisting(existing, item) {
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
    if (existing.variants[0] && existing.variants[0].url && existing.url !== existing.variants[0].url) {
      existing.url = existing.variants[0].url;
      changed = true;
    }
  }

  return changed;
}

export const updateItem = updateExisting;

export function formatFilename(url, index, meta) {
  if (meta) {
    const code = meta.code || (meta.pageUrl && meta.pageUrl.match(/\/comments\/([a-z0-9]{5,10})/i)?.[1])
      || (url && url.match(/v\.redd\.it\/([a-z0-9]{5,15})/i)?.[1]);
    let title = meta.title || meta.pageTitle || '';
    title = title.replace(/\s*:\s*r\/[a-zA-Z0-9_]+\s*$/i, '').replace(/\s*-\s*Reddit$/i, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 70);

    const parts = ['reddit'];
    if (title) parts.push(title);
    if (code) parts.push(code);

    if (parts.length > 1) {
      return parts.join('_') + '.mp4';
    }
  }
  return null;
}

export async function handleDownload(item, filename, tabId, log) {
  return null;
}
