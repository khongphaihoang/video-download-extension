/**
 * src/social/dailymotion/content.js — Logic Dailymotion content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  function isDailymotionContext() {
    return /(^|\.)(dailymotion\.com|geo\.dailymotion\.com)$/i.test(location.hostname)
      || document.querySelector('iframe[src*="dailymotion.com"]') !== null;
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/dailymotion\.com\/video\/([a-zA-Z0-9]+)/i)
      || href.match(/geo\.dailymotion\.com\/player\/.*video=([a-zA-Z0-9]+)/i)
      || href.match(/\/([k|x][a-zA-Z0-9]{6})/);
    return match ? match[1] : null;
  }

  window.__VG_CONTENT_MODULES__.dailymotion = {
    name: 'dailymotion',

    isPage: isDailymotionContext,
    matchPage: isDailymotionContext,
    matchVideoCode,

    isCandidate(url, host, source) {
      if (/(^|\.)(dailymotion\.com|dmcdn\.net)$/i.test(host)) return true;
      if (source && source.startsWith('inject:dailymotion-')) return true;
      return false;
    },

    scanDeep(root, addFn, bumpStat) {
      const videos = root.querySelectorAll('video');
      videos.forEach((v) => {
        const src = v.currentSrc || v.src;
        if (src && /(?:dailymotion\.com|dmcdn\.net)/i.test(src) && !src.startsWith('blob:')) {
          const code = matchVideoCode(location.href);
          const title = document.querySelector('h1')?.textContent?.trim() || document.title;
          if (addFn(src, 'video-tag', {
            label: 'Dailymotion Video',
            isCurrent: true,
            code,
            title,
            poster: v.poster || null,
            pageUrl: location.href,
          })) {
            if (bumpStat) bumpStat('dom');
          }
        }
      });
    },

    onVideoPlay(videoEl, activeContext) {
      if (!videoEl) return;
      const src = videoEl.currentSrc || videoEl.src;
      if (src && /(?:dailymotion\.com|dmcdn\.net)/i.test(src)) {
        activeContext.isCurrent = true;
      }
    },
  };
})();
