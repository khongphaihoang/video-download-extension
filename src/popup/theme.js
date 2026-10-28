/**
 * src/popup/theme.js — Theme management and palette controllers.
 */

import { setStatus } from './elements.js';

export function applyTheme(themeKey, el) {
  const isLight = themeKey !== 'dark';
  document.body.classList.toggle('light-theme', isLight);
  document.body.classList.remove('theme-apple', 'theme-linear', 'theme-frost', 'theme-warm');

  if (themeKey !== 'dark' && themeKey !== 'light') {
    document.body.classList.add(themeKey);
  } else if (themeKey === 'light') {
    document.body.classList.add('theme-apple');
  }

  try {
    localStorage.setItem('vg_theme', themeKey);
  } catch { /* ignore */ }

  if (el.themePicker) {
    el.themePicker.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === themeKey);
    });
  }

  if (el.themeIcon) {
    if (isLight) {
      el.themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
      if (el.btnToggleTheme) el.btnToggleTheme.title = 'Đang dùng Giao diện Sáng (Click để đổi sang Tối)';
    } else {
      el.themeIcon.innerHTML = `
        <circle cx="12" cy="12" r="5"></circle>
        <line x1="12" y1="1" x2="12" y2="3"></line>
        <line x1="12" y1="21" x2="12" y2="23"></line>
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
        <line x1="1" y1="12" x2="3" y2="12"></line>
        <line x1="21" y1="12" x2="23" y2="12"></line>
        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
        <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
      `;
      if (el.btnToggleTheme) el.btnToggleTheme.title = 'Đang dùng Giao diện Tối (Click để đổi sang Sáng)';
    }
  }
}

export function initTheme(el) {
  let savedTheme = 'dark';
  try {
    savedTheme = localStorage.getItem('vg_theme') || 'dark';
  } catch { /* ignore */ }
  applyTheme(savedTheme, el);
}

export function setupThemeListeners(el) {
  if (el.btnToggleTheme) {
    el.btnToggleTheme.addEventListener('click', () => {
      const isCurrentlyLight = document.body.classList.contains('light-theme');
      const nextTheme = isCurrentlyLight ? 'dark' : 'theme-apple';
      applyTheme(nextTheme, el);
      setStatus(isCurrentlyLight ? 'Đã đổi sang Giao diện Tối (Dark)' : 'Đã đổi sang Giao diện Sáng (Apple Light)', 'ok');
    });
  }

  if (el.themePicker) {
    el.themePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-btn');
      if (!btn || !btn.dataset.theme) return;
      const themeKey = btn.dataset.theme;
      applyTheme(themeKey, el);
      setStatus(`Đã chọn giao diện: ${btn.textContent.trim()}`, 'ok');
    });
  }
}
