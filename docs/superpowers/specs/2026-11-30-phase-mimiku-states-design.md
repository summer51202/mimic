# Phase Mimiku 狀態圖換成 v1 原生像素圖

- 日期：2026-11-30（小德起草；Ed 的決策見 §1）
- 狀態：已核准，待實作。排在 Avatar 動畫（`0787b8a`）之後，只動 web，沒有 API。基線＝把本 spec 放進 repo 的 commit（以下寫 `<SPEC>`）。
- 像素回歸：依 `docs/design/pixel-regression-standard.md`。
- 分工：
  - Codex：重畫 4 種表情 × 2 種尺寸，要 Ed 核准；
  - Claude Code：接程式、跑驗證；
  - 小德：spec、審圖、驗收、commit。

---

## 1. Ed 已定的決策（2026-11-30）
1. 改成**原生尺寸重畫**，不直接用 512 圖縮小。尺寸對齊 Home 的 Mimiku：desktop 118×123、phone 96×100。一律以 1× 或 2× 整數倍顯示。
2. 每頁用的表情：

| 頁面 | 現在 | 改成 |
|---|---|---|
| 登入、註冊（`auth-form.tsx`） | 舊 idle；出錯時舊 serious | v1 idle（沿用 Home 的圖，會呼吸、眨眼）；出錯時 v1 serious |
| 路由錯誤（`app-route-state.tsx`） | 舊 serious | v1 serious |
| 邀請：建立、接受（`invite-create-panel.tsx`、`invite-accept-panel.tsx`） | 舊 reminder；接受出錯時舊 serious | v1 reminder；出錯時 v1 serious |
| 離線頁（`app/offline/page.tsx`） | 舊 idle | v1 **concerned** |
| 功能介紹（`app/(public)/features/page.tsx`） | 舊 thinking | v1 **working** |

## 2. 現況（2edaf2c 盤點）
- 舊圖：`web/public/pixel-ui/characters/mimiku-{idle,happy,thinking,reminder,serious,lost}.png`。
  - 都是 512×512 的繪畫式圖，約 6.6 萬色，不是整齊的像素格子；
  - 頁面上縮成大約 112–240px 顯示，再套 `pixel-art`（`image-rendering: pixelated`），所以邊緣有鋸齒。
- `pixel-ui-assets.ts` 裡的 `pixelUiRoles.dashboard`、`emptyGroup`、`emptyFund`、`success` 沒有任何地方使用；`mimiku-happy`、`mimiku-lost` 也沒有頁面在用。
- v1 已核准的 512 圖在 `docs/design/assets/approved/page-visual-v1/mimiku/`：`state-{idle,serious,reminder,concerned,happy,working}`。這些也是繪畫式的，只能當外觀參考。
- Home 的 Mimiku 是原生像素圖：
  - `v1/scenes/home/actors/mimiku-{desktop,phone}.png`，分別是 118×123 和 96×100；
  - 待機動畫在 `motion/mimiku-idle-{desktop,phone}.png`。
  - 這就是 v1 idle 的原生版。

## 3. 素材（Codex）
- 要新畫的：`serious`、`reminder`、`concerned`、`working`，每種都要 desktop（118×123）和 phone（96×100），共 8 張。
  - 外觀以 v1 已核准的 512 圖為準；
  - 線條、色票、像素密度、腳底位置要和 Home 的 Mimiku 原生圖一致，放在一起要像同一套。
- idle 不重畫，直接用 Home 的 actor 圖和 idle 動畫 sheet。
- 規則（2026-11-30 修正後）：
  - 透明背景、硬邊；
  - **表情遮罩以外的每個像素，和同尺寸的 Home actor 逐像素相同（RGBA）**；遮罩內只能用 actor 裡已經有的顏色。第一版做了全圖 32 色減色，被退回；理由是從 idle 切換到 serious 時，應該只有臉在變；
  - 不能畫文字、數字、金額；
  - **Mimiku 沒有手**，`working` 是用嘴和舌頭咬著羽毛筆，和 v1 原圖一樣；
  - 表情符號（汗滴、怒線、驚嘆線）只能用 v1 原圖已經有的。
- **狀態**：G1 的 8 張已由 Ed 於 2026-11-30 核准，放在 `docs/design/assets/reviews/2026-11-30-mimiku-states/`（`build-states.cjs` 會檢查遮罩外差異為 0）。
- **注意**：reminder 的驚嘆線碰到畫布頂邊；desktop concerned 的汗滴碰到畫布右邊。實作時不能裁切，也不能加會吃掉邊緣的遮罩。
- 輸出：核准圖複製到 `docs/design/assets/approved/page-visual-v1/mimiku-native/`，照 `assets:promote` 流程放進 `web/public/pixel-ui/v1/mimiku/state-<name>-<variant>.png`，並更新 `production-asset-manifest.json`。

## 4. 程式（Claude Code）
- 新增一個共用元件 `MimikuState`，參數是 `state`、`label`，再加 class 或尺寸設定：
  - 依寬度選 desktop 或 phone 版，以整數倍（1× 或 2×）顯示，用 `image-rendering: pixelated`；
  - `idle` 用 Home 的 idle sheet，照 `motion-timing.json` 的 idle 規則播放；其他表情是靜態圖；
  - 頁面隱藏時暫停；reduced motion 時固定第 0 格。
- 每個使用處的尺寸規則：在每個斷點，選一個「版本 × 整數倍」，讓顯示高度最接近現在的高度，且不超過現在的高度 +10%。
  - 例：登入頁寬版現在是 240px → desktop 2× = 236px。
  - 最後的對照表寫在報告裡。
- 刪掉：
  - `web/public/pixel-ui/characters/` 整個資料夾；
  - `pixelUiFiles.characters`，以及沒用到的 `pixelUiRoles.*`；
  - 相關的測試資料。
  - 刪之前要用 grep 確認 repo 裡沒有其他引用（文件裡的歷史紀錄除外）。
- `alt` 文字照原本的字串，不新增字串，所以不需要日文審閱。
- **順便收尾（Avatar 動畫 Phase 留下的）**：
  - `web/public/pixel-ui/v1/avatars/<class>-full.png` 在 Home 改用動畫 sheet 之後，已經沒有任何 runtime 使用者；
  - 這一輪把它們連同 `promote-page-visual-assets.mjs` 裡的推進項目、相關測試一起刪掉；
  - manifest 的 16 筆 Phase Avatar 條目裡，`-full` 的 8 筆改成「已退役」，portrait 的 consumer 欄改成「Class picker and party roster」；
  - approved 資料夾裡的 192 master 保留，當作原始素材。

## 5. 驗證
- 像素回歸，三語 × 6 個視窗。
  - 預期差異只出現在 §1 表格裡的頁面，而且只在 Mimiku 的區域，加上它尺寸改變造成的版面位移；位移要在報告裡逐頁說明。
  - 其他頁面零差異，包括 Home。
- 截圖一律在 reduced motion 下。另外補一個 Playwright 檢查：登入頁的 idle 會播放。
- 溢出：三語 × 最窄寬度，每一頁都不能截斷或橫向捲動。
- web lint／typecheck／Vitest，CI 五個 job，兩個 web Dockerfile 都要能 build。

## 6. 停止點
1. 換圖後版面位移大到改變了文字換行，或讓主要按鈕跑出第一個畫面。
2. repo 裡還有地方引用舊圖，而且不是單純刪掉就好的情況。
3. 預期外的像素差異。
