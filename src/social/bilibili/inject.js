/**
 * src/social/bilibili/inject.js — Logic Bilibili inject script (chạy trong MAIN world).
 */

(() => {
  'use strict';

  window.__VG_INJECT_MODULES__ = window.__VG_INJECT_MODULES__ || {};

  function isBilibiliPage() {
    return /(^|\.)(bilibili\.com|b23\.tv)$/i.test(location.hostname);
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/(BV[a-zA-Z0-9]{10})/i) || href.match(/(av[0-9]+)/i);
    return match ? match[1] : null;
  }

  const QUALITY_MAP = {
    127: '8K Ultra HD',
    120: '4K Ultra HD',
    116: '1080P 60fps',
    80: 'Full HD 1080p',
    64: 'HD 720p',
    32: 'SD 480p',
    16: 'SD 360p',
  };

  function parsePlayInfo(playinfo, ctx) {
    if (!playinfo || typeof playinfo !== 'object') return;
    const data = playinfo.data || playinfo.result || playinfo;
    const variants = [];

    // 1. DASH streams
    if (data.dash && Array.isArray(data.dash.video)) {
      for (const v of data.dash.video) {
        const streamUrl = v.baseUrl || v.base_url || (v.backupUrl && v.backupUrl[0]);
        if (!streamUrl) continue;
        const qId = v.id;
        const qName = QUALITY_MAP[qId] || (v.height ? `${v.height}p` : 'HD MP4');
        const score = (v.height || qId || 64) * 1000 + (v.frameRate ? parseInt(v.frameRate, 10) : 30);

        variants.push({
          url: streamUrl,
          quality: qName,
          width: v.width || null,
          height: v.height || null,
          score,
        });
      }
    }

    // 2. Direct durl streams (FLV / MP4 progressive)
    if (data.durl && Array.isArray(data.durl)) {
      for (const d of data.durl) {
        if (!d || !d.url) continue;
        variants.push({
          url: d.url,
          quality: 'Direct MP4',
          score: 800000,
        });
      }
    }

    variants.sort((a, b) => b.score - a.score);

    if (variants.length > 0) {
      const best = variants[0];
      const bvid = matchVideoCode(location.href);
      const title = document.querySelector('h1.video-title, h1')?.textContent?.trim()
        || window.__INITIAL_STATE__?.videoData?.title
        || document.title;
      const poster = window.__INITIAL_STATE__?.videoData?.pic || null;

      ctx.report(best.url, 'bilibili-playinfo', {
        isCurrent: true,
        label: best.quality,
        code: bvid,
        title,
        poster,
        variants,
        pageUrl: location.href,
      });
    }
  }

  window.__VG_INJECT_MODULES__.bilibili = {
    name: 'bilibili',

    init(ctx) {
      if (!isBilibiliPage()) return;
      try {
        if (typeof window.__playinfo__ === 'object') {
          parsePlayInfo(window.__playinfo__, ctx);
        }
      } catch { /* ignore */ }
    },

    isCandidate(url, host) {
      if (!isBilibiliPage()) return { isVideo: false };
      if (/(^|\.)(bilivideo\.com|bilivideo\.cn)$/i.test(host)) {
        return { isVideo: true, allow: true };
      }
      return { isVideo: false };
    },

    isApiRequest(url) {
      if (typeof url !== 'string') return false;
      return /api\.bilibili\.com\/x\/player\/wbi\/playurl/i.test(url)
        || /api\.bilibili\.com\/x\/player\/playurl/i.test(url);
    },

    scanResponse(text, ctx) {
      if (!isBilibiliPage() || !text || text.length < 50) return;
      if (!text.includes('dash') && !text.includes('durl') && !text.includes('bilivideo')) return;
      try {
        const parsed = JSON.parse(text);
        if (parsed.data || parsed.result) {
          parsePlayInfo(parsed, ctx);
        }
      } catch { /* ignore */ }
    },

    matchVideoCode,
  };
})();
