# Video Grabber 🎬

**Video Grabber** là tiện ích mở rộng Chrome (Manifest V3, `minimum_chrome_version: 116`) giúp tự động phát hiện, bắt luồng và tải video từ hầu hết trang web — hỗ trợ chuyên sâu cho **YouTube, Facebook, Instagram, TikTok, X (Twitter), Reddit, Pinterest, Vimeo, Dailymotion và Bilibili**.

Chạy được trên các trình duyệt Chromium: Google Chrome, Microsoft Edge, Brave, Cốc Cốc.

---

## ✨ Tính năng

- ⚡ **Bắt luồng thời gian thực:** hook `fetch`, `XMLHttpRequest`, `HTMLMediaElement.src`, `setAttribute('src')`, `play()` trong MAIN world; kết hợp `PerformanceObserver` và quét DOM/JSON nhúng ở ISOLATED world.
- 🎯 **Nhận diện "video đang xem":** tự đánh dấu video đang phát (kể cả Reels/Shorts/feed cuộn) và ghim lên đầu danh sách.
- 🎚️ **Chọn chất lượng:** gom nhiều biến thể (1080p/720p/480p…) thành một thẻ, chọn độ phân giải trước khi tải.
- 👁️ **Xem thử (Preview):** phát video ngay trong popup; tự fallback sang tải blob qua phiên của tab khi CDN chặn.
- ⬇️ **Tải linh hoạt:** `chrome.downloads` → nếu bị chặn (403/CORS) tự chuyển sang tải blob trong tab.
- ⭐ **YouTube HQ qua yt-dlp:** ghép hình + tiếng bằng `yt-dlp` + `ffmpeg` qua Native Messaging (720p → 4K), có thanh tiến độ.
- 🛠️ **Chẩn đoán & Debug:** trạng thái content script / MAIN world, thống kê nguồn bắt được, 25 sự kiện gần nhất, copy báo cáo, nút **Reload Ext & Tab** 1-click.
- 🎨 **5 giao diện:** Dark, Apple Light, Linear Tech, Nordic Frost, Warm Paper (lưu trong `localStorage`).

---

## 🚀 Cài đặt

### 1. Nạp extension

1. Clone/tải mã nguồn về máy.
2. Mở `chrome://extensions` (Edge: `edge://extensions`, Cốc Cốc: `coccoc://extensions`).
3. Bật **Developer mode** → **Load unpacked** → chọn thư mục dự án.
4. Ghim icon **Video Grabber** lên thanh công cụ.
5. Ghi lại **ID extension** hiển thị trên thẻ (cần cho bước Native Host).

### 2. Native Host (tùy chọn — chỉ cần cho YouTube 720p/1080p/2K/4K)

> [!NOTE]
> Tải Facebook, TikTok, Instagram, Reddit… và YouTube 360p **không cần** bước này.

Yêu cầu: **Python** trong PATH, `yt-dlp`, `ffmpeg`.

```powershell
cd native-host
.\install.ps1 -ExtensionId <ID_EXTENSION> -InstallDeps
```

- `-InstallDeps` tự cài `yt-dlp` và `ffmpeg` qua `winget` nếu chưa có.
- Script sinh ra `vg_host.bat` + `com.videograbber.ytdlp.json` (đã nằm trong `.gitignore`) và đăng ký host vào Registry cho Chrome / Edge / Brave.
- Gỡ cài đặt: `.\install.ps1 -Uninstall`.
- Sau khi cài, bấm **🔄 Reload** ở `chrome://extensions`.

---

## 📖 Sử dụng

1. Mở trang có video và **bấm Play** (extension cần luồng phát để nhận diện).
2. Bấm icon extension:
   - **Thẻ Hero** hiển thị video đang xem: tiêu đề, tác giả, thumbnail, thời lượng.
   - Chọn chất lượng → **Tải xuống**.
   - **Xem thử** để phát trước, **Copy link** để lấy URL trực tiếp.
3. Tab lọc: **⚡ Đang xem** / **Tất cả** / **File MP4**.
4. Danh sách **Các video khác đã phát hiện**: bấm để đưa lên Hero, hoặc dùng nút **👁️ Xem / ⬇️ Tải / Copy**.
5. Footer: **Tải tất cả**, **Copy tất cả URL**.
6. Không thấy video? Mở **🛠️ Chẩn đoán & Debug** → **Quét sâu lại trang** hoặc **🔄 Reload Ext & Tab**.

### YouTube chất lượng cao

- **Tải nhanh:** nút tải thường (luồng progressive có sẵn âm thanh, thường 360p).
- **Ghép HQ (yt-dlp):** chọn `720p / 1080p / 1440p / 2160p` trong ô **⭐ Ghép HQ (yt-dlp)** → tải. File MP4 hoàn chỉnh được lưu vào `Downloads`.

---

## 🏗️ Kiến trúc

```mermaid
flowchart TD
    subgraph MAIN world
        A["social/*/inject.js<br/>Hook fetch/XHR/src/play, parse JSON, React Fiber"] --> B["src/inject.js<br/>Điều phối module, lọc candidate"]
    end
    B -->|"window.postMessage"| C["src/content.js (ISOLATED)<br/>Lọc, phân loại, gom theo tab"]
    D["social/*/content.js<br/>Quét script/DOM, chuẩn hoá URL"] --> C
    E["src/media/engine.js<br/>classify: file / hls / dash / segment"] --> C
    C -->|"chrome.runtime.sendMessage (media:add)"| F["src/background.js (Service Worker)<br/>storage.session theo tabId, badge, tải file"]
    G["rules/referer.json<br/>DNR: gắn Referer/Origin/UA"] -.-> F
    F -->|"Native Messaging"| H["native-host/vg_host.py<br/>yt-dlp + ffmpeg"]
    I["src/popup.js + src/popup/*<br/>UI, preview, chẩn đoán"] <--> F
```

### Luồng dữ liệu

1. **MAIN world** (`inject.js` + `social/<platform>/inject.js`) hook mạng và media, bắt URL ứng viên, gắn metadata (`code`, `title`, `ytMeta`, `variants`…), gửi qua `window.postMessage`.
2. **ISOLATED world** (`content.js` + `social/<platform>/content.js`) nhận message, chuẩn hoá URL, loại ảnh/segment/manifest, phân loại bằng `media/engine.js`, gom theo URL rồi flush (debounce 400ms) lên background.
3. **Service Worker** (`background.js`) lưu danh sách theo `tab:<id>` trong `storage.session`, cập nhật badge, gọi các module social để dedupe/merge/đặt tên file và thực hiện tải.
4. **Popup** đọc `storage.session`, lọc/dedupe theo nền tảng, render thẻ Hero + danh sách, xử lý tải và preview.

### Cấu trúc thư mục

```
download-video-extension/
├── manifest.json                 # MV3: permissions, content scripts (MAIN + ISOLATED), DNR
├── rules/referer.json            # DNR: Referer/Origin/UA cho fbcdn, googlevideo, tiktok, twimg, redd.it, pinimg…
├── native-host/
│   ├── install.ps1               # Đăng ký host vào Registry + cài yt-dlp/ffmpeg
│   ├── vg_host.py                # Host Python: ping / download (yt-dlp + ffmpeg), báo tiến độ
│   └── vg_host.bat               # (sinh tự động) gọi Python
└── src/
    ├── background.js             # Service Worker: storage theo tab, tải file, native host
    ├── content.js                # Điều phối ISOLATED world
    ├── inject.js                 # Điều phối MAIN world
    ├── media/engine.js           # Phân loại media dùng chung
    ├── popup.html / popup.css    # Giao diện popup
    ├── popup.js                  # Orchestrator UI
    ├── popup/                    # state, elements, formatters, filters, render, download, preview, diagnostics, theme
    └── social/
        └── <platform>/           # fb, ig, ytb, tiktok, x, reddit, pinterest, vimeo, dailymotion, bilibili
            ├── inject.js         # MAIN world
            ├── content.js        # ISOLATED world
            ├── background.js     # mediaKey / ignoreItem / updateItem / formatFilename / handleDownload
            └── popup.js          # isXTab / isXItem / matchVideoCode / parseItemInfo / filterAndDedupe
```

### Interface module social

Mỗi nền tảng là một module độc lập; core chỉ gọi interface chung:

| World | Hàm chính |
| :--- | :--- |
| MAIN (`inject.js`) | `init`, `isPage`, `isCandidate`, `isApiRequest`, `scanResponse`, `onRequest`, `onVideoPlay`, `handleActivePlay`, `resolveVideo`, `decorateCandidate`, `isCurrentRequest`, `onUrlChange` |
| ISOLATED (`content.js`) | `isPage`, `matchVideoCode`, `isCandidate`, `isRejected`, `normalize`, `onCandidate`, `onProcessUrl`, `onVideoPlay`, `scanScripts`, `scanDeep` |
| Background | `mediaKey`, `ignoreItem`, `updateItem`, `formatFilename`, `handleDownload`, `probeDownload` |
| Popup | `isXTab`, `isXItem`, `matchVideoCode`, `parseItemInfo`, `filterAndDedupe` |

Thêm nền tảng mới = tạo thư mục `src/social/<name>/` với 4 file trên và khai báo vào `manifest.json` + các mảng import trong `background.js`, `popup.js`, `popup/formatters.js`, `popup/filters.js`.

---

## 🌐 Hỗ trợ theo nền tảng

| Nền tảng | Nguồn bắt | Ghi chú |
| :--- | :--- | :--- |
| **YouTube** | `ytInitialPlayerResponse`, Innertube `/youtubei/v1/player`, `googlevideo.com/videoplayback` | Tự lấy luồng Android (`c=ANDROID`) khi link web bị 403; bỏ qua luồng SABR; HQ qua yt-dlp |
| **Facebook** | JSON `browser_native_hd_url`, `playable_url`, `hd_src`…, React Fiber, stream `bytestart/byteend` | Hỗ trợ Reels, Watch, Group kín; dùng phiên đăng nhập của tab |
| **Instagram** | `video_versions`, `video_url`, `playback_url`, GraphQL, React Fiber | Reels, Post, Story; loại ảnh `t51/dst-jpg` |
| **TikTok** | `__UNIVERSAL_DATA_FOR_REHYDRATION__`, `SIGI_STATE`, `playAddr/downloadAddr`, `bitrateInfo` | Tải qua blob trong tab để vượt 403 của CDN Akamai |
| **X (Twitter)** | GraphQL `video_info`, `video.twimg.com`, DOM tweet | Giữ nhiều biến thể MP4/HLS, ưu tiên MP4 |
| **Reddit** | `reddit_video.fallback_url`, `shreddit-player`, `v.redd.it` | Sinh biến thể `DASH_<height>.mp4` |
| **Pinterest** | `__PWS_DATA__`, `video_list`, `v.pinimg.com` | |
| **Vimeo** | `playerConfig`, `player.vimeo.com/video/<id>/config` | Hỗ trợ iframe embed |
| **Dailymotion** | `player/metadata/video/<id>`, `dmcdn.net` | Hỗ trợ iframe embed |
| **Bilibili** | `__playinfo__`, `x/player/wbi/playurl`, `bilivideo.com` | DASH + durl, map mã chất lượng 8K→360p |
| **Trang khác** | `PerformanceObserver`, thẻ `<video>/<source>`, link `.mp4` | Chỉ tải file hoàn chỉnh; HLS/DASH/segment bị loại |

---

## 🔐 Quyền & quyền riêng tư

| Quyền | Mục đích |
| :--- | :--- |
| `activeTab`, `tabs` | Đọc tab đang mở, gửi message tới content script |
| `scripting` | Fallback preview/tải qua `executeScript` |
| `downloads` | Lưu file vào thư mục Downloads |
| `storage` | `storage.session` lưu danh sách video theo tab |
| `declarativeNetRequest` | Gắn `Referer`/`Origin`/`User-Agent` cho CDN (xem `rules/referer.json`) |
| `nativeMessaging` | Gọi `yt-dlp`/`ffmpeg` cục bộ cho YouTube HQ |
| `host_permissions: <all_urls>` | Bắt luồng trên mọi trang |

- Dữ liệu chỉ nằm trong `storage.session` của trình duyệt, **không gửi ra server nào**.
- Native Host chỉ chạy cục bộ, chỉ chấp nhận URL YouTube và chỉ cho phép đúng extension ID đã đăng ký.

---

## 🧰 Debug

- **Popup → 🛠️ Chẩn đoán & Debug:** trạng thái content script, MAIN world, PerformanceObserver, số URL bắt được theo nguồn (`inject`, `youtube`, `network`, `dom`, `fb-json`, `ig-json`), số bị loại, lỗi gửi, live logs.
- **DevTools Console của trang:** gõ `__VG__.status()`, `__VG__.items`, `__VG__.logs`, `__VG__.scan()`.
- **Service Worker:** `chrome://extensions` → *service worker* để xem log `[VG:Background]`.

---

## ❓ Xử lý sự cố

| Hiện tượng | Nguyên nhân | Cách khắc phục |
| :--- | :--- | :--- |
| `Chưa cài native host` khi tải HQ | Chưa đăng ký host hoặc ID extension thay đổi | Chạy lại `.\install.ps1 -ExtensionId <ID>` |
| `Chưa cài yt-dlp` / `Chưa cài ffmpeg` | Thiếu công cụ | `winget install yt-dlp.yt-dlp` và `winget install Gyan.FFmpeg` |
| YouTube chỉ thấy 360p | 720p+ là luồng DASH tách hình/tiếng | Dùng **⭐ Ghép HQ (yt-dlp)** |
| Facebook Group kín tải bị 403 | Token CDN hết hạn (~1–2 giờ) | Mở lại bài viết → **Quét sâu** |
| TikTok báo lỗi tải | CDN Akamai chặn CORS | Extension tự chuyển sang tải blob trong tab, đợi vài giây |
| Popup báo `Chưa phát hiện video` | Video chưa phát / script chưa nạp | Bấm Play → **Quét sâu** → **🔄 Reload Ext & Tab** |
| Không chạy trên `chrome://`, Web Store | Trình duyệt cấm extension | Không hỗ trợ |

---

## 📄 Bản quyền

Dự án phục vụ mục đích học tập, nghiên cứu kỹ thuật và sao lưu dữ liệu cá nhân hợp pháp. Vui lòng tôn trọng bản quyền và điều khoản dịch vụ của các nền tảng nội dung.
