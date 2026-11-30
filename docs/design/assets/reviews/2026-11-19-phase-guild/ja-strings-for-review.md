# 公會 Phase＋Avatar Phase：日文新字串審閱清單

- 狀態：累加中，尚未交給審閱者。
- 用語依據：`.tmp/2ib-ja-review-result.json` 的用語集（2I-b 上線後改看 `docs/i18n/glossary.md`）。
- 一般 UI 用です・ます體；ICU 複數只用 `other`。
- #1–3 為公會 Phase；#4–22 為 Avatar Phase（spec `docs/superpowers/specs/2026-11-25-phase-avatar-design.md` §6）；#23 為 Avatar 收尾輪（2026-11-26）。#24–44 為基金更正 Phase（spec `docs/superpowers/specs/2026-11-26-phase-pooled-correction-design.md` §5）。

| # | key | 使用位置 | zh-TW | en | ja（草稿） | 備註 |
|---|---|---|---|---|---|---|
| 1 | `shared.list.correctedTo` | 割り勘の支出リスト。訂正された支出の下に表示 | 已更正 {count} 次 · 更正後 <amount></amount> | Corrected {count, plural, one {once} other {# times}} · Now <amount></amount> | {count}回訂正済み · 訂正後 <amount></amount> | `<amount>` は金額（例 NT$1,200）。右側の大きな金額は元の記録のまま |
| 2 | `shared.list.correctedVoid` | 同上。最新の訂正で無効にした場合 | 已更正 {count} 次 · 已作廢 | Corrected {count, plural, one {once} other {# times}} · Voided | {count}回訂正済み · 無効 | 訂正フォームの「この支出を無効にする」に対応 |
| 3 | `shared.list.correctionReason` | 同上。2 行目 | 最新更正原因：<reason></reason> | Latest reason: <reason></reason> | 最新の訂正理由：<reason></reason> | `<reason>` はユーザーが入力した理由（長文あり） |
| 4 | `avatar.class.warrior` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 戰士 | Warrior | 戦士 | 用語集に追加済み |
| 5 | `avatar.class.mage` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 法師 | Mage | 魔法使い | 用語集に追加済み |
| 6 | `avatar.class.ranger` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 遊俠 | Ranger | レンジャー | 用語集に追加済み |
| 7 | `avatar.class.rogue` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 盜賊 | Rogue | 盗賊 | 用語集に追加済み |
| 8 | `avatar.class.alchemist` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 鍊金術士 | Alchemist | 錬金術師 | 用語集に追加済み |
| 9 | `avatar.class.bard` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 吟遊詩人 | Bard | 吟遊詩人 | 用語集に追加済み |
| 10 | `avatar.class.cartographer` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 製圖師 | Cartographer | 地図職人 | 用語集に追加済み |
| 11 | `avatar.class.physician` | 職業名。選択ダイアログ・設定・メンバー一覧の読み上げ | 醫者 | Physician | 医術師 | 用語集に追加済み |
| 12 | `avatar.pickerTitle` | 職業選択ダイアログの見出し（ホーム初回、設定の変更） | 選擇你的職業 | Choose your class | 職業を選ぶ |  |
| 13 | `avatar.pickerIntro` | 同ダイアログの説明 1 行 | 職業只會改變你在 mimic 裡的樣子，之後隨時可以在設定更改。 | Your class only changes how you look in mimic. You can change it anytime in Settings. | 職業で変わるのは mimic での見た目だけです。設定からいつでも変更できます。 |  |
| 14 | `avatar.confirm` | 同ダイアログの主ボタン（唯一の金色ボタン） | 決定 | Choose | 決定 |  |
| 15 | `avatar.later` | ホーム初回だけ。押すと次回から表示しない（端末をまたいで記録） | 之後再說 | Later | あとで |  |
| 16 | `avatar.cancel` | 設定から開いたときだけ。「あとで」の代わり | 取消 | Cancel | キャンセル |  |
| 17 | `avatar.settingsHeading` | 設定ページの区画見出し | 職業 | Class | 職業 |  |
| 18 | `avatar.none` | 設定ページ。まだ職業を選んでいないとき | 尚未選擇 | Not chosen | 未選択 |  |
| 19 | `avatar.change` | 設定ページのボタン。ダイアログを開く | 更改職業 | Change class | 職業を変更 |  |
| 20 | `avatar.rosterAlt` | パーティーのメンバー一覧。頭像の代替テキスト（読み上げのみ） | {name}（{class}） | {name} ({class}) | {name}（{class}） | `{name}` は表示名、`{class}` は職業名 |
| 21 | `avatar.rosterAltNone` | 同上。職業未選択のメンバー（空枠、読み上げのみ） | {name}（尚未選擇職業） | {name} (no class yet) | {name}（職業未選択） | `{name}` は表示名 |
| 22 | `avatar.saveFailed` | ダイアログ内のエラー。保存に失敗したとき | 職業還沒儲存，請稍後再試。 | Your class wasn't saved. Try again later. | 職業を保存できませんでした。しばらくしてからもう一度お試しください。 |  |
| 23 | `avatar.choose` | 設定ページのボタン。まだ職業を選んでいないとき（選択済みなら #19）。ダイアログを開く | 選擇職業 | Choose class | 職業を選ぶ | #12 と同じ文言 |
| 24 | `pooled.correction.action` | 共同基金の各記録の右側に出るボタン（宝箱の管理者のみ） | 更正 | Correct | 訂正 | 対象は確定済みの入金・送金済み／受領済みの立替金の精算・返金 |
| 25 | `pooled.correction.actionLabel` | 同ボタンの読み上げラベル | 更正：{target} | Correct {target} | 訂正：{target} | `{target}` は #26–28 のいずれか |
| 26 | `pooled.correction.targetContribution` | 訂正の対象名。入金 | {name}的投入 | {name}'s contribution | {name}の入金 | `{name}` は表示名 |
| 27 | `pooled.correction.targetReimbursement` | 訂正の対象名。立替金の精算 | 給{name}的代墊還款 | Repayment to {name} | {name}への立替金の精算 | `{name}` は表示名 |
| 28 | `pooled.correction.targetReturn` | 訂正の対象名。返金 | 給{name}的退回 | Return to {name} | {name}への返金 | `{name}` は表示名 |
| 29 | `pooled.correction.title` | 訂正ダイアログの見出し | 更正這筆紀錄 | Correct this entry | この記録を訂正 |  |
| 30 | `pooled.correction.original` | ダイアログ 1 行目。元の記録 | <target></target> · 原金額 <amount></amount> | <target></target> · Original <amount></amount> | <target></target> · 元の金額 <amount></amount> | `<target>` は #26–28、`<amount>` は元の金額 |
| 31 | `pooled.correction.current` | ダイアログ 2 行目。すでに訂正があるときだけ | 目前（更正後）<amount></amount> | Currently <amount></amount> after corrections | 現在（訂正後）<amount></amount> | `<amount>` は訂正後の現在の金額 |
| 32 | `pooled.correction.correctAmount` | 入力欄のラベル。正しい金額（0 以上） | 正確金額（{currency}） | Correct amount ({currency}) | 正しい金額（{currency}） | `{currency}` は通貨コード（例 TWD） |
| 33 | `pooled.correction.date` | 入力欄のラベル | 更正日期 | Correction date | 訂正日 | 宝箱の開始日から今日まで |
| 34 | `pooled.correction.reasonLabel` | 入力欄のラベル | 更正原因 | Reason for correction | 訂正の理由 | 最大 2000 文字 |
| 35 | `pooled.correction.difference` | 入力中に表示する差額 | 差額：<amount></amount> | Difference: <amount></amount> | 差額：<amount></amount> | `<amount>` は符号付き（例 +NT$200、−NT$200） |
| 36 | `pooled.correction.noChange` | 差額が 0 のとき。作成ボタンは無効 | 金額沒有變動，不需要更正。 | The amount hasn't changed. | 金額が変わっていないため、訂正は不要です。 |  |
| 37 | `pooled.correction.immutable` | ダイアログ下部の注意書き | 更正建立後不能修改；原紀錄保持不變。 | Corrections can't be changed once added. The original entry stays the same. | 訂正は追加後に変更できません。元の記録はそのまま残ります。 |  |
| 38 | `pooled.correction.submit` | ダイアログの作成ボタン | 確認建立更正 | Create correction | 訂正を作成 |  |
| 39 | `pooled.correction.saved` | 作成後にページ上部に出る通知 | 已建立更正，帳面餘額已更新。 | Correction added. The ledger balance is updated. | 訂正を追加しました。帳簿残高が更新されました。 |  |
| 40 | `pooled.correction.invalid` | ダイアログ内のエラー。日付または金額が不正 | 更正日期必須在寶箱開立日到今天之間，金額不能是負數。 | Choose a date between the chest's opening day and today, and an amount of zero or more. | 訂正日は宝箱の開始日から今日までの日付にし、金額は0以上にしてください。 |  |
| 41 | `pooled.correction.sourceChanged` | ダイアログ内のエラー。元の記録の状態が変わった | 這筆紀錄的狀態已變更，請重新讀取後再試。 | This entry has changed. Reload and try again. | この記録の状態が変わりました。再読み込みしてからもう一度お試しください。 |  |
| 42 | `pooled.correction.unconfirmed` | ダイアログ内のエラー。結果が確認できない | 更正尚未確認。相同內容重試不會建立重複更正。 | We couldn't confirm the correction. Retrying the same details won't create a duplicate. | 訂正が確認できませんでした。同じ内容で再試行しても重複しては作成されません。 | 同じ内容の再送は同じリクエスト ID |
| 43 | `pooled.correction.correctedTo` | 記録の下に表示。訂正の回数と訂正後の金額 | 已更正 {count} 次 · 更正後 <amount></amount> | Corrected {count, plural, one {once} other {# times}} · Now <amount></amount> | {count}回訂正済み · 訂正後 <amount></amount> | 割り勘の #1 と同じ形。右側の大きな金額は元の記録のまま |
| 44 | `pooled.correction.reason` | 同上。2 行目 | 最新更正原因：<reason></reason> | Latest reason: <reason></reason> | 最新の訂正理由：<reason></reason> | 割り勘の #3 と同じ文言 |
