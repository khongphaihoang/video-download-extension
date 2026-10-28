/**
 * src/social/pinterest/content.js — Logic Pinterest content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  function isPinterestPage() {
    return /(^|\.)pinterest\.(com|co\.uk|fr|de|ca|jp|es|it)$/i.test(location.hostname);
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/\/pin\/([0-9]{15,25})/i) || href.match(/\/pin\/[a-zA-Z0-9_-]+--([0-9]{15,25})/i);
    return match ? match[1] : null;
  }

  window.__VG_CONTENT_MODULES__.pinterest = {
    name: 'pinterest',

    isPage: isPinterestPage,
    matchPage: isPinterestPage,
    matchVideoCode,

    isCandidate(url, host, source) {
      if (!isPinterestPage()) return false;
      if (/(^|\.)(v\.pinimg\.com|videos\.pinimg\.com)$/i.test(host)) return true;
      if (source && source.startsWith('inject:pinterest-')) return true;
      return false;
    },

    isRejected(url) {
      if (/(^|\.)i\.pinimg\.com$/i.test(url) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(url)) {
        return { reject: true, reason: 'Ảnh Pinterest' };
      }
      return null;
    },

    scanDeep(root, addFn, bumpStat) {
      if (!isPinterestPage() || !root) return;

      const videos = root.querySelectorAll('video');
      videos.forEach((v) => {
        const src = v.currentSrc || v.src;
        if (src && /(?:v\.pinimg\.com|videos\.pinimg\.com)/i.test(src) && !src.startsWith('blob:')) {
          const pinId = matchVideoCode(location.href);
          const title = document.querySelector('h1')?.textContent?.trim() || document.title;
          if (addFn(src, 'video-tag', {
            label: 'Pinterest Video',
            isCurrent: true,
            code: pinId,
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
      if (!videoEl || !isPinterestPage()) return;
      activeContext.isCurrent = true;
    },
  };
})();
