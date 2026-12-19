/**
 * src/social/ytb/popup.js — Logic hiển thị và định dạng YouTube trong Popup.
 */

export function isYouTubeTab(tabUrl) {
  return !!(tabUrl && /^https?:\/\/(www\.|m\.|music\.)?youtube\.com\//i.test(tabUrl));
}

export const matchTab = isYouTubeTab;

export function isYouTubeItem(item) {
  const host = item.host || '';
  return !!(
    item.ytMeta ||
    item.kind === 'yt-adaptive' ||
    /(^|\.)googlevideo\.com$/i.test(host) ||
    /(^|\.)youtube\.com$/i.test(host)
  );
}

function getYtScore(item) {
  if (!item) return 0;
  let score = 0;
  const meta = item.ytMeta || {};
  const url = item.url || '';
  if (meta.isAudio) return 100;
  // Ưu tiên link Android đã giải mã, kế đến là progressive có tiếng rồi mới đến adaptive chỉ hình
  if (meta.resolved || url.includes('c=ANDROID')) score += 100000000;
  if (!meta.isAdaptive && (item.kind === 'file' || meta.isAdaptive === false)) score += 50000000;
  const h = Number(meta.height) || Number(item.height) || 0;
  if (h > 0) {
    score += h * 10000;
  } else {
    const qMatch = String(meta.quality || '').match(/([0-9]{3,4})p/);
    if (qMatch) score += Number(qMatch[1]) * 10000;
  }
  return score;
}

export function filterAndDedupe(items, isYtTab) {
  const byVideoId = new Map();
  const result = [];

  for (const item of items) {
    if (!isYouTubeItem(item)) {
      result.push(item);
      continue;
    }

    const videoId = (item.ytMeta && item.ytMeta.videoId) || item.code || null;
    if (!videoId) {
      result.push(item);
      continue;
    }

    const key = `ytb:${videoId}`;
    const existing = byVideoId.get(key);

    if (existing) {
      if (!Array.isArray(existing.variants)) {
        existing.variants = [{
          url: existing.url,
          label: existing.label,
          kind: existing.kind,
          ytMeta: existing.ytMeta,
          score: getYtScore(existing),
        }];
      }

      if (!existing.variants.some((v) => v.url === item.url)) {
        if (item.url && !item.url.includes('sabr=1')) {
          existing.variants.push({
            url: item.url,
            label: item.label,
            kind: item.kind,
            ytMeta: item.ytMeta,
            score: getYtScore(item),
          });
        }
      }

      existing.variants = existing.variants.filter((v) => v && v.url && !v.url.includes('sabr=1'));
      existing.variants.sort((a, b) => b.score - a.score);

      const best = existing.variants[0];
      if (best) {
        existing.url = best.url;
        existing.label = best.label || existing.label;
        if (best.kind) existing.kind = best.kind;
        if (best.ytMeta) existing.ytMeta = best.ytMeta;
      }

      if (item.isCurrent) existing.isCurrent = true;
      if (!existing.title && item.title) existing.title = item.title;
      existing.foundAt = Math.max(existing.foundAt || 0, item.foundAt || 0);
    } else {
      if (!Array.isArray(item.variants)) {
        item.variants = [{
          url: item.url,
          label: item.label,
          kind: item.kind,
          ytMeta: item.ytMeta,
          score: getYtScore(item),
        }];
      }
      item.variants = item.variants.filter((v) => v && v.url && !v.url.includes('sabr=1'));
      byVideoId.set(key, item);
      result.push(item);
    }
  }

  return result;
}

export function parseItemInfo(item) {
  if (!isYouTubeItem(item)) return null;

  const title = (item.ytMeta && item.ytMeta.title) || item.pageTitle || 'YouTube Video';

  const rawVariants = Array.isArray(item.variants) && item.variants.length > 0
    ? item.variants
    : [{ url: item.url, label: item.label, kind: item.kind, ytMeta: item.ytMeta }];

  const parsedVariants = [];
  const seenUrls = new Set();
  for (const v of rawVariants) {
    if (!v || !v.url || seenUrls.has(v.url) || v.url.includes('sabr=1')) continue;
    seenUrls.add(v.url);
    const m = v.ytMeta || item.ytMeta || {};
    const isAudio = !!m.isAudio;
    const isAdaptive = m.isAdaptive != null ? !!m.isAdaptive : (v.kind === 'yt-adaptive');
    const mimeType = m.mimeType || '';
    const contentLength = m.contentLength || v.contentLength || null;

    let q = m.quality;
    if (!q) {
      if (isAudio) q = 'Audio';
      else if (m.height > 0) q = `${m.height}p`;
      else if (!isAdaptive) q = 'MP4';
      else q = 'Adaptive';
    } else if (/^[0-9]+$/.test(q)) {
      q += 'p';
    }

    // Gắn nhãn rõ loại luồng: Audio (M4A/WebM) hoặc (Chỉ hình) cho adaptive video-only
    if (isAudio) {
      const audioExt = /audio\/mp4|mp4a/i.test(mimeType) ? 'M4A' : 'WebM';
      q = `Audio (${audioExt})`;
    } else if (isAdaptive && !/chỉ hình/i.test(q)) {
      q += ' (Chỉ hình)';
    }
    if (m.isLive && !q.includes('Live')) q += ' • Live';

    const score = getYtScore({ ...v, kind: v.kind || (isAdaptive ? 'yt-adaptive' : 'file'), ytMeta: m });
    parsedVariants.push({
      url: v.url,
      quality: q,
      label: v.label || m.label || `YT ${q}`,
      score,
      contentLength,
      isAdaptive,
      isAudio,
      mimeType,
      ytMeta: { ...m, quality: q, isAdaptive, isAudio, mimeType, contentLength },
    });
  }

  parsedVariants.sort((a, b) => b.score - a.score);

  // Khử trùng lặp nhiều codec cùng chất lượng, giữ bản điểm cao nhất (ưu tiên MP4)
  const variants = [];
  const seenQuality = new Set();
  for (const v of parsedVariants) {
    const qKey = v.isAudio ? 'audio' : `${v.isAdaptive ? 'adp' : 'prg'}:${v.quality.toLowerCase()}`;
    if (seenQuality.has(qKey)) continue;
    seenQuality.add(qKey);
    variants.push(v);
  }

  const quality = variants[0] ? variants[0].quality : 'HD';

  const videoId = (item.ytMeta && item.ytMeta.videoId) || item.code || null;
  const author = (item.ytMeta && (item.ytMeta.author || item.ytMeta.channelTitle)) || null;
  const duration = (item.ytMeta && (item.ytMeta.lengthSeconds || item.ytMeta.duration)) || null;
  const thumbnail = videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : (item.poster || null);
  const isLive = !!(item.ytMeta && item.ytMeta.isLive);

  return {
    matched: true,
    platform: 'youtube',
    platformName: 'YouTube',
    title,
    quality,
    variants,
    videoId,
    author,
    duration,
    thumbnail,
    isLive,
  };
}
