/**
 * src/social/x/inject.js — Logic inject cho X (Twitter) (chạy trong MAIN world).
 */

(() => {
  'use strict';

  window.__VG_INJECT_MODULES__ = window.__VG_INJECT_MODULES__ || {};

  const postMap = new Map();
  const urlToPostMap = new Map();
  const postKey = (code) => `x:${code}`;

  function isXPage() {
    return /(^|\.)(x\.com|twitter\.com)$/i.test(location.hostname);
  }

  function xTweetIdFromUrl(raw) {
    if (!raw) return null;
    try {
      const u = new URL(raw, location.href);
      if (!/(^|\.)(x\.com|twitter\.com)$/i.test(u.hostname)) return null;
      const match = u.pathname.match(/\/(?:status|statuses)\/([0-9]{5,25})/i);
      return match ? match[1] : null;
    } catch {
      const match = String(raw).match(/\/(?:status|statuses)\/([0-9]{5,25})/i);
      return match ? match[1] : null;
    }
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

  /**
   * Phân tích các variants từ video_info của Twitter
   */
  function extractVariantsFromVideoInfo(videoInfo) {
    const variants = [];
    if (!videoInfo || !Array.isArray(videoInfo.variants)) return variants;

    for (const v of videoInfo.variants) {
      if (!v || !v.url) continue;
      const cleanUrl = unescapeJson(v.url);

      const isMp4 = v.content_type === 'video/mp4' || /\.mp4(\?|#|$)/i.test(cleanUrl);
      const isM3u8 = v.content_type === 'application/x-mpegURL' || /\.m3u8(\?|#|$)/i.test(cleanUrl);

      if (!isMp4 && !isM3u8) continue;

      const bitrate = Number(v.bitrate) || 0;
      let width = null;
      let height = null;

      // Trích xuất kích thước từ URL nếu có: ví dụ /vid/avc1/1280x720/... hoặc /vid/640x360/...
      const dimMatch = cleanUrl.match(/\/(?:vid\/(?:[a-zA-Z0-9_]+\/)?|pu\/vid\/)([0-9]{3,4})x([0-9]{3,4})/i)
        || cleanUrl.match(/([0-9]{3,4})x([0-9]{3,4})/);
      if (dimMatch) {
        width = Number(dimMatch[1]);
        height = Number(dimMatch[2]);
      }

      let quality = 'MP4';
      if (height) {
        const h = Math.min(width || height, height);
        quality = h >= 1080 ? 'Full HD 1080p' : h >= 720 ? 'HD 720p' : h >= 480 ? 'SD 480p' : `${h}p`;
      } else if (bitrate >= 2000000) {
        quality = 'Full HD 1080p';
      } else if (bitrate >= 1000000) {
        quality = 'HD 720p';
      } else if (bitrate >= 500000) {
        quality = 'SD 480p';
      } else if (bitrate > 0) {
        quality = 'SD 360p';
      } else if (isM3u8) {
        quality = 'HLS Stream';
      }

      // MP4 có bitrate cao hơn được ưu tiên điểm cao hơn
      const score = (isMp4 ? 10000000 : 0) + (height ? height * 10000 : 0) + bitrate;

      variants.push({
        url: cleanUrl,
        contentType: v.content_type,
        bitrate,
        width,
        height,
        quality,
        score,
      });
    }

    variants.sort((a, b) => b.score - a.score);
    return variants;
  }

  function recordPostVideo(code, bestUrl, extra) {
    if (!code || typeof bestUrl !== 'string') return;
    const cleanUrl = unescapeJson(bestUrl);
    if (!/^https?:\/\//i.test(cleanUrl)) return;

    const key = postKey(code);
    const previous = postMap.get(key);

    const mergedVariants = extra?.variants || previous?.variants || [];
    const entry = {
      code: String(code),
      url: cleanUrl,
      variants: mergedVariants,
      title: (extra && extra.title) || (previous && previous.title) || null,
      author: (extra && extra.author) || (previous && previous.author) || null,
      poster: (extra && extra.poster) || (previous && previous.poster) || null,
      duration: (extra && extra.duration) || (previous && previous.duration) || null,
    };

    postMap.set(key, entry);

    urlToPostMap.set(cleanUrl, {
      code: String(code),
      title: entry.title,
      author: entry.author,
      poster: entry.poster,
    });

    for (const v of mergedVariants) {
      if (v.url) {
        urlToPostMap.set(v.url, {
          code: String(code),
          title: entry.title,
          author: entry.author,
          poster: entry.poster,
        });
      }
    }
  }

  function isXApiRequest(url) {
    if (typeof url !== 'string') return false;
    try {
      const u = new URL(url, location.href);
      if (!/(^|\.)(x\.com|twitter\.com)$/i.test(u.hostname)) return false;
      return /\/(?:graphql|i\/api\/graphql|api\/1\.1|api\/2)\//i.test(u.pathname)
        || /(?:TweetDetail|UserTweets|HomeTimeline|HomeLatestTimeline|SearchTimeline|TweetResultByRestId)/i.test(u.pathname + u.search);
    } catch { /* ignore */ }
    return false;
  }

  /**
   * Quét và trích xuất thông tin video từ một node JSON tweet của X
   */
  function scanNodeForTweetVideos(node, targetTweetId, ctx, seenVideoInfos) {
    if (!node || typeof node !== 'object') return;

    // Chỉ nhận node tweet cha (tránh xử lý lặp node con media.video_info gây nhầm mediaId thành tweetId)
    let tweetObj = null;
    let legacyObj = null;

    if (node.tweet && typeof node.tweet === 'object' && node.tweet.legacy) {
      tweetObj = node.tweet;
      legacyObj = node.tweet.legacy;
    } else if (node.legacy && typeof node.legacy === 'object') {
      tweetObj = node;
      legacyObj = node.legacy;
    } else if (node.extended_entities && Array.isArray(node.extended_entities.media)) {
      tweetObj = node;
      legacyObj = node;
    }

    if (!tweetObj || !legacyObj) return;

    const mediaList = legacyObj?.extended_entities?.media || tweetObj?.extended_entities?.media;
    if (!Array.isArray(mediaList) || mediaList.length === 0) return;

    const videoMediaList = mediaList.filter((m) => m && m.video_info);
    if (videoMediaList.length === 0) return;

    // Trích xuất metadata bài viết
    const tweetId = legacyObj?.id_str || tweetObj?.rest_id || node?.id_str || node?.rest_id;
    const normalizedId = tweetId ? String(tweetId) : null;

    let fullText = legacyObj?.full_text || tweetObj?.full_text || node?.full_text || legacyObj?.text || null;
    if (fullText) {
      // Xoá link t.co ở cuối bài viết
      fullText = fullText.replace(/https?:\/\/t\.co\/[A-Za-z0-9]+\s*$/g, '').trim();
    }

    // Tác giả
    let author = null;
    const userRes = tweetObj?.core?.user_results?.result || node?.core?.user_results?.result;
    if (userRes) {
      const name = userRes.legacy?.name || userRes.core?.name;
      const screenName = userRes.legacy?.screen_name || userRes.core?.screen_name;
      if (name && screenName) author = `${name} (@${screenName})`;
      else if (name) author = name;
      else if (screenName) author = `@${screenName}`;
    }

    const hasMultipleVideos = videoMediaList.length > 1;
    videoMediaList.forEach((m, idx) => {
      // Đánh dấu video_info đã xử lý ở node tweet cha (có đầy đủ author/title) để bỏ qua ở node legacy con
      if (seenVideoInfos && seenVideoInfos.has(m.video_info)) return;
      if (seenVideoInfos) seenVideoInfos.add(m.video_info);

      const type = m.type; // 'video' hoặc 'animated_gif'
      const poster = m.media_url_https || m.media_url || null;
      const duration = m.video_info.duration_millis ? m.video_info.duration_millis / 1000 : null;

      const variants = extractVariantsFromVideoInfo(m.video_info);
      if (variants.length === 0) return;

      const bestVariant = variants[0];
      // Tách mã từng video khi một tweet chứa nhiều video để không ghi đè lẫn nhau
      const videoCode = hasMultipleVideos && normalizedId
        ? `${normalizedId}_${m.id_str || idx}`
        : (normalizedId || m.id_str);

      recordPostVideo(videoCode, bestVariant.url, {
        variants,
        title: fullText,
        author,
        poster,
        duration,
      });
      // Lưu thêm video đầu tiên theo tweetId gốc để resolve đúng khi mở URL /status/<tweetId>
      if (hasMultipleVideos && normalizedId && idx === 0 && !postMap.has(postKey(normalizedId))) {
        recordPostVideo(normalizedId, bestVariant.url, {
          variants,
          title: fullText,
          author,
          poster,
          duration,
        });
      }

      const isCurrent = !!(targetTweetId && normalizedId && String(normalizedId) === String(targetTweetId) && (!hasMultipleVideos || idx === 0));

      ctx.report(bestVariant.url, 'x-graphql', {
        isCurrent,
        label: isCurrent ? 'Đang xem' : (type === 'animated_gif' ? 'GIF (MP4)' : bestVariant.quality),
        code: videoCode,
        title: fullText,
        author,
        poster,
        duration,
        variants,
        pageUrl: normalizedId ? `https://x.com/i/status/${normalizedId}` : location.href,
      });
    });
  }

  function scanDataTree(root, targetTweetId, ctx) {
    if (!root || typeof root !== 'object') return;
    const visited = new WeakSet();
    const seenVideoInfos = new WeakSet();
    const stack = [root];

    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || typeof current !== 'object' || visited.has(current)) continue;
      visited.add(current);

      scanNodeForTweetVideos(current, targetTweetId, ctx, seenVideoInfos);

      if (Array.isArray(current)) {
        for (let i = 0; i < current.length; i++) {
          if (current[i] && typeof current[i] === 'object') stack.push(current[i]);
        }
      } else {
        for (const val of Object.values(current)) {
          if (val && typeof val === 'object') stack.push(val);
        }
      }
    }
  }

  function scanPageData(ctx) {
    if (!isXPage()) return;
    const targetTweetId = xTweetIdFromUrl(location.href);

    // 1. Quét biến toàn cục __INITIAL_STATE__ hoặc __NEXT_DATA__ nếu có
    try {
      if (typeof window.__INITIAL_STATE__ === 'object' && window.__INITIAL_STATE__) {
        scanDataTree(window.__INITIAL_STATE__, targetTweetId, ctx);
      }
    } catch { /* ignore */ }

    // 2. Quét thẻ script trong DOM
    const scripts = document.querySelectorAll('script[type="application/json"], script#__NEXT_DATA__');
    scripts.forEach((s) => {
      const t = s.textContent;
      if (t && t.length > 50 && (t.includes('video_info') || t.includes('ext_tw_video'))) {
        try {
          const parsed = JSON.parse(t.trim());
          scanDataTree(parsed, targetTweetId, ctx);
        } catch { /* ignore */ }
      }
    });

    // 3. Nếu tìm thấy targetTweetId trong postMap, báo cáo ngay
    if (targetTweetId) {
      const entry = postMap.get(postKey(targetTweetId));
      if (entry && entry.url) {
        ctx.log.info(`🎯 [scanPageData] Bắt trúng Tweet video hiện tại [${targetTweetId}]:`, entry.url.slice(0, 80));
        ctx.report(entry.url, 'x-single-post', {
          isCurrent: true,
          label: 'Đang xem',
          code: targetTweetId,
          title: entry.title,
          author: entry.author,
          poster: entry.poster,
          duration: entry.duration,
          variants: entry.variants,
          pageUrl: location.href,
        });
      }
    }
  }

  window.__VG_INJECT_MODULES__.x = {
    name: 'x',

    isPage: isXPage,
    matchPage: isXPage,

    init(ctx) {
      if (!isXPage()) return;
      scanPageData(ctx);
      setTimeout(() => scanPageData(ctx), 400);
      setTimeout(() => scanPageData(ctx), 1200);
      setTimeout(() => scanPageData(ctx), 2500);
    },

    isCandidate(url, host, via) {
      if (!url || typeof url !== 'string') return { isVideo: false };
      if (!isXPage()) return { isVideo: false };

      // 1. Loại bỏ ảnh, analytics, telemetry
      if (/(^|\.)pbs\.twimg\.com$/i.test(host) && !/\.(mp4|m4v|webm)(\?|#|$)/i.test(url)) {
        return { isVideo: false, allow: false };
      }
      if (/(^|\.)(analytics|ads-api|p|log)\.(twitter|x)\.com$/i.test(host)) {
        return { isVideo: false, allow: false };
      }
      if (/\.(jpe?g|png|gif|webp|avif|heic|svg|ico|css|js|json)(\?|#|$)/i.test(url)) {
        return { isVideo: false, allow: false };
      }

      // 2. Nguồn trực tiếp từ module X
      const isDirectXSource = [
        'x-graphql', 'x-single-post', 'x-fiber', 'x-id-match', 'x-response', 'x-json'
      ].includes(via);

      if (isDirectXSource) {
        return { isVideo: true, allow: true };
      }

      // 3. CDN Video của X: video.twimg.com
      const isVideoCdn = /(^|\.)video\.twimg\.com$/i.test(host);
      const hasVideoPath = /\/(?:ext_tw_video|amplify_video|tweet_video|dce\/gfeed)/i.test(url)
        || /\.(mp4|m4v|webm|mov|m3u8)(\?|#|$)/i.test(url);

      const isVideo = isVideoCdn && hasVideoPath;
      // Không trả allow: false để tránh chặn các video nhúng từ nguồn khác trên X
      return { isVideo };
    },

    decorateCandidate(url, via, meta) {
      if (!isXPage()) return meta;
      meta = meta || {};
      const clean = unescapeJson(url);

      // Tra cứu ngược từ urlToPostMap
      const mapped = urlToPostMap.get(clean) || urlToPostMap.get(url);
      if (mapped) {
        if (!meta.code) meta.code = mapped.code;
        if (!meta.title && mapped.title) meta.title = mapped.title;
        if (!meta.author && mapped.author) meta.author = mapped.author;
        if (!meta.poster && mapped.poster) meta.poster = mapped.poster;
        return meta;
      }

      // Gán code của tweet đang mở nếu khớp
      const currentCode = xTweetIdFromUrl(location.href);
      if (currentCode) {
        const entry = postMap.get(postKey(currentCode));
        if (entry && (entry.url === clean || entry.url === url || entry.variants?.some((v) => v.url === clean))) {
          if (!meta.code) meta.code = currentCode;
          if (entry.title && !meta.title) meta.title = entry.title;
          if (entry.author && !meta.author) meta.author = entry.author;
          if (entry.variants && !meta.variants) meta.variants = entry.variants;
          if (entry.poster && !meta.poster) meta.poster = entry.poster;
        }
      }
      return meta;
    },

    isCurrentRequest(url, via, lastActiveVideoTime) {
      if (!isXPage()) return false;
      const currentCode = xTweetIdFromUrl(location.href);
      if (!currentCode) return true;
      const entry = postMap.get(postKey(currentCode));
      if (!entry || !entry.url) return false;
      const clean = unescapeJson(url);
      return entry.url === clean || entry.url === url || entry.variants?.some((v) => v.url === clean);
    },

    isApiRequest(url) {
      return isXApiRequest(url);
    },

    scanResponse(text, ctx) {
      if (!text || text.length < 50) return;
      if (!text.includes('video_info') && !text.includes('video.twimg.com') && !text.includes('ext_tw_video')) {
        return;
      }

      const targetTweetId = xTweetIdFromUrl(location.href);
      const seenVideoInfos = new WeakSet();

      if (ctx.eachResponseObject) {
        ctx.eachResponseObject(text, (record) => {
          scanNodeForTweetVideos(record, targetTweetId, ctx, seenVideoInfos);
        });
      } else {
        try {
          const parsed = JSON.parse(text.trim());
          scanDataTree(parsed, targetTweetId, ctx);
        } catch { /* ignore */ }
      }
    },

    onVideoPlay(videoEl, ctx) {
      if (!videoEl || !isXPage()) return false;

      // 1. Tìm thẻ tweet container bao quanh video
      const tweetArticle = videoEl.closest('article[data-testid="tweet"], div[data-testid="cellInnerDiv"], article');
      let tweetId = null;
      let title = null;
      let author = null;
      let poster = videoEl.poster || null;

      if (tweetArticle) {
        // Link tweet: a[href*="/status/"]
        const linkEl = tweetArticle.querySelector('a[href*="/status/"]');
        if (linkEl && linkEl.href) {
          tweetId = xTweetIdFromUrl(linkEl.href);
        }

        // Text tweet
        const textEl = tweetArticle.querySelector('div[data-testid="tweetText"]');
        if (textEl && textEl.textContent.trim()) {
          title = textEl.textContent.trim().replace(/https?:\/\/t\.co\/[A-Za-z0-9]+\s*$/g, '').trim();
        }

        // Author
        const userEl = tweetArticle.querySelector('div[data-testid="User-Name"]');
        if (userEl && userEl.textContent.trim()) {
          author = userEl.textContent.trim().replace(/\s+/g, ' ');
        }

        // Poster nếu chưa có
        if (!poster) {
          const imgEl = tweetArticle.querySelector('img[src*="twimg.com/media"], img[src*="twimg.com/ext_tw_video_thumb"], img[src*="twimg.com/amplify_video_thumb"]');
          if (imgEl && imgEl.src) poster = imgEl.src;
        }
      }

      if (!tweetId) {
        tweetId = xTweetIdFromUrl(location.href);
      }

      // 2. Nếu tweetId đã có trong postMap từ scan GraphQL trước đó
      if (tweetId) {
        const entry = postMap.get(postKey(tweetId));
        if (entry && entry.url) {
          ctx.log.info(`🎯 [X:onVideoPlay] Khớp video từ postMap [${tweetId}]:`, entry.url.slice(0, 80));
          ctx.report(entry.url, 'x-id-match', {
            isCurrent: true,
            label: 'Đang xem',
            code: tweetId,
            title: title || entry.title,
            author: author || entry.author,
            poster: poster || entry.poster,
            duration: entry.duration,
            variants: entry.variants,
            pageUrl: `https://x.com/i/status/${tweetId}`,
          });
          return true;
        }
      }

      // 3. Kiểm tra direct src trên thẻ video nếu có
      const src = videoEl.currentSrc || videoEl.src;
      if (src && /^https?:\/\/video\.twimg\.com/i.test(src)) {
        ctx.log.info(`🎯 [X:onVideoPlay] Bắt trực tiếp video src từ video element:`, src.slice(0, 80));
        ctx.report(src, 'x-fiber', {
          isCurrent: true,
          label: 'Đang xem',
          code: tweetId,
          title,
          author,
          poster,
          pageUrl: tweetId ? `https://x.com/i/status/${tweetId}` : location.href,
        });
        return true;
      }

      return this.handleActivePlay(location.href, ctx);
    },

    handleActivePlay(href, ctx) {
      if (!isXPage()) return false;
      const code = xTweetIdFromUrl(href);
      if (code) {
        const entry = postMap.get(postKey(code));
        if (entry && entry.url) {
          ctx.log.info(`🎯 [X:handleActivePlay] Khớp chính xác Tweet [${code}] từ postMap:`, entry.url.slice(0, 80));
          ctx.report(entry.url, 'x-single-post', {
            isCurrent: true,
            label: 'Đang xem',
            code,
            title: entry.title,
            author: entry.author,
            poster: entry.poster,
            duration: entry.duration,
            variants: entry.variants,
            pageUrl: href,
          });
          return true;
        }
      }
      return false;
    },

    resolveVideo(code, pageUrl, title, ctx) {
      if (!isXPage()) return false;
      scanPageData(ctx);
      const targetCode = code || (pageUrl && xTweetIdFromUrl(pageUrl));
      if (!targetCode) return false;

      const entry = postMap.get(postKey(targetCode));
      if (entry && entry.url) {
        ctx.report(entry.url, 'x-single-post', {
          isCurrent: true,
          label: 'Đang xem',
          code: targetCode,
          title: title || entry.title,
          author: entry.author,
          poster: entry.poster,
          duration: entry.duration,
          variants: entry.variants,
          pageUrl: pageUrl || location.href,
        });
        return true;
      }
      return false;
    },

    onUrlChange(href, ctx) {
      if (!isXPage()) return;
      scanPageData(ctx);
    },

    matchVideoCode: xTweetIdFromUrl,
  };
})();
