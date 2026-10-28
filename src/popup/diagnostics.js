/**
 * src/popup/diagnostics.js — Live diagnostics, connection monitoring, and troubleshooting panel.
 */

import { setStatus } from './elements.js';

export async function runDiag(state, el) {
  const { tabId, currentTabUrl, allItems } = state;
  const lines = [];

  let tab = null;
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.get && tabId != null) {
      tab = await chrome.tabs.get(tabId);
    }
  } catch { /* ignore */ }

  const manifestVer = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest)
    ? chrome.runtime.getManifest().version
    : '0.3.33';

  lines.push(`Manifest   : v${manifestVer}`);
  lines.push(`Tab        : ${tab && tab.url ? tab.url.slice(0, 90) : (currentTabUrl ? currentTabUrl.slice(0, 90) : '(không đọc được)')}`);
  lines.push(`Đã lưu     : ${allItems.length} URL`);

  let res = null;
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.sendMessage && tabId != null) {
      res = await chrome.tabs.sendMessage(tabId, { type: 'content:ping' }, { frameId: 0 });
    }
  } catch {
    res = null;
  }

  if (!res || !res.ok) {
    if (el.connStatus) {
      el.connStatus.textContent = 'Mất kết nối';
      el.connStatus.className = 'diag-badge-status err';
    }
    if (el.statContentVal) {
      el.statContentVal.textContent = '✗ Chưa chạy';
      el.statContentVal.className = 'err';
    }
    if (el.statInjectVal) {
      el.statInjectVal.textContent = '✗ Chưa rõ';
      el.statInjectVal.className = 'err';
    }

    lines.push('');
    lines.push('✗ CONTENT SCRIPT KHÔNG PHẢN HỒI');
    lines.push('  Nghĩa là script chưa được inject vào trang.');
    lines.push('  1. Bấm nút [🔄 Reload Ext & Tab] bên trên');
    lines.push('  2. F5 lại trang web');
    lines.push('  3. Trang chrome:// hoặc Web Store thì trình duyệt cấm tiện ích chạy.');

    if (el.diagLogs) {
      el.diagLogs.innerHTML = '<div style="color:var(--text-muted);padding:4px;">Chưa nhận được log từ trang.</div>';
    }
  } else {
    if (el.connStatus) {
      el.connStatus.textContent = 'Hoạt động';
      el.connStatus.className = 'diag-badge-status ok';
    }
    if (el.statContentVal) {
      el.statContentVal.textContent = '✓ OK';
      el.statContentVal.className = 'ok';
    }
    if (el.statInjectVal) {
      el.statInjectVal.textContent = res.hasInject ? '✓ OK' : '✗ Chưa chạy';
      el.statInjectVal.className = res.hasInject ? 'ok' : 'err';
    }

    const s = res.stats || {};
    lines.push('');
    lines.push(`✓ Content script sống (top frame: ${res.isTop})`);
    lines.push(`Observer   : ${res.hasObserver ? 'OK' : '✗ KHÔNG TẠO ĐƯỢC'}`);
    lines.push(`inject.js  : ${res.hasInject ? 'OK' : '✗ MAIN world chưa chạy'}`);
    lines.push(`Bắt ở frame: ${res.localCount} URL`);
    lines.push('');
    lines.push(`  inject   : ${s.fromInject || 0}`);
    lines.push(`  youtube  : ${s.fromYt || 0}`);
    lines.push(`  network  : ${s.fromNetwork || 0}`);
    lines.push(`  dom      : ${s.fromDom || 0}`);
    lines.push(`  fb-json  : ${s.fromFbJson || 0}`);
    lines.push(`  ig-json  : ${s.fromIgJson || 0}`);
    lines.push(`  bị loại  : ${s.rejected || 0}`);
    lines.push(`  lỗi gửi  : ${s.sendErrors || 0}`);

    if (res.localCount === 0) {
      lines.push('');
      lines.push('→ Content script chạy nhưng CHƯA thấy URL nào.');
      lines.push('  Phải bấm PLAY video, extension mới thấy luồng dữ liệu.');
    }

    if (el.diagLogs) {
      const logs = res.logs || [];
      if (!logs.length) {
        el.diagLogs.innerHTML = '<div style="color:var(--text-muted);padding:4px;">Chưa có sự kiện nào. Hãy bấm Play video!</div>';
      } else {
        el.diagLogs.innerHTML = '';
        const frag = document.createDocumentFragment();
        for (let i = logs.length - 1; i >= 0; i--) {
          const l = logs[i];
          const row = document.createElement('div');
          row.className = 'diag-log-row';

          const time = document.createElement('span');
          time.className = 'diag-log-time';
          time.textContent = l.time;

          const tag = document.createElement('span');
          tag.className = 'diag-log-tag ' + (l.type || '');
          tag.textContent = l.type === 'accept' ? 'BẮT' : l.type === 'reject' ? 'LOẠI' : 'HỆ THỐNG';

          const text = document.createElement('span');
          text.className = 'diag-log-text';
          const reasonText = l.detail && l.detail.reason ? ` [${l.detail.reason}]` : '';
          text.textContent = `[${l.source}] ${l.text}${reasonText}`;
          text.title = `${l.text}${reasonText}`;

          row.append(time, tag, text);
          frag.appendChild(row);
        }
        el.diagLogs.appendChild(frag);
      }
    }
  }

  if (el.diag) {
    el.diag.textContent = lines.join('\n');
  }
}

export function setupDiagnosticsListeners(state, el) {
  if (el.btnToggleDiag) {
    el.btnToggleDiag.addEventListener('click', () => {
      if (!el.diagWrap) return;
      el.diagWrap.open = !el.diagWrap.open;
      if (el.diagWrap.open) {
        runDiag(state, el);
        el.diagWrap.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  if (el.btnReloadExt) {
    el.btnReloadExt.addEventListener('click', async () => {
      el.btnReloadExt.disabled = true;
      el.btnReloadExt.textContent = 'Đang tải lại…';
      setStatus('Đang nạp lại Extension & Tab…', 'ok');
      try {
        await chrome.runtime.sendMessage({ type: 'debug:reload', tabId: state.tabId });
      } catch { /* ignore */ }
      setTimeout(() => window.close(), 300);
    });
  }

  if (el.btnCopyDiag) {
    el.btnCopyDiag.addEventListener('click', async () => {
      const text = [
        '=== VIDEO GRABBER DIAGNOSTIC REPORT ===',
        el.diag ? el.diag.textContent : '',
        '',
        `=== DANH SÁCH URL ĐÃ LƯU (${state.allItems.length}) ===`,
        JSON.stringify(state.allItems, null, 2),
      ].join('\n');
      await navigator.clipboard.writeText(text);
      const oldText = el.btnCopyDiag.textContent;
      el.btnCopyDiag.textContent = '✓ Đã copy!';
      setTimeout(() => (el.btnCopyDiag.textContent = oldText), 1500);
    });
  }
}
