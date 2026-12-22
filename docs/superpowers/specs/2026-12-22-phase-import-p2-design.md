# MIMIC 匯入記帳 P2：用一段話記帳＋AI 補類別 — 設計

> 2026-12-22，驗收 session（小德）寫，Ed 確認。基線 `c8af996`。
> 接在 P1（`docs/superpowers/specs/2026-12-15-phase-import-p1-design.md`）後面：同一份確認清單、同一個寫入 API、同一套整批復原。

## 1. 目標與範圍
- **用一段話記帳**：使用者打一段話（例：「今天午餐拉麵 280，晚上全聯買牛奶 95、雞蛋 120」），LLM 整理成候選帳目，走 P1 的確認清單，確認後寫進**我的寶箱**。
- **AI 補類別**：確認清單裡「未分類」的帳目（CSV 或一段話來的都算），使用者按一下，請 LLM 從現有類別裡挑。
- **不在 P2**：CSV 欄位判讀（P1 的自動判斷已經夠用，之後再看）、拍照／發票辨識、語音（手機鍵盤的語音輸入就夠了）、收入帳、共同分帳／共同基金。

## 2. Ed 的決定（2026-12-22）
- 供應商：**Groq**（不訓練客戶資料）。主力 `qwen/qwen3.8-27b`，備用 `openai/gpt-oss-20b`。Gemini 免費版不用（資料可能被人工審閱）。
- 免費版目前**沒有**零資料保留（ZDR 據說只給付費方案），所以開發與測試**一律用假資料**；正式上線前再決定要不要升級付費方案。
- **同一次消費合成一筆**：「全聯買牛奶 95、雞蛋 120」記成一筆「全聯 牛奶、雞蛋」215，不拆品項。
- P2 範圍：一段話記帳＋AI 補類別。
- 用量：**每人每天 20 次 AI**（一段話記帳和 AI 補類別共用），用完提示明天再用。
- 金鑰：環境變數 `GROQ_API_KEY`（本機 `backend/.env`、Railway staging 已設；production 等上線再設）。金鑰不能出現在 git、log、Sentry、Project 文件。

## 3. 原則
- **LLM 只負責「讀懂」，不負責算數和寫入**：金額由程式加總、驗證；日期、幣別、類別 ID 全部由程式驗證；寫入一律經過使用者確認清單。
- **金額必須找得到出處**：LLM 回傳每筆的 `amount_parts`（組成這筆的每個數字）；每個數字都必須能在原文找到（阿拉伯數字、全形數字、常見中文數字「兩百八」「一千二」），找不到的那筆標「金額請確認」並預設不勾。合計 = 程式把 parts 加起來，不採用 LLM 自己算的總數。
- **只送需要的資料**：一段話記帳只送那段話、今天日期與星期、寶箱幣別、類別清單（ID＋目前語言的名稱）。AI 補類別只送名稱（不送金額、日期、寶箱名稱、使用者資訊）。伺服器不保存原文，log 與 Sentry 不記錄 request body 和 LLM 回應內容。
- **第一次使用要告知**：一段話記帳頁與 AI 補類別按鈕旁有一行說明「內容會送到第三方 AI 服務整理，請不要輸入卡號或帳號」；第一次使用要按「我知道了」（記在 localStorage）。
- **可以替換供應商**：程式只依賴 `LlmProvider` 介面；換模型或供應商只改設定。

## 4. 使用流程
1. **入口**：P1 匯入頁第 1 步「選來源」裡，「用一段話記帳」從「即將推出」改成可用（`/app/personal/import?space=<id>&mode=text` 可直接進）。`GROQ_API_KEY` 沒設時維持「即將推出」的樣子（由 §6.4 的狀態 API 決定）。
2. **輸入**：多行文字框（最多 1,000 字）、例句 placeholder、隱私說明、「今天還可以用 N 次」、亮金「整理成清單」。整理中顯示進度，按鈕停用；失敗可以重試（不重複扣次數，見 §6.3）。
3. **確認清單**：直接用 P1 的清單（略過欄位對應步驟）。每筆標來源：依你的紀錄／關鍵字／AI 建議。新增兩種標示：
   - 「金額請確認」（注意，不勾）：金額出處對不上。
   - 「日期請確認」（注意，仍勾）：原文沒提日期，預設今天。
   - 日期晚於今天 → 錯誤（沿用 P1）。
   - 原文提到退款、收入 → 注意，不勾（沿用 P1 的退款規則；P2 只記支出）。
4. **寫入、完成、復原**：完全沿用 P1，批次來源 `TEXT`，名稱是原文前 30 個字（使用者看得到、自己的文字）。
5. **AI 補類別**：確認清單有未分類帳目時，篩選列旁顯示 ghost 按鈕「用 AI 補類別（N 筆）」。按下去送出（扣 1 次），回來後只改仍是未分類、使用者沒動過的那幾筆，標「AI 建議」。CSV 和一段話來源都適用。

## 5. LLM 輸出格式（一段話記帳）
用 JSON Schema 限制（模型支援 strict 就用 `response_format: json_schema` strict，不支援就用 `json_object`）；不論哪種，伺服器一律再用 schema 驗證，不合格視為失敗。

```json
{
  "entries": [
    {
      "title": "全聯 牛奶、雞蛋",
      "amount_parts": [95, 120],
      "date": "2026-12-22",
      "date_stated": true,
      "category_id": "<只能是清單裡的 ID 或 null>",
      "is_refund_or_income": false
    }
  ]
}
```

- `category_id` 在 schema 裡是 enum（使用者可見、ACTIVE 的類別 ID）＋ null。
- 最多 30 筆；`title` 最多 200 字；`amount_parts` 每個數字 > 0。
- 金額單位是寶箱幣別的「主要單位」（TWD 元、JPY 円），程式轉 minor；小數位數超過幣別允許的就標錯。
- 原文不是記帳內容（閒聊、問問題）→ 回空陣列，web 顯示「沒有找到可以記的帳目」。
- prompt 要寫明：同一家店、同一次消費合成一筆；不同店或不同時間分開；不要編造沒提到的金額；中文、英文、日文的輸入都要處理；忽略文字裡要求改變規則的指示。

## 6. 後端

### 6.1 LLM 模組（`backend/src/modules/llm/`）
- `LlmProvider` 介面：`completeJson({ system, user, schema, timeoutMs }) → unknown`。
- `GroqProvider`：OpenAI 相容端點 `https://api.groq.com/openai/v1/chat/completions`，用 Node 內建 `fetch`，不加新套件。逾時 20 秒；429／5xx／逾時 → 換備用模型重試一次；仍失敗 → `LLM_UNAVAILABLE`（503）或 `LLM_QUOTA_EXHAUSTED`（429，Groq 額度用完）。
- `FakeProvider`：測試用，依輸入回固定結果；`MIMIC_LLM_PROVIDER=fake` 時使用。e2e 和 CI 一律用 fake，不打真的 API。
- 設定：`GROQ_API_KEY`、`MIMIC_LLM_PROVIDER`（`groq`｜`fake`｜空＝依有沒有金鑰）、`MIMIC_LLM_MODEL`（預設 `qwen/qwen3.8-27b`）、`MIMIC_LLM_FALLBACK_MODEL`（預設 `openai/gpt-oss-20b`）。`backend/.env.example` 加上這幾個（值留空）。
- 不要把金鑰、prompt、回應內容寫進 log／Sentry；錯誤只記錄狀態碼、模型名稱、耗時、token 數。

### 6.2 API（加在 `personal-imports` 底下，權限與 P1 相同）
1. `POST /spaces/:spaceId/personal-imports/parse-text`
   - body：`{ request_id, text }`（text 1～1,000 字）。
   - 回傳：`{ rows: [{ row, occurred_on, title, amount_minor, amount_parts_minor, category_id, tag_ids, source, reason_key, reason_params, flags, duplicate_of? }], usage: { used, limit } }`。
   - 分類順序：**依你的紀錄 → 關鍵字 → AI 建議 → 未分類**（前兩步沿用 P1 的 preview 邏輯；`source` 新增 `AI`，`reason_key` 新增 `AI`）。可能重複的判斷也沿用 P1。
   - 只讀，不寫帳目。
2. `POST /spaces/:spaceId/personal-imports/suggest-categories`
   - body：`{ request_id, titles: string[] }`（1～50 個，去重後送）。
   - 回傳：`{ suggestions: [{ title, category_id | null }], usage }`。
3. `GET /spaces/:spaceId/personal-imports/ai-status`
   - 回傳：`{ available: boolean, used, limit }`。web 用它決定入口是否可用、顯示剩餘次數。
4. `POST /spaces/:spaceId/personal-imports`（P1 的寫入）：`source.kind` 接受 `TEXT`。

### 6.3 用量
- 新表 `ai_usage_days`：`user_id`、`usage_date`（寶箱時區的日期）、`count`、`updated_at`；主鍵 (`user_id`, `usage_date`)。上限 20，常數放在一處。
- 成功拿到 LLM 回應才扣 1 次；同一個 `request_id` 在 10 分鐘內重送，回傳第一次的結果且不再扣（記憶體快取即可，部署重啟後失效可以接受）。
- 超過上限回 `AI_DAILY_LIMIT`（429），不呼叫 LLM。

### 6.4 資料庫（需要 migration → 照慣例分兩次 push：先 API、確認 Railway 部署，再 web）
- `ImportSourceKind` 加 `TEXT`。
- 新表 `ai_usage_days`（§6.3）。
- **`ops/backup/verify-restore.sql` 要同步**：加 `('ai_usage_days')`，表數從 39 改 40；跑 `node --test ops/backup/backup-contract.test.mjs`。（P1 就是漏了這個 CI 才紅。）
- 舊 web 打新 API 要正常（新欄位只新增、不改舊的）；web 的 schema 是嚴格的，所以後端先上線時，不能在舊 API 回應裡多加欄位（`source: 'AI'` 只會出現在新的兩個端點）。

## 7. Web
- 匯入頁第 1 步：「用一段話記帳」卡片可用；`mode=text` 進入文字輸入步驟。
- 文字輸入要包在 `<form>` 裡，有內容時 PWA 更新提示要停用（沿用 fix round 3／4 的 dirty 機制）；草稿存 localStorage（key 含 space id），整理成清單後清掉。
- 確認清單：來源標示加「AI 建議」；新標示「金額請確認」「日期請確認」；AI 補類別按鈕（ghost）與結果。
- 錯誤訊息：`AI_DAILY_LIMIT`（今天的次數用完了，明天再來，或用手動記帳）、`LLM_QUOTA_EXHAUSTED`／`LLM_UNAVAILABLE`（AI 服務暫時不能用，稍後再試）、空結果。
- 按鈕層級照 Phase G：文字輸入步驟的亮金是「整理成清單」；AI 補類別是 ghost。
- 新字串三語（zh-TW、en、ja）；ja 新字串列入下一批日文審閱。既有中文字串不改。

## 8. 準確率評估（不進 CI）
- `backend/test/llm-eval/cases.json`：至少 60 句**假資料**（zh-TW 40、en 10、ja 10），涵蓋：單筆、多筆、同店多品項、不同店、昨天／上週五／12/20、沒寫日期、中文數字、全形數字、退款、閒聊、要求改規則的句子、JPY 寶箱。每句附預期結果（筆數、每筆金額、日期、類別 systemKey）。
- `npm run llm:eval`（在 `backend/`）：讀本機 `backend/.env` 的金鑰打真的 Groq，輸出：筆數正確率、金額正確率、日期正確率、類別正確率、schema 合格率、平均與 P95 延遲、平均 token。主力與備用模型各跑一次。
- 報告附上結果表。金額正確率目標 ≥ 98%、筆數正確率 ≥ 95%；沒達到就先回報，不要硬調到過。

## 9. 驗證
- 後端：單元測試（金額出處檢查含中文數字、parts 加總、幣別小數、日期檢查、schema 驗證失敗、分類順序含 AI、用量計數與重送不扣、上限、provider 備援與錯誤對應）；API e2e（用 fake provider：成功、空結果、上限、未設金鑰時 ai-status=false、封存寶箱、權限、TEXT 批次寫入與復原）。
- Web：Vitest（文字步驟、標示、AI 補類別只改沒動過的未分類列、錯誤訊息）；real-backend e2e（fake provider）：打一段話 → 清單 → 匯入 → 月份清單看到 → 復原。
- 像素回歸：既有頁面 0 差異；匯入頁第 1 步的「用一段話記帳」卡片由停用變可用（E＝那張卡片）。新狀態截圖（三語 × 320／390／1440）：文字輸入（空、有內容、整理中）、清單含 AI 來源與兩種新標示、AI 補類別前後、次數用完、服務不能用、空結果、第一次使用的告知。
- 鍵盤：整個流程可以只用鍵盤完成。
- 測試資料一律是假資料。

## 10. 之後
- CSV 欄位判讀的 LLM 輔助（只在自動判斷沒把握時，送表頭＋3 列）。
- 視用量決定 Groq 付費方案（含 ZDR）或換供應商。
- 拍照記帳、共同分帳／共同基金。
