# 分析頁彩色化＋小修輪 5 — spec

- 日期：2026-12-24
- 決定者：Ed（2026-12-24：「墨色不錯」「2、3、4 沒問題」；小結不用泡泡，放頁面上；Mimiku 浮動小幫手下一輪）
- 原型：claude.ai「MIMIC 分析頁原型」畫布（https://claude.ai/artifact/8XUGMMMkcn4u1ADvAvkPJE）最下排「分析頁：顏色豐富一點」：
  - `分析頁：彩色＋墨色外框`（採用）
  - `分類顏色表`
  - `分析頁：小巧思`（像素月曆、分類展開、進場動畫）
- 前一輪：`docs/superpowers/specs/2026-12-23-phase-analysis-design.md`、`2026-12-24-phase-look-unify-design.md`。
- 後端＋web。後端只**加**東西，而且只在 web 要求時才回（見 §2），舊 web 不受影響。

## 1. 原則
- 不評價花多花少：不用紅綠表示多或少，箭頭和「多／少」字樣維持中性墨色。
- 顏色跟著分類走，不跟著排名；同一個分類在每一期、每個圖、每一頁都同色。
- 亮金 `#f4b83f` 留給主要按鈕，圖表不用。
- 圖表的每一塊顏色都有 2px 墨色外框（`#211a18`），色塊之間用 2px 墨線隔開，和卡片、按鈕同一條墨線。
- 顏色以外一定有文字或標籤（分類名、金額、圖例），色弱的人也讀得懂。

## 2. 後端：`GET /me/analysis` 加 `detail=2`

查詢參數 `detail=2` 時，回應**多三個欄位**；沒帶參數的回應一字不變（舊 web 的 strict schema 才不會壞）。

| 欄位 | 內容 |
|---|---|
| `categories[].system_key` | 系統分類的 key（例如 `category.food`），自訂分類為 `null` |
| `trend[].categories` | 每個趨勢區間按分類拆開：`[{ category_id, system_key, amount_minor }]`，金額規則和 `trend[].amount_minor` 完全相同（同樣的範圍、去重、更正），同一區間各分類加總必須等於該區間的 `amount_minor` |
| `days` | 這一期每一天的金額：`[{ date, amount_minor, count }]`，從 `range.start` 到 `range.end` 每天一筆（期間還沒結束時，今天以後的日子也要有，`amount_minor` 為 `"0"`、`count` 為 `0`，web 用 `range.today` 判斷「未來」）；只在 `period=week` 和 `period=month` 回，`year` 回空陣列 |

- 金額、範圍（scope）、幣別、去重、更正的規則全部沿用 `analysis-summary.ts`：新欄位只是同一批資料換個分組。
- 測試（spaces-db）：
  - 三個欄位的加總各自等於既有的 `summary.total`、`trend[].amount_minor`；
  - 不帶 `detail` 時回應和現在完全相同（快照比對 key 集合）；
  - 自訂分類 `system_key` 為 `null`；
  - 更正落在對的那一天；
  - 週和月的 `days` 筆數正確，年為空。
- 效能：2,000 筆資料下 `detail=2` 的月查詢仍在 300 ms 內（報告附數字）。

## 3. web：分類顏色

固定 8 色＋其他（已通過色盲辨識、相鄰色差和對比度檢查；明亮背景 `#fffaf0`）：

| 系統分類 | key | 顏色 |
|---|---|---|
| 飲食 | `category.food` | `#e0742b` |
| 住房 | `category.housing` | `#1f9e95` |
| 交通 | `category.transportation` | `#2f7fb5` |
| 娛樂 | `category.entertainment` | `#8b5cc7` |
| 購物 | `category.shopping` | `#b8860b` |
| 家庭與育兒 | `category.family` | `#e06a8c` |
| 日用品 | `category.household` | `#2e7d3a` |
| 水電與通訊 | `category.utilities` | `#9c4a2f` |
| 其他（其餘系統分類、自訂分類、未分類） | — | `#a89b8a` |

- 放在一個共用模組（例如 `features/analysis/category-colors.ts`），用 `system_key` 查，查不到就是「其他」。
- 「其他」灰色的分類在**分類列表**仍各自一列（名字照舊），只是色塊灰色；在**組成長條**和**趨勢柱子**裡，所有灰色分類合成一塊「其他」。
- 圖例、分類列的小色塊：12×12，2px 墨框。
- 顏色是視覺輔助，**金額、名稱的文字一律用墨色**，不用分類色。

## 4. web：分析頁改動（照畫布「彩色＋墨色外框」）

### 4.1 頂端小結（取代泡泡）
- 標題「花費分析」下面、期間選擇上面（或總額卡上面，擇一，以 320 寬首屏能看到總額為準，報告附截圖），一個淺底圓角區塊（`#f6ecd6`、10px 圓角、無外框），一到兩句：
  1. 「花最多的是{category}。」——這期金額最高的分類；
  2. 變化句：和上一期（同期）比，**增加金額最多**的分類和**減少金額最多**的分類，各取一個：
     - 兩個都有：「{up}比{before}多 {amount}，{down}少了 {amount2}。」
     - 只有增加或只有減少：只說那一半。
     - 變化的絕對值小於這期總額的 3%，就不算；兩個都不算時只說第一句。
     - 上一期完全沒有資料時不說第二句。
  - `{before}` 沿用既有的 `analysis.beforeSame.*`／`analysis.beforePast.*`。
- 金額格式沿用整數規則（V11）。程式照數字算，不用 AI。
- 這期沒有帳目時不顯示。
- 新字串（三語，見 §7）。

### 4.2 總額卡
- 總額下面加一條**組成長條**：高 20px，外框 2px 墨色，色塊之間 2px 墨線；照金額由大到小排，「其他」永遠放最後。
- 長條下面是圖例（色塊＋分類名，換行排列）。
- 原本「我的寶箱／共同分攤」那條咖啡色長條改成圖例旁兩個小標記：我的寶箱＝墨色實心方塊，共同分攤＝墨色斜紋方塊，後面接金額（既有字串 `analysis.sourceAmount`）。只在範圍「全部」時顯示（同現在）。

### 4.3 分類列表
- 每列：分類色塊＋名稱、變化（▲／▼＋既有 `analysis.delta.*`，墨色）、金額、展開記號。
- 長條：高 16px、2px 墨框、淺底 `#f1e6cf`；填色＝分類色，填色右端 2px 墨線；**上一期（同期）的位置**用一條 2px 墨色直線標出（超出長條上下各 3px）；長條的最大值＝這期和上一期所有分類中的最大值。
- 長條上方右側小字「黑線＝{before}」（新字串）。

### 4.4 分類展開（取代直接進明細）
- 點分類列：在原地展開一個淺底區塊（`#f6ecd6`、10px 圓角）：
  - 一行小字「{trendTitle}・平均 {amount}」（`trendTitle` 沿用既有 `analysis.trend.*`；平均＝6 個區間的平均，期間還沒結束的那一格照現有趨勢的算法）；
  - 6 根小柱子：該分類每個趨勢區間的金額（`trend[].categories`），分類色、2px 墨框，最後一格（期間還沒結束）用虛線框；底下標區間名（沿用趨勢的標籤）；
  - 文字按鈕「看明細 →」：走現在點分類列會去的明細（`category` 參數，行為不變）。
- 同一時間只展開一列；再點同一列收起。展開狀態不進網址。
- 分類列是 `<button aria-expanded>`，展開區塊有 `id` 對應 `aria-controls`。

### 4.5 趨勢（最近 6 個…）
- 每根柱子按分類疊色（`trend[].categories`），大的在下、「其他」最上；色塊之間 2px 墨線、整根 2px 墨框。期間還沒結束的那根用 2px 虛線外框（同現在的意思）。
- 每根柱子有 hover／focus 提示：區間名＋總額＋前三大分類金額；觸控點一下顯示，點別處收起。讀屏用既有 `analysis.trendSummary`。

### 4.6 像素月曆（新卡片，只在週、月）
- 放在分類卡和趨勢卡之間。標題：月「每一天」、週「這週每一天」（新字串）。
- **月**：7 欄（一到日，依介面語言的週起始；zh-TW／ja 從週一、en 從週日），一天一格正方形，2px 墨框，左上角小日期數字；**週**：7 格一排。
- 顏色：單一色相 5 階（`#f6ecd6`、`#f2c9a0`、`#e79a5e`、`#c96a2c`、`#8c4416`），依這一期非 0 天數的金額分位數（0、≤25%、≤50%、≤75%、>75%）決定；0 元用最淺；深色兩階的日期數字用白字。
  - 實作前用 dataviz 的對比檢查確認數字可讀，並附在報告。
- 今天：外加 3px 墨色外框。未來的日子：虛線、淡色，沒有填色。
- 下方：圖例「少 □□□□□ 多」、右側「{elapsed} 天裡有 {days} 天有支出」（新字串）。
- 點一格：導向明細清單，篩那一天。若現有明細 API 只能依分類查，**這輪只做 hover／點一下顯示「{date}：{amount}」**，不做導頁，報告註明。
- 每格是 `<button>`（或 `role="gridcell"` 加 `aria-label="{date}，{amount}"`），可以用鍵盤走。

### 4.7 常去的地方
- 每列前面加該地點最常見分類的色塊。後端 `places` 若沒有分類資訊，這項**不做**（不為它改 API），報告註明。

### 4.8 進場動畫
- 組成長條、分類長條、趨勢柱子、月曆格：載入和切換週／月／年／範圍時，用 `steps(6)` 在 0.4 秒內長出來（長條從左、柱子從下、月曆格逐列淡入），每列延遲 ≤ 60ms，總長 ≤ 0.8 秒。
- `prefers-reduced-motion: reduce` 時完全不播。
- 動畫只用 `transform`／`opacity`，不影響版面高度（像素回歸可以在動畫結束後拍）。

## 5. 小修輪 5（一起做）
1. **捷徑進記帳後斷線，關視窗跳離線頁**：關掉記帳視窗時，清掉網址的 `quick=1` 改用 `history.replaceState`（或 Next 的 shallow 更新），不要向伺服器重新取頁面。驗證：從任務頁帶 `?quick=1` 進我的寶箱 → 斷線 → 關視窗 → 停在原頁。
2. **浮動「記一筆支出」蓋住捲動中的內容**：往下捲時浮動鈕往下滑出畫面（`transform`，steps 動畫），往上捲、停止捲動 0.6 秒、或捲到頁尾時再滑回來。鍵盤焦點在它上面時不藏。`prefers-reduced-motion` 時直接隱藏和顯示，不滑。
3. **320 寬英文底部選單「My Chests」被切**：寬度 ≤ 360px 時，底部選單標籤允許換兩行、置中、行高收緊；不改字串。三語都要檢查 320 寬。
4. **首頁「最近分類」名稱沒有跟介面語言**：`GET /home` 的 `recent_categories[].category_name` 依 `users.locale`；web 改用 id 對照在地化的分類名稱（同小修輪 4 的 `shared/i18n/taxonomy-locale.ts` 做法）。後端不動。
5. **記帳分類選單有兩個「未分類」**：選單只留一個「未分類」（空值）。系統分類 `category.uncategorized` 不出現在選單；已經用它記的帳目照樣顯示「未分類」、照樣可編輯（編輯時視為空值或維持原值，CC 判斷後在報告說明，不能讓舊帳目存不回去）。分析頁的「其他」灰色包含它。
6. **一段話記帳的退款沒負號**：文字來源的退款／負數帳目在確認清單顯示負號，和 CSV 一樣（小修輪 4 的做法）。
7. **「50 美金」被當成寶箱幣別**：後端文字整理後檢查原文，金額旁邊出現和寶箱不同的幣別字樣時，那一列標既有的 `personalImport.review.flag.currency`（「幣別和寶箱不同」）並取消勾選：
   - 美金、美元、USD、US$
   - 日圓、日幣、円、JPY
   - 歐元、EUR、€
   - 人民幣、RMB、CNY
   - 港幣、HKD
   - 韓元、KRW
   - 台幣、新台幣、TWD、NT$（寶箱不是 TWD 時）

   不做匯率換算。加 eval 句子：每種幣別至少 1 句，且原本 60 句的結果不能變差。
8. **編輯帳目時金額欄顯示 `281.00`**：金額欄的初始值套用 V11 規則（小數全為 0 就省略），送出格式不變。
9. **e2e 基線失敗**：`polish-phase-2e`（4）、`i18n-phase-2i2`（3）、`home-phase-2c`（4）、`home-ledger-trigger-phase-2h`（2）、`landing-phase-2a`（10）、`asset-style-gate`（1）。逐一找原因：
   - 期望值過時（Phase G、外觀統一以前的樣子）→ 更新期望值；
   - 真的是 bug → 修；
   - 環境問題 → 註明。

   報告列表說明每一個。目標是這六支全綠。

## 6. 不做的事
- Mimiku 浮動小幫手（下一輪；原型 https://claude.ai/artifact/U3eHSnk1S1ZfbyjXqTrPaG）。
- 年的 52 週像素格、月底回顧卡、預算、匯出。
- 不改分類本身（不新增系統分類、不改名）。

## 7. 新字串（三語；ja 列入審閱表）

| key（建議） | zh-TW | en | ja |
|---|---|---|---|
| `analysis.summary.top` | 花最多的是{category}。 | Most went to {category}. | いちばん多いのは{category}です。 |
| `analysis.summary.upDown` | {up}比{before}多 {upAmount}，{down}少了 {downAmount}。 | {up} is up {upAmount} on {before}; {down} is down {downAmount}. | {up}は{before}より{upAmount}多く、{down}は{downAmount}少なめです。 |
| `analysis.summary.up` | {up}比{before}多 {upAmount}。 | {up} is up {upAmount} on {before}. | {up}は{before}より{upAmount}多めです。 |
| `analysis.summary.down` | {down}比{before}少了 {downAmount}。 | {down} is down {downAmount} on {before}. | {down}は{before}より{downAmount}少なめです。 |
| `analysis.previousMark` | 黑線＝{before} | Line = {before} | 線＝{before} |
| `analysis.expand.average` | {title}・平均 {amount} | {title} · average {amount} | {title}・平均 {amount} |
| `analysis.expand.details` | 看明細 → | See entries → | 明細を見る → |
| `analysis.days.month` | 每一天 | Day by day | 日ごと |
| `analysis.days.week` | 這週每一天 | This week, day by day | 今週の日ごと |
| `analysis.days.fewer` | 少 | Less | 少 |
| `analysis.days.more` | 多 | More | 多 |
| `analysis.days.active` | {elapsed} 天裡有 {days} 天有支出 | Spent on {days} of {elapsed} days | {elapsed} 日のうち {days} 日に支出 |
| `analysis.days.cell` | {date}：{amount} | {date}: {amount} | {date}：{amount} |
| `analysis.days.none` | {date}：沒有支出 | {date}: nothing spent | {date}：支出なし |
| `analysis.days.future` | {date}：還沒到 | {date}: not yet | {date}：まだ先 |
| `analysis.other` | 其他 | Other | その他 |
| `analysis.mine` | 我的寶箱 | My chests | マイ宝箱 |
| `analysis.sharedPart` | 共同分攤 | Shared | 共同の分担 |

- 後三個若既有字串已有同義（例如 `analysis.scope.personal`／`analysis.scope.shared`），**直接用既有的，不新增**。
- 語氣：en「on {before}」需確認和既有 `beforeSame` 的英文接得通順，不通順就調整 en，報告列出最終句。

## 8. 驗收
- 後端：unit、spaces-db（含 §2 的新測試）、e2e 全過；`node --test ops/backup/backup-contract.test.mjs` 不受影響（沒有資料表變更）。
- web：lint、typecheck、Vitest、build、相關 e2e（分析、記帳、一段話、匯入、首頁、導覽、§5.9 那六支）。
- 像素回歸（`docs/design/pixel-regression-standard.md`）：
  - 分析頁 E＝整個 `<main>`，改成改前／改後對照截圖；
  - 其他頁 0 差異，例外是 §5.2 浮動鈕和 §5.3 底部選單：E＝浮動鈕盒＋底部選單；
  - 動畫等結束（或關掉動態效果）再拍。
- 截圖對照頁（`.tmp/ana2/review/index.html`）：
  - 分析頁週／月／年 × 全部／我的寶箱／共同分攤，390 zh-TW；
  - 月 320 en／ja；
  - 1280 zh-TW；
  - 分類展開一張、月曆 hover 一張；
  - 假資料要涵蓋 8 色＋其他、一個自訂分類、一筆更正、一筆共同分攤。
- 對比度：月曆 5 階上的日期數字、圖例文字，附數字。
- 部署順序：後端 commit 在前（只加 `detail=2` 的欄位），web 在後；push 照兩段（先後端、確認 Railway mimic-api 部署，再 web）。

## 9. 交付
- 分支 `ana2`（worktree `.tmp/wt-ana2`，`git -c core.autocrlf=false worktree add`），commit 分開：
  1. 後端 `detail=2`；
  2. 後端小修（§5.7）；
  3. web 分析頁；
  4. web 小修（§5.1–5.6、5.8）；
  5. e2e 修正（§5.9）。
- 不 push。報告寫在 `.tmp/ana2/report.md`。
