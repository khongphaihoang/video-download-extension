/**
 * src/popup/preview.js — Video preview stream fetching and fallback thumbnail rendering.
 */

export async function fetchPreviewFromTab(targetTabId, mediaUrl) {
  try {
    const res = await chrome.tabs.sendMessage(
      targetTabId,
      { type: 'content:preview-media', url: mediaUrl },
      { frameId: 0 }
    );
    if (res && res.ok && res.dataUrl) return res;
  } catch (err) {
    console.warn('[Popup] sendMessage preview-media không phản hồi, thử executeScript...', err);
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: targetTabId },
      func: async (url) => {
        try {
          const isYt = /googlevideo\.com|youtube\.com/i.test(url);
          let res;
          if (isYt) {
            res = await fetch(url);
          } else {
            try {
              res = await fetch(url, { credentials: 'include' });
              if (!res.ok && res.status === 403) res = await fetch(url);
            } catch {
              res = await fetch(url);
            }
          }
          if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) return { ok: false, error: '403 HTML' };
          const blob = await res.blob();
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () =>
              resolve({ ok: true, dataUrl: reader.result, mimeType: blob.type || 'video/mp4' });
            reader.onerror = () => resolve({ ok: false, error: 'FileReader error' });
            reader.readAsDataURL(blob);
          });
        } catch (e) {
          return { ok: false, error: String(e) };
        }
      },
      args: [mediaUrl],
    });
    if (results && results[0] && results[0].result && results[0].result.ok) {
      return results[0].result;
    }
  } catch (scriptErr) {
    console.warn('[Popup] executeScript preview thất bại:', scriptErr);
  }
  return null;
}

export function createThumbnailFallback(platform) {
  const div = document.createElement('div');
  div.className = 'hero-thumbnail-fallback';
  div.textContent =
    platform === 'youtube' ? '▶️' :
      platform === 'facebook' ? '🔵' :
        platform === 'tiktok' ? '🎵' :
          platform === 'instagram' ? '📸' :
            platform === 'x' ? '𝕏' :
              platform === 'reddit' ? '🤖' :
                platform === 'pinterest' ? '📌' :
                  platform === 'vimeo' ? '🔷' :
                    platform === 'dailymotion' ? '🎯' :
                      platform === 'bilibili' ? '📺' : '🎬';
  return div;
}
