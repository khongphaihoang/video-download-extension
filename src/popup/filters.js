/**
 * src/popup/filters.js — Video URL matching and filtering logic.
 */

import * as fb from '../social/fb/popup.js';
import * as ig from '../social/ig/popup.js';
import * as tiktok from '../social/tiktok/popup.js';
import * as x from '../social/x/popup.js';
import * as reddit from '../social/reddit/popup.js';
import * as pinterest from '../social/pinterest/popup.js';
import * as vimeo from '../social/vimeo/popup.js';
import * as dailymotion from '../social/dailymotion/popup.js';
import * as bilibili from '../social/bilibili/popup.js';

export function matchYtVideoCode(url) {
  if (!url) return null;
  const m = url.match(/(?:watch\?v=|shorts\/|live\/|embed\/|\.be\/)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : null;
}

export function isSingleVideoPage(url) {
  if (!url) return false;
  return /\/(?:reel|reels|watch|videos|p)\//i.test(url)
    || /[?&]v=[0-9]+/i.test(url)
    || /youtube\.com\/watch/i.test(url)
    || /youtube\.com\/shorts/i.test(url)
    || /instagram\.com\/(?:p|reel|reels)\//i.test(url)
    || /tiktok\.com\/.*\/video\//i.test(url)
    || /tiktok\.com\/.*\/v\//i.test(url)
    || /tiktok\.com\/.*\/photo\//i.test(url)
    || /(?:x\.com|twitter\.com)\/.*\/status\//i.test(url)
    || /reddit\.com\/.*\/comments\//i.test(url)
    || /pinterest\..*\/pin\//i.test(url)
    || /vimeo\.com\/[0-9]+/i.test(url)
    || /dailymotion\.com\/video\//i.test(url)
    || /bilibili\.com\/video\//i.test(url);
}

export function visibleItems(state) {
  const { kindFilter, currentTabUrl, allItems } = state;

  if (kindFilter === 'current') {
    const currentTabCode = matchYtVideoCode(currentTabUrl)
      || (fb.matchVideoCode && fb.matchVideoCode(currentTabUrl))
      || (tiktok.matchVideoCode && tiktok.matchVideoCode(currentTabUrl))
      || (ig.matchVideoCode && ig.matchVideoCode(currentTabUrl))
      || (x.matchVideoCode && x.matchVideoCode(currentTabUrl))
      || (reddit.matchVideoCode && reddit.matchVideoCode(currentTabUrl))
      || (pinterest.matchVideoCode && pinterest.matchVideoCode(currentTabUrl))
      || (vimeo.matchVideoCode && vimeo.matchVideoCode(currentTabUrl))
      || (dailymotion.matchVideoCode && dailymotion.matchVideoCode(currentTabUrl))
      || (bilibili.matchVideoCode && bilibili.matchVideoCode(currentTabUrl))
      || null;

    if (currentTabCode) {
      const matchedByCode = allItems.filter((i) =>
        (i.code && i.code === currentTabCode) ||
        (i.ytMeta && i.ytMeta.videoId === currentTabCode) ||
        (i.pageUrl && i.pageUrl.includes(currentTabCode)) ||
        (i.url && i.url.includes(currentTabCode))
      );
      if (matchedByCode.length > 0) {
        const currentInMatched = matchedByCode.filter((i) => i.isCurrent);
        return currentInMatched.length > 0 ? [currentInMatched[0]] : [matchedByCode[0]];
      }
    }

    const current = allItems.filter((i) => i.isCurrent);
    if (current.length > 0) return [current[0]];

    if (isSingleVideoPage(currentTabUrl) && allItems.length > 0) {
      const cleanTabUrl = currentTabUrl.split('?')[0];
      const matched = allItems.filter((i) => i.pageUrl && i.pageUrl.split('?')[0] === cleanTabUrl);
      if (matched.length > 0) return [matched[0]];
      return [allItems[0]];
    }

    if (allItems.length > 0) return [allItems[0]];
    return [];
  }

  return kindFilter === 'all' ? allItems : allItems.filter((i) => i.kind === kindFilter);
}
