# 分析頁：全部換算成主幣別看總額 — spec

- 日期：2026-12-25
- 決定者：Ed
  - 2026-12-25 方向：分析頁看所有幣別換算後的總花費；主幣別＝設定裡的「我的主要幣別」，預設台幣；用每筆支出日期的匯率；總額標「約」；帳本和結算不動。
  - 2026-12-25 細節（「OK」）：
    - 匯率來源：臺灣銀行牌告；
    - 用即期買入、賣出的中間價；
    - 沒有牌價的日子用前一個營業日；
    - 台銀沒有的幣別不換算，另外列出；
    - 主幣別不是台幣時，經台幣交叉換算。
- 範圍：後端（新表＋migration）＋ web。後端先上線。

## 1. 原則
- 換算**只用在分析頁的顯示**。帳目、寶箱、結算、匯入、里程碑一律不動，也不存換算後的金額。
- 換算出來的數字一律標「約」，並說明依據。不能讓人以為是帳上的數字。
- 匯率抓不到時頁面照常顯示：沒有匯率的那幾筆歸到「無法換算」，不能讓整頁壞掉。
- 不送任何使用者資料出去。對外只有「抓台銀牌價」這一種請求。

## 2. 匯率資料
- 來源：臺灣銀行牌告匯率。
  - 最新一天：`https://rate.bot.com.tw/xrt/flcsv/0/day`；
  - 歷史日期：CC 先確認台銀網站按日期下載 CSV 的網址（例如 `https://rate.bot.com.tw/xrt/flcsv/0/YYYY-MM-DD`），把實際格式寫進報告。**不可以**改用要金鑰的第三方 API。
  - 共 19 種幣別：USD、HKD、GBP、AUD、CAD、SGD、CHF、JPY、ZAR、SEK、NZD、THB、PHP、IDR、EUR、KRW、VND、MYR、CNY。
- 用哪個數字：
  - 即期買入、賣出的中間價（`(buy + sell) / 2`），代表「1 單位外幣＝多少台幣」；
  - 某幣別沒有即期價時（CSV 裡是 0），改用現金買賣的中間價，並記下來源；
  - 都沒有就當作那天沒有這個幣別。
- 新表 `exchange_rates`（migration）：
  - 欄位：`rate_date` date、`currency` char(3)、`twd_per_unit` decimal(18,8)、`source` text（例如 `BOT_SPOT_MID`、`BOT_CASH_MID`）、`fetched_at` timestamptz；
  - 主鍵：`(rate_date, currency)`。
  - 另一張小表或欄位記錄「這個日期抓過了，台銀當天沒有掛牌」，避免假日一直重抓。
- 什麼時候抓（目前後端沒有排程器，不新增）：
  - 分析頁要換算時，找出這次需要的「幣別＋日期」；
  - 缺的日期才向台銀抓。每次請求最多抓 10 個日期，每個請求逾時 3 秒，同一個日期同時只抓一次；
  - 抓不到的先用表裡「該日期以前最近一天」的匯率。往前找最多 7 天，還是沒有就算無法換算；
  - 「今天」的匯率最多每小時重抓一次；
  - 抓到的 CSV 要先檢查格式（欄位數、幣別代碼、數字大於 0），不對就丟掉並記 log（不記內容）。
- 一筆支出用的匯率：`rate_date ≤ 支出日期` 中最近的一天，最多往前 7 天。
- 台幣本身的匯率固定是 1。

## 3. 換算
- 換算單位是「一筆支出」，用那一筆的日期換算：
  - 外幣 → 台幣：`金額 × twd_per_unit`；
  - 台幣 → 主幣別：`÷ 主幣別的 twd_per_unit`（同一天）。
- 最小單位要照各幣別的小數位數（例如 JPY 0 位、USD 2 位）。沿用專案現有的金額工具，**每一筆換算完四捨五入到主幣別的最小單位，再加總**。
- 涵蓋範圍：和現在分析頁的「全部」相同，個人寶箱、共同分帳、共同基金都算。
  - 總額、與上一期比較、趨勢、分類、分類展開、像素月曆、常去地點都用換算後的數字。
  - 「前一期」也用前一期每筆的日期換算。
- 一筆的幣別或日期找不到匯率時，不算進總額，計入 `unconverted`（筆數，以及每個幣別的原幣小計）。
- 主幣別本身的帳不用換算，原樣加入。

## 4. 主幣別設定
- `users` 加 `main_currency` char(3)，預設 `'TWD'`（migration）。
  - 可以選：TWD＋上面 19 種，共 20 種。
  - 主幣別不在這 20 種裡時，換算選項不出現。
- **不能讓舊 web 壞掉**：web 的回應 schema 是 `.strict()`，所以既有的 `/me` 等回應**不加**新欄位。改用新的端點：
  - `GET /me/preferences/money`：回 `{ main_currency }`；
  - `PATCH /me/preferences/money`：送 `{ main_currency }`，只接受上面 20 種；
  - 或照專案習慣用 `detail=2` 這類參數，二選一，寫進報告。
- 設定頁：
  - 新增一個下拉選單「我的主要幣別」，放在語言設定附近；
  - 選項文字用現有的幣別顯示方式（例如「新臺幣 (TWD)」）；
  - 照設定頁現在的存檔方式；
  - 下面一行說明「分析頁換算總額時用這個幣別」。
  - （小幫手那輪也會在設定頁加一個勾選框，盡量放在不同區塊，避免衝突。）

## 5. 分析頁
- 後端：`GET /me/analysis` 和分類明細加 `currency=CONVERTED`，只在 `detail=2` 時接受。
  - 回應裡 `currency` 是主幣別，另外多回 `conversion` 物件（也只在 `detail=2` 時）：
    - `{ approximate: true, main_currency, source: "BOT", converted_count, unconverted: { count, by_currency: [{ currency, amount }] }, oldest_rate_date, newest_rate_date }`
  - `currencies` 只有一種時，不提供 `CONVERTED`。
- web：
  - 幣別下拉選單只在有 2 種以上幣別時出現（現在的規則）。選單第一個選項是「全部換算成 {currency}（約）」，`currency` 是主幣別代碼。
  - 預設：
    - 這台裝置記得的選擇優先（`currency-memory.ts` 加一個 `CONVERTED` 值）；
    - 沒有記錄時，若這一期有 2 種以上幣別，預設用換算；
    - 只有一種就照舊。
  - 換算模式下：
    - 總額前面加「約」，例如「約 $12,340」。趨勢、分類、月曆的提示框數字也加「約」；坐標軸不用。
    - 總額下方一行小字：「外幣依每筆支出當天的臺灣銀行牌告匯率換算，僅供參考」。
    - 有無法換算的帳時再加一行：「另有 {count} 筆無法換算，沒有算進去」。旁邊列出每個幣別的原幣小計，例如「（ZAR 1,200）」。
    - Mimiku 小結照用換算後的數字，句子不變。
    - 分類展開的明細列：每列顯示**原幣**金額；有換算的列旁邊用灰字顯示「≈ {主幣別金額}」。
  - 匯率完全抓不到、而且表裡也沒有時：選項仍在，選了就顯示「現在拿不到匯率，請稍後再試」，並提供切回單一幣別的按鈕。
- 不新增圖，不畫字進像素。

## 6. 新字串（三語；ja 列入審閱）
| key（建議） | zh-TW | en | ja |
|---|---|---|---|
| `analysis.currencyConverted` | 全部換算成 {currency}（約） | All, converted to {currency} (approx.) | すべて {currency} に換算（概算） |
| `analysis.approx` | 約 {amount} | ≈ {amount} | 約 {amount} |
| `analysis.conversionNote` | 外幣依每筆支出當天的臺灣銀行牌告匯率換算，僅供參考 | Other currencies use Bank of Taiwan's board rate on each expense's date. For reference only. | 外貨は各支出日の台湾銀行の公示レートで換算した参考値です |
| `analysis.unconverted` | 另有 {count} 筆無法換算，沒有算進去 | {count} more can't be converted and are left out | ほかに換算できない {count} 件は含めていません |
| `analysis.ratesUnavailable` | 現在拿不到匯率，請稍後再試 | Exchange rates aren't available right now. Please try again later. | 今は為替レートを取得できません。しばらくしてからお試しください |
| `analysis.backToOne` | 改看單一幣別 | Show one currency | 1 つの通貨で見る |
| `settings.mainCurrency` | 我的主要幣別 | My main currency | メインの通貨 |
| `settings.mainCurrencyHint` | 分析頁換算總額時用這個幣別 | Used when Analysis converts totals | 分析ページで合計を換算するときに使います |

既有中文一字不改。

## 7. 驗收
- 後端：
  - unit：
    - CSV 解析（正常、0 值、欄位不對、空檔）；
    - 中間價；
    - 「前一個營業日、最多 7 天」；
    - 交叉換算；
    - 每筆四捨五入再加總；
    - JPY、USD、KRW、VND 的小數位；
    - 主幣別本身不換算。
  - spaces-db：
    - 用 fixture 匯率（**測試不連台銀**，抓取器要能換成假的）；
    - 個人、共同、基金混三種幣別，加總和手算相同；
    - 缺匯率的一筆歸到 `unconverted`；
    - 同一日期併發只抓一次；
    - 前一期比較。
  - e2e：
    - `detail=2&currency=CONVERTED` 的回應形狀；
    - 沒有 `detail=2` 時拒絕 `CONVERTED`，舊回應完全不變（snapshot 比對）；
    - 偏好端點只接受 20 種。
  - migration-only、`ops/backup` 合約測試、根目錄 `scripts/*.test.mjs` 都要跑（有新表）。
- web：
  - lint、typecheck、Vitest、build；
  - e2e（真後端，fixture 匯率）：
    - 選換算看到「約」和說明；
    - 無法換算那一行；
    - 換主幣別後數字跟著變；
    - 記住選擇；
    - 只有一種幣別時沒有選單；
    - 匯率拿不到的畫面。
  - 像素回歸：既有分析頁畫面（單一幣別）0 差異，換算模式另外截圖。
  - 320×568 量首屏：「約」和說明行不能讓總額換行，en、ja 都要量。
- 真的連台銀：只在本機跑一次手動檢查（抓今天和 2026-02-26），數字附在報告。不進 CI。
- 截圖：
  - 390 zh-TW 換算模式（含無法換算那一行）；
  - 設定頁的主幣別；
  - 320 en、ja 各一張；
  - 1280 一張。

## 8. 交付
- 分支 `fx`（`.tmp/wt-fx`）。
- commit 分開：① 後端（migration＋匯率＋換算＋端點）② web ③ 測試／docs。後端 commit 要在最前面。
- 不 push。報告 `.tmp/fx/report.md`。
