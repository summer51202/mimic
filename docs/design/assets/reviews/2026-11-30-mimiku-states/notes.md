# Mimiku G1 原生像素狀態圖

每個狀態各有 desktop（118 × 123）與 phone（96 × 100）兩個版本。各尺寸使用對應的 Home idle actor 當底圖，在原生網格上對準 v1 的眼眉及道具，將遮罩內的核准色映射到同尺寸 actor 的最近色。箱體、木紋和金幣等遮罩外區域逐像素保留 actor 原始 RGBA。

| 狀態 | 像素化取捨 |
| --- | --- |
| serious | 保留核准圖的不對稱斜眉、壓低眼皮與內收視線。沿眼眶調整，保留原底圖的金邊與扣環。 |
| reminder | 保留圓眼與三道驚嘆線。把短線收進箱蓋上方的留白，維持箱蓋高度與腳底位置。 |
| concerned | 保留向上翹的內眉、側視與右側兩滴汗。汗滴落在金幣上方的透明區域，並收進畫布邊界。 |
| working | 雙眼下看，羽毛筆在嘴邊由舌尖捲住。攤開的空白帳冊覆在箱體正面，右頁邊緣貼近金幣。保留羽軸、書脊與頁緣，省略縮小後容易糊成雜點的細節。 |

Alpha 只有 0 和 255。每張圖的水平中心、腳底基準線和最底列 RGBA 都與同尺寸 Home actor 相同。

## 審閱圖

- **compare.png** 上方 1×，下方 4×。每組由上到下是 serious、reminder、concerned、working。每列從左到右是 desktop Home idle、核准 v1 圖縮至 123 px 高、新 desktop、新 phone。每列依腳底基準線排齊。
- **family.png** 上方 1×，下方 3×。每組 desktop 在上、phone 在下，各列左至右是 idle、serious、reminder、concerned、working。放大圖使用最近鄰，保留硬邊。

## 重建

使用 Node.js 與專案 Web 已安裝的 `pngjs`。從 repo 根目錄執行以下命令。腳本會重建八張狀態圖與兩張審閱圖，並檢查尺寸、透明度、遮罩內色彩來源、遮罩外 RGBA、水平中心與足底對齊。

```powershell
node docs/design/assets/reviews/2026-11-30-mimiku-states/build-states.cjs
```


## G1 修正

撤回每張 32 色的上限。沿用已核准的四個造型與局部遮罩，遮罩內的目標色取自原 G1，並以加權 RGB 距離找同尺寸 Home actor 的最近不透明色。

外框座標以左上角為 (0, 0)，列出包含邊界的最小矩形。遮罩由眼眉及個別道具的局部區域組成。差異欄比較輸出 PNG 解碼後與 Home actor 的 RGBA。

| 檔名 | 遮罩外框（左上–右下） | 遮罩內差異像素 | 遮罩外差異像素 |
| --- | --- | ---: | ---: |
| mimiku-serious-desktop.png | (35, 11)–(94, 36) | 795 | 0 |
| mimiku-serious-phone.png | (28, 9)–(76, 29) | 533 | 0 |
| mimiku-reminder-desktop.png | (29, 0)–(94, 37) | 856 | 0 |
| mimiku-reminder-phone.png | (24, 0)–(76, 30) | 580 | 0 |
| mimiku-concerned-desktop.png | (30, 9)–(117, 37) | 1066 | 0 |
| mimiku-concerned-phone.png | (24, 7)–(95, 30) | 709 | 0 |
| mimiku-working-desktop.png | (13, 11)–(94, 99) | 2459 | 0 |
| mimiku-working-phone.png | (11, 9)–(76, 80) | 1633 | 0 |
