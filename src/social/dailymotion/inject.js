/**
 * src/social/dailymotion/inject.js — Logic Dailymotion inject script (chạy trong MAIN world).
 */

(() => {
  'use strict';

  window.__VG_INJECT_MODULES__ = window.__VG_INJECT_MODULES__ || {};

  function isDailymotionContext() {
    return /(^|\.)(dailymotion\.com|geo\.dailymotion\.com)$/i.test(location.hostname)
      || document.querySelector('iframe[src*="dailymotion.com"]') !== null;
  }

  function parseDailymotionMeta(meta, ctx) {
    if (!meta || typeof meta !== 'object') return;
    const qualities = meta.qualities || {};
    const variants = [];

    for (const [qKey, streamList] of Object.entries(qualities)) {
      if (!Array.isArray(streamList)) continue;
      for (const item of streamList) {
        if (!item || !item.url) continue;
        const isMp4 = item.type === 'video/mp4' || /\.mp4(\?|#|$)/i.test(item.url);
        const h = parseInt(qKey, 10) || (isMp4 ? 720 : 0);
        const quality = h > 0 ? `${h}p` : 'HLS Stream';
        const score = (isMp4 ? 1000000 : 0) + h * 1000;

        variants.push({
          url: item.url,
          quality,
          height: h,
          score,
        });
      }
    }

    variants.sort((a, b) => b.score - a.score);

    if (variants.length > 0) {
      const best = variants[0];
      const videoId = meta.id || '';
      const title = meta.title || document.title;
      const poster = meta.posters?.['720'] || meta.posters?.['480'] || null;
      const duration = meta.duration || null;

      ctx.report(best.url, 'dailymotion-meta', {
        isCurrent: true,
        label: best.quality,
        code: videoId,
        title,
        poster,
        duration,
        variants,
        pageUrl: location.href,
      });
    }
  }

  window.__VG_INJECT_MODULES__.dailymotion = {
    name: 'dailymotion',

    init() {
      // Sẵn sàng nhận request
    },

    isCandidate(url, host) {
      if (/(^|\.)(dailymotion\.com|dmcdn\.net)$/i.test(host)) {
        return { isVideo: true, allow: true };
      }
      return { isVideo: false };
    },

    isApiRequest(url) {
      if (typeof url !== 'string') return false;
      return /dailymotion\.com\/player\/metadata\/video\//i.test(url);
    },

    scanResponse(text, ctx) {
      if (!text || text.length < 50) return;
      if (!text.includes('qualities') && !text.includes('dailymotion')) return;
      try {
        const parsed = JSON.parse(text);
        if (parsed.qualities) {
          parseDailymotionMeta(parsed, ctx);
        }
      } catch { /* ignore */ }
    },
  };
})();
