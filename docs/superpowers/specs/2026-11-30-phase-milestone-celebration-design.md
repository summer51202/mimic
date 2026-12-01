# Phase 里程碑慶祝與冒險日誌（慶祝 C 方案第一步）

- 日期：2026-11-30（小德起草；Ed 的決策見 §1）
- 狀態：已核准，待實作。排在 Mimiku 狀態圖（`bc63be8`）之後；基線＝把本 spec 放進 repo 的 commit（以下寫 `<SPEC>`）。
- 像素回歸：依 `docs/design/pixel-regression-standard.md`。
- 分工：
  - Codex：里程碑圖示（已完成候選，見 §6）；
  - Claude Code：後端、web、驗證；
  - 小德：spec、審閱、驗收、commit。

---

## 1. Ed 已定的決策
1. 2026-11-27：先做 C 方案，也就是先做里程碑慶祝和冒險日誌，之後再長成成就系統。只獎勵記錄、結清、整理這類行為，**永遠不獎勵花了多少錢**。
2. 2026-11-30：
   - 慶祝一律用**全螢幕**；
   - 冒險日誌是**獨立頁**，入口是 **Home 卡片的連結**（Settings 也放一個）。導覽列維持 5 格，因為 `nav-adventure-log` 圖示已經給「我的寶箱」用了；
   - 「任務板清空」也要記錄：為此**新增里程碑資料表**，需要 migration；
   - **每個參與者各看一次慶祝**：完成操作的人當場看到；其他參與者下次進 App 時看到。
   - 任務板清空同一個人 20 小時內最多一次；里程碑圖示照 §6 核准；日文審閱等這一輪做完後，和前面的 44 句一起交。

## 2. 現況（2edaf2c 盤點）
- 結算批次完成：`shared-settlements.service.ts` 約第 82 行，最後一筆轉帳完成時，批次會設成 `status: 'COMPLETED'`、`completedById`、`completedAt`。
- 基金封存：`pooled-closing.service.ts` 約第 87 行，寶箱會設成 `status: 'ARCHIVED'`、`archivedAt`。
- 任務：沒有存進資料庫，是讀取時即時算出來的（`home` 模組的 `task_count`，加上 web `loadTasks()`／`TaskCenter`）。
- Mimiku 慶祝動畫：
  - `docs/design/assets/approved/page-visual-v1/motion/mimiku-adventure-complete-{desktop,phone}.png` 已核准；
  - `motion-timing.json` 裡已經有 `celebration` 的時間設定（6 格，`once per visit`，可以用跳過按鈕或 Escape 跳過，reduced motion 時顯示 `idle frame 0`）；
  - 但圖檔還沒放進 `web/public`。
- Home 卡片（`home-page.tsx` 的 `adventure` panel）：目前顯示「最近一筆紀錄」和「N 個待辦」的連結。既有字串 `home.adventure`、`home.noAdventures` 指的是**最近的記帳紀錄**，和這裡的「冒險日誌」是兩回事。

## 3. 里程碑
| kind | 觸發 | 對象 | 防重 |
|---|---|---|---|
| `SETTLEMENT_ROUND_COMPLETED` | 共同分帳的結算批次轉成 `COMPLETED`，和那筆交易在同一個 transaction 裡寫入 | 這個寶箱當下所有有效的參與者 | `(kind, batch_id)` 唯一 |
| `POOLED_FUND_ARCHIVED` | 基金寶箱轉成 `ARCHIVED`，同一個 transaction | 這個寶箱當下所有有效的參與者 | `(kind, space_id)` 唯一 |
| `QUEST_BOARD_CLEARED` | 這個使用者的待辦數從 ≥1 變成 0（見 §3.1） | 只有本人 | 同一個使用者每 20 小時最多一次 |

### 3.1 任務板清空怎麼判定
- `users` 新增 `quest_board_open BOOLEAN NOT NULL DEFAULT false`。
- 每次後端算出某個使用者的 `task_count` 時（Home、任務頁）：
  - 待辦數 ≥1 → 設成 `true`；
  - 待辦數 = 0 且原本是 `true` → 設成 `false`，並且在距離上一次 `QUEST_BOARD_CLEARED` 超過 20 小時的情況下，建立一筆里程碑。
- 這樣不論是自己完成任務，還是別人的操作讓任務消失，都會在下次讀取時判定一次。
- 20 小時的限制是為了避免每清掉一件小事就跳一次全螢幕（Ed 2026-11-30 同意）。

## 4. 後端

### 4.1 資料表（migration）
- `milestones`：
  - 欄位：`id`、`kind`（enum）、`space_id`（nullable）、`source_id`（nullable：batch id 或 space id）、`user_id`（nullable，只有任務板清空時有值）、`space_name_snapshot`（nullable；寶箱之後改名時，日誌仍顯示當時的名字）、`occurred_at`；
  - 唯一鍵：`(kind, source_id)`，其中 `source_id` 不是 null。
- `milestone_recipients`：
  - 欄位：`milestone_id`、`user_id`、`celebrated_at`（nullable）；
  - 主鍵：`(milestone_id, user_id)`。
- 回填（backfill）：
  - 既有的 `COMPLETED` 批次和 `ARCHIVED` 基金也要建里程碑，`occurred_at` 用原本的 `completedAt`／`archivedAt`；
  - 收件人用目前的有效參與者，`celebrated_at` 設成 migration 當下的時間，**不會補跳慶祝**；
  - 任務板清空不回填。

### 4.2 API（都是本人的資料）
- `GET /me/milestones?cursor=`：冒險日誌，新的在前，每頁 20 筆。
  - 欄位：`id`、`kind`、`space_id`、`space_name`、`occurred_at`。
  - 寶箱已經不能看的時候，仍然顯示 snapshot 的名字，但不給連結。
- `GET /me/milestones/pending`：還沒慶祝的里程碑，最舊的在前，最多 5 筆，另外回傳 `total`。
- `POST /me/milestones/celebrated`，body 是 `{ ids: [...] }`：只能把自己的收件紀錄設成已慶祝；要冪等。
- 結算完成、基金封存這兩支操作的回應不改。web 在操作成功後重新抓一次 `pending`。

### 4.3 部署
- 這一輪有 migration 和新的 endpoint，所以**先上後端，再上 web**。
- web 呼叫 `pending` 拿到 404 或錯誤時，靜默略過，不顯示慶祝；冒險日誌頁顯示既有的錯誤狀態。

## 5. Web

### 5.1 全螢幕慶祝
- 由 app layout 掛載。在以下時機抓 `pending`：
  - 每次換頁；
  - 結算完成、基金封存成功之後；
  - 任務頁、Home 重新整理之後。
- 有待慶祝的里程碑時：
  - 顯示全螢幕 overlay：暗色遮罩，中間是 notebook 紙面；
  - 由上到下：Mimiku `adventure-complete` 動畫 → 里程碑圖示（48px 原圖放大 2 倍）→ 標題 → 說明 → 主要按鈕「繼續冒險」（亮金色，主要 CTA）→ 次要連結「查看冒險日誌」；右上角有「略過」。
  - 如果 `total` > 1，只顯示最舊的那一筆，加上一行「還有 N 個新的里程碑」，連到冒險日誌。關閉時，把這次抓到的**全部**標成已慶祝。一次只跳一個畫面。
- 關閉方式：「繼續冒險」、「略過」、Escape、點遮罩。關閉時呼叫 `celebrated`；就算呼叫失敗，這次瀏覽也不會再跳。
- 無障礙：
  - `role="dialog"`、`aria-modal`、焦點鎖在對話框內，關閉後焦點回到原本的位置；
  - 標題和說明用 `aria-labelledby`／`aria-describedby` 連起來。
- 動畫：
  - 照 `motion-timing.json` 的 `celebration` 設定和 `primary_exclusion` 的規則：慶祝播放期間，Home 的 Mimiku idle 和角色特色動作都暫停；
  - reduced motion 時直接顯示最後一格。
- 離線時不抓、不顯示。

### 5.2 冒險日誌頁 `/app/adventure-log`
- 入口：
  - Home 卡片在「N 個待辦」下面加一個連結「冒險日誌 →」，沒有待辦時也顯示；
  - Settings 也加一個同樣的連結。
- 內容：
  - 每一列：里程碑圖示（32px）、種類名稱、寶箱名稱（任務板清空沒有這一項）、日期；
  - 寶箱還能看的話，寶箱名稱可以點；
  - 「載入更多」分頁。
- 空狀態：一行說明文字，不放 Mimiku。
- 導覽列不新增項目。這一頁屬於 Home 這個區段，導覽的目前位置維持在首頁。

### 5.3 字串（三語；中文是新增，既有字串逐字不變）
| key | zh-TW | en | ja |
|---|---|---|---|
| `celebration.title.settlementRound` | 結算完成！ | Settlement round complete! | 精算ラウンド完了！ |
| `celebration.title.fundArchived` | 基金寶箱封存了！ | Fund chest archived! | 共同資金の宝箱をアーカイブしました！ |
| `celebration.title.questBoardCleared` | 任務全部完成！ | Quest board cleared! | クエストをすべて完了！ |
| `celebration.body.settlementRound` | {chest} 的這一輪結算，大家都結清了。 | Everyone in {chest} is settled up for this round. | {chest} の今回の精算は、全員の支払いが済みました。 |
| `celebration.body.fundArchived` | {chest} 已經結清並封存。辛苦了，冒險者們！ | {chest} is settled and archived. Well done, adventurers! | {chest} は清算を終えてアーカイブされました。おつかれさまでした！ |
| `celebration.body.questBoardCleared` | 任務板清空了，今天可以在營火旁好好休息。 | Your quest board is clear. Time to rest by the fire. | クエストボードが空になりました。今日はたき火のそばでひと休み。 |
| `celebration.more` | 還有 {count} 個新的里程碑 | {count, plural, one {# more new milestone} other {# more new milestones}} | ほかに {count} 件の新しいマイルストーン |
| `celebration.continue` | 繼續冒險 | Keep adventuring | 冒険をつづける |
| `celebration.openLog` | 查看冒險日誌 | Open adventure log | 冒険日誌を見る |
| `celebration.skip` | 略過 | Skip | スキップ |
| `adventureLog.title` | 冒險日誌 | Adventure log | 冒険日誌 |
| `adventureLog.link` | 冒險日誌 → | Adventure log → | 冒険日誌 → |
| `adventureLog.empty` | 還沒有里程碑。完成一輪結算、封存基金或清空任務板，這裡就會留下紀錄。 | No milestones yet. Finish a settlement round, archive a fund, or clear your quest board to leave a mark here. | まだマイルストーンはありません。精算ラウンドの完了、共同資金のアーカイブ、クエストボードの完了で、ここに記録が残ります。 |
| `adventureLog.kind.settlementRound` | 結算完成 | Settlement round complete | 精算ラウンド完了 |
| `adventureLog.kind.fundArchived` | 基金封存 | Fund chest archived | 共同資金をアーカイブ |
| `adventureLog.kind.questBoardCleared` | 任務板清空 | Quest board cleared | クエストボード完了 |
| `adventureLog.row` | <kind></kind> · <chest></chest> · <date></date> | （同左） | （同左） |
| `adventureLog.rowPersonal` | <kind></kind> · <date></date> | （同左） | （同左） |
| `adventureLog.loadMore` | 載入更多 | Load more | さらに読み込む |

- 術語表 `docs/i18n/glossary.md` 新增三個詞：
  - 里程碑／Milestone／マイルストーン；
  - 冒險日誌／Adventure log／冒険日誌；
  - 任務板／Quest board／クエストボード。
- 日文全部加進 `ja-strings-for-review.md`。

## 6. 素材
- 里程碑圖示（Codex，在 `docs/design/assets/reviews/2026-11-30-milestone-icons/`）：
  - Ed 2026-11-30 核准：`settlement-round-c-v2a`（合上的帳冊＋紅封蠟）、`fund-archived-c-v2a`（十字束帶＋鎖頭）、`quest-board-cleared-a-v2a`（空公告板＋完成圓章）。核准圖複製到 `docs/design/assets/approved/page-visual-v1/milestone-icons/`。
  - 放進 `web/public/pixel-ui/v1/icons/ui/milestone-*.png`。
- Mimiku 慶祝動畫：從 `approved/page-visual-v1/motion/` 複製進 `web/public/pixel-ui/v1/motion/`，sha256 照 `motion-timing.json` 核對。

## 7. 驗證
- 後端：
  - 單元測試：三種觸發、防重、20 小時限制、收件人範圍（已離開的參與者不會收到）；
  - HTTP 測試：三支 API、權限（只能看和標記自己的）、冪等、分頁；
  - migration 測試：回填的資料正確，回填的里程碑不會跳慶祝。
- web：
  - Vitest：overlay 的顯示和關閉、多筆時的處理、Escape、焦點、離線、reduced motion、404 時靜默；
  - 日誌頁：列表、空狀態、分頁、寶箱連結。
- 像素回歸，三語 × 6 個視窗：
  - 預期差異：Home 卡片多了日誌連結、Settings 多了連結、新的日誌頁、慶祝 overlay（用測試資料產生 pending）；
  - 其他頁面，以及沒有 pending 時的畫面，都要零差異。
- 溢出：三語 × 最窄寬度下的 overlay 和日誌頁，不能截斷、溢出或橫向捲動（日文標題最長）。
- CI 五個 job、兩個 web Dockerfile 都要能 build。後端的部署順序照 §4.3。

## 8. 停止點
1. 任何語言、任何寬度出現截斷、溢出或橫向捲動。
2. 觸發點要改動既有的結算或封存邏輯，而不只是在同一個 transaction 裡多寫一筆。
3. 回填會讓既有使用者跳出慶祝。
4. 預期外的像素差異。
5. 任何設計需要顯示或比較金額（違反「不獎勵花錢」的原則）。
