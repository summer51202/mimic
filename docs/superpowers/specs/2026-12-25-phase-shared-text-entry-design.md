# 共同分帳一段話記帳 — spec

- 日期：2026-12-25
- 決定者：Ed（2026-12-25：共同分帳要有和我的寶箱一樣的一段話記帳；預設我付、照寶箱預設分攤，提到成員名字才改付款人；一次只記一筆）
- 前一輪：匯入 P2（`2026-12-22-phase-import-p2-design.md`）、P2.1（`2026-12-22-phase-import-p2-1-entry-design.md`）。
- 範圍：只做「共同分帳」寶箱（`SHARED_EXPENSES`）。共同基金不做。
- 後端＋web。沒有資料表變更。

## 1. 使用者看到的
- 共同分帳的「記一筆」視窗（新增時，不是編輯）上方，加和我的寶箱一樣的「填表格｜用一段話」選擇鈕（`.pixel-choice`）：
  - 只在 AI 可用時出現；
  - 記住上次用哪一種（和個人分開記）；
  - 「新」標籤第一次打開「用一段話」後就消失（和個人分開記）。
- 「用一段話」：一個多行輸入框＋「整理」按鈕，提示和個人相同（`personalImport.ai.notice` 第一次要按「我知道了」）。
- 整理完：**切回「填表格」並把結果填進表單**，使用者檢查後按原本的儲存鈕，走原本的共同分帳 API。所以確認動畫、里程碑、任務、鎖定期間檢查全部照舊。
- 填進表單的欄位：名稱、金額、日期、分類；付款人照 §3；分攤一律是表單的預設（目前在場成員平分）。
- 表單上方顯示一則提示（沿用個人那幾句：已照你寫的填好、金額請確認、日期請確認……），再加付款人的說明（§3）。

## 2. 後端：`POST /spaces/:spaceId/shared-expenses/parse-text`

- 和 `personal-imports` 的 `parse-text` 同一套：
  - `LlmService`、`TEXT_SYSTEM_PROMPT` 的規則、`amount_parts` 由程式加總並逐一在原文裡找到；
  - 日期規則、幣別偵測（小修輪 5 §5.7 的那一份，等 `ana2` 合併後直接共用）；
  - idempotency（`request_id`）、每分鐘限速；
  - **每人每天 20 次和個人共用**（`ai_usage_days` 同一列）。
- 另加 `GET /spaces/:spaceId/shared-expenses/ai-status`：回 `{ available, used, limit }`，同個人的格式。
- 權限：
  - 寶箱是 `SHARED_EXPENSES`、`ACTIVE`；
  - 呼叫者是目前的參與者（`effective_to` 為 null）；
  - 否則照現有共同分帳 API 的錯誤碼。
- 分類清單：`SYSTEM`＋這個群組的分類（`GROUP:<groupId>`），不含「未分類」。不用個人歷史分類；關鍵字分類（`import-keywords`）照用，順序：關鍵字 → AI。
- **成員名字不送給 AI**：
  - 模型只多回一個欄位 `payer_text`：句子裡寫的付款人字樣，原樣照抄，例如「小明」「Ken」「媽媽」；沒寫就是 `null`；「我」「我付」「I paid」「私が払った」也回 `null`。
  - 比對在後端做（§3）。
  - 系統提示要說明：`payer_text` 只抄原文、不要猜、不要翻譯。
- 回應（單筆）：

```json
{ "entry_count": 1,
  "entry": { "title": "...", "occurred_on": "YYYY-MM-DD", "amount_minor": "1200", "amount_parts_minor": ["1200"],
             "category_id": "uuid|null", "category_source": "KEYWORD|AI|NONE", "flags": ["DATE_ASSUMED"] },
  "payer": { "status": "DEFAULT_ME|MATCHED|NOT_FOUND|AMBIGUOUS", "user_id": "uuid", "text": "小明|null" },
  "usage": { "used": 3, "limit": 20 } }
```

- 模型整理出 **0 筆**：`entry_count: 0`，`entry`／`payer` 為 null。
- **超過 1 筆**：`entry_count: n`，`entry`／`payer` 為 null，web 提醒分開寫。這次仍算一次用量（有呼叫模型）。
- 退款／收入（`is_refund_or_income`）：共同分帳不能記負數。回 `flags: ["REFUND_OR_INCOME"]`、`amount_minor: null`，web 提示「共同分帳只記支出」（新字串）。
- 測試：
  - unit：比對規則（§3）、單筆／多筆／0 筆、退款、幣別旗標；
  - spaces-db：權限（非參與者、已離開、基金寶箱、封存）、用量和個人共用、idempotency。
  - 一律用 `FakeProvider`。

## 3. 付款人比對（後端，純函式）
- 候選人：這個寶箱**目前的參與者**（`effective_to` 為 null），用 `display_name`。
- 正規化：
  - 去前後空白、全形轉半形、英文轉小寫；
  - 去掉常見尾綴「付」「先付」「出」「請客」「買單」「paid」「が払った」等，詞表放在同一個檔案。
- 規則：
  1. `payer_text` 為 null → `DEFAULT_ME`（呼叫者）。
  2. 和某位參與者的名字完全相同 → `MATCHED`。
  3. 否則，名字出現在句子裡，前後不是中文字或英文字母（後面可以緊接「付／出／買／請」），且**只有一位**符合 → `MATCHED`。反過來，句子裡的名字是成員名字中獨立的一段（`Ken` 對 `Ken Wang`）也算。1 個中文字或 2 個英文字母以內的名字，只接受完全相同，或後面緊接「付／出／買／請」。（小修輪 6 修改：原本是「包含」，`安` 會比對到 `安排`。`小明` 因此不再比對到 `王小明`；小修輪 7 用規則 4 補回。）
  4. 都沒有時，句子裡的名字有 2 個以上中文字，而且等於某位參與者名字的**結尾**（`小明` 對 `王小明`、`阿華` 對 `陳阿華`），前後的規則同 3 → `MATCHED`。名字完全相同的人優先。只有 1 個中文字（`明付`）不算。（小修輪 7 新增）
  5. 有兩位以上符合 → `AMBIGUOUS`，付款人填呼叫者。
  6. 都不符合 → `NOT_FOUND`，付款人填呼叫者。
  7. 比對到的是呼叫者自己 → `DEFAULT_ME`。
- `user_id` 一律有值（比不到就是呼叫者），web 直接用。
- 不做暱稱表、不做拼音／羅馬字比對（之後再說）。

## 4. web
- 共用元件：從 `personal-expense-entry.tsx` 抽出「填表格｜用一段話」的外殼，個人和共同都用。行為不能變，個人的測試要全過。
- 共同分帳表單（`shared-expense-form.tsx`）加一個「從一段話填入」的入口（props），填入時：
  - 名稱、金額、日期、分類照回應；
  - 付款人只勾 `payer.user_id` 一位（單一付款人不顯示金額欄，現有規則）；
  - 分攤維持預設（目前在場成員、平分）；
  - 有 `AMOUNT_UNVERIFIED`／`DATE_ASSUMED` 等旗標時，沿用個人的提示句。
- 付款人提示（新字串）：
  - `MATCHED`：「付款人：{name}（照你寫的）」
  - `NOT_FOUND`：「找不到「{text}」這位成員，付款人先填你」
  - `AMBIGUOUS`：「有好幾位成員符合「{text}」，付款人先填你」
  - `DEFAULT_ME`：不顯示
- `entry_count > 1`：不填表，留在「用一段話」，顯示「一次只能記一筆，請分開寫（這段有 {count} 筆）」。
- `entry_count = 0`：沿用個人的 `personalImport.text.empty`。
- 編輯既有帳目時不出現「用一段話」。
- 離線時「用一段話」停用，沿用個人的離線提示。
- 浮動「記一筆支出」在共同分帳頁直接開視窗（外觀統一的做法）照舊；捷徑 `/api/shortcuts/text-entry` 不改（仍只到個人）。

## 5. 新字串（三語；ja 列入審閱表）

| key（建議） | zh-TW | en | ja |
|---|---|---|---|
| `shared.entry.payerMatched` | 付款人：{name}（照你寫的） | Paid by {name} (from your note) | 支払った人：{name}（メモから） |
| `shared.entry.payerNotFound` | 找不到「{text}」這位成員，付款人先填你 | No member called “{text}”, so you are set as the payer | 「{text}」というメンバーがいないため、支払った人をあなたにしました |
| `shared.entry.payerAmbiguous` | 有好幾位成員符合「{text}」，付款人先填你 | Several members match “{text}”, so you are set as the payer | 「{text}」に当てはまるメンバーが複数いるため、支払った人をあなたにしました |
| `shared.entry.tooMany` | 一次只能記一筆，請分開寫（這段有 {count} 筆） | One expense at a time, please. This note has {count}. | 一度に記録できるのは 1 件です（このメモは {count} 件） |
| `shared.entry.refund` | 共同分帳只記支出 | Shared splits record spending only | 共同の割り勘は支出だけを記録します |

其他（模式切換、整理、處理中、旗標提示）沿用 `personal.entry.*`、`personalImport.text.*`、`personalImport.ai.*`。若某句寫死「寶箱」「匯入」等只適合個人的字，改用新 key，報告列出。

## 6. eval
- 新增 `backend/scripts/llm-eval-shared.*`（或在既有 eval 加一組），假資料 30 句，zh／en／ja 各 10 句；
  - 覆蓋：「我付」、成員名字、名字＋尾綴（「小明先付」「Ken paid」「健が払った」）、沒寫付款人、兩筆以上、退款、外幣字樣。
  - 目標：
    - 金額 ≥ 98%；
    - `payer_text` 抄對 ≥ 95%；
    - 多筆判斷（1 筆 vs 多筆）≥ 95%。
- `npm run llm:eval` 不進 CI；只送假資料。

## 7. 驗收
- 後端 unit、spaces-db、e2e；web lint、typecheck、Vitest、build。
- e2e：
  - 共同分帳用一段話記一筆（`FakeProvider`）→ 表單填好 → 儲存 → 清單出現；
  - 名字比對到別人；
  - 多筆提醒；
  - 個人的一段話記帳全部照舊。
- 像素回歸：
  - 共同分帳的記帳視窗 E＝視窗；
  - 其他頁 0 差異（含個人記帳視窗：抽共用元件後不能變）。
- 截圖：共同分帳視窗「用一段話」、填入後的表單（三種付款人提示），390 zh-TW、320 en／ja。

## 8. 交付
- 分支 `shtext`（worktree `.tmp/wt-shtext`）。commit 分開：
  1. 後端；
  2. web；
  3. eval。
- 不 push。報告 `.tmp/shtext/report.md`。
