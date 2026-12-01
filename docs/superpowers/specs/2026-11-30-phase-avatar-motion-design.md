# Phase Avatar 動畫：Home 職業角色的待機動畫與職業小特色

- 日期：2026-11-30（小德起草；Ed 的決策見 §1）
- 狀態：已實作（2026-11-30）。基線＝把本 spec 放進 repo 的 commit（以下寫 `<SPEC>`，在基金更正 `9de6707`／`373745d` 之後）。
- 像素回歸：依 `docs/design/pixel-regression-standard.md`。
- 分工：
  - Codex：ImageGen 畫圖，分 G1、G2 兩關，每關都要 Ed 核准；
  - Claude Code：產生 sprite sheet、接程式、跑驗證；
  - 小德：spec、審圖、驗收、commit。

---

## 1. Ed 已定的決策（2026-11-30）
1. 範圍只有 **Home 場景裡的 8 個職業全身角色**。其他地方都不做動畫：Settings、成員名單上的頭像，以及登入、邀請、離線頁上的舊 Mimiku。
2. 每個職業除了「呼吸＋眨眼」的待機動畫，還要有一個**職業小特色**動作。§4.3 的清單 Ed 已於 2026-11-30 照草案核准。

## 2. 現況（2edaf2c 盤點）
- 原圖：`web/public/pixel-ui/v1/avatars/<class>-full.png`，192×192。
  - 這是從 512 master 縮小來的，每張有 6000 多種顏色，已經不是乾淨的像素圖。
- Home 的畫法（`home-scene.tsx` 的 `avatarStyle`）：
  - 用 `avatarFullBounds` 把原圖不透明區域拉伸到 `layout.json` 的 `avatarSlots` 方框；
  - 桌機方框高 149、手機高 119（場景像素），所以角色在場景裡約縮成 0.78 倍；
  - 桌機的場景本身又再縮放一次，合起來就是 Avatar Phase 記下的「約 0.71 倍、非整數縮放」已知例外。
- 同一個場景裡的 Mimiku 和營火，都是**直接畫在場景原生尺寸**的 sprite sheet：
  - Mimiku 桌機格 118×123、手機格 96×100；
  - 播放時間定義在 `motion/motion-timing.json`。
- 結論：角色如果還是用縮小的原圖，1 像素的呼吸位移會糊掉。所以要像 Mimiku 一樣，**在場景原生尺寸重畫**。這樣也會一併拿掉 0.71 倍那個例外。

## 3. 規格

### 3.1 格子尺寸（場景像素）
| 版本 | 每格尺寸 | 腳底基準線 | 場景中的落點 |
|---|---|---|---|
| desktop | 128×160 | 格子內 y=156（往下留 4px 給影子與披風） | 腳底中心對齊現在的 `ground` [390, 366] |
| phone | 104×128 | 格子內 y=125 | 腳底中心對齊 [96, 366] |

- 角色本體高度維持現在的方框：桌機約 149、手機約 119。格子留出的空間給特色動作用，例如披風、光點、泡泡。
- 新的格子不能碰到安全區：
  - 桌機的格子在 x 326–454、y 210–370，card 安全區到 y 196 為止、營火從 x 486 開始；
  - 手機的格子在 x 44–148、y 241–369，card 到 y 136 為止、營火從 x 158 開始。
- 透明背景、硬邊像素，不能有半透明的抗鋸齒邊。
- 每個職業、每個版本最多 32 色。這是為了讓縮圖後的畫面維持像素風。

### 3.2 每個職業的影格（一條橫向 sheet）
| 格 | 用途 | 和第 0 格比，允許改變的範圍 |
|---|---|---|
| 0 | 基準站姿 | — |
| 1 | 吸氣：頭到腰往上 1px（或肩膀微抬） | 只有腰帶以上的列，位移不超過 1px |
| 2 | 眨眼 | 只有雙眼區域 |
| 3–6 | 職業小特色，最後一格要能自然接回第 0 格 | 只有 §4.3 宣告的「特色區域」 |

- **差異遮罩規則**（Claude Code 要用腳本檢查，Codex 交圖時也要自己先檢查）：第 1 格以後的每一格和第 0 格比，有改變的像素必須都落在上表允許的區域裡。腳、輪廓和臉不能一格一格亂跳。
- 第 1、2 格最好是**直接改第 0 格的像素**做出來，不要重新生成，才能保證只有允許的區域有變。
- **核准結果（G2，2026-11-30）**：每條 sheet 7 格：0 站姿、1 吸氣、2 眨眼、3–6 特色。時間：呼吸 320／320 ms、眨眼 140 ms、特色 140／160／140／120 ms。每格的時間與允許改動的矩形，記在 `docs/design/assets/reviews/2026-11-30-avatar-motion/g2/frames.json`。差異遮罩檢查腳本是同資料夾的 `diff_check.py`，112 格全部通過。

### 3.3 輸出
- `web/public/pixel-ui/v1/motion/avatar-<class>-<variant>.png`，總共 16 張。
- `motion-timing.json` 新增 `avatars` 區塊：每個職業、每個版本記錄 `asset_id`、`sha256`、`frames`、`frame_ms`、`feature_frames`、`reduced_motion_final: "frame 0"`。
- `layout.json` 的 `avatarSlots` 改成記錄格子位置：`x`、`y`、`width`、`height`、`ground`、`depth`，並拿掉 `scale`。

## 4. 播放

### 4.1 待機（呼吸＋眨眼）
- 第 0、1 格循環，每格 320 ms。
  - 和 Mimiku 的 250 ms 刻意錯開，兩個角色才不會同步呼吸；
  - 起始格隨機。
- 每隔 3–6 秒（隨機）眨眼一次：第 2 格停 140 ms。
  - 如果和 Mimiku 的眨眼相差不到 600 ms，就往後延，避免兩個角色同時眨眼。

### 4.2 職業小特色
- 每隔 9–16 秒（隨機）播一次特色影格，每格 120–160 ms（每個職業在 `frame_ms` 裡各自定），播完回到待機循環。
- 不和眨眼重疊。
- 以下情況不播特色，但呼吸照常：Mimiku 正在播 `ledger` 或 `celebration`、寶箱或刻紋動畫進行中（和 `idle_suppressed_by` 同一份清單）。
- 頁面隱藏或使用者明確暫停時，全部停止（照既有的 `pause` 規則）。
- `prefers-reduced-motion: reduce`：固定顯示第 0 格，不呼吸、不眨眼、不播特色。

### 4.3 職業小特色（Ed 2026-11-30 核准）
| 職業 | 特色 | 特色區域 |
|---|---|---|
| warrior 戰士 | 劍身由下往上掃過一道反光 | 劍身 |
| mage 法師 | 法杖頂端的水晶亮起、閃出 2–3 個光點，再暗回去 | 水晶周圍 |
| ranger 遊俠 | 披風下擺被營火的風吹起，再落回 | 披風下半 |
| rogue 盜賊 | 紅圍巾末端飄一下，匕首閃一下光 | 圍巾末端＋刀刃 |
| physician 醫者 | 杖頭的太陽飾發出暖光，光暈擴一圈再收 | 杖頭周圍 |
| bard 吟遊詩人 | 撥一下弦：右手動 1–2px，琴弦震動，旁邊冒一圈小光點（不畫音符） | 右手＋琴身＋旁邊的光點 |
| alchemist 鍊金術師 | 燒瓶裡冒出 2–3 個泡泡往上飄，然後破掉 | 燒瓶上方 |
| cartographer 製圖師 | 手上羅盤的指針左右擺動，再停回原位 | 羅盤表面 |

- 共同限制：
  - 像素裡不能有文字、數字、符號（包括音符和金額）；
  - 光點用角色既有的顏色或暖白，**不用 UI 的亮金色**；
  - 特色動作不能讓角色的輪廓變大到碰到 §3.1 的格子邊界。

## 5. 畫圖流程（Codex）
- **G1：基準站姿**（8 職業 × desktop／phone，共 16 張第 0 格）
  - 以已核准的 `<class>-full.png` 和 512 master 為準：臉、髮型、配色、服裝、道具都不能改；
  - 直接在原生尺寸畫成乾淨的像素圖。可以先用整數倍大圖生成，再用固定腳本縮小與減色，最後人工修像素；
  - 交付時附一張對照表：原圖縮到同高度 vs 新圖，1× 和 4× 各一組；
  - 再附一張 Home 場景合成圖：把新圖放在營火旁，桌機和手機各一張。
  - → **Ed 核准**
- **G2：動畫格**（第 1 格以後）
  - 依 §3.2 和核准後的 §4.3 製作；
  - 交付每個職業、每個版本一張 GIF 預覽（照 §4 的時間），加上差異遮罩報告（每格改變了哪些像素、有沒有超出允許範圍）。
  - → **Ed 核准**
- 所有圖都放在 `docs/design/assets/reviews/2026-11-30-avatar-motion/`。
- **狀態（2026-11-30）**：G1、G2 都已由 Ed 核准。
  - G1：醫者與鍊金術師的 phone 版調色一次；
  - G2：法師、醫者、鍊金術師、戰士的特色加強一次；
  - g1 的場景合成大圖（`scene-*.png`）沒有放進 repo，用 `build_g1.py` 可以重建。
- 核准的 sheet 由 Claude Code 複製到 `docs/design/assets/approved/page-visual-v1/avatar-motion/`，再照既有的 `assets:promote` 流程放進 `web/public/pixel-ui/v1/motion/`，並更新 `production-asset-manifest.json`。

## 6. 程式（Claude Code）
- 產生 sprite sheet 與 json：
  - 延用 `export-page-visual-b1.mjs` 的做法，或新寫一支腳本；
  - sha256 要寫進 json，並由測試檢查。
- `home-scene.tsx`：
  - 角色改用 sheet 圖層；`data-home-sheet="avatar"` 由 `home-scene-motion.ts` 驅動；
  - 刪掉 `avatarFullBounds` 那段拉伸程式。
- `home-scene-motion.ts`：加入 §4 的待機、特色、互斥與 reduced-motion 邏輯。
- `<class>-full.png` 和 portrait 保留不動：Settings、成員名單照舊。如果在 repo 裡找不到 Home 以外的 `-full` 使用者，就在報告中列出來，**不要刪**，由小德決定。
- 不新增任何字串（角色圖層是 `aria-hidden`），所以這一輪沒有日文要審。

## 7. 驗證
- 像素回歸照標準做，三語 × 6 個視窗。截圖一律在 `prefers-reduced-motion: reduce` 下，所以角色固定在第 0 格。
  - 預期差異：只有「已選職業」的 Home，而且只在角色格子範圍內（第 0 格換成新圖）。
  - 零差異：沒選職業的 Home，以及其他所有頁面。
- 動畫行為測試：
  - Vitest，用 fake timers：呼吸循環、眨眼間隔、特色間隔、不和眨眼重疊、ledger／celebration 期間不播特色、頁面隱藏時暫停、reduced motion 固定第 0 格；
  - 一個 Playwright 檢查：實際播放 20 秒，確認影格有在換、沒有破圖、沒有閃爍。
- 差異遮罩腳本：16 張 sheet 全部通過 §3.2 的規則。
- 效能：16 張 sheet 只載入已選職業的那一張。在 Chrome performance 錄 10 秒，不能有持續的 layout 或 paint 超過 Mimiku 現有的水準。
- web lint／typecheck／Vitest；CI 五個 job；兩個 web Dockerfile 都要能 build。這一輪只動 web，不動 API。

## 8. 停止點
1. G1 或 G2 沒有拿到 Ed 的核准。
2. 新圖讓角色和已核准的外觀明顯不同（臉、配色、道具）。
3. 差異遮罩檢查失敗。
4. 預期外的像素差異（附三張原圖與座標，不要自己放寬）。
5. 格子碰到安全區，或在任何寬度下蓋到 card、對話框或營火。
