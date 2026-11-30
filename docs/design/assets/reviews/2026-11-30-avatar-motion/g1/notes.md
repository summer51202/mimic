# MIMIC Avatar Motion G1

這批圖是 Home 的第 0 格基準站姿。以核准的 192 × 192 角色圖鎖定外觀，512 master 補充細節，參考 Home 既有像素素材的輪廓和色塊。Desktop 與 phone 用內建 ImageGen 分別重繪。

| 職業 | Desktop 色數 | Phone 色數 | 保留與縮小時的取捨 |
| --- | ---: | ---: | --- |
| Warrior | 31 | 27 | 保留紅羽、金邊銀甲、盾牌與短劍。Desktop 修掉五處十字形高光。Phone 把肩甲和護膝的反光收成較小的亮塊，盾面優先保留金圈和中央盾釘。 |
| Mage | 31 | 27 | 保留紫帽、棕色長髮、法書和藍晶杖。Phone 用較大的紫色塊處理衣褶，保留帽檐、書頁與水晶輪廓。 |
| Ranger | 31 | 27 | 保留髮辮、綠披風、背後箭袋和木弓。Phone 將羽箭、髮絲和披風陰影收成少數色塊，保留弓與人物之間的空隙。 |
| Rogue | 31 | 27 | 保留側分深髮、紅領巾、深色披風和短刃。Phone 合併暗部衣褶和綁帶，以扣件和刀刃亮面維持辨識度。 |
| Physician | 31 | 27 | 保留編髮、白袍、藍飾邊和金色杖頭。Phone 簡化袖口和袍襬金邊，保留手勢與杖頭輪廓。 |
| Bard | 31 | 27 | 保留紅羽帽、紅披風和魯特琴。Phone 讓琴身與琴頸優先可讀，琴弦和撥弦手的細節合併。 |
| Alchemist | 31 | 27 | 保留護目鏡、眼鏡、綠領巾、手中藥瓶和腰間藍瓶。Phone 將玻璃反光集中為小色塊，簡化外套接縫。 |
| Cartographer | 31 | 27 | 保留捲髮、棕帽、藍領巾、地圖和指南針。Phone 收短紙張摺線與髮捲高光，保留地圖輪廓與指南針的金色外圈。 |

色數只計不透明顏色。兩版都另有一個全透明值，所以總色數分別為 32 與 28。角色高分別為 149、119 px。最低不透明列在 y=156、y=125，底部四列的包圍盒中心分別是 x=64、x=52。兩種場景把同一錨點疊到 layout.json 的 ground。

`compare.png` 左右為 1×、4×。每列依序是核准圖縮至 desktop 的 149 px、新 desktop、新 phone。場景網格按表格順序由左至右、由上至下，檔名含 `-2x` 的版本使用最近鄰放大。

重繪保留主要特徵，但亮部、髮束輪廓與部分道具線條在核准圖和新稿間仍看得出差異。請用 4× 對照確認這些差異是否符合 G1 的外觀要求。

重跑可使用 Pillow，將每張生成稿依對應輸出檔名放入同一目錄後執行 `python build_g1.py <生成稿目錄>`。腳本以最近鄰縮圖、二值化透明度，再針對不透明像素減色。ImageGen 使用核准圖和 512 master 作身份參考，僅重畫單張透明背景站姿，phone 指示將縫線、鉚釘與衣褶整理成較大的像素塊。兩版都要求保留臉、髮型、方向、服裝、配色與道具。

原始生成稿可在本機 Codex 的 `generated_images/01a22a60-1e94-75a2-8208-d35606390774` 找到。下列對應值是檔名中 `exec-` 和 `.png` 之間的識別碼。

- `avatar-alchemist-desktop.png` — `4fd542b3-7b33-4415-ab32-500d4a7f7619`
- `avatar-alchemist-phone.png` — `21c18657-5d8f-44a5-b744-590a7cf53f33`
- `avatar-bard-desktop.png` — `069f322b-29fd-4ffc-9f18-5094841a03b2`
- `avatar-bard-phone.png` — `134521ff-af8b-4a15-9ddd-9f513a56fced`
- `avatar-cartographer-desktop.png` — `f3f2686d-88f8-456b-9d3e-ee7787f6223c`
- `avatar-cartographer-phone.png` — `9430ba35-ff71-40d7-bc0b-76d12ccb9620`
- `avatar-mage-desktop.png` — `fe5d1365-6d33-4750-b591-8304e01075ae`
- `avatar-mage-phone.png` — `35f0b8cf-0dcd-4ac6-bfc4-b56edfebcda3`
- `avatar-physician-desktop.png` — `7b57d957-965e-42dd-84df-ee15df149156`
- `avatar-physician-phone.png` — `c46bad05-640b-465e-a252-3555e0c1cfdb`
- `avatar-ranger-desktop.png` — `ce11db30-ba31-4910-9ca7-70ef96412886`
- `avatar-ranger-phone.png` — `07f902c2-432b-4a14-b782-9b20c82d5962`
- `avatar-rogue-desktop.png` — `14c25e57-214d-49eb-b07c-90503399af74`
- `avatar-rogue-phone.png` — `972e0766-6e45-42cc-b6cf-3ae223c338ad`
- `avatar-warrior-desktop.png` — `4149504a-8299-478e-8319-3d7218caf186`
- `avatar-warrior-phone.png` — `e9424ad9-9f0c-4ff3-91f0-cd70774e935d`

## G1 修正

依外觀審查，只調整下列兩張 phone 站姿。沿用既有像素輪廓與透明遮罩，以核准的 desktop 版為局部換色參考。其餘 14 張以 SHA-256 驗證檔案一致。

| 職業 | 修正 | 不透明色數 | 含透明值 |
| --- | --- | ---: | ---: |
| Physician | 把袍身偏黃的亮面換成 desktop 的米白與暖灰，使用核准 desktop 的藍色色票補足腰帶、內襟和袖緣。金色留在袍緣細線與既有金飾。 | 29 | 30 |
| Alchemist | 將紫灰髮色改為近黑，以冷灰作高光。褲子改用深色，臉和手改用 desktop 的暖膚色色階。 | 28 | 29 |

兩張仍為 104 × 128，角色高 119 px，腳底錨點為 (52, 125)，透明度只有 0 和 255。已用修正版重建 `compare.png` 和兩張 phone 場景網格。上方生成稿識別碼與重跑說明對應初版，從原生成稿重建時會回到局部換色前的版本。

