# MIMIC 元件外觀 Phase（G）＋按鈕層級（V12）— 設計

> 2026-12-11，驗收 session（小德）寫，Ed 確認。基線 `c9aaa81`（UX 軌 5 合併後）。
> 原型：claude.ai 頁面「MIMIC 像素 UI 元件原型」（https://claude.ai/artifact/3SamydAQfyUahhX5Nvhafe）。

## 1. 目標
1. 把 app 的小元件從「CSS 色塊＋圓角 4px」換成像素風的 CSS 畫法（原型的 A）：兩階切角、亮暗立體邊、按下反轉。任何裝置像素比都銳利，不用新美術。
2. 同時整理按鈕層級（V12）：亮金只給主要 CTA，天藍拿掉，危險動作一律紅。

## 2. Ed 的決定
- 2026-12-08：小元件走 A（CSS 切角＋inset 亮暗邊）；大外框（對話框、公告板、筆記本、木框）維持現有像素圖九宮格；小圖示（勾、下拉箭頭）可像素化；字體不動。不採用 B（像素圖九宮格小元件：1.25×／1.5× 有接縫）。切角兩階。
- 2026-12-11：V12 併進這個 Phase，照規則改（§5），逐顆對照表附在報告由小德驗收，有疑義才問 Ed。列表上的確認鈕（確認已付款／已收款／已投入／送出或收到代墊、退回款）維持亮金。

## 3. 範圍
| 元件 | 位置 | 備註 |
|---|---|---|
| 按鈕 `PixelButton` | `shared/ui/pixel-button.tsx`、`app/globals.css` `.pixel-button` | 115 處（2026-12-11 盤點：預設亮金 43、天藍 37、紅 17、白 18） |
| 做成按鈕的連結 | `<Link className="pixel-button">`：`app/app/groups/page.tsx`、`app/offline/page.tsx`、`features/groups/group-detail.tsx`、`features/groups/group-list.tsx`、`shared/pwa/update-notice.tsx`、`shared/ui/app-route-state.tsx` | 照按鈕處理 |
| 輸入框、下拉、日期 | `.pixel-field__input`（`PixelField` 和直接用 class 的地方） | 日期只換外框，系統日曆維持 |
| 標籤 chip | `features/expense-form/tag-chips.tsx`、`expense-form.css` `.taxonomy-tag-chip` | |
| 勾選框 | 共同分帳表單、基金支出表單、訂正表單、群組表單 | 用原生 input，改外觀 |
| 單選 | 群組表單、基金支出表單、設定頁語言 `shared/i18n/language-switch.tsx` | |
| 公告板變體 | `globals.css` `.board .pixel-button`、`.board select.pixel-field__input` | 暗底 |
| 5A 新增的 | 編輯對話框的刪除鈕（`.expense-form__delete`）、toast 關閉鈕 | 照新規則 |

不在範圍：大外框、場景、Mimiku、導覽列圖示、字體、文案、版面配置、5A 的整列焦點框（只檢查它和新外觀不衝突）。

## 4. 畫法
- **單位**：一個像素＝2 CSS px。所有尺寸是 2 的倍數。
- **外形**：深色外輪廓（`--mimic-color-hud-dark`；公告板上用 board-rule），四角各切兩階（2px＋2px）。
- **內面**：內縮 2px，底色＝變體顏色；立體邊 `inset 2px 2px 0 <亮>, inset -2px -2px 0 <暗>`。
- **落影**：外輪廓往下多 3px 的暗色（取代現在的 `--mimic-shadow-pixel`），同樣切角。
- **建議做法（不改 DOM）**：按鈕本身透明、不裁切；外輪廓＋落影畫在 `::before`、內面＋立體邊畫在 `::after`，兩者用 `clip-path: polygon(...)` 切角、`z-index:-1`＋按鈕 `isolation:isolate`。這樣：
  - 按鈕的 `outline`（focus）不會被 `clip-path` 剪掉；
  - 對外 API、DOM 結構、測試選擇器都不變；
  - 落影和外輪廓同色，可以用同一層往下延伸。
  - `<input>`／`<select>` 沒有偽元素：用外層（`PixelField` 的 wrapper，或新增 `.pixel-input-frame`）畫框，focus 外框畫在外層 `:focus-within`。直接用 class 的 input／select 要逐一換成同一結構。
  - 勾選框、單選：`appearance:none` 的原生 input 本身畫框（`clip-path`），勾號／圓點用 `clip-path` 或 data URI SVG 的階梯形；focus 外框畫在外層 label（`:has(:focus-visible)`），不能畫在被裁切的 input 上。保留原生語意和鍵盤操作。
  - 實作者可以換做法，但要達到同樣的結果，並在報告說明。
- **尺寸不變**：每個元件的外框盒（`getBoundingClientRect`）在基線和候選必須相同（高度、寬度、位置）。落影、外輪廓都畫在既有的盒子內或往下的落影區（現在的落影也是 3px）。版面不能動。
- **狀態**：
  - 一般：如上。
  - hover：上移 1px（照現在）。
  - 按下：下移 2px、落影剩 1px、亮暗反轉。
  - focus：3px `--mimic-color-focus`、offset 3px（照現在），不能被裁切。
  - 停用：灰底（`--mimic-color-disabled-surface`）＋邊 `--mimic-color-disabled-edge`、沒有落影、沒有立體邊；用 4px 斜條紋底表達「不可用」（dashed border 在切角上會斷，不再用）。文字對比 ≥ 4.5:1。
  - 輸入框 invalid：外輪廓換 `--mimic-color-heart-critical`。
- **變體（V12 後只剩四種）**：
  | 變體 | 用途 | 內面 | 亮 | 暗 | 文字 |
  |---|---|---|---|---|---|
  | primary 亮金 | 主要 CTA | coin `#f4b83f` | `#fff0b8` | coin-deep `#b87918` | hud-dark |
  | secondary 紙面 | 一般次要動作 | warm-surface `#fff7df` | `#ffffff` | line `#d9c7a8` | hud-dark |
  | ghost 平面 | 列上、行內、小動作 | 透明（沿用底色） | — | — | hud-dark；只有外輪廓、沒有落影和立體邊 |
  | danger 紅 | 刪除、離開、封存、丟棄 | heart `#d74f4f` | `#f09a8a` | `#8f2b2b` | surface-raised |
  - 新顏色加進 `styles/tokens.css`（亮暗兩色用新 token，不寫死）。
  - 天藍 `secondary` 的外觀移除；`data-emphasis="secondary"` 改成紙面。
  - 公告板（暗底）用 CSS 變數覆寫：外輪廓 board-rule、紙面改暗鐵面（`--mimic-color-hud-raised`）＋淺字，危險 `#a52c35`。
  - 輸入框、下拉：白底、**內凹**（左上暗 line、右下亮）。下拉箭頭換成階梯形。
  - 標籤 chip：未選＝紙面＋暗鐵輪廓；選取＝暗鐵面＋黃銅（`--mimic-color-dialogue-edge`）亮邊、淺字。不用亮金。
- **對比**：每個變體在淺底、公告板暗底、對話框上，文字 ≥ 4.5:1、外輪廓或 focus 外框和背景 ≥ 3:1。

## 5. 按鈕層級規則（V12）
1. **亮金 primary**：每個畫面、每個對話框最多一顆，是完成這件事的那顆（對話框的送出、頁面的主要新增，例如「記一筆支出」「新增共同支出」「新增基金支出」「開始結算」「邀請成員」）。**例外**：列表上的確認鈕維持亮金（Ed 2026-12-11）。
2. **紅 danger**：刪除、丟棄、離開（群組、寶箱）、封存、結束參與、取消這次結算、移除連結的確認；打開這類確認對話框的觸發鈕也用紅。5A 編輯對話框的刪除鈕改用 danger（拿掉 `.expense-form__delete` 的自訂樣式）。
3. **紙面 secondary**：其他一般動作：取消、重新讀取、載入更多、複製、分享、之後再說、管理類別與標籤、新增更正、建立投入排程、第二個新增（例如個人頁的「新增寶箱」）。
4. **平面 ghost**：列上和行內的小動作：編輯私人資訊、移除連結（觸發）、上一月／下一月、更正、略過、改為參與者、再試一次、對話框右上關閉。
5. `PixelButton` 的 `emphasis` 改成**必填**（拿掉預設的 primary），每個呼叫點都要明確寫；typecheck 會抓漏掉的。
6. 同一畫面出現兩顆亮金（不算列上確認鈕）就是錯；報告要列出每個畫面／對話框的亮金數。
7. 規則判斷不了的，照最接近的規則做，並在報告列出來給小德。

## 6. 驗證
1. **停止點：樣張**。先只做 §4 的樣式（不動任何呼叫點），做一頁樣張（測試用路由或 Playwright 直接 render 元件皆可，不進 production 路由）：四種變體 × 一般／hover／按下／focus／停用，在淺底、公告板、對話框三種背景；輸入框（一般／focus／invalid／停用）、下拉、日期、勾選框、單選（選／未選／focus／停用）、標籤 chip（選／未選）。每張在裝置像素比 1／1.25／1.5／2／3 截圖並放大 4 倍，附對比度表。**停下來給 Ed 看**，確認後才做 §5 和全頁回歸。
2. **對照表**：每顆按鈕一列：檔案、行、文字（zh-TW）、所在畫面、舊變體、新變體、依據的規則編號。另外列每個畫面／對話框的亮金數。
3. **像素回歸**（`docs/design/pixel-regression-standard.md`，容差 0）：
   - 狀態：沿用 5A（16 個）＋5B（7 個）的狀態清單（重複的合併），三語 × 6 個 viewport。
   - E＝每個換外觀的元件盒，加上落影、focus 外框的外溢（§4.1 的算法）。
   - **另外驗**：每個元件的盒子在兩邊相同（§4「尺寸不變」），E 以外 0 差異。盒子變了就停下。
4. **縮放實拍**：主要按鈕、紙面按鈕、輸入框、下拉、勾選框、單選、標籤 chip，在 DPR 1／1.25／1.5／2／3 截圖放大，不能有接縫、單邊粗細不一、切角缺口。
5. **鍵盤**：Tab 走過每種元件，focus 外框完整可見、不被裁切；勾選框、單選用空白鍵切換正常。
6. **320×568**：主要按鈕都還在首屏（盒子不變的話自然成立，仍要抽查記帳、編輯、刪除確認、結算對話框）。
7. **測試**：typecheck、lint、Vitest 全套、`npm run build`（webpack）、web Dockerfile、real-backend e2e（至少 5A 的 6 個＋`navigation-home-tasks`＋`invitation-flow`；`i18n-phase-2i` 已知不穩定，失敗要對照基線）。
8. 新字串：預計沒有；有的話三語。

## 7. 不做／之後
- 英文或像素字型小標。
- 大外框、導覽列、場景。
- 共同基金支出的編輯 UI。
