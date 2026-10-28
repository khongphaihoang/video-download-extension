/**
 * src/social/vimeo/content.js — Logic Vimeo content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  function isVimeoContext() {
    return /(^|\.)(vimeo\.com|player\.vimeo\.com)$/i.test(location.hostname)
      || document.querySelector('iframe[src*="player.vimeo.com"]') !== null;
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/vimeo\.com\/(?:video\/)?([0-9]{6,12})/i);
    return match ? match[1] : null;
  }

  window.__VG_CONTENT_MODULES__.vimeo = {
    name: 'vimeo',

    isPage: isVimeoContext,
    matchPage: isVimeoContext,
    matchVideoCode,

    isCandidate(url, host, source) {
      if (/(^|\.)(vimeocdn\.com|vod-progressive\.akamaized\.net|vod-adaptive-ak\.vimeocdn\.com)$/i.test(host)) {
        return true;
      }
      if (source && source.startsWith('inject:vimeo-')) return true;
      return false;
    },

    scanDeep(root, addFn, bumpStat) {
      // Quét thẻ video Vimeo trực tiếp hoặc iframe embed
      const videos = root.querySelectorAll('video');
      videos.forEach((v) => {
        const src = v.currentSrc || v.src;
        if (src && /(?:vimeocdn\.com|vod-progressive\.akamaized\.net)/i.test(src) && !src.startsWith('blob:')) {
          const vimeoId = matchVideoCode(location.href);
          const title = document.querySelector('h1')?.textContent?.trim() || document.title;
          if (addFn(src, 'video-tag', {
            label: 'Vimeo Video',
            isCurrent: true,
            code: vimeoId,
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
      if (src && /(?:vimeocdn\.com|vod-progressive\.akamaized\.net)/i.test(src)) {
        activeContext.isCurrent = true;
      }
    },
  };
})();
