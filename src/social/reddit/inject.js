/**
 * src/social/reddit/inject.js — Logic Reddit inject script (chạy trong MAIN world).
 */

(() => {
  'use strict';

  window.__VG_INJECT_MODULES__ = window.__VG_INJECT_MODULES__ || {};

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

  function extractRedditVariants(baseUrl, maxH) {
    const variants = [];
    if (!baseUrl) return variants;
    // Bỏ qua query params nếu có
    const cleanBase = baseUrl.split('?')[0].replace(/DASH_[0-9]+.*$/i, '');
    const standardHeights = [1080, 720, 480, 360, 240];

    for (const h of standardHeights) {
      if (maxH && h > maxH) continue;
      variants.push({
        url: `${cleanBase}DASH_${h}.mp4`,
        quality: `${h}p`,
        height: h,
        score: h * 1000,
      });
    }
    return variants;
  }

  window.__VG_INJECT_MODULES__.reddit = {
    name: 'reddit',

    init(ctx) {
      if (!isRedditPage()) return;
    },

    isCandidate(url, host, via) {
      if (!isRedditPage()) return { isVideo: false };
      if (/(^|\.)(v\.redd\.it|packaged-media\.redd\.it)$/i.test(host)) {
        return { isVideo: true, allow: true };
      }
      return { isVideo: false };
    },

    isApiRequest(url) {
      if (!isRedditPage() || typeof url !== 'string') return false;
      return /\/comments\/[a-z0-9]+\.json/i.test(url) || /\/graphql/i.test(url);
    },

    scanResponse(text, ctx) {
      if (!isRedditPage() || !text || text.length < 50) return;
      if (!text.includes('reddit_video') && !text.includes('v.redd.it') && !text.includes('playbackMp4Url')) return;

      const targetPostId = matchVideoCode(location.href);

      if (ctx.eachResponseObject) {
        ctx.eachResponseObject(text, (node) => {
          if (!node || typeof node !== 'object') return;

          let rVideo = node.reddit_video || node.media?.reddit_video || node.secure_media?.reddit_video;
          if (rVideo && rVideo.fallback_url) {
            const fallbackUrl = rVideo.fallback_url;
            const h = rVideo.height || 720;
            const variants = extractRedditVariants(fallbackUrl, h);
            const title = node.title || document.title;
            const postId = node.id || targetPostId;

            ctx.report(fallbackUrl, 'reddit-api', {
              isCurrent: true,
              label: `${h}p`,
              code: postId,
              title,
              duration: rVideo.duration || null,
              variants: variants.length > 0 ? variants : undefined,
              pageUrl: location.href,
            });
          }
        });
      }
    },

    matchVideoCode,
  };
})();
