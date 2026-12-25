# Warrior 首頁走路素材試作

## 審閱方式

- walk.gif：由左到右為下、上、右、左，desktop 3×，每格 150 ms，共四格循環。
- walk-preview.png：由上到下為下、上、右、左；每列依序為 desktop 1×、desktop 3×、phone 1×、phone 3×。
- compare.png：左側為原待機第 1 格、右側為向下走第 1 格，上方 desktop、下方 phone。
- look.png：96×100 Mimiku 九宮格視線，3×。

## 製作方式

內建 ImageGen 以核准 warrior-full.png 作角色參考，生成三列四格轉向圖，原稿保存在 sources/warrior-turnaround.png。要求保持紅羽、金邊銀甲、紅領巾、披風、金圓盾、劍和棕靴，各列為正面、背面、向右側面，透明底、步態交替、無文字與影子。

正面以兩種尺寸既有待機第 1 格為底，局部重排雙靴，保留頭部、臉、鎧甲與道具。背面、側面由生成稿逐格取樣、依對應待機色盤量化，再整理透明輪廓與腳步。背面第三格重新交替靴的位置；站姿使用收腳格並整理背面鞋底。正面步幅較小，請確認動畫節奏及背面、側面角色辨識度。側面翻面時，盾牌由近側換到遠側所代表的左右手、劍的持手、羽飾與披風的方向會鏡像互換；若要維持固定左右手，需要另外畫 walk-left / stand-left。這是本次須由 Ed 驗收的美術取捨。

## Mimiku

96 版以首頁原始圖移除兩組瞳孔，保留原始瞳孔逐像素資料。118 版沿用既有 lookbase，重新計算偏移量。兩版以瞳孔每個有色像素及其上下左右四鄰格均為眼白判定，九宮格取各方向最大安全整數偏移。

118 desktop 偏移改動（九宮格依左上至右下）：

| 眼睛 | 位置 | 舊值 | 新值 |
| --- | --- | --- | --- |
| 左眼 | 左 | (-4, 0) | (-5, 0) |
| 左眼 | 左下 | (-2, 2) | (-3, 3) |
| 右眼 | 右上 | (2, -2) | (3, -3) |

其餘偏移一致。完整 metadata 見 eyes.json。

## 驗證

從 repository root 執行（PowerShell）：

```powershell
$env:NODE_PATH='web/node_modules'
node docs/design/assets/reviews/2026-12-25-avatar-walk/build-walk.cjs
```

需要 pngjs 與 ffmpeg（製作 GIF）。腳本驗證 6 張走路 sheet 及 4 張站姿的格子尺寸、alpha 0/255、待機色盤、layout.json ground（desktop y=156、phone y=125）、兩版 lookbase 還原和九方向瞳孔四鄰眼白。118 與 96 還原均為逐像素相同。GIF 以 ffprobe 檢查為 4 格、總長 0.6 秒。

外框及角色風格以審閱圖目視檢查。正面走路採固定上身的保守步態；背面、側面由同一生成稿重建，仍可看出與原始待機圖不同的造型細節。橫向鏡像與整體動態自然度待 Ed 驗收。
