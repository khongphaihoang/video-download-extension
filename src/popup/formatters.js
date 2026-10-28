/**
 * src/popup/formatters.js — Formatters, quality detection, and metadata parsing.
 */

import * as fb from '../social/fb/popup.js';
import * as ig from '../social/ig/popup.js';
import * as ytb from '../social/ytb/popup.js';
import * as tiktok from '../social/tiktok/popup.js';
import * as x from '../social/x/popup.js';

import * as reddit from '../social/reddit/popup.js';
import * as pinterest from '../social/pinterest/popup.js';
import * as vimeo from '../social/vimeo/popup.js';
import * as dailymotion from '../social/dailymotion/popup.js';
import * as bilibili from '../social/bilibili/popup.js';

export const socialModules = [ytb, ig, fb, tiktok, x, reddit, pinterest, vimeo, dailymotion, bilibili];

export function formatDuration(sec) {
  if (!sec || isNaN(sec)) return null;
  const s = Math.floor(Number(sec));
  if (s <= 0) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remSec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
  }
  return `${m}:${String(remSec).padStart(2, '0')}`;
}

export function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes)) return null;
  const num = Number(bytes);
  if (num <= 0) return null;
  if (num >= 1024 * 1024 * 1024) {
    return `~${(num / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  if (num >= 1024 * 1024) {
    return `~${(num / (1024 * 1024)).toFixed(0)} MB`;
  }
  if (num >= 1024) {
    return `~${(num / 1024).toFixed(0)} KB`;
  }
  return `~${num} B`;
}

export function detectQuality(item) {
  if (!item) return 'HD MP4';

  if (item.ytMeta) {
    if (item.ytMeta.isAudio) return 'Audio (MP3/M4A)';
    if (item.ytMeta.quality) {
      let q = item.ytMeta.quality;
      if (/^[0-9]+$/.test(q)) q += 'p';
      if (item.ytMeta.isLive) q += ' • Live';
      return q;
    }
    if (item.ytMeta.isLive) return 'Live Stream';
  }

  const url = item.url || '';
  const label = (item.label || '').toLowerCase();

  if (item.kind === 'hls' || /\.m3u8(?:\?|#|$)/i.test(url)) return 'HLS Stream';
  if (item.kind === 'dash' || /\.mpd(?:\?|#|$)/i.test(url)) return 'DASH Stream';

  try {
    const u = new URL(url);
    const tag = (u.searchParams.get('tag') || '').toLowerCase();
    const tagMatch = tag.match(/([0-9]{3,4})p/);
    if (tagMatch) {
      const p = Number(tagMatch[1]);
      return p >= 720 ? `HD ${p}p` : `SD ${p}p`;
    }

    const efg = u.searchParams.get('efg');
    if (efg) {
      const decoded = atob(efg.replace(/_/g, '/').replace(/-/g, '+'));
      const parsed = JSON.parse(decoded);
      const vtag = String(parsed.vencode_tag || '').toLowerCase();
      const vMatch = vtag.match(/(?:c[0-9]+\.)?([0-9]{3,4})/i) || vtag.match(/([0-9]{3,4})p/i);
      if (vMatch) {
        const p = Number(vMatch[1]);
        return p >= 720 ? `HD ${p}p` : `SD ${p}p`;
      }
      if (vtag.includes('1080')) return 'Full HD 1080p';
      if (vtag.includes('720') || vtag.includes('hd')) return 'HD 720p';
      if (vtag.includes('sd') || vtag.includes('360')) return 'SD 360p';
    }
  } catch { /* ignore */ }

  const pMatch = url.match(/(?:_|-|\/|\.)(1080|720|480|360|240|144)p?(?:_|-|\.|$)/i);
  if (pMatch) {
    const p = Number(pMatch[1]);
    return p >= 720 ? `HD ${p}p` : `SD ${p}p`;
  }

  const h = Number(item.height) || 0;
  if (h >= 1080) return `Full HD ${h}p`;
  if (h >= 720) return `HD ${h}p`;
  if (h >= 480) return `SD ${h}p`;
  if (h > 0) return `SD ${h}p`;

  if (label.includes('1080')) return 'Full HD 1080p';
  if (label.includes('720') || label.includes('hd')) return 'HD';
  if (label.includes('sd') || label.includes('360')) return 'SD';

  if (item.mimeType) {
    if (item.mimeType.includes('audio')) return 'Audio';
    if (item.mimeType.includes('webm')) return 'WebM Video';
    if (item.mimeType.includes('mp4')) return 'HD MP4';
  }

  if (/\.webm(?:\?|#|$)/i.test(url)) return 'WebM Video';
  if (/\.mkv(?:\?|#|$)/i.test(url)) return 'MKV Video';

  return 'HD MP4';
}

export function getFilename(item, info) {
  if (item.ytMeta && item.ytMeta.title) {
    const safeTitle = item.ytMeta.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
    const ytQuality = item.ytMeta.quality || '';
    const ytExt = item.ytMeta.isAudio ? '.webm' : '.mp4';
    return safeTitle + (ytQuality ? ' [' + ytQuality + ']' : '') + ytExt;
  }
  if (info.shortcode) {
    return `instagram_${info.shortcode}.mp4`;
  }
  if (info.platform === 'facebook' && (info.videoCode || info.code)) {
    const code = info.videoCode || info.code;
    return `facebook_${code}.mp4`;
  }
  if (info.platform === 'x') {
    const code = info.code || (item.pageUrl && item.pageUrl.match(/\/(?:status|statuses)\/([0-9]{5,25})/i)?.[1]);
    let author = info.author ? info.author.replace(/[@\s]+/g, '_').trim() : '';
    let title = info.title || item.title || item.pageTitle || '';
    title = title.replace(/\s*\/ X$/i, '').replace(/\s*on X:?\s*["“].+?["”]?$/i, '').trim();
    title = title.replace(/https?:\/\/t\.co\/[A-Za-z0-9]+/g, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 60);
    author = author.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 25);
    const parts = ['x'];
    if (author) parts.push(author);
    if (title) parts.push(title);
    if (code) parts.push(code);
    return (parts.length > 1 ? parts.join('_') : 'x_video') + '.mp4';
  }
  if (info.platform === 'tiktok') {
    const code = info.code || (item.pageUrl && item.pageUrl.match(/\/(?:video|v|photo|share\/video)\/([0-9]{15,25})/i)?.[1]);
    let title = info.title || item.title || item.pageTitle || 'tiktok_video';
    title = title.replace(/\s*\|\s*TikTok.*$/i, '').trim();
    title = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 60);
    return code ? `tiktok_${title}_${code}.mp4` : `tiktok_${title}.mp4`;
  }
  try {
    const u = new URL(item.url);
    const last = u.pathname.split('/').filter(Boolean).pop() || '';
    if (last && /\.[a-z0-9]{2,5}$/i.test(last)) return decodeURIComponent(last);
    if (info.platform === 'instagram') return 'instagram_video.mp4';
    if (info.platform === 'facebook') return 'facebook_video.mp4';
    if (info.platform === 'tiktok') return 'tiktok_video.mp4';
    if (info.platform === 'x') return 'x_video.mp4';
  } catch { /* ignore */ }
  return 'video.mp4';
}

export function parseItemInfo(item, currentTabUrl = '') {
  const isFbTab = fb.isFacebookTab(currentTabUrl);
  let info = null;

  for (const module of socialModules) {
    if (typeof module.parseItemInfo !== 'function') continue;
    try {
      info = module.parseItemInfo(item, isFbTab);
    } catch (err) {
      console.warn('[Popup] Error in social module parseItemInfo:', err);
    }
    if (info) break;
  }

  if (!info) {
    info = {
      platform: 'generic',
      platformName: 'Video Web',
      title: item.title || item.pageTitle || 'Video',
      quality: detectQuality(item),
      thumbnail: item.poster || null,
      author: null,
      duration: item.duration || null,
    };
  }

  if (!info.quality || info.quality === 'MP4' || info.quality === 'progressive_url') {
    info.quality = detectQuality(item);
  }

  // Chuẩn hoá variants
  let variants = [];
  if (Array.isArray(info.variants) && info.variants.length > 0) {
    variants = info.variants;
  } else if (Array.isArray(item.variants) && item.variants.length > 0) {
    variants = item.variants.map((v) => ({
      url: v.url,
      quality: v.quality || detectQuality(v),
      score: v.score || 0,
      contentLength: v.contentLength || (v.ytMeta && v.ytMeta.contentLength) || null,
    }));
  } else {
    variants = [{
      url: item.url,
      quality: info.quality || detectQuality(item),
      score: 1,
      contentLength: item.contentLength || (item.ytMeta && item.ytMeta.contentLength) || null,
    }];
  }

  // Khử trùng variants
  const uniqueVariants = [];
  const seenUrls = new Set();
  for (const v of variants) {
    if (!v || !v.url || seenUrls.has(v.url)) continue;
    seenUrls.add(v.url);
    uniqueVariants.push({
      url: v.url,
      quality: v.quality || detectQuality(v),
      score: v.score || 0,
      contentLength: v.contentLength || (v.ytMeta && v.ytMeta.contentLength) || null,
    });
  }

  info.variants = uniqueVariants;
  if (uniqueVariants[0] && (!info.quality || info.quality === 'MP4')) {
    info.quality = uniqueVariants[0].quality;
  }

  // Fallback metadata
  if (!info.thumbnail && item.poster) info.thumbnail = item.poster;
  if (!info.author) info.author = (item.ytMeta && item.ytMeta.author) || item.author || null;
  if (!info.duration) info.duration = (item.ytMeta && item.ytMeta.lengthSeconds) || item.duration || null;
  if (!info.videoId) info.videoId = (item.ytMeta && item.ytMeta.videoId) || item.code || null;

  return { ...info, filename: getFilename(item, info) };
}

export function getItemKey(item) {
  if (item.ytMeta && item.ytMeta.videoId) return 'ytb:' + item.ytMeta.videoId;
  if (item.code) return 'code:' + item.code;
  return item.url;
}
