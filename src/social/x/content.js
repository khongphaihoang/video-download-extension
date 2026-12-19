/**
 * src/social/x/content.js — Logic X (Twitter) content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  const seenNodes = new WeakSet();

  function isXPage() {
    return /(^|\.)(x\.com|twitter\.com)$/i.test(location.hostname);
  }

  function matchVideoCode(href) {
    if (!href) return null;
    const match = href.match(/\/(?:status|statuses)\/([0-9]{5,25})/i);
    return match ? match[1] : null;
  }

  function unescapeJson(s) {
    if (typeof s !== 'string') return '';
    return s
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\\//g, '/')
      .replace(/\\\\/g, '\\')
      .replace(/&amp;/g, '&')
      .trim();
  }

  window.__VG_CONTENT_MODULES__.x = {
    name: 'x',

    isPage: isXPage,
    matchPage: isXPage,

    matchVideoCode,

    isCandidate(url, host, source, extra) {
      if (!isXPage()) return false;

      // 1. Loại bỏ telemetry, ads, analytics
      if (/(^|\.)(analytics|ads-api|p|log)\.(twitter|x)\.com$/i.test(host)) return false;
      if (/\/(?:1\.1\/jot|i\/jot|jot\/|badge_count|attribution_event)/i.test(url)) return false;

      // 2. Loại bỏ ảnh
      if (/(^|\.)pbs\.twimg\.com$/i.test(host) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(url)) return false;
      if (/\.(jpe?g|png|gif|webp|avif|heic|svg|ico|css|js|json)(\?|#|$)/i.test(url)) return false;

      // 3. Nguồn trực tiếp từ inject hoặc JSON parser của X
      const isDirectXSource = [
        'x-json',
        'inject:x-graphql',
        'inject:x-single-post',
        'inject:x-fiber',
        'inject:x-id-match',
        'inject:x-response',
      ].includes(source);

      if (isDirectXSource) {
        return true;
      }

      // 4. Host video của X: video.twimg.com
      const isVideoCdn = /(^|\.)video\.twimg\.com$/i.test(host);
      const hasVideoPath = /\/(?:ext_tw_video|amplify_video|tweet_video|dce\/gfeed)/i.test(url)
        || /\.(mp4|m4v|webm|mov|m3u8)(\?|#|$)/i.test(url);

      const isXSource = source === 'video-tag' || source === 'source-tag' || source === 'video-play'
        || source === 'video-playing' || source === 'video-click'
        || source === 'inject:fetch' || source === 'inject:xhr'
        || source === 'inject:media-src' || source === 'inject:video-src'
        || source === 'network' || source === 'network-media';

      return isVideoCdn && hasVideoPath && isXSource;
    },

    isRejected(url, FILE_RE) {
      let host = '';
      try {
        host = new URL(url).hostname;
      } catch { /* bỏ qua URL không hợp lệ */ }

      if (host && /(^|\.)(analytics|ads-api|p|log)\.(twitter|x)\.com$/i.test(host)) {
        return { reject: true, reason: 'X Telemetry/Analytics' };
      }
      if (host && /(^|\.)pbs\.twimg\.com$/i.test(host) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(url)) {
        return { reject: true, reason: 'Ảnh pbs.twimg.com (không phải video)' };
      }
      if (/\.(jpe?g|png|gif|webp|avif|heic|svg|ico)(\?|#|$)/i.test(url)) {
        return { reject: true, reason: 'Ảnh/Asset không phải video' };
      }
      return null;
    },

    scanScripts(s, addFn, bumpStat) {
      if (!isXPage()) return;
      if (seenNodes.has(s)) return;
      seenNodes.add(s);

      const t = s.textContent;
      if (!t || t.length < 60) return;

      if (!t.includes('video.twimg.com') && !t.includes('video_info') && !t.includes('ext_tw_video')) return;

      const currentTweetId = matchVideoCode(location.href);

      // Quét regex tìm các link video MP4 trên video.twimg.com
      const re = /https:\/\/video\.twimg\.com\/[^\s"'\\]+\.mp4[^\s"'\\]*/g;
      let m;
      while ((m = re.exec(t)) !== null) {
        const url = unescapeJson(m[0]);
        if (/^https?:\/\/video\.twimg\.com/i.test(url)) {
          // Chỉ gắn isCurrent/code nếu chính nội dung script chứa ID tweet hiện tại
          const isCurrent = !!(currentTweetId && t.includes(currentTweetId));
          if (addFn(url, 'x-json', {
            label: isCurrent ? 'Đang xem' : 'X Video (MP4)',
            isCurrent,
            code: isCurrent ? currentTweetId : null,
            pageUrl: location.href,
          })) {
            if (bumpStat) bumpStat('dom');
          }
        }
      }
    },

    scanDeep(root, addFn, bumpStat) {
      if (!isXPage() || !root) return;

      // Quét các thẻ video trong DOM của X
      const videos = root.querySelectorAll('video');
      videos.forEach((v) => {
        const src = v.currentSrc || v.src;
        if (src && /^https?:\/\/video\.twimg\.com/i.test(src) && !src.startsWith('blob:')) {
          const article = v.closest('article[data-testid="tweet"], div[data-testid="cellInnerDiv"], article');
          let title = null;
          let author = null;
          let tweetId = null;

          if (article) {
            const link = article.querySelector('a[href*="/status/"]');
            if (link && link.href) tweetId = matchVideoCode(link.href);

            const textEl = article.querySelector('div[data-testid="tweetText"]');
            if (textEl && textEl.textContent.trim()) {
              title = textEl.textContent.trim().replace(/https?:\/\/t\.co\/[A-Za-z0-9]+\s*$/g, '').trim();
            }

            const userEl = article.querySelector('div[data-testid="User-Name"]');
            if (userEl && userEl.textContent.trim()) {
              author = userEl.textContent.trim().replace(/\s+/g, ' ');
            }
          }

          if (!tweetId) tweetId = matchVideoCode(location.href);

          if (addFn(src, 'video-tag', {
            label: 'X Video (MP4)',
            isCurrent: true,
            code: tweetId,
            title,
            author,
            poster: v.poster || null,
            pageUrl: tweetId ? `https://x.com/i/status/${tweetId}` : location.href,
          })) {
            if (bumpStat) bumpStat('dom');
          }
        }
      });
    },

    onVideoPlay(videoEl, activeContext) {
      if (!videoEl || !isXPage()) return;
      const src = videoEl.currentSrc || videoEl.src;
      if (src && /^https?:\/\/video\.twimg\.com/i.test(src) && !src.startsWith('blob:')) {
        activeContext.isCurrent = true;
      }
    },
  };
})();
