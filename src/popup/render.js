/**
 * src/popup/render.js — DOM Rendering for Hero Video Card, Other Items list, and Bulk Actions.
 */

import { parseItemInfo, getItemKey, formatDuration, formatFileSize } from './formatters.js';
import { visibleItems } from './filters.js';
import { fetchPreviewFromTab, createThumbnailFallback } from './preview.js';
import { runDownload, runHqDownload } from './download.js';
import * as tiktok from '../social/tiktok/popup.js';

export function render(state, el, callbacks = {}) {
  const isAllFilter = state.kindFilter === 'all';
  const displayItems = isAllFilter ? state.allItems : visibleItems(state);
  const totalCount = state.allItems.length;

  // Cập nhật badges
  el.count.textContent = String(totalCount);
  el.count.classList.toggle('has-items', totalCount > 0);

  const allChip = el.filters.querySelector('[data-kind="all"]');
  if (allChip) {
    allChip.textContent = totalCount > 0 ? `Tất cả (${totalCount})` : 'Tất cả';
  }

  // 1. Loading / Detecting State
  if (state.isDetecting && totalCount === 0) {
    el.detectingState.classList.remove('hidden');
    el.empty.classList.add('hidden');
    el.resultsContainer.classList.add('hidden');
    if (el.footerBar) el.footerBar.classList.add('hidden');
    return;
  }
  el.detectingState.classList.add('hidden');

  // 2. Empty State
  if (totalCount === 0 || displayItems.length === 0) {
    el.empty.classList.remove('hidden');
    el.resultsContainer.classList.add('hidden');
    if (el.footerBar) el.footerBar.classList.add('hidden');
    return;
  }

  // 3. Results State
  el.empty.classList.add('hidden');
  el.resultsContainer.classList.remove('hidden');

  // Tách Current / Hero Video và Các video khác
  let heroItem = null;
  if (state.selectedHeroKey) {
    heroItem = displayItems.find((it) => getItemKey(it) === state.selectedHeroKey || it.url === state.selectedHeroKey);
  }
  if (!heroItem) {
    heroItem = displayItems[0];
  }

  // Ở tab "⚡ Đang xem" CHỈ hiển thị đúng video đang xem, không lẫn các video khác được prefetch ngầm
  const otherItems = isAllFilter
    ? displayItems.filter((it) => it !== heroItem)
    : (state.kindFilter === 'current' ? [] : state.allItems.filter((it) => it !== heroItem));

  // Render Hero Card
  el.heroCardWrap.innerHTML = '';
  if (heroItem) {
    el.heroCardWrap.appendChild(renderHeroCard(heroItem, state.autoStartHeroPreview, state, el, callbacks));
    state.autoStartHeroPreview = false;
  }

  // Render Other Items
  el.list.innerHTML = '';
  if (otherItems.length > 0) {
    el.otherSection.classList.remove('hidden');
    el.otherCountBadge.textContent = String(otherItems.length);
    const frag = document.createDocumentFragment();
    for (const item of otherItems) {
      frag.appendChild(renderOtherItem(item, state, el, callbacks));
    }
    el.list.appendChild(frag);
  } else {
    el.otherSection.classList.add('hidden');
  }

  // Footer Bulk Actions
  if (el.footerBar) {
    const showFooter = isAllFilter || totalCount > 1;
    el.footerBar.classList.toggle('hidden', !showFooter);
    el.downloadAll.disabled = totalCount === 0;
  }
}

export function renderHeroCard(item, autoPreview = false, state, el, callbacks = {}) {
  const info = parseItemInfo(item, state.currentTabUrl);
  const itemKey = getItemKey(item);

  const card = document.createElement('div');
  card.className = 'hero-card';

  // Lấy hoặc khởi tạo selection quality
  let currentSelection = state.selectedQualityMap.get(itemKey);
  if (!currentSelection) {
    const initialVariant = info.variants && info.variants[0];
    currentSelection = {
      variantUrl: initialVariant ? initialVariant.url : item.url,
      quality: initialVariant ? initialVariant.quality : info.quality,
      isHq: false,
      hqHeight: null,
    };
    state.selectedQualityMap.set(itemKey, currentSelection);
  }

  // 1. Media Row (Thumbnail + Meta)
  const mediaRow = document.createElement('div');
  mediaRow.className = 'hero-media-row';

  // Thumbnail Container
  const thumbBox = document.createElement('div');
  thumbBox.className = 'hero-thumbnail-box';

  if (info.thumbnail) {
    const img = document.createElement('img');
    img.className = 'hero-thumbnail-img';
    img.src = info.thumbnail;
    img.alt = info.title;
    img.loading = 'lazy';
    img.onerror = () => {
      img.remove();
      thumbBox.appendChild(createThumbnailFallback(info.platform));
    };
    thumbBox.appendChild(img);
  } else {
    thumbBox.appendChild(createThumbnailFallback(info.platform));
  }

  // Duration Badge
  const durationText = formatDuration(info.duration);
  if (durationText || info.isLive) {
    const durationBadge = document.createElement('span');
    durationBadge.className = 'hero-duration-badge' + (info.isLive ? ' live' : '');
    durationBadge.textContent = info.isLive ? 'LIVE' : durationText;
    thumbBox.appendChild(durationBadge);
  }

  // Play Overlay
  const playOverlay = document.createElement('div');
  playOverlay.className = 'hero-play-overlay';
  playOverlay.innerHTML = `
    <div class="play-circle">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
        <polygon points="5 3 19 12 5 21 5 3"></polygon>
      </svg>
    </div>
  `;
  thumbBox.appendChild(playOverlay);

  // Info Column
  const infoCol = document.createElement('div');
  infoCol.className = 'hero-info-col';

  const titleEl = document.createElement('h3');
  titleEl.className = 'hero-title';
  titleEl.textContent = info.title;
  titleEl.title = info.title;

  const metaRow = document.createElement('div');
  metaRow.className = 'hero-meta-row';

  const platTag = document.createElement('span');
  platTag.className = `platform-tag ${info.platform}`;
  platTag.textContent = info.platformName;

  metaRow.appendChild(platTag);

  if (info.author) {
    const authorSpan = document.createElement('span');
    authorSpan.className = 'author-text';
    authorSpan.textContent = `• ${info.author}`;
    authorSpan.title = info.author;
    metaRow.appendChild(authorSpan);
  }

  if (item.isCurrent) {
    const hotBadge = document.createElement('span');
    hotBadge.className = 'hot-badge';
    hotBadge.textContent = '🔥 ĐANG XEM';
    metaRow.appendChild(hotBadge);
  }

  infoCol.append(titleEl, metaRow);
  mediaRow.append(thumbBox, infoCol);

  // 2. Quality Selection Section
  const qualitySec = document.createElement('div');
  qualitySec.className = 'quality-section';

  const qualityHeader = document.createElement('div');
  qualityHeader.className = 'quality-section-header';
  qualityHeader.innerHTML = `
    <span class="quality-section-title">Chất lượng tải về</span>
    <span style="font-size:10.5px;color:var(--text-muted);">${(info.variants || []).length} tuỳ chọn</span>
  `;

  const qualityGrid = document.createElement('div');
  qualityGrid.className = 'quality-grid';

  // Render direct variant pills
  (info.variants || []).forEach((v) => {
    const isSelected = !currentSelection.isHq && currentSelection.variantUrl === v.url;
    const qBtn = document.createElement('button');
    qBtn.className = 'quality-card-btn' + (isSelected ? ' active' : '');

    const isAudio = /audio/i.test(v.quality);
    const sizeStr = formatFileSize(v.contentLength);

    qBtn.innerHTML = `
      <div class="quality-main-label">
        <svg class="quality-check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        ${v.quality.replace(/\s*✓\s*$/, '')}
      </div>
      <div class="quality-sub-meta">
        ${isAudio ? 'Audio' : 'MP4'}${sizeStr ? ' • ' + sizeStr : ''}
      </div>
    `;

    qBtn.addEventListener('click', () => {
      currentSelection.isHq = false;
      currentSelection.variantUrl = v.url;
      currentSelection.quality = v.quality;
      currentSelection.hqHeight = null;
      state.selectedQualityMap.set(itemKey, currentSelection);

      // Cập nhật UI selection & CTA button
      qualitySec.querySelectorAll('.quality-card-btn').forEach((b) => b.classList.remove('active'));
      qBtn.classList.add('active');
      updateCtaLabel();
    });

    qualityGrid.appendChild(qBtn);
  });

  qualitySec.append(qualityHeader, qualityGrid);

  // 3. YouTube HQ Native Host Options (nếu là YouTube)
  let hqSelect = null;
  if (info.platform === 'youtube' && info.videoId) {
    const hqBox = document.createElement('div');
    hqBox.className = 'hq-box';

    const hqLabel = document.createElement('span');
    hqLabel.className = 'hq-label';
    hqLabel.innerHTML = '⭐ Ghép HQ (yt-dlp):';

    hqSelect = document.createElement('select');
    hqSelect.className = 'hq-select';
    [
      ['', 'Chọn độ phân giải cao…'],
      ['2160', '4K Ultra HD (2160p)'],
      ['1440', '2K Quad HD (1440p)'],
      ['1080', 'Full HD 1080p'],
      ['720', 'HD 720p'],
    ].forEach(([val, txt]) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = txt;
      hqSelect.appendChild(opt);
    });

    hqSelect.addEventListener('change', () => {
      if (hqSelect.value) {
        currentSelection.isHq = true;
        currentSelection.hqHeight = Number(hqSelect.value);
        currentSelection.quality = `${hqSelect.value}p (yt-dlp)`;
        state.selectedQualityMap.set(itemKey, currentSelection);
        qualitySec.querySelectorAll('.quality-card-btn').forEach((b) => b.classList.remove('active'));
      } else {
        currentSelection.isHq = false;
        currentSelection.hqHeight = null;
        if (info.variants && info.variants[0]) {
          currentSelection.variantUrl = info.variants[0].url;
          currentSelection.quality = info.variants[0].quality;
        }
      }
      updateCtaLabel();
    });

    hqBox.append(hqLabel, hqSelect);
    qualitySec.appendChild(hqBox);
  }

  // 4. File name indicator
  const fileNameRow = document.createElement('div');
  fileNameRow.className = 'file-name-preview';
  fileNameRow.innerHTML = `
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
      <polyline points="14 2 14 8 20 8"></polyline>
    </svg>
    <span>${info.filename}</span>
  `;

  // 5. Preview Player Container
  const playerWrap = document.createElement('div');
  playerWrap.className = 'preview-player-wrap';

  // 6. Action Row: Main CTA + Secondary buttons
  const ctaGroup = document.createElement('div');
  ctaGroup.className = 'cta-group';

  const btnCta = document.createElement('button');
  btnCta.className = 'btn-cta-main';

  function updateCtaLabel() {
    const qShort = currentSelection.quality.replace(/^(HD|SD)\s*/i, '').replace(/\s*✓\s*$/, '').trim();
    btnCta.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      Tải xuống (${qShort || 'Video'})
    `;
  }
  updateCtaLabel();

  // Xử lý sự kiện click nút Tải
  btnCta.addEventListener('click', async () => {
    if (btnCta.disabled) return;

    if (currentSelection.isHq && info.videoId) {
      // Tải HQ qua yt-dlp Native Host
      const watchUrl = `https://www.youtube.com/watch?v=${info.videoId}`;
      await runHqDownload(watchUrl, currentSelection.hqHeight, btnCta, state, () => render(state, el, callbacks));
    } else {
      // Tải trực tiếp
      const targetItem = {
        ...item,
        url: currentSelection.variantUrl || item.url,
        label: currentSelection.quality || item.label,
      };
      await runDownload([targetItem], btnCta, state, () => render(state, el, callbacks));
    }
  });

  const secondaryRow = document.createElement('div');
  secondaryRow.className = 'secondary-actions-row';

  const btnPreview = document.createElement('button');
  btnPreview.className = 'btn-secondary-action';
  btnPreview.innerHTML = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>
    Xem thử
  `;

  let isPreviewing = false;
  let previewBlobUrl = null;

  async function togglePreview() {
    isPreviewing = !isPreviewing;
    if (isPreviewing) {
      state.activePreviewUrl = currentSelection.variantUrl || item.url;
      playerWrap.innerHTML = '';
      btnPreview.classList.add('active');
      btnPreview.innerHTML = '✖ Đóng xem';
      playerWrap.classList.add('show');

      const isTikTok = info.platform === 'tiktok' || (tiktok.isTikTokItem && tiktok.isTikTokItem(item));
      if (isTikTok && state.tabId != null) {
        playerWrap.innerHTML = '<div class="preview-loading"><span class="spinner"></span> Đang nạp video xem thử từ TikTok…</div>';
        const res = await fetchPreviewFromTab(state.tabId, state.activePreviewUrl);
        if (!isPreviewing) return;
        if (res && res.ok && res.dataUrl) {
          const [hdr, b64] = res.dataUrl.split(',');
          const mime = hdr.match(/:(.*?);/)?.[1] || res.mimeType || 'video/mp4';
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: mime });
          previewBlobUrl = URL.createObjectURL(blob);

          playerWrap.innerHTML = '';
          const video = document.createElement('video');
          video.src = previewBlobUrl;
          video.controls = true;
          video.autoplay = true;
          video.playsInline = true;
          playerWrap.appendChild(video);
          return;
        }
      }

      if (!isPreviewing) return;
      playerWrap.innerHTML = '';
      const video = document.createElement('video');
      video.src = state.activePreviewUrl;
      video.controls = true;
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.onerror = async () => {
        if (!isPreviewing) return;
        if (state.tabId != null) {
          playerWrap.innerHTML = '<div class="preview-loading"><span class="spinner"></span> Đang nạp video xem thử từ phiên tab…</div>';
          const fallbackRes = await fetchPreviewFromTab(state.tabId, state.activePreviewUrl);
          if (!isPreviewing) return;
          if (fallbackRes && fallbackRes.ok && fallbackRes.dataUrl) {
            const [hdr, b64] = fallbackRes.dataUrl.split(',');
            const mime = hdr.match(/:(.*?);/)?.[1] || fallbackRes.mimeType || 'video/mp4';
            const bin = atob(b64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            const blob = new Blob([bytes], { type: mime });
            previewBlobUrl = URL.createObjectURL(blob);

            playerWrap.innerHTML = '';
            const fallbackVideo = document.createElement('video');
            fallbackVideo.src = previewBlobUrl;
            fallbackVideo.controls = true;
            fallbackVideo.autoplay = true;
            fallbackVideo.playsInline = true;
            playerWrap.appendChild(fallbackVideo);
            return;
          }
        }
        playerWrap.innerHTML = `<div class="preview-error">
          ${isTikTok
            ? 'Không thể xem thử trực tiếp do hạn chế phiên TikTok. Bạn hãy bấm nút <b>Tải xuống</b> để lưu video.'
            : 'Không phát được bản xem thử trực tiếp. Bạn hãy bấm nút <b>Tải xuống</b> để lưu video.'}
        </div>`;
      };
      playerWrap.appendChild(video);
    } else {
      state.activePreviewUrl = null;
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
        previewBlobUrl = null;
      }
      playerWrap.innerHTML = '';
      playerWrap.classList.remove('show');
      btnPreview.classList.remove('active');
      btnPreview.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        Xem thử
      `;
      if (state.hasPendingReload) {
        state.hasPendingReload = false;
        if (typeof callbacks.load === 'function') callbacks.load();
      }
    }
  }

  btnPreview.addEventListener('click', togglePreview);
  thumbBox.addEventListener('click', togglePreview);

  if (autoPreview) {
    setTimeout(() => {
      if (!isPreviewing) togglePreview();
    }, 60);
  }

  const btnCopy = document.createElement('button');
  btnCopy.className = 'btn-secondary-action';
  btnCopy.innerHTML = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
    </svg>
    Copy link
  `;
  btnCopy.addEventListener('click', async () => {
    const urlToCopy = currentSelection.variantUrl || item.url;
    await navigator.clipboard.writeText(urlToCopy);
    btnCopy.textContent = '✓ Đã copy';
    setTimeout(() => {
      btnCopy.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
        Copy link
      `;
    }, 1500);
  });

  secondaryRow.append(btnPreview, btnCopy);
  ctaGroup.append(btnCta, secondaryRow);

  card.append(mediaRow, qualitySec, fileNameRow, playerWrap, ctaGroup);
  return card;
}

export function renderOtherItem(item, state, el, callbacks = {}) {
  const info = parseItemInfo(item, state.currentTabUrl);
  const itemKey = getItemKey(item);
  const isSelected = state.selectedHeroKey && (state.selectedHeroKey === itemKey || state.selectedHeroKey === item.url);

  const li = document.createElement('li');
  li.className = 'other-item' + (isSelected ? ' is-selected' : '');
  li.title = 'Bấm để xem thử và tải video này';

  const icon = document.createElement('div');
  icon.className = 'other-item-icon';
  icon.textContent =
    info.platform === 'youtube' ? '▶️' :
      info.platform === 'facebook' ? '🔵' :
        info.platform === 'tiktok' ? '🎵' :
          info.platform === 'instagram' ? '📸' : info.platform === 'x' ? '𝕏' : '🎬';

  const main = document.createElement('div');
  main.className = 'other-item-main';

  const title = document.createElement('div');
  title.className = 'other-item-title';
  title.textContent = info.title;
  title.title = info.title;

  const sub = document.createElement('div');
  sub.className = 'other-item-sub';
  sub.textContent = `${info.platformName} • ${info.quality}`;

  main.append(title, sub);

  function selectAndPreview(e) {
    if (e) e.stopPropagation();
    state.selectedHeroKey = itemKey;
    state.autoStartHeroPreview = true;
    render(state, el, callbacks);
    if (el.mainContainer) {
      el.mainContainer.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  // Click vào toàn bộ card để đưa lên Hero Card và tự động phát preview
  li.addEventListener('click', selectAndPreview);

  const actions = document.createElement('div');
  actions.className = 'other-item-actions';

  // Nút [👁️ Xem] (Preview)
  const prevBtn = document.createElement('button');
  prevBtn.className = 'btn-mini preview';
  prevBtn.innerHTML = '👁️ Xem';
  prevBtn.title = 'Xem thử video này trước khi tải';
  prevBtn.addEventListener('click', selectAndPreview);

  // Nút [⬇️ Tải]
  const dlBtn = document.createElement('button');
  dlBtn.className = 'btn-mini primary';
  dlBtn.textContent = '⬇️ Tải';
  dlBtn.title = 'Tải trực tiếp video này';
  dlBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    runDownload([item], dlBtn, state, () => render(state, el, callbacks));
  });

  // Nút [Copy]
  const cpBtn = document.createElement('button');
  cpBtn.className = 'btn-mini';
  cpBtn.textContent = 'Copy';
  cpBtn.title = 'Sao chép link tải';
  cpBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(item.url);
    cpBtn.textContent = '✓';
    setTimeout(() => (cpBtn.textContent = 'Copy'), 1200);
  });

  actions.append(prevBtn, dlBtn, cpBtn);
  li.append(icon, main, actions);
  return li;
}
