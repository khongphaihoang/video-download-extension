/**
 * src/social/pinterest/background.js — Xử lý dữ liệu Pinterest trong Background Service Worker.
 */

export function isPinterestUrl(url) {
  try {
    const host = new URL(url).hostname;
    return /(^|\.)(pinterest\.|pinimg\.com)$/i.test(host);
  } catch {
    return false;
  }
}

export function pinterestMediaKey(item) {
  try {
    const code = item.code || (item.pageUrl && item.pageUrl.match(/\/pin\/([0-9]{15,25})/i)?.[1]);
    if (code) return `pinterest:${code}`;
  } catch { /* ignore */ }
  return item.url;
}

export const mediaKey = pinterestMediaKey;

export function isIgnored(item) {
  try {
    if (!item || !item.url) return true;
    const u = new URL(item.url);
    const host = u.hostname;

    // Bỏ qua ảnh i.pinimg.com (trừ khi là file mp4)
    if (/(^|\.)i\.pinimg\.com$/i.test(host) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(item.url)) {
      return true;
    }
    // Bỏ qua analytics
    if (/(^|\.)(log\.pinterest\.com|analytics\.pinterest\.com|ct\.pinterest\.com)/i.test(host)) return true;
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
  if (item.code && !existing.code) {
    existing.code = item.code;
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
    const code = meta.code || (meta.pageUrl && meta.pageUrl.match(/\/pin\/([0-9]{15,25})/i)?.[1]);
    let title = meta.title || meta.pageTitle || '';
    title = title.replace(/\s*\|\s*Pinterest.*$/i, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 70);

    const parts = ['pinterest'];
    if (title) parts.push(title);
    if (code) parts.push(code);

    if (parts.length > 1) {
      return parts.join('_') + '.mp4';
    }
  }
  return null;
}

export async function handleDownload() {
  return null;
}
