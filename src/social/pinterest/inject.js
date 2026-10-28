/**
 * src/social/pinterest/inject.js — Logic Pinterest inject script (chạy trong MAIN world).
 */

(() => {
  'use strict';

  window.__VG_INJECT_MODULES__ = window.__VG_INJECT_MODULES__ || {};

  function isPinterestPage() {
    return /(^|\.)pinterest\.(com|co\.uk|fr|de|ca|jp|es|it)$/i.test(location.hostname);
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/\/pin\/([0-9]{15,25})/i) || href.match(/\/pin\/[a-zA-Z0-9_-]+--([0-9]{15,25})/i);
    return match ? match[1] : null;
  }

  function parseVideoList(videoList) {
    const variants = [];
    if (!videoList || typeof videoList !== 'object') return variants;

    for (const [key, val] of Object.entries(videoList)) {
      if (!val || !val.url) continue;
      const url = val.url;
      const isMp4 = /\.mp4(\?|#|$)/i.test(url);
      const w = val.width || null;
      const h = val.height || null;
      let quality = key.replace(/^V_/, '');
      if (h) quality = `${h}p`;

      const score = (isMp4 ? 1000000 : 0) + (h ? h * 1000 : 0);
      variants.push({
        url,
        quality,
        width: w,
        height: h,
        score,
      });
    }

    variants.sort((a, b) => b.score - a.score);
    return variants;
  }

  function scanData(data, ctx) {
    if (!data || typeof data !== 'object') return;
    const targetPinId = matchVideoCode(location.href);

    if (ctx.eachResponseObject) {
      ctx.eachResponseObject(JSON.stringify(data), (node) => {
        if (!node || typeof node !== 'object') return;

        const videoList = node.videos?.video_list || node.story_pin_data?.pages?.[0]?.blocks?.[0]?.video?.video_list;
        if (videoList) {
          const variants = parseVideoList(videoList);
          if (variants.length > 0) {
            const best = variants[0];
            const pinId = node.id || targetPinId;
            const title = node.title || node.grid_title || document.title;
            const poster = node.images?.orig?.url || null;

            ctx.report(best.url, 'pinterest-api', {
              isCurrent: true,
              label: best.quality,
              code: pinId,
              title,
              poster,
              variants,
              pageUrl: location.href,
            });
          }
        }
      });
    }
  }

  window.__VG_INJECT_MODULES__.pinterest = {
    name: 'pinterest',

    init(ctx) {
      if (!isPinterestPage()) return;
      try {
        const pwsScript = document.getElementById('__PWS_DATA__');
        if (pwsScript && pwsScript.textContent) {
          const data = JSON.parse(pwsScript.textContent);
          scanData(data, ctx);
        }
      } catch { /* ignore */ }
    },

    isCandidate(url, host) {
      if (!isPinterestPage()) return { isVideo: false };
      if (/(^|\.)(v\.pinimg\.com|videos\.pinimg\.com)$/i.test(host)) {
        return { isVideo: true, allow: true };
      }
      return { isVideo: false };
    },

    isApiRequest(url) {
      if (!isPinterestPage() || typeof url !== 'string') return false;
      return /resource\/PinResource\/get/i.test(url) || /resource\/VisualLiveSearchResource/i.test(url);
    },

    scanResponse(text, ctx) {
      if (!isPinterestPage() || !text || text.length < 50) return;
      if (!text.includes('video_list') && !text.includes('v.pinimg.com')) return;
      try {
        const parsed = JSON.parse(text);
        scanData(parsed, ctx);
      } catch { /* ignore */ }
    },

    matchVideoCode,
  };
})();
