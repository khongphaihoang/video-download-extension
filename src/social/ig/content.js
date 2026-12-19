/**
 * src/social/ig/content.js — Logic Instagram content script (chạy trong ISOLATED world).
 */

(() => {
  'use strict';

  window.__VG_CONTENT_MODULES__ = window.__VG_CONTENT_MODULES__ || {};

  const IG_KEYS = [
    'video_url',
    'playback_url',
    'browser_native_hd_url',
    'browser_native_sd_url',
  ];

  const seenIgNodes = new WeakSet();

  function unescapeJson(s) {
    if (typeof s !== 'string') return '';
    return s
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\\//g, '/')
      .replace(/\\\\/g, '\\')
      .replace(/&amp;/g, '&')
      .trim();
  }

  function isInstagramPage() {
    return /(^|\.)instagram\.com$/i.test(location.hostname);
  }

  function cleanMediaUrl(raw) {
    if (typeof raw !== 'string') return raw;
    try {
      const u = new URL(raw);
      if (u.searchParams.has('bytestart') || u.searchParams.has('byteend')) {
        if (/(^|\.)(cdninstagram\.com|fbcdn\.net)$/i.test(u.hostname) || isInstagramPage()) {
          u.searchParams.delete('bytestart');
          u.searchParams.delete('byteend');
          return u.toString();
        }
      }
    } catch { /* ignore */ }
    return raw;
  }

  function isIgAudioOnly(raw) {
    if (typeof raw !== 'string') return false;
    try {
      const efg = new URL(raw).searchParams.get('efg');
      if (!efg) return false;
      const parsed = JSON.parse(atob(efg.replace(/_/g, '/').replace(/-/g, '+')));
      const vtag = String((parsed && parsed.vencode_tag) || '').toLowerCase();
      return /(?:^|[_.-])(?:audio|heaac|aac)(?:$|[_.-])/.test(vtag) || vtag.includes('audio');
    } catch {
      return false;
    }
  }

  function matchVideoCode(href) {
    if (!href) return null;
    try {
      const u = new URL(href, location.href);
      // Bắt buộc host instagram.com để không khớp nhầm /reel/ của Facebook
      if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
      const match = u.pathname.match(/(?:^|\/)(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)(?:\/|$)/i)
        || u.pathname.match(/\/stories\/[^/]+\/([0-9]+)(?:\/|$)/i);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  }

  function extractIgJson(text, addFn, bumpStat) {
    if (!isInstagramPage() || !text || text.length < 80) return;
    if (
      !text.includes('video_versions') &&
      !text.includes('video_url') &&
      !text.includes('playback_url') &&
      !text.includes('video_resources') &&
      !text.includes('/t16/') &&
      !text.includes('/t50.') &&
      !text.includes('/t64.') &&
      !text.includes('BaseURL') &&
      !text.includes('browser_native_') &&
      !text.includes('cdninstagram.com')
    ) {
      return;
    }

    const currentCode = matchVideoCode(location.href);
    // Chỉ gắn isCurrent nếu chuỗi script có chứa đúng mã bài viết hiện tại
    const textMatchesCurrent = !!(currentCode && text.includes(currentCode));

    function recordFound(rawUrl, labelOverride, opts) {
      const clean = cleanMediaUrl(unescapeJson(rawUrl));
      if (!/^https?:\/\//i.test(clean)) return;
      if (/(\/v\/t51\.|\/t51\.2885|dst-jpg|dst-webp|\.jpe?g|\.png|\.webp)/i.test(clean)) return;
      if (isIgAudioOnly(clean)) return;
      const isDashManifest = opts && opts.isManifest;
      // Không để URL DASH BaseURL hoặc script video gợi ý cướp quyền isCurrent/code của bài đang xem
      const allowCurrent = !isDashManifest && !!(opts && opts.isCurrent);
      const code = allowCurrent ? currentCode : ((opts && opts.code) || null);
      const meta = {
        label: labelOverride || (allowCurrent ? 'Đang phát' : 'Instagram Video'),
        code,
        isCurrent: allowCurrent,
        pageUrl: location.href,
        title: document.title || 'Instagram Video',
      };
      if (addFn(clean, isDashManifest ? 'ig-manifest' : 'ig-json', meta)) {
        if (bumpStat) bumpStat('ig-json');
      }
    }

    // 1. Quét các key trực tiếp: video_url, playback_url, browser_native_hd_url, browser_native_sd_url
    for (const key of IG_KEYS) {
      const re = new RegExp('"' + key + '"\\s*:\\s*"([^"]{20,4000})"', 'g');
      let m;
      while ((m = re.exec(text)) !== null) {
        recordFound(m[1], key, { isCurrent: textMatchesCurrent });
      }
    }

    // 2. Quét block "video_versions": [...]
    const vvRe = /"video_versions"\s*:\s*\[([\s\S]*?)\]/g;
    let vm;
    while ((vm = vvRe.exec(text)) !== null) {
      const block = vm[1];
      const urlRe = /"url"\s*:\s*"([^"]{20,4000})"/g;
      let um;
      while ((um = urlRe.exec(block)) !== null) {
        recordFound(um[1], 'ig-version', { isCurrent: textMatchesCurrent });
      }
    }

    // 3. Quét block "video_resources": [...]
    const vrRe = /"video_resources"\s*:\s*\[([\s\S]*?)\]/g;
    let rm;
    while ((rm = vrRe.exec(text)) !== null) {
      const block = rm[1];
      const srcRe = /"src"\s*:\s*"([^"]{20,4000})"/g;
      let sm;
      while ((sm = srcRe.exec(block)) !== null) {
        recordFound(sm[1], 'ig-resource', { isCurrent: textMatchesCurrent });
      }
    }

    // 4. Quét BaseURL trong video_dash_manifest (chỉ làm ứng viên dự phòng, không cướp isCurrent)
    const buRe = /<BaseURL>([^<]{20,4000})<\/BaseURL>/g;
    let bm;
    while ((bm = buRe.exec(text)) !== null) {
      recordFound(bm[1], 'ig-manifest', { isManifest: true, isCurrent: false });
    }

    // 5. Quét regex trực tiếp format video Instagram (cả dạng URL escape \/ và //)
    const directRes = [
      /https?:\\\/\\\/[a-zA-Z0-9.-]*(?:cdninstagram\.com|fbcdn\.net)\\\/(?:o1\\\/v\\\/t16|v\\\/t50\.|v\\\/t64\.|o1\\\/v\\\/t24)[^\s"'\\]+/g,
      /https?:\/\/[a-zA-Z0-9.-]*(?:cdninstagram\.com|fbcdn\.net)\/(?:o1\/v\/t16|v\/t50\.|v\/t64\.|o1\/v\/t24)[^\s"'\\]+/g,
    ];
    for (const re of directRes) {
      let dm;
      while ((dm = re.exec(text)) !== null) {
        recordFound(dm[0], 'Instagram Video', { isCurrent: false });
      }
    }
  }

  window.__VG_CONTENT_MODULES__.ig = {
    name: 'ig',

    isPage: isInstagramPage,
    matchPage: isInstagramPage,
    cleanMediaUrl,
    normalize: cleanMediaUrl,
    matchVideoCode,

    isCandidate(url, host, source, extra) {
      const isIgPage = isInstagramPage();
      const isIgHost = /(^|\.)(fbcdn\.net|cdninstagram\.com)$/i.test(host);

      // Loại bỏ ảnh và track audio-only
      if (/(\/v\/t51\.|\/t51\.2885|dst-jpg|dst-webp|\.jpe?g|\.png|\.webp)/i.test(url)) return false;
      if (isIgAudioOnly(url)) return false;

      const isExplicitIgSource = typeof source === 'string' && /^(?:ig-json|ig-manifest|inject:ig-)/i.test(source);
      const isIgSource = isExplicitIgSource
        || source === 'inject:shortcode-match'
        || source === 'inject:shortcode-resolved'
        || source === 'inject:react-fiber'
        || source === 'video-tag'
        || source === 'source-tag'
        || source === 'video-play'
        || source === 'video-playing'
        || source === 'video-click'
        || source === 'reels-active'
        || source === 'inject:media-src'
        || source === 'inject:video-src'
        || source === 'network-media';

      const hasVideoPath = /\/(?:o1\/v\/t16|v\/t50\.|v\/t64\.|o1\/v\/t24|o1\/v\/t72)/i.test(url)
        || /\.(mp4|m4v)(\?|#|$)/i.test(url)
        || /mime_type=video_mp4/i.test(url);

      const isIg = (isIgPage && isIgHost && (isIgSource || hasVideoPath))
        || (isIgPage && hasVideoPath)
        || host.includes('cdninstagram.com')
        || isExplicitIgSource;

      return isIg;
    },

    isRejected(url, FILE_RE) {
      // Chặn ảnh Instagram giả dạng video: chứa /t51. (photos) hoặc query dst-jpg/dst-webp
      if (/(\/v\/t51\.|\/t51\.2885|dst-jpg|dst-webp)/i.test(url) && !FILE_RE.test(url)) {
        return { reject: true, reason: 'Ảnh Instagram (t51/dst-jpg, không phải video)' };
      }
      if (isInstagramPage() && isIgAudioOnly(url)) {
        return { reject: true, reason: 'Track âm thanh rời của Instagram (audio-only)' };
      }
      return null;
    },

    scanScripts(s, addFn, bumpStat) {
      if (!isInstagramPage()) return;
      if (seenIgNodes.has(s)) return;
      seenIgNodes.add(s);
      const t = s.textContent;
      if (!t || t.length < 80) return;
      extractIgJson(t, addFn, bumpStat);
    },

    scanDeep(root, addFn, bumpStat) {
      if (!root || !isInstagramPage()) return;
      document.querySelectorAll('script').forEach((s) => {
        this.scanScripts(s, addFn, bumpStat);
      });
      try {
        extractIgJson(root.innerHTML, addFn, bumpStat);
      } catch { /* ignore */ }
    },

    extractIgJson,
  };
})();
