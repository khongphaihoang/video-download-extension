/**
 * src/popup.js — UI Controller & Orchestrator for Video Grabber Chrome Extension.
 *
 * Coordinates modularized submodules: state, elements, formatters, filters,
 * download handlers, preview player, diagnostics, theme, and rendering.
 */

import { el, setStatus } from './popup/elements.js';
import { state, KIND_ORDER, MOCK_ITEMS, getActiveTab } from './popup/state.js';
import { socialModules } from './popup/formatters.js';
import { matchYtVideoCode, visibleItems } from './popup/filters.js';
import { render } from './popup/render.js';
import { runDownload } from './popup/download.js';
import { initTheme, setupThemeListeners } from './popup/theme.js';
import { runDiag, setupDiagnosticsListeners } from './popup/diagnostics.js';

import * as fb from './social/fb/popup.js';
import * as ig from './social/ig/popup.js';
import * as ytb from './social/ytb/popup.js';
import * as tiktok from './social/tiktok/popup.js';
import * as x from './social/x/popup.js';
import * as reddit from './social/reddit/popup.js';
import * as pinterest from './social/pinterest/popup.js';
import * as vimeo from './social/vimeo/popup.js';
import * as dailymotion from './social/dailymotion/popup.js';
import * as bilibili from './social/bilibili/popup.js';

// Re-export detectQuality for backward compatibility
export { detectQuality } from './popup/formatters.js';

const callbacks = {
  load: () => load(),
};

// ------------------------------------------------------------- Load & Lifecycle

async function load() {
  const tab = await getActiveTab();
  if (!tab) return;
  state.tabId = tab.id;
  state.currentTabUrl = tab.url || '';

  const urlChanged = state.currentTabUrl !== state.lastRenderedTabUrl;
  if (urlChanged) {
    state.activePreviewUrl = null;
    state.selectedQualityMap.clear();
  } else if (state.activePreviewUrl != null) {
    state.hasPendingReload = true;
    return;
  }
  state.lastRenderedTabUrl = state.currentTabUrl;

  const key = 'tab:' + state.tabId;
  let store = {};
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) {
    store = await chrome.storage.session.get(key);
  } else {
    store = { [key]: MOCK_ITEMS };
  }
  const isFbTab = fb.isFacebookTab(state.currentTabUrl);
  const isTtTab = tiktok.isTikTokTab(state.currentTabUrl);
  const isXTab = x.isXTab(state.currentTabUrl);
  const isRedditTab = reddit.isRedditTab(state.currentTabUrl);
  const isPinterestTab = pinterest.isPinterestTab(state.currentTabUrl);
  const isVimeoTab = vimeo.isVimeoTab(state.currentTabUrl);
  const isDailymotionTab = dailymotion.isDailymotionTab(state.currentTabUrl);
  const isBilibiliTab = bilibili.isBilibiliTab(state.currentTabUrl);
  const isYouTube = socialModules.some((module) =>
    typeof module.matchTab === 'function'
      ? module.matchTab(state.currentTabUrl)
      : typeof module.isYouTubeTab === 'function' && module.isYouTubeTab(state.currentTabUrl)
  );

  const currentTabCode = matchYtVideoCode(state.currentTabUrl)
    || (fb.matchVideoCode && fb.matchVideoCode(state.currentTabUrl))
    || (tiktok.matchVideoCode && tiktok.matchVideoCode(state.currentTabUrl))
    || (x.matchVideoCode && x.matchVideoCode(state.currentTabUrl))
    || (reddit.matchVideoCode && reddit.matchVideoCode(state.currentTabUrl))
    || (pinterest.matchVideoCode && pinterest.matchVideoCode(state.currentTabUrl))
    || (vimeo.matchVideoCode && vimeo.matchVideoCode(state.currentTabUrl))
    || (dailymotion.matchVideoCode && dailymotion.matchVideoCode(state.currentTabUrl))
    || (bilibili.matchVideoCode && bilibili.matchVideoCode(state.currentTabUrl))
    || null;

  const rawList = (store[key] || []).sort((a, b) => {
    if (currentTabCode) {
      const aMatch = (a.code && a.code === currentTabCode)
        || (a.ytMeta && a.ytMeta.videoId === currentTabCode)
        || (a.pageUrl && a.pageUrl.includes(currentTabCode))
        || (a.url && a.url.includes(currentTabCode));
      const bMatch = (b.code && b.code === currentTabCode)
        || (b.ytMeta && b.ytMeta.videoId === currentTabCode)
        || (b.pageUrl && b.pageUrl.includes(currentTabCode))
        || (b.url && b.url.includes(currentTabCode));
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
    }
    if (a.isCurrent && !b.isCurrent) return -1;
    if (!a.isCurrent && b.isCurrent) return 1;
    const timeDiff = (b.foundAt || 0) - (a.foundAt || 0);
    if (timeDiff !== 0) return timeDiff;
    return (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9);
  });

  let filtered = rawList;
  if (typeof ytb.filterAndDedupe === 'function') {
    filtered = ytb.filterAndDedupe(filtered, isYouTube);
  }
  if (typeof fb.filterAndDedupe === 'function') {
    filtered = fb.filterAndDedupe(filtered, isFbTab);
  }
  if (typeof tiktok.filterAndDedupe === 'function') {
    filtered = tiktok.filterAndDedupe(filtered, isTtTab);
  }
  if (typeof x.filterAndDedupe === 'function') {
    filtered = x.filterAndDedupe(filtered, isXTab);
  }
  if (typeof reddit.filterAndDedupe === 'function') {
    filtered = reddit.filterAndDedupe(filtered, isRedditTab);
  }
  if (typeof pinterest.filterAndDedupe === 'function') {
    filtered = pinterest.filterAndDedupe(filtered, isPinterestTab);
  }
  if (typeof vimeo.filterAndDedupe === 'function') {
    filtered = vimeo.filterAndDedupe(filtered, isVimeoTab);
  }
  if (typeof dailymotion.filterAndDedupe === 'function') {
    filtered = dailymotion.filterAndDedupe(filtered, isDailymotionTab);
  }
  if (typeof bilibili.filterAndDedupe === 'function') {
    filtered = bilibili.filterAndDedupe(filtered, isBilibiliTab);
  }

  state.allItems = filtered;
  state.isDetecting = false;
  render(state, el, callbacks);
  await runDiag(state, el);
}

// ------------------------------------------------------------- Event Listeners

async function triggerRescan() {
  if (state.tabId == null) return;
  state.isDetecting = true;
  render(state, el, callbacks);
  setStatus('Đang quét sâu lại trang…', 'ok', 2000);
  try {
    const r = await chrome.runtime.sendMessage({ type: 'popup:rescan', tabId: state.tabId });
    if (r && r.ok === false) setStatus('Trang này không cho phép quét sâu', 'err');
    else setStatus('Đã quét lại video trên trang', 'ok');
  } catch {
    setStatus('Không liên lạc được với trang', 'err');
  }
  setTimeout(() => {
    load();
  }, 700);
}

if (el.rescan) el.rescan.addEventListener('click', triggerRescan);
if (el.btnEmptyRescan) el.btnEmptyRescan.addEventListener('click', triggerRescan);

if (el.clear) {
  el.clear.addEventListener('click', async () => {
    if (state.tabId == null) return;
    await chrome.runtime.sendMessage({ type: 'popup:clear', tabId: state.tabId });
    state.allItems = [];
    state.selectedQualityMap.clear();
    render(state, el, callbacks);
    setStatus('Đã xoá danh sách video', 'ok');
  });
}

if (el.copyAll) {
  el.copyAll.addEventListener('click', async () => {
    const items = visibleItems(state);
    if (!items.length) return;
    await navigator.clipboard.writeText(items.map((i) => i.url).join('\n'));
    setStatus(`Đã copy ${items.length} link video`, 'ok');
  });
}

if (el.downloadAll) {
  el.downloadAll.addEventListener('click', () => {
    runDownload(visibleItems(state), el.downloadAll, state, () => render(state, el, callbacks));
  });
}

if (el.filters) {
  el.filters.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.kindFilter = chip.dataset.kind;
    if (state.kindFilter === 'current') state.selectedHeroKey = null;
    el.filters.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
    render(state, el, callbacks);
  });
}

// Diagnostics & Theme listeners setup
setupThemeListeners(el);
setupDiagnosticsListeners(state, el);

// Storage sync
if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'session' && state.tabId != null && changes['tab:' + state.tabId]) {
      load();
    }
  });
}

// Runtime messages
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'hq:progress') {
      const h = state.hqProgressHandlers.get(msg.url);
      if (h) h(msg);
      return;
    }
    if (msg && msg.type === 'tab:url-changed' && msg.url) {
      state.currentTabUrl = msg.url;
      load();
    }
  });
}

// Tab updates
if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((updatedTabId, changeInfo) => {
    if (updatedTabId === state.tabId && changeInfo.url) {
      state.currentTabUrl = changeInfo.url;
      load();
    }
  });
}

// Periodic check
setInterval(async () => {
  try {
    const tab = await getActiveTab();
    if (tab && tab.id === state.tabId && tab.url && tab.url !== state.currentTabUrl) {
      state.currentTabUrl = tab.url;
      load();
    }
  } catch { /* ignore */ }
}, 800);

// Khởi chạy
initTheme(el);
load();
