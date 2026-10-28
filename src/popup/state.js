/**
 * src/popup/state.js — Central state management for Popup UI.
 */

export const KIND_ORDER = { file: 0, 'yt-adaptive': 1 };

export const MOCK_ITEMS = [
  {
    url: 'https://rr1---sn-oxunx-hp5e.googlevideo.com/videoplayback?id=mock_yt',
    pageUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    pageTitle: 'Rick Astley - Never Gonna Give You Up (Official Music Video)',
    isCurrent: true,
    kind: 'file',
    ytMeta: {
      videoId: 'dQw4w9WgXcQ',
      title: 'Rick Astley - Never Gonna Give You Up (Official Music Video)',
      author: 'Rick Astley',
      lengthSeconds: 212,
      quality: '1080p',
      mimeType: 'video/mp4',
    },
    variants: [
      { quality: '1080p', url: 'https://rr1---sn-oxunx-hp5e.googlevideo.com/1080', contentLength: 89400000 },
      { quality: '720p', url: 'https://rr1---sn-oxunx-hp5e.googlevideo.com/720', contentLength: 48200000 },
      { quality: '480p', url: 'https://rr1---sn-oxunx-hp5e.googlevideo.com/480', contentLength: 25100000 },
      { quality: 'Audio (MP3)', url: 'https://rr1---sn-oxunx-hp5e.googlevideo.com/audio', contentLength: 4500000 },
    ],
  },
  {
    url: 'https://v16-webapp-prime.tiktok.com/video/tos/mock_tt.mp4',
    pageUrl: 'https://www.tiktok.com/@nature_explorer/video/732918239120391203',
    pageTitle: 'Amazing cinematic nature scenery | TikTok',
    title: 'Amazing cinematic nature scenery',
    author: '@nature_explorer',
    duration: 45,
    quality: 'HD MP4',
    code: '732918239120391203',
    kind: 'file',
  },
];

export const state = {
  tabId: null,
  currentTabUrl: '',
  allItems: [],
  kindFilter: 'current',
  isDetecting: true,
  selectedHeroKey: null,
  autoStartHeroPreview: false,
  activePreviewUrl: null,
  hasPendingReload: false,
  lastRenderedTabUrl: '',
  // key -> { variantUrl, quality, isHq, hqHeight }
  selectedQualityMap: new Map(),
  // url -> callback(progressMsg)
  hqProgressHandlers: new Map(),
};

export async function getActiveTab() {
  if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.query === 'function') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab || null;
  }
  return { id: 1, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' };
}
