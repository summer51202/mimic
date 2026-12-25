# Mimiku 浮動小幫手 — spec

- 日期：2026-12-25
- 決定者：Ed（2026-12-24：不要對話泡泡，直接浮在畫面上的 icon，能跟使用者小互動、像活的陪伴；原型「這樣不錯」）
- 互動原型：https://claude.ai/artifact/U3eHSnk1S1ZfbyjXqTrPaG（行為以原型為準）
- 素材（Ed 2026-12-25 核准，`2b40aae`）：`docs/design/assets/reviews/2026-12-24-mimiku-buddy/`
- 只改 web。沒有 API、沒有資料表。

## 1. 原則
- 陪伴，不打擾：不主動說話（2026-12-25 起，點一下或記好帳時說一句，見 §10）、不會自己跑到畫面中間、不擋按鈕。
- 不評價花費；Mimiku 沒有手；不畫文字進像素；圖只能整數倍縮放。
- 使用者可以關掉（每台裝置分開）。

## 2. 素材推進
- 圖的尺寸（Ed 2026-12-25 決定）：
  - 寬度 ≥ 768 用 desktop 118×123；
  - 寬度 < 768 用**小號 64×67**。96×100 在手機太大，不用在小幫手。
- 來源：
  - desktop：`docs/design/assets/reviews/2026-12-24-mimiku-buddy/`（`2b40aae`）；
  - 64：`docs/design/assets/reviews/2026-12-25-mimiku-buddy-small/`（`2b16ca9`）。
- 用 `assets:promote` 加 `--phase-mimiku-buddy`，推進到 `web/public/pixel-ui/v1/mimiku/buddy/`：
  - desktop：`held-desktop`、`sleep-desktop`、`lookbase-desktop`；沿用 `motion/mimiku-idle-desktop`、`motion/mimiku-adventure-complete-desktop`、`mimiku/state-concerned-desktop`。
  - 64（全部用小號自己的圖）：`idle-small`（3 格 sheet，第 3 格眨眼）、`happy-small`（2 格）、`concerned-small`、`held-small`、`sleep-small`、`lookbase-small`。
  - `eyes.json`：`desktop` 加 `small` 兩份。
- 也要複製到 `docs/design/assets/approved/page-visual-v1/mimiku-native/`；`production-asset-manifest.json` 加條目。
- 眨眼格雜點：查過了，是 idle sheet 第 2、3 格裡 alpha＝1 的像素，瀏覽器上看不見，只有不看透明度的審閱圖才看得到。不修首頁的圖；Codex 的紀錄在 `idle-fix/`，不推進。

## 3. 在哪裡出現
- 出現：登入後的 app 頁面（`PixelAppShell` 底下）。
- 不出現：
  - 首頁 `/app`：場景裡已經有 Mimiku；
  - 沒有浮動鈕的表單頁：設定、邀請成員、建立群組、加入群組（`showsFloatingRecord` 那一份清單，扣掉匯入、分析）；
  - 匯入頁和分析頁**要出現**。
- 暫時藏起來（條件消失後回來，位置不變）：
  - 任何對話框打開時（`dialog[open]`、記帳視窗、慶祝視窗）；
  - 手機鍵盤打開時（`visualViewport` 高度比視窗矮 150px 以上，或焦點在輸入框、多行文字框）；
  - 「記一筆」確認動畫（`record-ledger-companion`）播放時；
  - 列印時。
- 關掉：設定頁加一個勾選框「在這台裝置顯示 Mimiku 小幫手」，預設勾選，立即生效，存在 `localStorage`。設定頁本身不顯示 Mimiku，所以要在別頁才看得到效果。

## 4. 大小和位置
- 1× 顯示，不可以非整數縮放。
- 停止點 1 已過：靜態版截圖看過，Ed 決定手機改 64×67、桌機維持 118×123。
- **手機（< 768）**：
  - 預設在左下，距左邊 8px；
  - **下緣和浮動「記一筆支出」的下緣對齊**，在同一條高度；
  - 不和「記一筆」重疊（那顆在右下）。
- **桌機（≥ 768，有左側選單）**：
  - 預設停在**左側選單底部**，在選單寬度內水平置中，下緣距視窗底 16px；
  - 這樣不會蓋到內容；
  - 可以拖進內容區。
- 拖曳範圍：
  - 可以拖到任何高度，上限是頂部列下方 8px；
  - 放開後一定貼到最近的一邊，距邊 8px（桌機貼左時回到選單裡，水平置中）；
  - 貼右邊時，下限是「記一筆」上緣再往上 12px，不能壓在它上面。
- 位置（左／右、高度比例）存在 `localStorage`，每台裝置分開；旋轉螢幕或視窗改變大小時照比例重算並夾在範圍內。
- **頁底留白**：
  - 現在的 `--mimic-quick-action-clearance` 讓頁底不被「記一筆」蓋住；
  - 改成取「記一筆」和 Mimiku 兩者比較高的那個，但只在 Mimiku 顯示、停在內容區、而且在頁底那一條高度時；
  - 桌機停在選單裡、或被拖到頁面中段時不加；
  - 驗收：捲到最底時，「管理類別與標籤」「封存共同分帳寶箱」等最後一個按鈕整顆按得到（e2e 點它的四個角）。

## 5. 互動（照原型）

| 使用者做了什麼 | Mimiku 的反應 |
|---|---|
| 什麼都不做 | 每 2.6–5.8 秒眨眼（眨眼格 130ms）；身體每 600ms 上下 1 格 |
| 點畫面任何地方／桌機滑鼠移動 | 瞳孔看向那個點（用 `buddy-lookbase`＋`buddy-eyes.json` 畫瞳孔，八方向和中間，照 `range` 不超出眼白），1.6 秒後回正中 |
| 點 Mimiku | 開心圖（adventure-complete 前兩格交替）＋往上跳 1 次（steps）；1.2 秒（原 0.9 秒，§10）；說一句 |
| 0.7 秒內連點 3 下 | 左右抖 0.7 秒 |
| 按住後移動超過 6px | 換成 `held` 圖，身體每 90ms 左右晃 1 格，跟著手指走 |
| 放開 | 一格一格滑到最近的一邊（steps(5)，280ms），落地換擔心圖 450ms，再回 idle |
| 拖到畫面邊緣外放開（超過一半出畫面） | 躲在那一邊，只露出約 40% 的頭；點一下探出來（開心 0.7 秒） |
| 15 秒沒有任何互動 | 換 `sleep` 圖、停止上下晃；旁邊 2 個小圓點用 CSS 一上一下（不畫 Z） |
| 睡著時點任何地方 | 擔心圖 350ms（被吵醒），再看向點的地方 |
| 記好一筆帳（共同或個人，確認動畫結束後） | 開心圖＋跳 2 次，1.6 秒 |

- 點擊判斷：放開時移動 ≤ 6px 而且按住 < 400ms 才算「點」。按住不動超過 400ms 不算點，也不開始拖。
- 點 Mimiku 不能觸發底下元素的點擊（自己吃掉事件）；點別處時 Mimiku 只觀察，`pointerdown` 用 passive、不 `preventDefault`，不影響原本的點擊和捲動。
- 拖曳時要防止頁面捲動（只在 Mimiku 身上 `touch-action: none`）。

## 6. 動態效果
- `prefers-reduced-motion: reduce`，或首頁場景的「暫停動畫」開著（`pauseKey`）時：
  - 只換表情（眨眼、看向、開心、睡覺、被抓起來）；
  - 不上下晃、不跳、不抖、不滑；
  - 放開時直接出現在邊上。
- 分頁隱藏（`document.hidden`）時停掉所有計時器。
- 平常沒有動作時不跑 `requestAnimationFrame`；計時器每秒最多 2 次。

## 7. 實作
- 新元件 `shared/buddy/mimiku-buddy.tsx`（client），掛在 `PixelAppShell`。
- 狀態機寫成純函式（`buddy-state.ts`：事件進、狀態和畫面出），方便單元測試和 fake timers。
- 畫法 CC 決定（canvas 或疊圖），條件：
  - DPR 1／1.25／1.5／2／3 都銳利；
  - 瞳孔位置以原生像素為單位；
  - 圖載入失敗就整個不顯示。
- 無障礙：
  - Mimiku 是裝飾：`aria-hidden="true"`、不能取得焦點；
  - 鍵盤和讀屏使用者不受影響；
  - 分析頁的小結已經是頁面文字。
- 新字串（設定頁一句，三語；ja 列入審閱）：

| key（建議） | zh-TW | en | ja |
|---|---|---|---|
| `settings.buddy` | 在這台裝置顯示 Mimiku 小幫手 | Show Mimiku on this device | この端末で Mimiku を表示する |

## 8. 驗收
- web lint、typecheck、Vitest（狀態機：每一列 §5、§6 都有測試）、build。
- e2e（真的後端）：
  - 出現／不出現的頁面清單；
  - 對話框打開時藏起來；
  - 拖曳後貼邊、重新整理後位置還在；
  - 拖出邊緣變成躲起來、點一下出來；
  - 點畫面左上，瞳孔往左上（讀 `data-look` 之類的測試屬性）；
  - 15 秒睡覺（fake clock）；
  - 設定關掉後不出現；
  - 減少動態效果時沒有 transform 動畫。
- 像素回歸：
  - E＝Mimiku 的盒子（含躲起來的狀態），其他 0 差異；
  - 既有的截圖測試若被 Mimiku 擋到，測試裡用設定關掉，不要改期望值去容忍。
- 效能：
  - 閒置 60 秒內 main thread 沒有長任務；
  - 拖曳時 60fps 等級（附 Performance 截圖或數字）。
- 截圖（給小德驗收）：
  - 390 zh-TW：我的寶箱、共同分帳、任務、分析、匯入，各一張；
  - 拖曳中、躲起來、睡覺、開心各一張；
  - 1280 一張；
  - 320 en／ja 各一張。

## 9. 交付
- 分支 `buddy`（`.tmp/wt-buddy`）。
- commit 分開：① 素材推進 ② 靜態版（停止點 1）③ 互動 ④ 測試。
- 停止點 1 時先回報截圖，不要往下做。
- 不 push。報告 `.tmp/buddy/report.md`。

## 10. 說話（2026-12-25，Ed 核可原型，樣式 A）
- 時機：點一下說這一頁的下一句；記好一筆說一句（設定可關，預設開）。睡著或躲起來時點，只醒來或出來，不說。
- 一次一句，2.5 秒；拖曳、對話框、鍵盤、換頁時立刻收起。只說事實，不評論花費；沒有資料的句子跳過，都沒有才說通用句。
- 只用頁面已經載入的資料，不加 API。句子在 `shared/buddy/page-lines.ts`，位置與尖角在 `buddy-speech.tsx`，顏色是 `buddy-speech.module.css` 開頭的四個變數。
- 首頁沒有浮動的 Mimiku：點場景裡的那一隻說話。
- 對話框 `pointer-events: none`，文字是 `role="status"` 的真文字；「已記帳」提示會讓開。
