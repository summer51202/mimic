# Warrior 首頁走路素材 v2 小修

## 審閱方式

- front-v1-vs-v2.gif：左側 v1、右側 v2，上方 desktop、下方 phone，每格 150 ms、3×。
- walk.gif：由左到右為下、上、右、左，desktop 3×，每格 150 ms，共四格循環。
- walk-preview.png：由上到下為下、上、右、左；每列依序為 desktop 1×、desktop 3×、phone 1×、phone 3×。
- compare.png：左側為待機第 1 格，右側為 v2 正面跨步第 1 格。
- look.png：96×100 Mimiku 九宮格視線，3×。

v1 素材、GIF、eyes.json、腳本與原製作紀錄均保留為 -v1 檔案。原始 ImageGen 轉向圖仍在 sources/warrior-turnaround.png。

## Warrior 修正

- 正面第 1、3 格的整體身體下移 1 px，包含盾與劍；第 2、4 格回原位。頭、臉、鎧甲及道具以待機第 1 格逐像素重用。
- 跨步時前靴向外 2 px 並踩在既有 ground，後靴向上收約 7–8 px，最底端以深色顯露鞋底；收腳格鞋尖向內靠攏。兩種尺寸都以同一腳底線定位。
- 判斷頭盔下方的黃色鋸齒是頭髮，因為它位於整齊的金色頭盔 rim 下方，並呈髮束輪廓。背面及側面角度改用各尺寸既有的棕色髮階，保留頭盔金邊。此修正僅更改局部 RGB，原本的透明輪廓、姿勢、披風與道具保持一致。
- 側面往左採用左右翻面，接受盾與劍換手的取捨。

## Mimiku 右眼

96 版原右眼瞳孔的灰色反光及斷開像素，會形成近似字形的視覺效果。v2 使用 4×4 實心方形瞳孔，主要顏色為 pupil.color，左上角保留原 highlight 的色彩，並寫回 pupil.pixels 與 highlight 座標。左眼仍沿用 v1 原始瞳孔資料。

修正後重新計算九宮格偏移量，逐像素檢查瞳孔及上、下、左、右相鄰像素都是眼白。Phone lookbase 與 v1 相同；還原比對的預期原圖只將右瞳孔區域換為新畫法，因此右眼不再要求與原始首頁圖逐像素一致。畫面其他區域仍需逐像素一致。

118 desktop 以九宮格放大檢查，右眼原先就是完整的 4×4 瞳孔，只含小面積反光，未見分裂字形，因此沿用 v1 的瞳孔與 offsets。

## 重建及驗證

從 repository root 執行（PowerShell）：

```powershell
$env:NODE_PATH='web/node_modules'
node docs/design/assets/reviews/2026-12-25-avatar-walk/build-walk.cjs
```

需要 pngjs 與 ffmpeg。驗證均通過：

- 6 張走路 sheet 及 4 張站姿的尺寸、alpha 0/255、待機色盤和 ground（desktop y=156、phone y=125）。
- 正面跨步上身下移 1 px，收腳格回原位，上半身像素與待機圖一致。
- 背面、側面與 v1 的 alpha 遮罩完全一致。
- 96 版右眼只有深色及一格反光，左眼 metadata 與 v1 相同。
- 96 版以新瞳孔畫法還原逐像素一致；118 版 metadata 與 v1 相同，還原仍與首頁原始圖逐像素相同。
- 兩種尺寸各九方向瞳孔與眼框的四鄰眼白安全間距。
- walk.gif 與 front-v1-vs-v2.gif 經 ffprobe 檢查各四格、總長 0.6 秒。

動態節奏、步幅及髮色的美術驗收仍由 Ed 確認。

## 其他七職業

本批以內建 ImageGen 為各職業分別生成三列四格轉向稿，保存在 sources。正面沿用待機像素及 Warrior v2 步態。背面與側面依格子取樣，以職業和尺寸的待機色盤量化。各角色均完成兩種尺寸的三張走路 sheet、兩張站姿及獨立預覽。往左使用鏡像。

### Mage

棕髮、紫帽及紫袍沿用原圖配色。藍晶法杖與法書保留。鏡像時書與杖交換持手，帽尖方向相反。

### Ranger

棕髮辮與綠披風保持一致，箭袋為棕色皮件，羽箭使用淺色。鏡像時弓、箭袋及髮辮換側。

### Rogue

深色頭髮和披風、紅領巾、棕皮帶保持一致。鏡像時短刃及單側腰包換側。

### Bard

棕髮、紅帽紅披風、淺色羽飾及木色魯特琴保持一致。鏡像時琴頸及彈奏手交換方向，羽飾換側。

### Alchemist

深色短髮、金色護目鏡、綠領巾、淺色外套保持一致。鏡像時綠藥瓶持手及腰間藍瓶換側。

### Physician

棕色編髮、白袍、藍飾邊、金色杖頭保持一致。原始生成稿帶白底，重建時沿外部背景清除，保留有輪廓包圍的白袍。鏡像時杖及斜背包換側。

### Cartographer

深色捲髮帶暖棕亮部、棕帽、藍領巾、淺色地圖及金色指南針保持一致。鏡像時地圖、指南針與單側包包換側。

### 審閱與限制

all-walk.gif 依 Warrior、Mage、Ranger、Rogue、Bard、Alchemist、Physician、Cartographer 排列，每個方向播兩輪後切換。all-front-back.png 上排正面、下排背面。各角色 walk-preview 的版式與 Warrior 一致。髮絲、衣褶及道具細節經縮圖和減色會有差異，完整動態及角色一致性供 Ed 驗收。沒有跳過職業。
