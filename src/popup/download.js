/**
 * src/popup/download.js — Download execution (direct, tab-blob fallback, and yt-dlp native host).
 */

import { setStatus, cleanUserError } from './elements.js';
import { getFilename, parseItemInfo } from './formatters.js';

export async function runDownload(items, button, state, renderCallback) {
  if (button) {
    button.disabled = true;
    button.classList.add('is-downloading');
    button.innerHTML = '<span class="spinner"></span> Đang gửi lệnh tải…';
  }
  setStatus(`Đang xử lý ${items.length} file tải về…`, 'ok', 3000);

  const res = await chrome.runtime.sendMessage({
    type: 'popup:download',
    tabId: state.tabId,
    items: items.map((i) => ({
      url: i.url,
      code: i.code || null,
      title: i.title || null,
      ytMeta: i.ytMeta || null,
      pageUrl: i.pageUrl || null,
      pageTitle: i.pageTitle || null,
    })),
  });

  const ids = ((res && res.results) || []).map((r) => r.id).filter(Boolean);
  const failed = ((res && res.results) || []).filter((r) => !r.ok);

  if (button) {
    button.disabled = false;
    button.classList.remove('is-downloading');
  }

  if (!ids.length) {
    if (button) {
      button.classList.add('is-error');
      button.innerHTML = '⚠️ Lỗi tải — Thử lại';
    }
    const errMsg = failed[0] ? cleanUserError(failed[0].error) : 'Không gửi được lệnh tải';
    setStatus(errMsg, 'err', 5000);
    return;
  }

  if (button) {
    button.classList.add('is-success');
    button.innerHTML = '✓ Đã gửi tải xuống!';
    setTimeout(() => {
      button.classList.remove('is-success');
      if (typeof renderCallback === 'function') renderCallback();
    }, 2500);
  }

  if (ids.every((id) => id === 'tab-blob')) {
    setStatus('Đã tải video thành công vào thư mục Downloads!', 'ok');
    return;
  }

  setStatus(`Đang tải ${ids.length} file vào thư mục Downloads…`, 'ok', 3000);

  setTimeout(async () => {
    try {
      const numericIds = ids.filter((id) => typeof id === 'number');
      if (numericIds.length > 0) {
        const found = await chrome.downloads.search({ id: numericIds });
        const bad = found.filter((f) => {
          if (f.state === 'interrupted') return true;
          if (f.state === 'complete' && f.mime && f.mime.includes('text/html')) return true;
          if (f.state === 'complete' && f.fileSize > 0 && f.fileSize < 3000 && f.filename && !f.filename.endsWith('.html')) return true;
          return false;
        });

        if (bad.length) {
          for (const b of bad) {
            if (b.state === 'complete') {
              chrome.downloads.removeFile(b.id).catch(() => { });
              chrome.downloads.erase({ id: b.id }).catch(() => { });
            }
          }
          setStatus('Máy chủ chặn tải trực tiếp. Tiện ích đang thử phương thức tải phụ qua tab…', 'warn', 4000);

          let anyFbOk = false;
          for (const item of items) {
            try {
              const fbRes = await chrome.tabs.sendMessage(state.tabId, {
                type: 'content:download-blob',
                url: item.url,
                filename: getFilename(item, parseItemInfo(item, state.currentTabUrl) || {}),
              });
              if (fbRes && fbRes.ok) anyFbOk = true;
            } catch { /* ignore */ }
          }
          if (anyFbOk) {
            setStatus('Đã tải video thành công vào thư mục Downloads!', 'ok');
          } else {
            setStatus('Tải trực tiếp thất bại. Link có thể đã hết hạn, hãy bấm Quét sâu lại.', 'err', 5000);
          }
          return;
        }
      }
      setStatus('Đang lưu video vào thư mục Downloads.', 'ok');
    } catch {
      setStatus('Đã gửi lệnh tải tới trình duyệt.', 'ok');
    }
  }, 2500);
}

export async function runHqDownload(watchUrl, height, button, state, renderCallback) {
  if (button) {
    button.disabled = true;
    button.classList.add('is-downloading');
    button.innerHTML = '<span class="spinner"></span> Đang kiểm tra yt-dlp…';
  }
  setStatus('Đang kiểm tra Native Host…', 'ok', 2000);

  const ping = await chrome.runtime.sendMessage({ type: 'popup:hq-ping' });
  if (!ping || !ping.ok) {
    if (button) {
      button.disabled = false;
      button.classList.remove('is-downloading');
      button.classList.add('is-error');
      button.innerHTML = '⚠️ Lỗi kết nối';
    }
    setStatus(cleanUserError((ping && ping.error) || 'Không liên lạc được Native Host'), 'err', 5000);
    return;
  }

  if (!ping.ytdlp) {
    if (button) {
      button.disabled = false;
      button.classList.remove('is-downloading');
      button.classList.add('is-error');
      button.innerHTML = '⚠️ Thiếu yt-dlp';
    }
    setStatus('Chưa cài yt-dlp trên máy: winget install yt-dlp.yt-dlp', 'err', 6000);
    return;
  }

  if (!ping.ffmpeg) {
    if (button) {
      button.disabled = false;
      button.classList.remove('is-downloading');
      button.classList.add('is-error');
      button.innerHTML = '⚠️ Thiếu ffmpeg';
    }
    setStatus('Chưa cài ffmpeg trên máy: winget install Gyan.FFmpeg', 'err', 6000);
    return;
  }

  if (button) {
    button.innerHTML = '<span class="spinner"></span> Đang tải 0%…';
  }
  setStatus('Đang tải và ghép video bằng yt-dlp + ffmpeg…', 'ok', 0);

  state.hqProgressHandlers.set(watchUrl, (m) => {
    if (m.percent != null && button) {
      button.innerHTML = `<span class="spinner"></span> Đang tải ${Math.round(m.percent)}%`;
    }
    const percentStr = m.percent != null ? m.percent.toFixed(1) + '%' : '';
    const speedStr = m.speed || '';
    const etaStr = m.eta ? '· còn ' + m.eta : '';
    setStatus(`yt-dlp: ${percentStr} ${speedStr} ${etaStr}`, 'ok', 0);
  });

  const res = await chrome.runtime.sendMessage({ type: 'popup:hq-download', url: watchUrl, height });
  state.hqProgressHandlers.delete(watchUrl);

  if (button) {
    button.disabled = false;
    button.classList.remove('is-downloading');
  }

  if (res && res.ok) {
    if (button) {
      button.classList.add('is-success');
      button.innerHTML = '✓ Đã lưu video!';
      setTimeout(() => {
        button.classList.remove('is-success');
        if (typeof renderCallback === 'function') renderCallback();
      }, 3000);
    }
    setStatus('Đã lưu file: ' + res.file, 'ok', 5000);
  } else {
    if (button) {
      button.classList.add('is-error');
      button.innerHTML = '⚠️ Lỗi tải — Thử lại';
    }
    setStatus(cleanUserError((res && res.error) || 'Quá trình tải thất bại'), 'err', 5000);
  }
}
