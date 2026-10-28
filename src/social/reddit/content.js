/**
 * src/social/reddit/content.js — Logic Reddit content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  function isRedditPage() {
    return /(^|\.)reddit\.com$/i.test(location.hostname);
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/\/comments\/([a-z0-9]{5,10})/i)
      || href.match(/\/video\/([a-z0-9]{5,15})/i)
      || href.match(/v\.redd\.it\/([a-z0-9]{5,15})/i);
    return match ? match[1] : null;
  }

  window.__VG_CONTENT_MODULES__.reddit = {
    name: 'reddit',

    isPage: isRedditPage,
    matchPage: isRedditPage,
    matchVideoCode,

    isCandidate(url, host, source) {
      if (!isRedditPage()) return false;
      if (/(^|\.)(v\.redd\.it|packaged-media\.redd\.it)$/i.test(host)) return true;
      if (source && source.startsWith('inject:reddit-')) return true;
      return false;
    },

    isRejected(url) {
      if (/(^|\.)(preview\.redd\.it|external-preview\.redd\.it|styles\.redditmedia\.com)$/i.test(url)
        && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(url)) {
        return { reject: true, reason: 'Ảnh preview Reddit' };
      }
      return null;
    },

    scanDeep(root, addFn, bumpStat) {
      if (!isRedditPage() || !root) return;

      // 1. Quét shreddit-player (giao diện mới của Reddit)
      const players = root.querySelectorAll('shreddit-player, shreddit-player-2');
      players.forEach((p) => {
        const src = p.getAttribute('src') || p.getAttribute('stream-url');
        const packagedMedia = p.getAttribute('packaged-media-json');
        let directUrl = src;

        if (packagedMedia) {
          try {
            const data = JSON.parse(packagedMedia);
            if (data.playbackMp4Url) directUrl = data.playbackMp4Url;
          } catch { /* ignore */ }
        }

        if (directUrl && /^https?:\/\//i.test(directUrl)) {
          const post = p.closest('shreddit-post, article') || document;
          const title = post.getAttribute('post-title')
            || post.querySelector('h1[slot="title"], h1')?.textContent?.trim()
            || document.title;
          const code = post.getAttribute('id') || matchVideoCode(location.href);

          if (addFn(directUrl, 'reddit-player', {
            label: 'Reddit Video',
            isCurrent: true,
            code,
            title,
            poster: p.getAttribute('poster') || null,
            pageUrl: location.href,
          })) {
            if (bumpStat) bumpStat('dom');
          }
        }
      });

      // 2. Quét thẻ video trực tiếp
      const videos = root.querySelectorAll('video');
      videos.forEach((v) => {
        const src = v.currentSrc || v.src;
        if (src && /(?:v\.redd\.it|packaged-media\.redd\.it)/i.test(src) && !src.startsWith('blob:')) {
          const title = document.querySelector('h1')?.textContent?.trim() || document.title;
          const code = matchVideoCode(location.href);
          if (addFn(src, 'video-tag', {
            label: 'Reddit Video',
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
      if (!videoEl || !isRedditPage()) return;
      activeContext.isCurrent = true;
    },
  };
})();
