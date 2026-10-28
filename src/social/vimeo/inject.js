/**
 * src/social/vimeo/inject.js — Logic Vimeo inject script (chạy trong MAIN world).
 */

(() => {
  'use strict';

  window.__VG_INJECT_MODULES__ = window.__VG_INJECT_MODULES__ || {};

  function isVimeoContext() {
    return /(^|\.)(vimeo\.com|player\.vimeo\.com)$/i.test(location.hostname)
      || document.querySelector('iframe[src*="player.vimeo.com"]') !== null;
  }

  function parseVimeoConfig(config, ctx) {
    if (!config || typeof config !== 'object') return;
    const video = config.video || {};
    const request = config.request || {};
    const files = request.files || {};
    const progressive = files.progressive || [];

    const variants = [];
    for (const file of progressive) {
      if (!file || !file.url) continue;
      const h = file.height || (file.profile ? parseInt(file.profile, 10) : 720);
      const quality = `${h}p`;
      const score = h * 1000 + (file.fps || 30);
      variants.push({
        url: file.url,
        quality,
        width: file.width || null,
        height: h,
        score,
      });
    }

    variants.sort((a, b) => b.score - a.score);

    if (variants.length > 0) {
      const best = variants[0];
      const videoId = String(video.id || config.clip_id || '');
      const title = video.title || document.title;
      const poster = video.thumbs?.base || video.thumbs?.['640'] || video.poster || null;
      const duration = video.duration || null;

      ctx.report(best.url, 'vimeo-config', {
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

  window.__VG_INJECT_MODULES__.vimeo = {
    name: 'vimeo',

    init(ctx) {
      if (!isVimeoContext()) return;
      try {
        if (typeof window.playerConfig === 'object') {
          parseVimeoConfig(window.playerConfig, ctx);
        }
      } catch { /* ignore */ }
    },

    isCandidate(url, host) {
      if (/(^|\.)(vimeocdn\.com|vod-progressive\.akamaized\.net|vod-adaptive-ak\.vimeocdn\.com)$/i.test(host)) {
        return { isVideo: true, allow: true };
      }
      return { isVideo: false };
    },

    isApiRequest(url) {
      if (typeof url !== 'string') return false;
      return /player\.vimeo\.com\/video\/[0-9]+\/config/i.test(url);
    },

    scanResponse(text, ctx) {
      if (!text || text.length < 50) return;
      if (!text.includes('progressive') && !text.includes('vimeo')) return;
      try {
        const parsed = JSON.parse(text);
        if (parsed.request?.files?.progressive) {
          parseVimeoConfig(parsed, ctx);
        }
      } catch { /* ignore */ }
    },
  };
})();
