# Mimiku 浮動小幫手素材審閱

從 repo 根目錄使用 Node.js 與 web 已安裝的 pngjs 重建。保留兩張 ImageGen 原圖。held 沿用原圖，sleep v2 改用 idle 第三格，sleep-source.png 僅供追溯。舊版兩張 -v1.png 是對照圖輸入。腳本只寫入此目錄。

```powershell
node docs/design/assets/reviews/2026-12-24-mimiku-buddy/build-buddy.cjs
```

## 原生重畫

desktop 118×123，phone 96×100。各自沿用 Home actor，先比對 idle 第一格。held 依 ImageGen 表情在原生格上重畫，取原圖線條與眉色等樣本，以 G1 的 2R² + 3G² + B² 色差權重選 actor 最近色。嘴、牙齒、金幣與下箱體保持原樣。

| 狀態 | desktop | phone |
| --- | --- | --- |
| held | 放大眼白，抬眉，3×3 小瞳孔上看，三道短線留出頂邊 | 瞳孔收至 2×2，縮短驚嘆線以避開箱蓋 |
| sleep | 眨眼棕色眼皮，弧線厚 2 格 | 弧線中央厚 2 格，兩端 1 格 |
| lookbase | 只用原有白色填回瞳孔及亮點 | 保留左右眼不同的輪廓，右瞳沒有獨立亮點 |

睡覺 v2 僅改兩眼。眨眼格連箱蓋也有位移，因此取其棕色眼皮與線色對齊 idle 眼眶。移除 v1 額外橫眉，保留 actor 原眉與木紋。弧線中央最低點相對眨眼線中心列下移一格，desktop 左右眼 y 值分別從 32、25 移至 33、26，phone 從 25、20 移至 26、21。

## eyes.json

依 desktop、phone 分組，eyes 按畫面左、右排序。座標以左上為原點，向右向下為正。bounds 為眼白含陰影的 [左,上,右,下]，含邊界。center 是外框中心。pupil 的 x、y 是 idle 瞳孔左上角，color 是代表色，pixels 按列記錄精確色碼，null 跳過。highlight 是絕對座標與顏色。heldPupil 是被抓起時的尺寸。

正視用 origin 作為瞳孔左上角。range 是從正視起沿單軸移動的最大格數，瞳孔外圍含斜角保留一格眼白。offsets 依九宮格逐列給出相對 origin 的位移，斜向沿對角線另算。idle 原始位置偏右，還原時直接使用 pupil.x、pupil.y 和 pixels，不套用移動限制。

## 審閱圖

每張上方 1×，下方最近鄰放大。每組先 desktop 再 phone，按腳底排齊。

- sleep-vs-blink.png（6×）依序為 idle、眨眼、睡覺 v2、睡覺 v1。
- compare.png（4×）依序為 idle、原 sheet 第三格眨眼、held、sleep。
- look.png（4×）各尺寸一組 3×3，中央正視，四周對應八方向。
- sequence.png（3×）依序為 idle、看左上、held、既有 concerned、idle、sleep。

## 遮罩與檢查

外框為各局部遮罩的最小包圍矩形，含邊界。比較寫出後重新解碼的 RGBA。另檢查尺寸、二值 alpha、遮罩內色票、水平中心、腳底及底列，從 eyes.json 與 lookbase 還原兩尺寸均為零差異。

| 檔名 | 遮罩外框（左上–右下） | 遮罩內差異像素 | 遮罩外差異像素 |
| --- | --- | ---: | ---: |
| mimiku-lookbase-desktop.png | (48, 18)–(89, 29) | 39 | 0 |
| mimiku-held-desktop.png | (31, 1)–(93, 36) | 970 | 0 |
| mimiku-sleep-desktop.png | (38, 15)–(90, 34) | 305 | 0 |
| mimiku-lookbase-phone.png | (39, 15)–(73, 24) | 25 | 0 |
| mimiku-held-phone.png | (25, 1)–(75, 29) | 623 | 0 |
| mimiku-sleep-phone.png | (31, 12)–(73, 28) | 203 | 0 |

