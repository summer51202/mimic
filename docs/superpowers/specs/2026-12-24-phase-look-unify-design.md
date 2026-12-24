# 外觀統一 Phase（按鈕＋圓角卡片＋減字）— spec

- 日期：2026-12-24
- 決定者：Ed（2026-12-24：「按鈕統一可以」「三個一起做」）
- 原型：claude.ai「MIMIC 分析頁原型」畫布（https://claude.ai/artifact/8XUGMMMkcn4u1ADvAvkPJE）
  - 「圓角版」那一排（任務、我的寶箱、首頁、登入）＝卡片、輸入框、減字的樣子
  - 「按鈕統一」那一排：`按鈕家族（統一後）`、`要改的地方：現在 → 統一後`
- 只改 web。後端、API、資料表不動。

> **補改（2026-12-24，Ed 同意）**：①我的寶箱、共同分帳、共同基金三頁的浮動鈕直接打開這一頁的記帳視窗（不經網址，離線也能開）；其他頁維持連結 `?quick=1`。②設定、邀請成員、建立群組、加入群組不顯示浮動鈕，送出鈕維持亮金（取代 §4.2 對這四頁的處理）。

## 1. 目標與原則

Ed 回報「進 mimic 有時畫面不和諧」「文字說明太多會看了有點煩」。原因是三種卡片外框並存（粗墨框＋硬陰影／細米色圓角／皮革花框）、圓角和像素階梯混用、標題深藍、藍色連結、一個畫面兩顆亮金、標題三層重複、解釋句太多。

一句話規則：**容器圓角、能按能選的東西像素硬邊；墨色＋黃銅，亮金只給主要動作；每張卡一個標題。**

1. 容器（卡片、對話框、輸入框、下拉選單、首頁場景框）＝圓角＋墨色外框。
2. 動作按鈕＝Phase G 像素按鈕（兩階切角＋往下的硬陰影）。
3. 選擇鈕（期間、篩選、群組切換、記帳方式）＝同樣像素外框，不下陰影，選中＝墨色。
4. 文字按鈕＝墨色字＋黃銅底線。
5. 像素圖（Mimiku、場景、圖示、avatar）完全不動。
6. 不畫文字、數字、金額進像素；Mimiku 沒有手（沿用）。

## 2. 顏色

| token | 現在 | 改成 | 備註 |
|---|---|---|---|
| `--mimic-color-ink` | `#17213a`（深藍） | `#211a18` | 標題和內文不再是深藍 |
| `--mimic-color-ink-soft` | `#31405f` | `#5a4636` | 和 `notebook-text-soft` 同色 |
| 新增 `--mimic-color-card-shadow` | — | `#dccaa3` | 卡片往下的硬陰影 |
| 新增 `--mimic-color-link-underline` | — | `#b79556` | ＝`dialogue-edge`／`board-rule`，可直接引用 |

`--mimic-color-focus`（`#2f82d6`）只留給 focus 外框，**不再當連結字色**。改完後全站搜尋 `--mimic-color-focus` 和 `--mimic-color-sky`，除了 focus outline 和既有圖表以外不應該出現在文字或底色上；列在報告裡。

對比度：`#211a18` 和 `#5a4636` 對 `#fffaf0`／`#fff7df`／`#ffffff` 都 ≥ 4.5:1。請在報告附上對比度表（含深色底的 `#f0dfc4`／`#bc9b65` 對 `#39271e`）。

## 3. 容器

### 3.1 卡片（一種）
- `border: 3px solid var(--mimic-color-hud-dark)`；`border-radius: 16px`；`background: var(--mimic-color-surface)`；`box-shadow: 0 6px 0 var(--mimic-color-card-shadow)`。
- padding：手機 18px，≥ 768px 24px。卡片之間的間距 ≥ 18px（陰影要露出來）。
- 卡片裡的次層區塊（例如分析頁的共同基金區、匯入的候選帳目列、個人寶箱的分類列表區）：`border: 2px solid var(--mimic-color-line)`、`border-radius: 12px`、沒有陰影；或乾脆不加框，只用 `2px dashed var(--mimic-color-line)` 分隔線。**同一張卡片裡最多一層次層框。**
- 取代：
  - `.pixel-panel`（細米色 8px 圓角）
  - `PixelNotebook`（`pixel-notebook.module.css` 的皮革 `border-image`）：個人寶箱、共同分帳、共同基金、結算、參與者與封存
  - `.analysis-card`（3px 3px 往右下的陰影）
  - 其他自己畫粗墨框＋右下陰影的卡片（請 grep `box-shadow: 3px 3px 0`、`4px 4px 0`、`border: 2px solid var(--mimic-color-hud-dark)` 盤點）
- 做法建議：`PixelNotebook` 元件保留（DOM 和 class 不動，測試比較好過），只換 `.notebook` 的 CSS；`.pixel-panel` 同理。新增共用 class `.mimic-card`／`.mimic-card__sub` 給零散的卡片用。

### 3.2 深色底（公告板 `.board`、首頁場景對話框以外的深色區）
- `.board` 外框改成 `3px solid var(--mimic-color-board-rule)`、`border-radius: 16px`，沒有米色陰影（深色底上看不到）。其他顏色不動。

### 3.3 對話框
- `.pixel-dialog__frame`：拿掉皮革 `border-image`，改成卡片樣式（3px 墨框、16px 圓角、`surface` 底），沒有陰影（背後已有遮罩）。padding 手機 22px、≥ 768px 32px。
- `PixelDialogue`（首頁場景裡的黑底黃銅對話框）**不動**，它是場景的一部分。
- 里程碑慶祝（`milestone-celebration.module.css`）**不動**，它是全螢幕的特殊畫面。

### 3.4 輸入框、下拉選單、日期、多行文字
- 拿掉 Phase G 的像素 `border-image`；改成 `border: 3px solid var(--mimic-color-hud-dark)`、`border-radius: 10px`、`background: var(--mimic-color-surface)`、沒有 inset 陰影。
- 高度不變（`min-height: 2.75rem`）。錯誤狀態外框 `--mimic-color-heart-critical`；停用狀態外框 `--mimic-color-disabled-edge`、底 `--mimic-color-disabled-surface`。
- select 的箭頭：保留現有的階梯箭頭圖（它是圖示，不是外框）。
- 勾選框、單選鈕：維持 Phase G 像素樣子（屬於「選得了的東西」）。

### 3.5 首頁場景框
- 首頁像素場景的外框：3px 墨框＋16px 圓角，`overflow: hidden`；場景本身的像素不縮放、不位移（只是四角被裁掉）。確認場景上的「暫停動畫」和對話框沒有被圓角裁到。

## 4. 按鈕（照畫布「要改的地方」）

### 4.1 動作按鈕：`.pixel-button` 保留，變體剩三種
- `primary`（亮金）、`secondary`（米白／深色底上暗鐵）、`danger`（紅）。
- **拿掉 `ghost`**：現有 `data-emphasis="ghost"` 和沒寫 `data-emphasis` 的 `.pixel-button` 一律改成 `secondary`。
  - 例外：列表上、一行裡的小動作（例如「改」、「收起」）如果改成有底色的按鈕會太重，改成 §4.3 的文字按鈕。請在報告列出每一處你選了哪一種。
- V12 不變：每個畫面／對話框最多一顆亮金（列上確認鈕例外）；刪除、丟棄、離開、封存、結束參與、取消結算一律紅。

### 4.2 浮動「記一筆支出」（`.quickAction`）
- 改成 `.pixel-button[data-emphasis="primary"]` 的樣子（兩階切角、往下 3px 的墨色陰影、亮暗邊），保留 32px 圖示和字。
- 位置、高度變數（`--mimic-quick-action-*`）和量高度的 ResizeObserver 不動；按下狀態和像素按鈕一樣。
- **有浮動按鈕的頁面，頁面裡打開同一個記帳對話框的亮金按鈕要拿掉**（例如我的寶箱「日常支出」卡裡的「記一筆支出」`personal.record`）。如果頁面裡的按鈕記到別的寶箱或別的表單（不是浮動按鈕會開的那個），改成 `secondary`。請在報告列出每一頁的處理。

### 4.3 文字按鈕（新 class `.mimic-text-button`，`<a>` 和 `<button>` 都可以用）
- `color: var(--mimic-color-hud-dark)`；`font-weight: 700`；`text-decoration: underline 2px var(--mimic-color-link-underline)`；`text-underline-offset: 4px`；點擊區域高度 ≥ 44px（用 padding，不用改字級）。
- 深色底上字色 `--mimic-color-board-text`。
- 取代：登入／註冊頁的「建立帳號」「前往登入」（現在是藍色）、語言切換、「冒險日誌 →」、「開啟寶箱 →」、「還有 N 個你沒參與的寶箱 →」、其他 `text-decoration: underline` 的連結（請 grep 盤點）。

### 4.4 選擇鈕（新 class `.pixel-choice`，一律 `aria-pressed` 或 `aria-current`）
- 外框和 `.pixel-button` 同一套 `::before`／`::after`，`--px-drop: 0`、沒有亮暗邊；底 `--mimic-color-warm-surface`；選中 `--mimic-color-hud-dark` 底、`--mimic-color-dialogue-text` 字。最小高度 44px（手機可 40px＋點擊區補到 44）。
- 一排選擇鈕彼此間隔 8px（不黏在一起）；需要平均分配寬度的（分析頁週／月／年）用 `flex: 1`。
- 取代四種寫法：
  - 記帳對話框「填表格｜用一段話」（`.expense-entry__mode`）；「新」標籤保留
  - 分析頁「週／月／年」和範圍選擇（`.analysis-choices a`，維持 `<a aria-current>`）
  - 匯入確認頁篩選「全部／要注意／未分類」（`.import-filter`）
  - 共同群組切換（`group-switcher.module.css` `.groupChip`）：**選中改成墨色，不再用亮金**
  - 首頁「我的寶箱｜各群組」情境切換（若是另一套樣式也一併換）
- 分類／標籤勾選的 `taxonomy-tag-chip` 已經是像素外框，視覺上若和 `.pixel-choice` 不同，改成同一套；行為不動。

### 4.5 圖示按鈕
- 分析頁 ‹ ›、其他 icon-only 按鈕：`.pixel-button[data-emphasis="secondary"][data-icon-only="true"]`，44×44。
- 頂部列的齒輪、首頁場景的「暫停動畫」維持現狀（深色底上的工具，不加框）。

## 5. 減字

### 5.1 原則
- 一張卡只留一個標題；頁面標題上面的小標（eyebrow）和下面的介紹句，只要沒有說明規則或隱私，就拿掉。
- **說明規則、隱私、會不會刪資料、AI 會送出內容的句子一律保留**（例如 `personal.box.privacy`、各種 `deleteDescription`、`personalImport.ai.notice`、`personalImport.intro`、`personalImport.history.intro`、`pooled.createIntro`、`home.groupDescription`）。
- 「既有中文一字不改」仍然有效：本輪只允許**拿掉**下表的句子，以及 §5.3 的兩句改字。下表以外的文字都不動。
- 拿掉的 key：如果沒有別的地方用到，從 zh-TW／en／ja 三個檔一起刪；有用到就只拿掉這一處的顯示。`no-hardcoded-copy`、messages 測試要過。

### 5.2 拿掉的句子

| 畫面 | key | 現在的字 |
|---|---|---|
| 登入 | `auth.login.description` | 登入後繼續整理你的 mimic 共享紀錄。 |
| 註冊 | `auth.register.description` | 建立帳號後，咪咪庫會幫你接住共享紀錄的第一步。 |
| 登入／註冊 | 表單上方的「咪咪庫 / Mimiku」小字（brand speaker） | （只拿掉這兩頁的顯示） |
| 任務 | `tasks.eyebrow` | 任務板 |
| 任務 | `tasks.description` | 只列出現在由你確認、付款、收款或處理的事項。 |
| 任務 | `tasks.emptyDescription` | 寶箱都整理好了。之後若有需要你處理的事項，會出現在這裡。 |
| 任務、首頁 | `common.asOf`（「狀態時間：今天 17:31」）的顯示 | 只用在這兩處（`task-center.tsx`、`home-page.tsx`），兩處都拿掉；key 可刪 |
| 首頁 | `home.personalDescription` | 只看自己的日常支出，不把它和共同金流混在一起。 |
| 我的寶箱 | `personal.eyebrow` | 個人記帳 |
| 我的寶箱 | `personal.intro` | 把日常花費記下來，慢慢看懂自己的生活。 |
| 我的寶箱 | `personal.onlyChest` | 僅計入「…」的支出 |
| 我的寶箱 | `personal.breakdown` | 花在哪裡（月支出卡裡的第二個標題） |
| 我的寶箱 | `personal.record` 在「日常支出」卡裡的按鈕 | 見 §4.2（浮動按鈕已有） |
| 設定 | `settings.intro` | 管理你的帳號與公開識別資訊。 |
| 共同群組 | `groups.intro` | 選擇共同群組，或建立新群組、透過邀請加入。 |


### 5.3 改字（只有這兩句，Ed 已在畫布上看過）

| key | 現在 | 改成 | en／ja |
|---|---|---|---|
| `tasks.title` | 任務中心 | 任務 | 不動（Your quests／クエスト） |
| `auth.login.submitLabel` | 登入 mimic | 登入 | 不動（已經是 Log in／ログイン） |

### 5.4 任務頁空狀態
- 沒有待辦時：一張卡，「待處理」（既有 `tasks.todo`）＋數字 0＋既有 `tasks.empty`「目前沒有待辦」。不加新字串。
- 「目前沒有待辦」前面加一個像素勾勾圖示（CSS／SVG 階梯畫法，`aria-hidden`），顏色 `--mimic-color-coin-deep`。

## 6. 不做的事
- 字體、頂部列、底部選單、首頁場景內容、像素圖、動畫都不動。
- 塗鴉記號（畫布上「像素是筆觸，塗鴉是性格」）不在本輪。
- 不改任何流程、API 呼叫或路由。

## 7. 驗收

### 7.1 自動測試
- Vitest、e2e 全過（基線就失敗的 `polish-phase-2e`（4）、`i18n-phase-2i2`（3）、`home-phase-2c`（4）照舊列出；本輪若順手修好更好）。斷言拿掉的文字、舊 class、ghost、藍色連結的測試改成新期望，**不可以為了過測試把元件換回舊樣子**。
- 新增單元測試：`.pixel-choice` 的 `aria-pressed`／`aria-current` 都有；`.pixel-button` 沒有 `ghost` 和缺 `data-emphasis`（掃描所有 tsx）；有浮動按鈕的頁面頁內沒有開同一對話框的 primary。

### 7.2 畫面對照（取代本輪的像素回歸）
本輪全站外觀都會變，`pixel-regression-standard.md` 的 0 差異不適用。改成：
- 每個主要路由（登入、註冊、首頁、我的寶箱、匯入四步驟、記帳對話框（填表格／用一段話）、共同群組列表、群組詳情（共同分帳、共同基金、結算、參與者與封存）、邀請、任務（有待辦／沒有待辦）、分析（週／月／年）、設定、冒險日誌、離線頁、一個刪除確認對話框）：
  - 390×844 zh-TW **改前／改後**並排一張圖；
  - 320×568 en、ja 改後各一張；
  - 桌機 1280×800 zh-TW 改後各一張。
- 輸出一份 HTML 對照頁（`.tmp/look/review/index.html`，不 commit），小德驗收時看。
- 版面不能出現：文字被裁切、按鈕陰影被父層 `overflow: hidden` 切掉、卡片陰影被下一張卡蓋住、圓角裁到像素場景上的按鈕、320 寬水平捲動。
- 盤點表（報告裡）：被換掉的每個 class／元件 → 新樣式；ghost → secondary／文字按鈕 的每一處；頁內亮金被拿掉的每一頁；拿掉的每個 key（三語）。

### 7.3 其他
- 對比度表（§2）。
- focus：所有新樣式的 `:focus-visible` 仍是 3px `--mimic-color-focus` 外框，不被圓角或 `overflow` 裁掉。
- 深色模式不存在，不用處理。

## 8. 交付
- 分支 `look`（從本機 main），commit 分成：① token＋容器 ② 按鈕三種＋浮動按鈕 ③ 減字＋測試 ④ 對照截圖腳本（若有）。不 push。
- 報告：上面 §7 的所有清單＋截圖對照頁路徑＋已知問題。
