/**
 * src/social/bilibili/content.js — Logic Bilibili content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  function isBilibiliPage() {
    return /(^|\.)(bilibili\.com|b23\.tv)$/i.test(location.hostname);
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/(BV[a-zA-Z0-9]{10})/i) || href.match(/(av[0-9]+)/i);
    return match ? match[1] : null;
  }

  window.__VG_CONTENT_MODULES__.bilibili = {
    name: 'bilibili',

    isPage: isBilibiliPage,
    matchPage: isBilibiliPage,
    matchVideoCode,

    isCandidate(url, host, source) {
      if (!isBilibiliPage()) return false;
      if (/(^|\.)(bilivideo\.com|bilivideo\.cn)$/i.test(host)) return true;
      if (source && source.startsWith('inject:bilibili-')) return true;
      return false;
    },

    scanDeep(root, addFn, bumpStat) {
      if (!isBilibiliPage() || !root) return;

      const videos = root.querySelectorAll('video');
      videos.forEach((v) => {
        const src = v.currentSrc || v.src;
        if (src && /(?:bilivideo\.com|bilivideo\.cn)/i.test(src) && !src.startsWith('blob:')) {
          const bvid = matchVideoCode(location.href);
          const title = document.querySelector('h1.video-title, h1')?.textContent?.trim() || document.title;
          if (addFn(src, 'video-tag', {
            label: 'Bilibili Video',
            isCurrent: true,
            code: bvid,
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
      if (!videoEl || !isBilibiliPage()) return;
      activeContext.isCurrent = true;
    },
  };
})();
