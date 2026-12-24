# Page Visual Phase 1 Decision Log

**Design baseline:** `a157a83`
**Implementation plan:** `20a6696`
**Immutable `icon.png` SHA-256:** `f69a20b714799566fbe21734419e7480655c37f6417cbd224c1e240b448c40ac`

## Mandatory stop gates

- **Gate A — calibration:** Stop after presenting one review-only sample for each family. No complete family may be produced until the user explicitly approves that family's exact sample hash and accepts or revises its proposed staged filenames and canvas choices.
- **Gate B — complete-family QA:** Stop after presenting the complete staged families and QA packet. No page composition, runtime promotion, production-image replacement, Phase 2 planning implementation, or consumer integration may begin without separate explicit approval.

Changing a sample changes its hash, invalidates any prior approval, and returns the family to `awaiting-calibration`.

| Family | Sample SHA-256 | Decision | Requested correction | Decision date |
|---|---|---|---|---|
| wordmark | `745eda3b5df02f9f7cf3e911a5f095c9fc16178892857a0b2d8d10379f42bd09` | approved | User approved the deterministic 1200 × 400 calibration derived from selected V11 source SHA-256 `d80f9ef5e4273d05ab8a61fe2da01cb4fc3ebfd68486eaef0157c86623c3b189` and accepted the staged canvases: 1536 × 512 display, 768 × 256 compact, and 4608 × 512 three-frame motion sheet. Approval applies only to the Wordmark family; complete-family production remains blocked until all eight Gate A families are approved. | 2026-09-23 |
| icons | `8ddfc1ffa00ee3c0a6466c73d14ec813da50256de271d9a1b63793882612720d` | approved | The five primary-navigation master directions are approved: campfire, travel journal, warrior/mage handshake, selected Tasks candidate A, and repaired gear. The four unchanged directions retain source SHA-256 `3e9284c6666723c1d58a437063cd823bfee62d5acfdf682eaf54d5123c618cea`; Tasks candidate A is selected at exact SHA-256 `3cb0cfd4d0b91e1e58f09ad69777dc72ce89944fc982a3c46c12817e68b72856`. The Mode sub-family directions are approved: Personal wallet, Shared overlapping receipts and coins, and Pooled open coin chest. The record-expense Action direction is approved at exact 192 × 192 master SHA-256 `5f261384aa4e5748a932ed692bc5dfa3bedd30e0c0892c02571a73dc31567680`. The Event / Status sub-family is approved at the exact hashes recorded in `event-status-icons.manifest.json`. Install / Favicon is approved as the explicit single-master Phase 1 exception at the exact hashes recorded in `install-favicon.manifest.json`. Maskable A is approved at ImageGen source SHA-256 `90b040d9c9073fc390f4e61a90562b9730fd974018cfff9d8a715dd7b2674952`, 512 master `7f9c937516e8bf30ef6ddbfbb0d513932bf317b82badfacafca557c22061c441`, and 192 derivative `834a3812fd56ef0803fcef33412cbbbfebcd6c3200203314d75299eff03859b8`. The final Navigation, Mode, and Action master/export pairs are approved at the exact hashes listed below and recorded in `icon-optical-evidence.manifest.json`. This completes Icons calibration only; Gate A remains open for the other families, and no staged complete family or runtime promotion is authorized. Earlier rejected hashes remain archived. | 2026-10-01 |
| mimiku-states | `eea15ebaff7ccb1f68f44cc7ea12b1484c73836fabf439bf7f639c37c55107f3` | approved | User approved the exact eight-pose partial lineage repair. Canonical Idle, Happy, Reminder, and Serious remain read-only controls; ImageGen repairs Working, Concerned, record-ledger, and adventure-complete. Record-ledger v03 preserves the original left-page writing contact and adds restrained prior-entry marks to the right page. Approval applies to the eight exact master hashes listed below; no runtime promotion is authorized. | 2026-10-02 |
| avatar-classes | `4f3cfacfbe20576390c26561025218b4c8dfe083ef921d27a11ecdd7fa2f2b59` | approved | User approved the eight exact 512 px master hashes listed below and their deterministic 128/64 px optical evidence. Approval is review-only and does not authorize runtime promotion, animation, or Phase 2. | 2026-10-04 |
| scenes | `81cffbf3430199b9bc33b4003670db850a2aa8b1fcf95a8965fa4675340dbbd0` | approved | User approved the layered Scenes calibration: Landing desktop (primary sample hash shown; closed/open scenes), Landing phone 1170 × 600 exploration strip 3R3, and Home secret base v02 desktop/phone, at the exact hashes in the sections "Approved Landing scene composition — 2026-11-04", "Approved Home secret base v02 — 2026-11-04" and "Approved Landing phone exploration strip and Scenes family — 2026-11-05". Staged file set: the layered set accepted on 2026-11-04 (spec `2026-11-04-scenes-staged-set-and-home-base-design.md` §1, phone strip per §3). Reusable/interactive objects belong to Props. No runtime promotion is authorized. | 2026-11-05 |
| frames | `51d1edf28c539c4a751b706dd0a435b6657345b69b828c81812d1387e2a07d6c` | approved | User approved Frames 2R: five ImageGen-drawn 9-slice masters (parchment, wood, warm stone, warm dark-brown dialogue, leather notebook), 52 × 52 logical px, 14 px slice, 2× display, CSS solid centres, at the exact hashes in "Approved Frames 2R — 2026-11-06" (sample hash shown is `samples/frames-2r/frames.json`). Staged set per spec `2026-11-06-frames-family-calibration-design.md` §1 and §2R. No runtime promotion is authorized. | 2026-11-06 |
| props | `bcee8473f6041f81bef4adf875980c8c98831665ebc937afacf7a3962b377bc6` | approved | User approved the Props calibration: Landing scene props already approved with Scenes (chest v04 frames desktop 156 × 180 and phone 110 × 126, torches, bats, map crate, sign, shared campfire), the four 256 × 256 feature chapter cues ("Approved feature chapter cues — 2026-11-05"), and the hidden wall carving v04 ("Approved wall carving v04 and Props family — 2026-11-06"; sample hash shown is the v04 manifest). Staged file set: the layered 1× desktop/phone set in spec `2026-11-05-props-family-calibration-design.md` §1; pressure plate, trap and passage cue removed. No runtime promotion is authorized. | 2026-11-06 |
| motion | `53c0ea3dd812b52b5e882d2b5031383e575e9c5c7a5ff47ba1b226658fb4f0a3` | approved | User approved Motion 2R (`motion-calibration-v02r-review.html`, manifest hash shown): wordmark glance/blink (3 frames, every 8–15 s, hover/tap once), Mimiku idle two-frame loop with a random blink every 3–6 s, record-ledger action (5 frames, once), completion celebration (6 frames of the approved happy pose with integer hops 0/2/3/1/0/0 px and existing sparkles, skippable, once per event, returns to Home idle), campfire 4-frame loop, chest v04 and carving v04 transitions, Frames 2R dialogue typewriter with single full-sentence announcement; one primary character animation at a time; reduced motion shows final states. See "Approved Motion 2R and Gate A complete — 2026-11-06". No runtime promotion is authorized. | 2026-11-06 |

### Approved Icons optical evidence — 2026-10-01

The user approved the review-only Navigation, Mode, and Action optical pairs presented in `icon-optical-evidence.manifest.json` at these exact hashes:

| Icon | 192 master SHA-256 | 48 px SHA-256 |
|---|---|---|
| `nav-home` | `505b173936d3e53db8296340d407fceaecf536d540dd8c50328f5ef5cfc7c484` | `eb52eed0cf5596a333b361d3cd140ee7b27084af2dad7d4f2a6bb931aabf2364` |
| `nav-adventure-log` | `3c54a3da83f5ca78a6b8fc98be65a1ffe473405411d2a49a966d490129c628a9` | `e5bbd136aa6fe35c731401fb103e1adcccf83114321bba144b6803c001da196c` |
| `nav-guild` | `71f47ff78db03efef93a60dfa89315a6eec3fc9e8607632d53f5bc89ce9d747c` | `98194202610f382fe1394077fa889b7b0aa5d573679c5ad30b8631c2dd2971dd` |
| `nav-tasks` | `500f3224eeedea2aedb958b4c352b21dc1e2f20b8164c518dfbe8f7ad1669862` | `928b10b5a834a23c60e9176aaaefbfc80d252a2dd2ee136fd1feaf09b87b465e` |
| `nav-settings` | `a0ce9c709543f6b9413a7b6c7fc31957892d1a3a0295485279f2311ada20aba6` | `df47c1d7c0c961cb659757e144c6137ac681e8eedbc7909e49133704df023cce` |
| `mode-personal` | `62a464651077244bde516ee393cf63a8a0abb1f141ca744b412afcdd28f883dc` | `59df5cbb970c5a1a4fcc3f8a3841e32821fea401c61ca90244a33ef53ce1548f` |
| `mode-shared` | `3d9c590bed13983072be5ed952b3e31fd4a31086af894ce25805e5356bbe0182` | `58e61510d5eb6bf453cf7244c0dfb23b0b89851f2d173bf6ce64d17395a1b7af` |
| `mode-pooled` | `9be450c6b06a2ac8dd27e284c13250ab2430b8ef21aa861b1d6ad1a4836b804c` | `f3a3b1704ddab90990eb3fddccc3d11a4f772009806e022a3634805ca0f83311` |
| `action-record-expense` | `5f261384aa4e5748a932ed692bc5dfa3bedd30e0c0892c02571a73dc31567680` | `8e559e179652c8b05b2e513e00cc9b5ef6cf3cec87011118ae7bdaf2b21ab0e3` |

This completes Icons calibration. Gate A remains open because the other asset families are not all approved; no staged complete family or runtime promotion is authorized.

### Approved Mimiku states and actions — 2026-10-02

The partial-lineage-repair candidate is presented in `mimiku-states-actions-review.html` at these exact review-only master hashes:

| Pose | 512 master SHA-256 |
|---|---|
| `state-idle` | `d94da31bbe9152ecb05c7464926a45b7b329dbbe55405ac9484ff25819a77e68` |
| `state-working` | `b6231d641e032ba3a7cfa856553ceeb9eca0f526a0375cb70df7cf0466988337` |
| `state-happy` | `1a350e5c6b9995c9ea5d8be5a1e73c2fcd8dc38646f08d08488b8446ef50d294` |
| `state-reminder` | `1a24a850d965fe97889a93e95250a4b463649686909c830f03040185990716dd` |
| `state-serious` | `08eb6a2ab5f54f17f252e8693dab2fd81415a370bba7c4a1665f325e3e141fdf` |
| `state-concerned` | `74abb07a02aab5eb23c5f69821eee7db5149c3fbfda2e7673682d6db9b1f746e` |
| `action-record-ledger-key` | `3e6f930e511404840007c0fc86a2230524b021102adbbb1b29bf8e23b4eed948` |
| `action-adventure-complete-key` | `27c528b461ca5c3cbbf72ac1568a248a11deed2c9c197832157e6d242e3ace54` |

Working and record-ledger are separated by visible quill-to-page contact; record-ledger v03 keeps the active left-page mark and adds three abstract right-page marks to communicate prior recorded content at 128 px. Serious and Concerned are separated by firmness versus restrained recoverable concern. These exact hashes are approved. Gate A remains open for the other families; complete-family production, runtime promotion, and Phase 2 remain blocked.

### Approved Avatar / Classes calibration — 2026-10-04

The approved review-only family is presented in `avatar-classes-review.html`. The approved character references remain identity and silhouette authority, while the eight transparent ImageGen sources provide complete full-body masters. The warrior anchors the apparent 2.25-head proportion, pixel-cluster density, and common baseline. Approval applies to these exact hashes.

| Character | 512 master SHA-256 |
|---|---|
| `warrior` | `cad8b04c066a149a081095ea7507091fd92fa65fdfd95ca9a40366cfcdbb9447` |
| `mage` | `a1e8804d6b25d9eae0dedebb39805ac62c4ebf28c3bbf12eaa6c798fb603d08a` |
| `ranger` | `cd2e91826ef580f98272d3923f6e30375894e37f11989c62927605460a619c9a` |
| `rogue` | `a212dd57ddf7a18112e1421c5bb8e41a8a2aea8a6711fcee042c9b75a72377d3` |
| `physician` | `2c90a7ca884e9d99e4e519aa1ce938b78ce3f4a70f876da97afde9805011e598` |
| `bard` | `78cf180d9263145582fca6c0307f5192c17b7d9af1f5afd1af469f1b94e4c28b` |
| `alchemist` | `acacaeb4fb1f40a1fe0dedda21b9fc964a4459b377e6ebfd7d4d6d8f8c110dad` |
| `cartographer` | `2cd9e894cfdf4229ba4e7dc04b0e41ef330c08328015fdc9e5a5017a1aeb6ea5` |

Decision is `approved`. Gate A remains open for Scenes, Frames, Props, and Motion; complete-family production, runtime promotion, and Phase 2 remain blocked.

### Approved Landing treasure chest v04 — 2026-11-02

The user approved the ancient recovered treasure-chest family presented in `ancient-treasure-chest-v04-review.html` (manifest `ancient-treasure-chest-v04.manifest.json`, spec `docs/superpowers/specs/2026-11-02-landing-ancient-chest-v04-revision-design.md`). v03 is superseded and not approved. The v04 manifest is generated byte-identically by its composer and therefore still reads `awaiting-calibration`; this decision log is the approval authority.

Selected ImageGen source: `samples/derivations/treasure-chest-states-v04/family-source.png` (attempt-05), SHA-256 `494f26780f351601962c58630857fc21aea60dafa0a00c3bb3c31e7282eb45ca`. Approval applies to these exact 104 × 120 sprite hashes and the shared placement (origin 92/230, world ground 144/350):

| Frame | Sprite SHA-256 |
|---|---|
| `closed` | `1d3033feec912b2a8c3e8985949cccbbeadadcd02e6500999f3d7a1558d9a2bc` |
| `latch-release` | `3791787f5338599fc110b36c94e8b3b2534933d71c671d85ee7404b25d57cd86` |
| `unlatched` | `8babcc508cfdd3538fc6646631ce51658a48a3a8d0f66f7475f2e3927b4c8919` |
| `cracked` | `d81237e032d782965d5012ea69a37ec598dad888a534d6323ab4db442f430dc2` |
| `half-open` | `c353a103abea643bc643e148726b911b4af03d7b73a95b4f270752f5c264ee7c` |
| `opening-wide` | `f741d661b53ef9c00d593502c8507373a2e907ea6e6b704ef90745c7e2f24ae7` |
| `near-open` | `cb6e51044658405ce206bba76552ddabbfb7fdd9cf9c918b0ab87b5b0d4742ea` |
| `open` | `1da4b9c752012114db7256f928598628ccd222536e9a32112e8b938869712654` |

Independently re-measured 2× lid tops 116/116/116/114/106/98/86/78 (cracked→open steps 8/8/12/8, maximum 33%). The hasp no longer appears on the lid's inner face, and the single lower-left repair is identifiable in color, true grayscale and the desktop scene. Accepted known limitations: the two square nails are not legible at 1×, the hasp is barely visible in `half-open`/`opening-wide`, and edge highlights are slightly brighter than v03. Playback timing remains 750 ms opening / 660 ms closing.

This approves only the treasure-chest element. The Scenes row stays open until the remaining Landing elements (map crate, trap placement) and the whole scene are approved. Frames, Props and Motion remain open; no runtime promotion, `web/public` change, production export or Phase 2 is authorized.

### Approved Landing pressure plate attempt-06 — 2026-11-03

The user approved the floor-diamond pressure plate presented in `pressure-plate-attempt-06-review.html` (manifest `pressure-plate-attempt-06.manifest.json`, spec `docs/superpowers/specs/2026-11-02-landing-prop-placement-and-pressure-plate-design.md`, section "C 修訂 — attempt-06"). Attempts 01–05 are superseded and not approved. The manifest still reads `awaiting-calibration` because it is regenerated byte-identically; this decision log is the approval authority.

| Item | Value |
|---|---|
| Selected ImageGen source | `samples/derivations/pressure-plate-attempt-06/attempt-06-retry-04.png`, SHA-256 `f95a1a7b3db580c2baa1aeaf1bb7d2cd501674cb17ad7a5255e921aaf157abcc` |
| 85 × 35 sprite | SHA-256 `e398cd840975bd77dd2b6053476be2c1ab371107e5f6087f793052b08c883f7c` |
| Review placement | origin (856,331), centre (898,348), opacity 0.85 |
| Diamond slopes | −0.412 / +0.412 / +0.398 / −0.398 vs measured floor-tile 0.409 (ten tiles) |
| Colour | plate S 0.742, V delta +0.024 vs floor |
| Front gaps | lower-left 95.0 %, lower-right 97.4 % |

Accepted known limitation: low contrast against the floor (V delta near the 0.02 lower bound) makes the plate a subtle optional discovery; if it proves hard to find in the live page, address it with an interaction-state highlight in the Motion/interaction phase rather than redrawing. Position is not approved; it will be set with the prop-placement tool (A). Because the plate now follows the floor-tile grid, A does not restrict it to the right passage.

This approves only the pressure-plate element. The Scenes row stays open; Frames, Props and Motion remain open; no runtime promotion, `web/public` change, production export or Phase 2 is authorized.

### Landing pressure plate removed — 2026-11-03

After trying placements in the prop-placement tool (`landing-prop-position-review.html`), the user decided to drop the pressure plate as a Landing interactive prop. The plate layer is removed from the Landing scene on both desktop and phone; the placement application round must not include it.

- The 2026-11-03 attempt-06 approval above is withdrawn for use: the art and all attempts 01–06 remain archived as review history only and must not be promoted or reused without a new decision.
- This deviates from `docs/superpowers/specs/2026-09-14-page-visual-optimization-design.md`, which listed "pressure plate or trap" among the initial interactive objects. The remaining initial interactive set is torch, bats, treasure chest and hidden wall drawing; any replacement discovery needs a separate decision.
- Scenes, Frames, Props and Motion rows are unchanged by this entry.
- 2026-11-03 follow-up: the user chose to keep the four remaining discoveries (torch, bats, treasure chest, hidden wall drawing) without a replacement for now; revisit right-side emptiness after positions are applied to the whole scene.

### Approved Landing scene composition — 2026-11-04

The user visually approved the complete Landing scene presented in `landing-prop-placement-application-review.html` (manifest SHA-256 `8084940578e2409aae4c59ffea6adfc7ac17e416ca61367a205c1e85105e0e8c`, spec `docs/superpowers/specs/2026-11-03-landing-prop-placement-application-design.md`):

| Sample | SHA-256 |
|---|---|
| `samples/landing-prop-placement-application/desktop-closed.png` (960 × 540) | `81cffbf3430199b9bc33b4003670db850a2aa8b1fcf95a8965fa4675340dbbd0` |
| `samples/landing-prop-placement-application/desktop-open.png` (960 × 540) | `ce9b57b353f6231072bbf3cb7f27e99537d2d3dc11f4d7ae9434eca9f32b3bb2` |
| `samples/landing-prop-placement-application/phone.png` (390 × 600) | `e720726b610158555ad76b19772c2d49408c760785cf0707a2fa7227945505ec` |

Independently verified by review: chest 156 × 180 at ground (294,340), closed visible height 94; map crate 85 × 47 desktop (0.50 of chest) and 59 × 33 phone (same 0.746 scale); lid steps 6/6/8/7 (max 30 %); zero pixel differences against the v04 desktop scene outside the chest, crate and removed-plate regions; pressure plate absent; approved v04 104 × 120 sprite hashes unchanged. The warrior shield overlapping the chest's right edge is user-accepted. The 156 × 180 chest frames are new derivatives of the approved v04 source, recorded in the application manifest.

**Pending before this counts toward Gate A:** Codex's technical verification receipt (`landing-prop-placement-application-verification.md`) was not produced in the application round and must be added without changing outputs.

**Scenes row remains open** because Gate A requires (1) the Scenes calibration brief's Home secret-base interior alongside Landing, and (2) acceptance or revision of the Scenes staged file set. The planned set (single 2048 × 1152 background/foreground plus passage interfaces) no longer matches the approved layered Landing approach (architecture plus separate responsive actor/prop layers, desktop 960 × 540 and phone 390 × 600 logical frames), so it must be revised before approval. No runtime promotion, `web/public` change, production export or Phase 2 is authorized.

### Scenes staged set revised; phone exploration retained — 2026-11-04

- The user accepted the layered Scenes staged file set in `docs/superpowers/specs/2026-11-04-scenes-staged-set-and-home-base-design.md` §1, replacing the plan's single 2048 × 1152 background/foreground set: separate architecture, scene-specific actors and `layout.json` per page; independent desktop 960 × 540 and phone logical canvases; 1× logical masters scaled by integer runtime scaling; reusable/interactive objects (chest frames, map crate, sign, torches, bats, carving, campfire) move to the Props family staged set.
- The user chose to **retain phone horizontal exploration**. Landing phone architecture becomes a 1170 × 600 three-screen exploration strip whose centre third is byte-identical to the approved 390 × 600 phone scene (spec §3). Home stays a single 390 × 600 phone frame.
- Scenes row remains open until Home secret-base calibration (§2) and the Landing phone exploration strip (§3) are approved.

### Approved Home secret base v02 — 2026-11-04

The user approved the Home secret-base calibration presented in `home-base-v02-review.html` (manifest SHA-256 `35e1b6abfb065f9466f49c40805d5c0ab57254ac537ecbabe1d01878592da371`, spec `docs/superpowers/specs/2026-11-04-scenes-staged-set-and-home-base-design.md` §2 and §2R). Home v01 is superseded and not approved.

| Item | Desktop 960 × 540 | Phone 390 × 600 |
|---|---|---|
| Architecture | `2db9902425dfaff05cc38426c937acbef89113f8e30dd05635ca7ca8019c31cc` | `db69ee964a5fbc94a35518bf116f8aadc92b222306d39068d1baebf9b13a0567` |
| Mimiku idle layer | `804b4017687a1311d86b4ec18e512b2e5c6d3b6d0907c56f7dff44203575a6d0` (118 × 123, ground 672/384) | `c5b4aefba8f0d94f862b9d1e256197f54c9ea42ce3cb8b6225d87e5f3fe742dc` (96 × 100, ground 290/388) |
| Avatar slot (warrior shown) | `efa81386a83959915918a4893156e16bd49b07a54ff02fca60bb0bc91e9d6846` (107 × 149, ground 390/366) | `22d448346982dff9125a69beb28f48ab6e318059716f4431ed30c83c08d41f34` (85 × 119, ground 96/366) |

All eight class slots share one per-canvas master scale recorded in the manifest. Campfire and ground light reuse the approved Landing layers. Scale matches Landing (warrior head 44/35 px, Mimiku eye 16/13 px desktop/phone). Card zones pass the clutter metric against Landing.

Accepted decisions: the larger laid flagstones differ intentionally from Landing's cobbles (a cleared, maintained base floor); the optional blank-parchment wall element is **not** adopted (it was a hand-written SVG placeholder, not pixel art) — any future wall decoration goes through the Props family.

Scenes row remains open only for the Landing phone exploration strip (spec §3).

### Approved Landing phone exploration strip and Scenes family — 2026-11-05

The user approved the Landing phone exploration strip 3R3 (`landing-phone-exploration-3r3-review.html`, manifest SHA-256 `a933d9a6a2d667dbc92e489c01465cbe7e152771a019bf6f82486097a07d516e`) and, with it, the Scenes family for Gate A.

| Item | SHA-256 |
|---|---|
| `samples/landing-phone-exploration-3r3/phone-architecture.png` (1170 × 600) | `4cd2854e8673feb4b7ba61d5f6f8172f0bf200f475085ddda7a52f310ed0f7d4` |
| `samples/landing-phone-exploration-3r3/scene-closed.png` | `9823546bc9c4829e96879b0fd2dd345b47918f550790f4e26b674a582cb6b81f` |
| `samples/landing-phone-exploration-3r3/scene-open.png` | `a2dbc33ff05d2402435148fd6b05e0f95ae4fa1340503cbc96d9c94964bd469c` |
| `samples/landing-phone-exploration-3r3/layout.json` | `b105d090a90615a9d3f4b9f5e6e6a619c2d54014c0708ec626c86857ca142a71` |

- Placement from the user's receipt: phone chest 110 × 126 at ground (103,316) in the left third; torch (295,145); exploration bats (1028,58); centre layers at the approved phone coordinates +390; `initialViewportX` 390.
- Seam history: 3R inpainted the outer 24 px bands; 3R2 lifted luminance (including the approved centre's baked edge vignette, x 390–401 and 768–779, with user consent); 3R3 restored chroma in YCbCr with luminance fixed. Review measurements: seam floor saturation 0.69–0.83 vs references 0.73–0.84, luminance 65–71 vs 66–73; changes confined to x 378–401 and 768–791; centre interior unchanged.
- The standalone 390 × 600 phone scene (2026-11-04) stays as historical approval; the strip supersedes it for runtime.
- Gate A status: wordmark, icons, mimiku-states, avatar-classes and scenes approved; frames, props and motion open. `review-manifest.json` still lists the 2026-09-18 `scenes-calibration.png` sample and must be updated (with its contract tests) in a separate round; this decision log is the authority. No runtime promotion, `web/public` change, production export or Phase 2 is authorized.

### Approved feature chapter cues — 2026-11-05

The user approved the four 256 × 256 feature chapter cues from `props-calibration-v02-review.html` (manifest SHA-256 `af36437fbddd592e6c74160c3a6c7722b0b7e1f24770bd2bb49db955b65597a5`, spec `docs/superpowers/specs/2026-11-05-props-family-calibration-design.md` §3):

| Cue | SHA-256 |
|---|---|
| `samples/props-calibration-v02/feature/personal.png` (leather wallet) | `de254b9659f8512aa1da872135ed27518658f0fc33a39cee544eb673c14e5d93` |
| `samples/props-calibration-v02/feature/shared.png` (overlapping receipts, two coins) | `1f3a772a2e38c9a51622ed1b499c87f495c185c89992e51e01340a4dd841c808` |
| `samples/props-calibration-v02/feature/pooled.png` (iron strongbox with bedroll) | `e83cb6c67614bcac1527367ab6d5922ebfddc5386f325bb3a3768a0a6d26117a` |
| `samples/props-calibration-v02/feature/tasks.png` (adventure notice board) | `deb540084142ac4433c792ff6aed1017b04c71e64774628e6bc98aa52039eaa4` |

No readable text or figures; coins restrained; pooled strongbox is clearly distinct from the Landing chest and Mimiku. The wall carving from the same round is **not** approved (revision §2R). The Props row stays open until the wall carving is approved.

### Approved wall carving v04 and Props family — 2026-11-06

The user approved the hidden wall carving v04 (`props-calibration-v04-review.html`, manifest SHA-256 `bcee8473f6041f81bef4adf875980c8c98831665ebc937afacf7a3962b377bc6`, spec §2R2) and, with it, the Props family for Gate A.

| Asset | Placement | SHA-256 |
|---|---|---|
| `wall-carving-hidden-desktop.png` (72 × 48) | desktop (860,120), right-passage rock | `d174356f2f50d36fa7e96349beadde15b9f2c7c7d5ad2f031163e1bb7f689f7a` |
| `wall-carving-revealed-desktop.png` (72 × 48) | desktop (860,120) | `32e645f42cb747f61316ed5a02d741ab2af0b0540a94d3771300bc83c8e3e1e9` |
| `wall-carving-hidden-phone.png` (54 × 36) | phone strip (948,136), right third | `ce86f6aee400617cd87b095597a3b16da47aa3f59738e5ac4863317d8e0c4983` |
| `wall-carving-revealed-phone.png` (54 × 36) | phone strip (948,136) | `cd52162f95c2d851e9563f3ff9cbdbfd35e7a978107a44c725c8a78a470df4c9` |

Paths are under `samples/props-calibration-v04/`. Texture-relative ratios: hidden 1.97 / 1.94, revealed 6.52 / 6.51 (desktop / phone); revealed lit lip 8.6 / 14.1 and dark groove 14.0 / 16.4. Accepted limitation: the desktop visible carving is about 51 × 25 to stay on one rock face, so recognition after reveal relies on close viewing and the accompanying Mimiku line. The carving is a named interactive control in HTML; the hidden→revealed transition belongs to Motion.

Gate A status: wordmark, icons, mimiku-states, avatar-classes, scenes and props approved; frames and motion open. `review-manifest.json` still lists the 2026-09-18 samples for scenes and props and must be updated with its contract tests in a separate round. No runtime promotion, `web/public` change, production export or Phase 2 is authorized.

### Frames direction decisions — 2026-11-06

Before Frames calibration the user chose: (1) frame hardware in restrained brass and dark iron, matching chest v04 and the sign; bright gold only for emphasis on interactive elements such as the primary CTA; (2) the bottom dialogue box uses a warm dark brown field (about `#211a18`, brass edge about `#b79556`), not deep navy. This conflicts with runtime token `--mimic-color-hud-dark: #17213a`; Phase 1 does not change runtime, so the token update is deferred to the Phase 2 visual-foundation work. The frames staged set follows the 1× logical-pixel rule (spec `docs/superpowers/specs/2026-11-06-frames-family-calibration-design.md` §1).

### Approved Frames 2R — 2026-11-06

The user approved Frames 2R as presented in `frames-calibration-review.html` (SHA-256 `db70d13e4c7f8ff9040bc83aa8dfb7047cfed96560ef2f0510146aa2002b59d5`). The first, procedurally drawn 36 × 36 set is superseded and not approved.

| Master (`samples/frames-2r/`) | SHA-256 |
|---|---|
| `frame-parchment.png` | `27d44ad46645307efe957d18ea2fc5aaf4e13a0b49a8e573304faeea4761dfbe` |
| `frame-wood.png` | `edd8b03a8249471e32ebe9781f532fc31bc2515f990ae6eab267bdaf785e3f5e` |
| `frame-stone.png` | `b154133930b1ccc8bf9a9e0bb9560ba63b5c9fc5e4b0788480f679a0b5ca1811` |
| `frame-dialogue.png` | `a11877b039b95f9e51ba3a8a44c1511e24740164e062cc31e56e6f0db321139f` |
| `frame-notebook.png` | `cfbb8f907aab0312bac926f8ac945f2dc4345f92ba45a9e587195b05c8444370` |
| `frames.json` | `51d1edf28c539c4a751b706dd0a435b6657345b69b828c81812d1387e2a07d6c` |

Verified: text contrast (parchment body 12.44:1, warm stone 11.34:1, dialogue 13.66:1, notebook 11.98:1, CTA 7.55:1); 28 × 28 CSS px corners pixel-identical across 30 sizes; seamless edge repeats; CSS solid centres; padding 18 / 26 CSS px (phone / desktop); 44 px targets, focus, forced-colors, 200 % zoom and four viewports pass.

Accepted characteristics: the warm stone (mean S 0.72, V 0.55) and parchment edges are somewhat brighter and more saturated than the scene brickwork (S 0.60, V 0.41) and stand out on dark page backgrounds; edge repetition (~28 CSS px period) is visible on very wide frames. Wood matches the chest v04 timber (S 0.77/V 0.53 vs 0.76/0.52).

Gate A status: wordmark, icons, mimiku-states, avatar-classes, scenes, props and frames approved; **motion** remains. `review-manifest.json` still needs its scenes/props/frames samples synchronised with the Gate A contract tests in a separate round. No runtime promotion, `web/public` change, production export or Phase 2 is authorized.

### Approved Motion 2R and Gate A complete — 2026-11-06

The user approved Motion 2R (`motion-calibration-v02r-review.html`, SHA-256 `f85417e0d7807a9d56e2ecd592fdf12d1dd7476b1bbdff42dd615146ac682d39`; manifest `motion-calibration-v02r.manifest.json` SHA-256 `53c0ea3dd812b52b5e882d2b5031383e575e9c5c7a5ff47ba1b226658fb4f0a3`; spec `docs/superpowers/specs/2026-11-06-motion-family-calibration-design.md` incl. §2R). Motion v02 is superseded and not approved.

- Frame art was produced by ImageGen edits of approved masters, embedding only the action regions; all other pixels match the approved sources (title eyes, Mimiku idle lid/eyes, ledger quill/page, campfire flame). The approved title's Mimiku "C" has no separate eyes and stays unchanged.
- Revision history: v02 idle blinked every 0.6 s (blink frame inside the loop) → 2R two-frame loop with a random 3–6 s blink; v02 celebration had a static character → 2R hop; the first 2R mixed the adventure-complete key pose with the larger happy pose, causing a size jump → final 2R uses the happy pose for all six frames (visible size 120 × 123 constant, vertical offsets only) and returns to Home idle.
- Accepted characteristic: celebration sparkles are sparse because the larger happy pose covers part of the original sparkle regions.
- Verification: frame hashes/dimensions/transparent RGB, action-region-only changes, timeline tests with a controllable clock (title cadence, idle blink interval, once-only actions, de-duplication, button/Esc skip, typewriter completion, single DOM announcement, focus retention, pause, hidden-page pause, reduced motion), four viewports plus 1200 × 800, deterministic rebuild.

**Gate A is complete: all eight families (wordmark, icons, mimiku-states, avatar-classes, scenes, frames, props, motion) are approved**, and `review-manifest.json` has been synchronised by Codex for scenes, props, frames and motion review samples. Per the Phase 1 plan, the next stop is Gate B: produce the complete staged families under `docs/design/assets/approved/page-visual-v1/` using the accepted staged sets (as revised for Scenes, Props and Frames) and present the complete-family QA packet. Runtime promotion, `web/public` changes, page composition and Phase 2 remain blocked until Gate B is separately approved.

### Gate B plan decisions — 2026-11-09

The user chose to split Gate B into B1 (export already-approved assets with the production manifest and tests) and B2 (new art plus final QA), and to complete the four missing Mimiku actions (invitation, settlement, pooled-funds, guide) within Gate B after a calibration review. The fifth avatar class staged name follows the approved `physician`, replacing the plan's `cleric`. Spec: `docs/superpowers/specs/2026-11-09-gate-b-complete-families-design.md`.

### Wordmark staged canvas revision — 2026-11-09

B1 export showed excessive padding in the accepted wordmark canvases (compact 768 × 256 held a 240 × 70 wordmark, about 31 % of its width). The user accepted revising the wordmark staged canvases: display and compact are trimmed to the visible alpha bounds plus 8 px transparent padding on each side, with approved pixels unchanged; the B2 motion sheet uses the revised display canvas per frame. This replaces the 2026-09-23 canvas sizes (1536 × 512, 768 × 256, 4608 × 512).

### Gate B2-1 partial approval — 2026-11-09

The user reviewed the B2-1 candidates (`gate-b2-1/`). Approved for B2-2 export at these exact hashes (paths under `gate-b2-1/candidates/`):

| Candidate | SHA-256 |
|---|---|
| `mimic-wordmark-motion-sheet.png` | `b811c7473034d9691c978464d19943f043b91df6c85cf4e4ffd97c20f28cbedf` |
| `alchemist-full.png` | `2ff1210e1302b4215c0265b308272e774cb65580da8b27a206289a929185a265` |
| `bard-full.png` | `929b782c7991848e54661865db9a0b58bd28e956eb37694785333f04f4a15251` |
| `cartographer-full.png` | `5b4a182da4ef3e1e676b44216af8aca4c39c61b096bfe18727e13d01ba33b43e` |
| `mage-full.png` | `4ffa64b64a4bcf3f1264a41ec9d1b1e87ded7a34882bfababfd19b24cdadeecb` |
| `physician-full.png` | `01b3c812a23b03b4f464774d0a31ca2731b1689beae834a338a03ffd8c4ad339` |
| `ranger-full.png` | `e0d489c120d103ddcbc55e35bc95e88029edacb989ade618807740cd40fdf1c5` |
| `rogue-full.png` | `1e7097dac8acd53edcfba1d3d6e6859ee0bde75cb836d9ddb6b916fe68d4a4bf` |
| `warrior-full.png` | `4cccd41b0898d9cbede965e5dc8a99a84370ecd44272cb20456d8c6bb8ff29e6` |
| `alchemist-portrait.png` | `c1f7d49a6351cf9801ef2004dec5074946789c92e0d7cc07828dca0925fdd2cd` |
| `bard-portrait.png` | `ee04340ec755b4044843fa793df9cb58c13d2aa8dd96ac6bc9f5b08dfdfc8eb1` |
| `cartographer-portrait.png` | `a7a6f5ab7179d9ee81e1520e31c77b332bb523d4a1dcc767a5aa53448de0fe59` |
| `mage-portrait.png` | `91739634ce56fedd8b743f9f51916436980595c570177352e8db4c3ccd5c29c5` |
| `physician-portrait.png` | `942d625c7a4f08e40c304a4f00c236f7af05a56214033fd5b872205655319fca` |
| `ranger-portrait.png` | `3944c7b2130cc6120240595e335bc72f749e303b4f5c2177dc34a9e44b1e4750` |
| `rogue-portrait.png` | `e03044b55409fab1f8582bd7426d62bd4d438664b55561fe9c888bf473ee5559` |
| `warrior-portrait.png` | `61ec4f2b98511613f6918f0b1aec7cf5215d19352f35059088f2efbd8f83a45d` |
| `action-record-ledger.png` | `6d2da052a1417372cc4f924d5b215a1a5aa11940167bd1bf23e4e980d2905757` |
| `action-adventure-complete.png` | `2dbb28f9e5895183431e89569b0ca954cebdd18d833ec78ee2ea734061851ae4` |
| `action-settlement.png` | `6086bdc26a5fa1efebf995f9576f6de382a5b64c571b406c3481338b33d4740b` |

Not approved: `action-invitation`, `action-pooled-funds`, `action-guide`. All approved Mimiku masters have no hands; the candidates added white-glove cartoon hands (guide, pooled funds) or a floating card without a mechanism (invitation). The user decided Mimiku **keeps no hands**: actions use lid, mouth, eyes, body tilt/hop and floating objects only. Revision spec: `2026-11-09-gate-b-complete-families-design.md` §B2-1R.

### Gate B2-1R review — 2026-11-09

Approved for B2-2 export: `action-guide.png` (SHA-256 `982c7ad28cfbf4b8e14b2f279ac4c5f88ed6274ba15ae083c94f23dd656571af`; eyes look aside, body tilt and hop, no hands, mirrorable). Not yet approved: `action-invitation` (card reads as a thin plank at Home size) and `action-pooled-funds` (strongbox about 1/8 of Mimiku's height, coin drop does not read as carried by mouth, little lean). The handless constraint is satisfied in all three. The user requested one more revision of the two (spec §B2-1R2). The 20 earlier approvals are unchanged.

### Gate B2-1 complete — 2026-11-09

The user approved the B2-1R2 revisions:

| Candidate (`gate-b2-1/candidates/`) | SHA-256 |
|---|---|
| `action-invitation.png` (5 × 512) | `b3e25b96f8dcdf9d3b947986d8237118c7e222549da081ce7a4ae9ebf5644d92` |
| `action-pooled-funds.png` (5 × 512) | `78ec9f3f4c10a7560ec3fc572c6b9e587b7b4cf291b80f7aac66a46f3a886237` |

Invitation: parchment card with dark border and a plain red seal dot rises from the mouth and rests front-right (40 × 33 px at Home desktop size). Pooled funds: small heart coin held between the teeth, forward lean toward an iron strongbox matching `feature/pooled` (38–40 % of Mimiku's height), lid bounce, happy-eye return. Both are handless; Mimiku is uniformly scaled inside the 512 canvas to make room for props and is restored to approved size in Home. With guide and the 20 earlier approvals, all 23 B2-1 candidates are approved. Next: B2-2 export into `docs/design/assets/approved/page-visual-v1/` and final Gate B QA.

### Gate B approved — Phase 1 asset style gate complete — 2026-11-09

The user approved Gate B. The complete staged families are in `docs/design/assets/approved/page-visual-v1/`: 125 records (121 PNG, 4 JSON) in `production-asset-manifest.json` (SHA-256 `0db461bc86b7b99fc35c720111280dfbcc7c20752fc467204f108e08e5fff844`), all `runtime_target: null` and `disposition: "staged-only-until-consumer-plan"`. QA: `qa-report.md` (SHA-256 `a33cb3cc7ec22be221fb37d32c8112674085910acdb683ba271c284cde335e09`).

- Verified: byte-identical export of the 23 B2-1 approvals and the 102 B1 files; contrast composites on navy, cave charcoal, parchment and warm surfaces (text ≥ 14.9:1, boundaries ≥ 5.5:1); per-family image-failure fallbacks at 320/390/768/1440; motion in normal and reduced modes; web lint, typecheck, 84 focused unit tests, asset and public/auth Playwright suites, web and backend builds; loopback real-backend financial regression (20 flows × 4 widths) on a dedicated PostgreSQL; no changes to `web/public`, web runtime, backend or `icon.png`.
- Accepted exceptions: seven avatar busts touch the bottom edge by design (chest crop); 16 bright pixels at the bottom of `warrior-portrait.png` are armour silver, not matte residue.
- Out-of-scope change accepted: `web/e2e/public-and-auth.spec.ts` now checks private routes by URL pathname prefix, fixing a false positive on Next.js `/_next/static/chunks/app/` public chunks; committed separately.

**Phase 1 (asset style gate) is complete.** Phase 2 may now begin with consumer plans that assign `runtime_target` per asset. Carry-over items for Phase 2: update `--mimic-color-hud-dark` to the approved warm dark brown dialogue field; decide whether Home and Landing share one ground-light file; reduced-motion and one-primary-animation rules from Motion 2R become runtime requirements.

### Phase 2A approved — dialogue box and static Landing scene — 2026-11-10

The user approved Phase 2A, the first consumer plan (spec `docs/superpowers/specs/2026-11-09-phase-2a-dialogue-and-landing-static-design.md`, sections 0–7, 2R, 2R2). Verification: `docs/design/assets/reviews/2026-11-09-phase-2a/verification.md` (SHA-256 `d17784552584746ef56b272b06160aa35260c3cfeb3bdf90ee9c2093821f3dce`); screenshots in `screenshots/`, `screenshots-2r/`, `screenshots-2r2/` (each earlier set kept unchanged).

- Scope decisions (2026-11-09): `--mimic-color-hud-dark` stays navy for now. It is used as a border and text colour in 10 web files (about 47 places), so the warm field gets its own tokens; a site-wide hud-dark change is decided page by page in later consumer plans. A new RPG dialogue component `PixelDialogue` is added; the confirmation modal `PixelDialog` is unchanged. Landing is split into 2A (static) and 2B (chest states, wall carving, torch and bat interaction, all motion and reduced-motion branches).
- Promotion: 28 PNGs copied byte-for-byte to `web/public/pixel-ui/v1/` by `npm run assets:promote`, SHA-256 verified; their manifest records now have `runtime_target` set and `disposition: "promoted-phase-2a"`. All other records are unchanged. Manifest SHA-256 `42b804b6ddfda6a0e0712345ce9e528a9e55593a6d32adb094bb1d6bf470ca48`. `layout.json` and `frames.json` are imported at build time, not served.
- Tokens added: `--mimic-color-dialogue-field #211a18`, `--mimic-color-dialogue-edge #b79556`, `--mimic-color-dialogue-text #f0dfc4` (13.10:1), `--mimic-color-dialogue-speaker #bc9b65` (6.54:1), `--mimic-color-cave-backdrop #121317` (sampled at desktop architecture (0,0)). The CTA keeps bright gold (9.61:1). Palette approved by the reviewer on the user's delegation.
- **Amendment to the integer-scale rule:** on desktop the scene fills the available area at `s = min(available width / 960, available height / 540)`, non-integer allowed, with nearest-neighbour `pixelated` rendering for `s ≥ 1` and `auto` below 1. The whole scene scales through one `transform`; HTML text stays outside it. Reason: under the integer rule, 1920×1080 and 1440×900 both got only 1× (a 960×540 scene in a large dark field); a side-by-side comparison of 1×, 1.87× nearest-neighbour and 2× showed no visible degradation at 1.87×. Phone keeps integer scaling.
- On desktop at `s ≥ 1`, dialogue text, speaker and CTA scale as `clamp(1rem, 1rem × s ÷ 1.2, 1.5rem)` and are vertically centred. When width limits the scale (for example 768×1024), the scene sits at the top and does not fill the screen. Dialogue inset is 54/34 px at 1× (user), scaled by `s`.
- Phone below 390 px wide centres the initial window (`scrollLeft = 390 + floor((390 − vw) ÷ 2)`). At 360 px, Mimiku is still clipped 9 px on the right; the user accepted this for 2A and moved the fix (`scrollLeft = 414`) to 2B.
- Accepted for 2A: the wooden sign stays blank; its label and whether it can be clicked are 2B decisions. Header and footer keep the product name; "one accessible MIMIC name" applies only to the wordmark image and the h1.
- Tests: compared against a clean `4549d9c` worktree. Every remaining Vitest and Playwright failure either already fails on HEAD (historic Phase 1 rebuild and fixture tests, Phase 1 review specs on the `phone` project) or is loopback instability that passes on an isolated rerun. The two failures this round caused (old Hero assertions) were fixed. Loopback runs used only the dedicated `127.0.0.1` database.

2B carry-over: 360 px initial position at 414; chest states, wall-carving reveal, torch and bat interaction, sign label; title, campfire and Mimiku idle motion with reduced-motion final frames; the one-primary-animation rule.

### Phase 2B approved — Landing interaction, motion and signed-in CTA — 2026-11-10

The user approved Phase 2B (spec `docs/superpowers/specs/2026-11-10-phase-2b-landing-interaction-and-motion-design.md`, sections 0–8 and 2R). Verification: `docs/design/assets/reviews/2026-11-10-phase-2b/verification.md` (SHA-256 `1b3dc935bae5dee90474815e9aae0d8953b30b3ef705856cd7cab1be3cea2b40`); screenshots and videos in `screenshots/`, `videos/`, `screenshots-2r/`, `videos-2r/` (each first-round set kept unchanged).

- User decisions: the wooden sign shows the live HTML label "功能" and the whole sign links to `#features`. The phone exploration strip has three scroll-snap segments and named left and right arrow buttons. Torch and bat feedback uses CSS only, with no new pixels. Signed-in visitors get the CTA "返回基地" linking to `/app`.
- Promotion: 18 PNGs (seven chest frames per breakpoint, wall-carving revealed, campfire motion sheets) copied byte-for-byte with SHA-256 checks; `disposition: "promoted-phase-2b"`. Manifest SHA-256 `add8d41bd3a98b91feb3ac324e51703e1bc9307c6c66973e338e562b788c7e88`. Chest timing follows `restored-chest.config.mjs` (open 750 ms, close 660 ms, uneven segments); campfire and title blink follow `motion/motion-timing.json`. Both sources are compared value by value in unit tests.
- Interactions: chest, wall carving ("岩壁上的刻痕", a name that does not give the reveal away), torches and bats are named buttons. Hit areas are at least 44×44 CSS px and never overlap. Each interaction swaps the Mimiku line in a polite live region; the CTA never moves. Approved lines: chest open「那是普通的寶箱，不是我親戚喔！」, chest close「還是蓋好比較安心。」, carving「這是⋯⋯很久以前的我？原來早就有冒險者陪著我了。」, torch「小心火！我可是木頭做的⋯⋯」, bats「噓——牠們白天在睡覺啦。」. Chest and carving are primary animations; only one plays at a time, and a carving reveal waits for the chest to finish.
- Phone snap points: left `0`; middle `max(390, 774 − vw)`, so Mimiku is fully visible at 360 (414) and 375 (399); right `1170 − vw`. The page opens on the middle segment. The desktop scene has a single room and no horizontal exploration.
- Motion: one requestAnimationFrame player drives the uneven `frame_ms`. Looping motion stops when the page is hidden, when the scene leaves the viewport, or when the user pauses. Reduced motion shows final or frame-0 states, keeps line changes, and hides the pause button. The pause button meets WCAG 2.2.2 for the continuous campfire, and the choice is stored in try/catch-guarded localStorage.
- 2R fixes: the torch glow had a visible square, olive-tinted edge. It is now a round warm glow (`#ffb347` centre, fading to fully transparent), animated through custom-property alpha stops rather than element opacity, which had caused resampling at non-integer scale. Grey-level change on the outer ring is 0 at 1920×1080 and 390×844, measured on lossless capture. Bats now fly up-right in integer logical-pixel steps with a ±1 px alternating wobble, leave the visible scene, wait, and return along the same path.
- Accepted out-of-scope change: `web/src/app/page.tsx`, a duplicate root page that wrapped `(public)`, was deleted. Once `/` became dynamic (because of `hasSession()`), it made the production home page return 500; `/` now resolves only through `(public)`. Committed separately.
- `/` is now dynamically rendered (`ƒ /`). The service-worker `NetworkFirst` public-page cache can show the old CTA after logout while offline; it corrects itself on the next online load.
- Tests: compared against a clean `64f0173` worktree. Every remaining failure already fails on HEAD (historic Phase 1 rebuild, pressure-plate and chest fixture tests; avatar and Mimiku review specs on `phone`) or is loopback instability that passes on a single-worker rerun. The 2R round reran only the Landing-related suites, lint, typecheck and build.

Phase 2 Landing is complete. Next consumer plans: Home, then navigation and icons, avatar selection, ledger notebook, guild, and legal-page frames. Still open: whether Home and Landing share one ground-light file, and where `--mimic-color-hud-dark` moves to warm brown.

### Phase 2C approved — Home secret base scene — 2026-11-11

The user approved Phase 2C (spec `docs/superpowers/specs/2026-11-10-phase-2c-home-secret-base-design.md`, sections 0–8 and 2R). Verification: `docs/design/assets/reviews/2026-11-10-phase-2c/verification.md` (SHA-256 `f3d4e2f2c3a4d41171e08583cb7cd48c9a676dc950f1d7844bb306c453331fef`); evidence in `screenshots/`, `videos/`, `screenshots-2r/`, `videos-2r/` (first-round sets unchanged).

- User decisions: the scene is the top hero of Home. The corner card holds the h1 (context name), the latest activity and the task count; the dialogue holds Mimiku's line and the unchanged `QuickExpense`. Context switching and space cards stay below the scene. Avatars are not rendered: there is no class field yet, so they wait for the Avatar selection plan, which includes the backend. Motion is idle, campfire and ledger; celebration is deferred until "adventure completion" has a product definition. `--mimic-color-hud-dark` is overridden to `#211a18` only inside `.space-home`; the global token is unchanged (contrast 16.47:1, 17.13:1 and 9.61:1 on surface, surface-raised and coin-action).
- Closed open item: Home and Landing keep their own approved ground-light files (different hashes); they are not shared.
- Promotion: 10 PNGs (Home architecture, ground light and Mimiku actor per breakpoint; Mimiku idle and record-ledger sheets) copied byte-for-byte; `disposition: "promoted-phase-2c"`. Sheet cells match the layout Mimiku layer (desktop 118×123, phone 96×100). Manifest SHA-256 `8b9a2c7b9a4f347a36e75a78b14bdffc7a4cc14ccb0a221d43c65498e0fc8eca`.
- Shared scene foundation in `web/src/shared/scene/` (scaling, layers, rAF sprite player, pause button, visibility and reduced-motion handling) is now used by both Landing and Home. All 25 Landing 2B `screenshots-2r/` images are pixel-identical (RGBA tolerance 0). Landing and Home share one pause preference.
- Layout: the variant follows the Home content-column width (container query), not the viewport. Below 640 CSS px the phone scene is used (390×600, 1×, centred; side crop only when the column is narrower than 390). At 640 px and above, the desktop scene uses `s = min(column width ÷ 960, (viewport height − top bar) × 0.75 ÷ 540)`, so the first screen also shows the context switcher. The desktop dialogue fills the safe zone with 54/34 × `s` insets and Landing's font clamp, and moves into normal flow below the scene when even the minimum CTA does not fit (for example 1024×768). The phone pause button sits at the lower left, above the dialogue; desktop keeps it at the upper right. The shell's floating quick-expense button is hidden on `/app` only.
- Approved Mimiku lines, checked in this order: offline「現在離線，我先幫你看著最後的狀態。」, no spaces「這裡還空空的，先建立一個寶箱吧！」, tasks「有 N 件事等你確認喔。」, otherwise「今天要記點什麼嗎？」. The existing offline `role="status"` remains.
- Approved ledger trigger: per context, localStorage keeps the last seen latest activity (`occurred_on/UUID`). Entering Home with a newer one plays ledger once (5 × 100 ms) and suppresses idle while it plays. A first visit only records, and nothing plays when storage is unavailable. Reduced motion shows frame 4 for 1.5 s, then idle frame 0.
- Accepted out-of-scope change: `QuickExpense` reads and writes its recent-space key inside try/catch, so blocked storage no longer breaks Home; committed separately.
- Tests: compared against a clean `82752e1` worktree. The remaining Vitest and Playwright failures already fail on HEAD (historic Phase 1 rebuilds, review specs on `phone`) or are loopback timeouts that pass on an isolated rerun. Real backend only on dedicated `127.0.0.1` ports.

Next consumer plans: navigation and icons, Avatar selection (with a backend class field and the Home avatar slot), ledger notebook, guild, legal-page frames; celebration needs an "adventure completion" definition first.

### Phase 2D approved — navigation and icons — 2026-11-11

The user approved Phase 2D (spec `docs/superpowers/specs/2026-11-11-phase-2d-navigation-and-icons-design.md`, sections 0–7 and 2R). Verification: `docs/design/assets/reviews/2026-11-11-phase-2d/verification.md` (SHA-256 `a3df821dd936675f9579f3791ff252af3e2717bb57f35595c5b63328b5b3731b`); 43 screenshots in `screenshots/` (before/after pairs for nine pages and dialogs at 390×844 and 1440×900, public pages, 360 px navigation, icon-failure fallbacks).

- User decisions: `--mimic-color-hud-dark` is now `#211a18` site-wide (equal to `--mimic-color-dialogue-field`, guarded by `web/src/styles/tokens.test.ts`); the Home-only override is removed. `--mimic-color-ink` and `ink-soft` stay navy for now. Top bar, desktop sidebar and phone bottom navigation use the warm dark field with 2px `dialogue-edge` (`#b79556`) lines; unselected labels `dialogue-speaker` (6.54:1), selected item a brass frame on new token `--mimic-color-hud-raised #3a2c24` with `dialogue-text` (10.26:1) and `aria-current`. Icons with text labels: 48 CSS px on desktop, 32 on phone. The public site header matches the app top bar. Install icons and favicon switch to the approved set and `theme_color` becomes `#211a18`. The floating quick-expense button gains the `action-record-expense` icon (32) and keeps bright gold as the primary CTA. Navigation labels are unchanged.
- Reviewer decisions (spec §0.1): one wordmark (dark variant `.mimic-wordmark--dark`) in the top bar, none in the sidebar, stray "Mimiku" removed; phone grid fixed from 6 to 5 columns; sidebar sticks below the top bar; the shell exposes `--mimic-app-top-bar-height: 4rem` and Home reads it instead of walking the DOM; icon sampling follows the 2A rule (desktop 48 always `pixelated`; phone 32 `auto` below 1.5 dppx and `pixelated` from 1.5 dppx); old `web/public/icons/*` kept because Phase 1 review pages reference them.
- Promotion: 12 PNGs (five `nav-*`, `action-record-expense`, six install icons) copied byte-for-byte to `web/public/pixel-ui/v1/icons/`, `disposition: "promoted-phase-2d"`. Manifest SHA-256 `7fc7c236514255504d8cb6e851fc2571b29a4a6dbe871ca7107d680d98a70e9a`. `web/src/app/favicon.ico` embeds the approved 16 and 32 PNGs unchanged (reviewer extracted both payloads and matched the hashes); the manifest and precache point to `/pixel-ui/v1/icons/install/`.
- Contrast (2R.1): enabled text on every hud-dark consumer is ≥ 4.5:1 (lowest: hud-dark on grass-success, 4.80 → 5.15). Disabled `PixelButton` states (whole-button `opacity: 0.55`, 2.54–3.85:1 on white) are exempt under WCAG 1.4.3; all are slightly higher than before. Focus ring `#2f82d6` on the field is 4.31:1, inset 3 px.
- Regression: top bar 64 → 64 px, public header 66/70 → 66/70 px. Landing: all 25 2B `screenshots-2r/` images are identical below the header (RGBA tolerance 0). Home: all 33 2C 2R states keep identical scale and boxes; 31 are pixel-identical in the scene region. **Accepted exception:** `2560x1440-empty` and `-ready` each differ in two anti-aliased card-corner pixels at (870, 254) and (1209, 254), max channel difference 2 (reviewer confirmed: the scene region has no other difference). Cause not isolated.
- Tests: compared against a clean `b767be1` worktree. Lint, typecheck and build pass. The automated reviewer refused the full candidate Vitest run because historic rebuild tests write review outputs; the 507 read-only tests and all changed-file tests pass, and the 29 baseline failures are Phase 1 rebuild and fixture tests. Full Playwright: the two final failures (avatar and Mimiku review specs on `phone`) fail on the baseline too; three loopback timeouts passed on retry. Real backend only on `127.0.0.1` with a dedicated database.
- Spec correction: `/login` lives in the `(auth)` route group and never had the site header; the spec assumed otherwise.

Follow-ups: signed-in visitors still see "登入" in the public header; whether `ink`/`ink-soft` move to warm brown; disabled-button styling without whole-element opacity; consumers for event, status and mode icons. Next consumer plans: Avatar selection (with a backend class field), ledger notebook, guild, legal-page frames.

### Phase 2E-0 — CI restored; Phase 1 review lineage gaps recorded — 2026-11-11

CI on `main` had failed since 2026-11-06 (Active Mimic naming and Web PWA), so Railway's "Wait for CI" skipped every staging deploy; 2A–2D never reached staging. Spec `docs/superpowers/specs/2026-11-11-phase-2e0-restore-ci-design.md` (sections 0–7 and 2R). Verification: `docs/design/assets/reviews/2026-11-11-phase-2e0/verification.md` (SHA-256 `be53d5a339c5a63c4cd1cfd840aeec9ed6fabf3bbd5398e73a1c2f21b038daac`). No product code, approved asset or `web/public` file changed.

- Naming: `docs/design/assets/legacy/pairfund-v0.2/` renamed to `legacy/v0.2-prototype/` (27 files, 100 % renames, bytes unchanged); links updated in five documents. The v04 `audit-baseline.cjs` snapshot is a one-off point-in-time audit outside CI; it already mismatched 18 files after 2A–2D, so the two link edits were accepted (2R.1).
- Line-ending class D (2R.2): 13 Phase 1 review sources (motion v02/v02r review HTML and controller, Landing prop-position model/controller/renderer, three placement receipts, four Home prompts) were approved on Windows working-tree bytes, but `core.autocrlf` stored LF blobs, so clean Linux checkouts failed. Each exact path is now `-text` in `.gitattributes` and its blob re-added from the unchanged working tree; new blob = recorded hash for all 13.
- Class C (unrecoverable snapshots): the pressure-plate spec (four pinned hashes; git has only `0362db3`, already containing later rounds), `landing-prop-position-review.html` (pinned `25750ea6…`, git and every copy `1021bf07…`), and the decision-log hash pinned by the prop-position manifest. Not restored or regenerated; recorded as known lineage gaps.
- The treasure-chest `open-sprite.png` failures were transient: parallel tests temporarily mutate shared review files. Persistent bytes match their records.
- Fourteen test files that rebuild or write Phase 1 review artefacts moved to `npm run test:review-archive` (`web/vitest.review-archive.config.ts`, file-serial). Main suite 658 + archive 82 = 740 tests, identical test identities to `88173fa`. Archive result on Linux: 71 pass, 11 known failures (all class C). `asset-style-gate.test.ts` stays whole in CI.
- Linux (Docker node:22, clean checkout of the candidate tree): naming test and scan, `npm ci` (web, backend), Prisma generate, CI workflow contract, lint, typecheck, `npm test` 658/658, build all pass. Backend and Production containers were already green on CI run #13.

Follow-ups: confirm all four CI jobs after push; the main suite's Landing warm-rest test has a 5 s timeout that flaked once under load and may need a longer timeout if it recurs in CI.

### Phase 2E-1 — web image builds without files outside web/ — 2026-11-11

After 2E-0 the Production containers CI job failed: since Phase 2A, five product imports read four approved JSON files from repo-root `docs/`, which the `web/` Docker context (and Railway's `/web` root with `Dockerfile.railway`) does not contain. Spec `docs/superpowers/specs/2026-11-11-phase-2e1-web-build-context-design.md`; verification `docs/design/assets/reviews/2026-11-11-phase-2e1/verification.md` (SHA-256 `db289238d027a3c8f9bd1a04011f6c0e1df3944277518933280f9a13e5178c35`).

- Reviewer decision: promote `frames/frames.json`, `motion/motion-timing.json`, `scenes/home/layout.json` and `scenes/landing/layout.json` byte-for-byte to `web/public/pixel-ui/v1/` (`disposition: "promoted-phase-2e1"`) and import them from there; Dockerfiles, CI and Railway unchanged. They are still imported at build time only, never fetched at runtime. Manifest SHA-256 `05464be06d085de1f6eb1af3b0bda13d1d7e9156ad651094944a415316a5b74a`; 72 assets now promoted (68 PNG, 4 JSON).
- Guard: `web/src/test/web-build-context.test.ts` resolves every non-test module reference in `web/src`, `web/next.config.ts` and `web/scripts` and fails if one lands outside `web/`; reverting each of the five imports fails it.
- Linux (Docker node:22, native checkout): Web PWA job steps pass (`npm test` 659/659); both `web/Dockerfile` and `web/Dockerfile.railway` build, run as `node`, and answer `/api/health/live`. Landing below the header and the Home scene are pixel-identical at 11 viewports; landing-phase-2a/2b, home-phase-2c and navigation-phase-2d pass.
- Risk noted: Vitest's 5 s timeouts tripped under heavy local load; CI runs one job per runner and passed before.

### Phase 2E approved — warm install icons, return to Landing, signed-in header, disabled style — 2026-11-11

After the first staging deploy the user reviewed 2A–2D on a phone: the navy install icon did not fit, and the app had no way back to Landing. The user approved Phase 2E (spec `docs/superpowers/specs/2026-11-11-phase-2e-polish-design.md`, sections 0–7 and 2R). Verification: `docs/design/assets/reviews/2026-11-11-phase-2e/verification.md` (SHA-256 `dc56e61045d64f195d7b32f891006084d045c7598b7d1efe23d7e42ed805c032`); review page `install-icons-review.html`, screenshots and masks in `screenshots/`.

- Install icons: the six approved `icons/install/*` files were recoloured by `recolor-install-icons.mjs` into new records `icons/install-warm/*` (manifest now 131 records, SHA-256 `105c0c79ee783c72af39eb4dce85d04a8289be6766dd09c4196a23e9fdb4f74f`). User decision (2R): every navy-family pixel (`a > 0 && b > r && b > g && b <= 192`: background, outlines, pupils, mouth interior, dark seams) moves to a warm base of `#211a18` with a constant luminance shift per file (+12.4 to +15.4); all other pixels are byte-identical, alpha unchanged, no residual dark blue. Reviewer re-checked all four larger files independently. Old records are `superseded-phase-2e` with `runtime_target: null`; their runtime copies were removed; new ones are `promoted-phase-2e` at `web/public/pixel-ui/v1/icons/install-warm/`. `favicon.ico` re-wraps the new 16/32 PNGs (SHA-256 `f9f53dd9…`). No ImageGen.
- The app top-bar wordmark links to `/` (accessible name「回到 mimic 入口頁」).
- Signed-in visitors see「返回基地」→ `/app` instead of「登入」in the public header; `/features`, `/privacy` and `/terms` become dynamically rendered. Header height unchanged.
- Disabled controls use tokens `--mimic-color-disabled-surface #ece3d3`, `-text #5a4e44` (6.32:1), `-edge #8a7c6c` (dashed, no shadow, no opacity). On the dark field (Home offline quick expense, Landing exploration arrows at their ends) they use `hud-raised`, `dialogue-speaker` (5.12:1) and a dashed `dialogue-edge`.
- Not changed: `ink`/`ink-soft` stay navy (the user chose only the install icon).
- Verification: Linux (Docker node:22) runs all four CI jobs' steps; both web Dockerfiles build and pass health checks; Landing below the header and the online Home scene are pixel-identical at 11 viewports; landing-2a/2b, home-2c, navigation-2d and the new polish-2e e2e pass on a dedicated `127.0.0.1` database.
- Accepted for later: the wordmark's inset focus ring overlaps the last letter of "Mimiku"; add horizontal padding next round.

### Phase 2F approved — ledger notebook — 2026-11-12

The user approved Phase 2F (spec `docs/superpowers/specs/2026-11-12-phase-2f-ledger-notebook-design.md`, sections 0–8 and 2R). Verification: `docs/design/assets/reviews/2026-11-12-phase-2f/verification.md` (SHA-256 `2bb90ef19804bf4bf99cfd1f67bc39906fee0b780ae42814b7d1bd16c207ce0a`); review page `ledger-inkline-review.html` (SHA-256 `ad23fdb451fed92a89a6ca6cb658e94fb8ef823b3dfd4c9b9afa7129da097bd2`); 52 before/after screenshots and two 4× frame close-ups in `screenshots/`; Home ledger recordings (first round and 2R, 1440×900 and 390×844).

- User decisions: scope is the ledger area of the three space pages (`/app/personal`, shared-expense and pooled-fund `/app/spaces/[id]`): lists and amount summaries; dialog forms, settlement, lifecycle, participants and closing are deferred. `frame-notebook` frames each whole list (personal 1, shared 1, pooled 2); rows are separated by dashed rules and are not framed; summary cards are unchanged. Every row carries an event icon (desktop 48, phone 32 CSS px) plus a visible type label; mode icons beside the page eyebrow; `status-lock` on the locked-source badge, `status-offline` on offline notices, `event-shortfall` on the shortfall alert. Text inside the notebook is warm (`--mimic-color-notebook-text #211a18` 12.09:1, `-text-soft #5a4636` 6.27:1 on `#ead7ac`); outside stays navy. Amounts use text and sign only, no red/green. Record-ledger is **not** played on expense confirmation this round.
- Reviewer decisions (spec §0.1): shared `PixelNotebook` reads the `notebook` entry of `frames.json` (28 px corners, inset 46 / 54 px, switch at the 48rem content column); `--mimic-color-notebook-field` equals `frames.json` `centerColor` (guarded by `tokens.test.ts`). The focus colour is only 2.80:1 on the notebook field, so focusable elements inside get a two-colour ring (3 px focus + 2 px `#211a18`). Offline notices added to personal and shared. `/app/spaces/*` belongs to the `/app/groups` navigation section. Only the ten assets used now were promoted; `event-correction`, `event-settlement`, `event-return` stay staged.
- Promotion: `frames/frame-notebook.png` and nine `icons/ui/*` (`event-expense`, `-contribution`, `-reimbursement`, `-shortfall`, `status-lock`, `-offline`, `mode-personal`, `-shared`, `-pooled`) copied byte-for-byte, `disposition: "promoted-phase-2f"` (`npm run assets:promote -- --phase-2f`).
- **Record-ledger lettering fixed.** The approved `mimiku/action-record-ledger.png` and the live Home `motion/mimiku-record-ledger-{desktop,phone}.png` (Motion 2R / Phase 2C) showed the word "Mimiku" being written on the book page, contrary to the no-text-in-pixels rule. ImageGen (raw output `69b4bb6d…`) replaced the left-page lettering with one to five short ink strokes; only a paper mask was composited back, alpha unchanged, every pixel outside the mask byte-identical. Codex first proved the Motion 2R derivation reproduces both old strips byte-for-byte, then derived the new strips with the same mapping. 2R (user decision): the first composite left the patched paper about 11 luminance brighter (238.2 vs 226.4–228.0) so faint letter ghosts showed at 512 px; 2R resampled the patch from surrounding unmodified paper (difference ≤ 0.48 per frame; reviewer's coarser ring ≤ 3.1) and the high-contrast check shows no letterforms. New records `mimiku/action-record-ledger-inkline.png` (`c70551c6…`, staged), `motion/mimiku-record-ledger-inkline-desktop.png` (`e2248e30…`) and `-phone.png` (`dcdbcbfb…`) (`promoted-phase-2f`); the three old records are `superseded-phase-2f` with `runtime_target: null` and their runtime copies removed. `motion-timing.json` (approved and web identical) changes only the two `asset_id`s, SHA-256 `939505ed…`. Manifest: 134 records, 82 promoted, SHA-256 `fd4a9f8b53fdcdc7e8afea3489bc757c866e100521072adae32d36549f6099f3`. Home trigger, timeline and size are unchanged.
- Small fixes: the shell exposes `--mimic-quick-action-clearance` so content can scroll clear of the floating record button (measured at 390 and 360); `/app/spaces/*` highlights「共同群組」; the top-bar wordmark link has horizontal padding so its focus ring no longer overlaps the last letter (top bar still 64 px).
- Accepted: the notebook's left binding strap repeats every 28 CSS px along the edge (same class as the edge repetition accepted in Frames 2R). Personal notebook content width at 360 px is 204 px; no horizontal scroll, controls ≥ 44 px.
- Verification: compared against a clean `3ab87cd` worktree. Linux (Docker node:22, `core.autocrlf=false` clean checkout of the candidate tree) runs all four CI jobs' steps; both web Dockerfiles build, run as `node` and pass `/api/health/live` (repeated after 2R). Landing below the header (11 viewports) and the Home scene (11 viewports × empty/ready/offline) are pixel-identical after control re-captures. landing-2a/2b, home-2c, navigation-2d, polish-2e and the new `ledger-notebook-phase-2f` e2e pass; real backend only on `127.0.0.1` with dedicated databases. Vitest: several 5 s timeouts under parallel container load in unchanged tests; `--testTimeout=20000` full run 663/663.

Follow-ups: play record-ledger on expense confirmation (consumer "Record expense confirmation"); notebook style for summary cards, dialogs, settlement (`event-settlement`), corrections (`event-correction`) and pooled returns (`event-return`) — candidates for the guild round; `SettlementPanel` shows raw `COMPLETED` status text; `--mimic-font-pixel` is referenced in four places but never defined; Vitest 5 s timeouts remain a CI risk.

### Phase 2G approved — record confirmation animation — 2026-11-13

The user approved Phase 2G (spec `docs/superpowers/specs/2026-11-13-phase-2g-record-confirmation-design.md`, sections 0–8). Verification: `docs/design/assets/reviews/2026-11-13-phase-2g/verification.md` (SHA-256 `fa0cddb03fe508104e978c383c92a910b5f4d0dce62260e8dd2c4f242dbb1327`); screenshots in `screenshots/`, recordings in `videos/` (three pages at 390×844 and 1440×900, reduced motion, Home dedup).

- User decisions: only **creating** an expense plays (personal「記一筆支出」, shared「新增共同支出」, pooled「新增基金支出」, from the page button, the floating button or Home QuickExpense); editing, deleting, personal references, corrections, contributions and settlements do not. Mimiku appears as a **floating companion**: phone at the lower left level with the floating record button, above the bottom navigation; desktop (≥768 px) directly above the floating button. No dialogue or line; the existing `role="status"` notice is unchanged and the companion is `aria-hidden`, `pointer-events: none`, never focused, never scrolls. Home does not replay the record the ledger page already showed. Reduced motion shows frame 4 for the same time; the shared pause preference (`mimic.landing.animation-paused`) hides the companion entirely. The floating button keeps the scroll position when it opens the form on the same page (previously jumped to the top).
- Reviewer decisions (spec §0.1): reuse the live `motion/mimiku-record-ledger-inkline-{desktop,phone}.png` at 1× (118×123 / 96×100 CSS px, inside the master's 96–160 px companion range); the 512 px master stays staged. Timeline 5 × 100 ms, hold frame 4, hidden 2000 ms after it appears; 600 ms load limit; no queueing while showing. The companion writes `max(stored, occurred_on/id)` to `mimic.home.latest-activity.<context>` only when it is actually shown; the key and comparison moved to `web/src/shared/scene/home-activity.ts` and Home logic is unchanged.
- Data fix: since Phase 2F, `motion-timing.json` still carried the superseded ledger hashes (`45ae5b2d…`, `f5aecd67…`). Both copies now list `e2248e30…` and `dcdbcbfb…`; nothing else changed (SHA-256 `30020fedaac9b3d74f7b7e4ebfe0238a62cfed306d2c3490868a839b999c811a`). New `motion-timing.test.ts` checks every promoted motion sheet against its listed hash. Manifest: the two inkline motion records add consumer "Record expense confirmation" and the timing record hash changes; 134 records, 82 promoted, SHA-256 `f5769fe019430c5bbf16cd37ba0ef64630d809e45b483017524119ad064108ec`.
- Small items: `SettlementPanel` shows Chinese labels (batch 進行中／已完成／已取消; transfer 待付款／已付款，待收款／已收款). `--mimic-font-pixel` is defined as a monospace stack, so the four Mimic ID displays (settings, group members, invitation ×2) change from inherited Arial to monospace; `tokens.test.ts` guards every `--mimic-font-*` reference. The floating button not reopening the form on a second press (left-over `quick=1`) reproduced on the clean baseline and is fixed by removing `quick` when the create dialog closes.
- Reviewer checks: hashes and manifest diff recomputed (only the four intended changes; all three JSON files LF). Frames extracted from the personal 390 recording show frames 0→4 at about 100 ms each and the companion hidden about 1.9 s after frame 4 appears. The captured `pooled-390x844.png` was taken after the companion had hidden; the reviewer added `pooled-390x844-video-frame.png` (frame at 91.6 s of `pooled-390x844.webm`, SHA-256 `f85083d72e0f9c2cb43b687f49c7d486fb04e38c75712636ffba4db79549d040`) instead of a re-capture.
- Accepted: the companion briefly (about 2 s) overlaps content — row icons on phones, the right-hand amounts of the wider pooled list at 1440. Clicks pass through, focus and screen readers are unaffected, and the floating button already overlaps the notebook edge permanently. If it feels crowded on a real phone, shorten the hold time first.
- Verification: compared against a clean `2a2cda8` worktree. Linux (Docker node:22, `core.autocrlf=false`) runs all four CI jobs' steps; both web Dockerfiles build, run as `node` and pass `/api/health/live`. Vitest 666/666 with `--testTimeout=20000`. The new `record-confirmation-phase-2g` e2e and 2A–2F e2e pass; Landing below the header 11/11, the Home scene 44/44 and the three pages without a trigger are pixel-identical (some after re-capture). Real backend only on `127.0.0.1` with a dedicated database.

Follow-ups: Home ledger detects new activity by `occurred_on/UUID` string order with UUID v4, so about half of same-day new expenses and all back-dated ones never trigger it (needs a server-side ordering such as `created_at` in the Home contract); notebook style for summary cards, dialogs, settlement, corrections and pooled returns (guild round); celebration needs an "adventure completion" definition; Vitest 5 s timeouts remain a CI risk.

### Phase 2H — Home ledger trigger uses server creation time; Vitest timeout — 2026-11-16

Technical round, no visual change (spec `docs/superpowers/specs/2026-11-13-phase-2h-home-ledger-trigger-design.md`). Verification: `docs/design/assets/reviews/2026-11-13-phase-2h/verification.md` (SHA-256 `03e9c0da21eb95fed96e0ef3ac027dc2d71f2ac0494e1e37af3ccb7c85bec3c5`).

- Problem: since Phase 2C, Home compared `occurred_on/UUID` strings with UUID v4 ids, so about half of same-day new expenses and every back-dated one never played the ledger, and back-dated records were often outside the three-item `recent_activity`.
- User decisions: a new activity is any record newly created in the context, judged by the server creation time, including back-dated expenses, records by other group members and, in the personal context, "加入我的帳本"; edits and deletions do not count. The Home card's latest-activity link and "最近" text still follow expense date (intentional). Ship in two pushes so the strict Home contract never breaks during Railway's separate web/api deploys.
- Contract: each participant card gains `latest_recorded: { id, recorded_at } | null`, computed from rows the service already loads (no extra query; ties broken by id). Web accepts the field as optional until both deploys finish.
- Web: storage key `mimic.home.latest-recorded.<context>`, value `recorded_at|id`, compared numerically by `Date.parse` then id; Home removes the old `latest-activity` key; a missing field means no play and no write; an invalid stored value is overwritten on the next Home visit. The Phase 2G companion writes the same key from the mutation's `created_at`/`id`.
- `web/vitest.config.ts`: `testTimeout` and `hookTimeout` 20000 ms. The clean baseline already timed out once at 5 s (`landing-warm-rest-composition.test.ts`); under heavy parallel Playwright load seven unchanged image tests can still exceed 20 s, so keep CI runs of Vitest unshared.
- Verification: two Linux trees (A web-only on the `8089cc6` backend, B everything) each run all four CI jobs' steps; both web Dockerfiles build, run as `node` and pass `/api/health/live`; Vitest 668/668 on the new defaults. Tree A web against the real `8089cc6` API: Home renders, does not play and keeps the new key. Home 44/44, Landing 11/11 and the three ledger pages 33/33 are pixel-identical (some after re-capture). Remaining e2e failures reproduce on the baseline.

Follow-up: make `latest_recorded` required after both deploys; from now on, strict contract additions ship web first.

### Phase 2I-1 approved — i18n foundation, public pages, auth, shell and settings (zh-TW / en) — 2026-11-17

The user approved Phase 2I-1 (spec `docs/superpowers/specs/2026-11-16-phase-2i-i18n-design.md`, sections 0–8 and 2R–2R5, SHA-256 `79e63b96696b75f98dd8708017e99ac157cbd1f3c86a0feb1baa996d54436256`). Verification: `docs/design/assets/reviews/2026-11-16-phase-2i/verification.md` (SHA-256 `1e1de3ab11de395c16614de8f195e275978de7fb6750388f55a8fd2c4211c6e1`); screenshots in `screenshots/` and `screenshots/2r5/`.

- User decisions (2026-11-16/17): language is not in the URL — cookie `mimic-locale`, synced to `users.locale` after sign-in; first visit is always Chinese (no Accept-Language). Switches in the public site-header, login/register and settings (not the app top bar); the control shows the target language's own name. Pages that were hard-coded English (settings, groups, invitations, error states) become Chinese in the Chinese UI. English terms are game-flavoured (Home / My Chests / Parties / Quests / Settings; chest, party, quest) with plain money verbs; Mimiku lines are rewritten, not translated literally. Length rule: prefer short wording, buttons and dialogues may wrap, navigation labels do not, no smaller type and no truncation. Two rounds: 2I-1 (this) then 2I-2 (in-app pages + backend taxonomy names); Japanese in 2I-b. 2R3: the compact public header (wordmark subtitle hidden, tighter gaps, 0.9rem links) now applies up to **544 px** (measured: the full header fits all four language × sign-in combinations from 542 px); hero title and CTA stay at the old 380 px rule. 2R4: the English site-header shows `Base` instead of "Back to base" (320 px English signed-in needed 326.70 px of 288 px); the Landing CTA keeps "Back to base". 2R5: in English the wordmark subtitle shows `Mimiku` (Chinese keeps 咪咪庫 / Mimiku).
- Reviewer decisions (spec §1.1, 2R, 2R2): next-intl 4.15.1 without its routing (no `[locale]`, no `proxy.ts`); locales `zh-TW` / `en` enabled, `ja` reserved; `<html lang>` `zh-Hant` / `en`; dates stay ISO; money via `intlLocale` (`en-US` shows `NT$`), call sites move in 2I-2. Messages in `web/src/i18n/messages/{zh-TW,en}.json` (165 keys each), zh-TW is the type source; parity and no-hard-coded-CJK tests guard them. `/api/locale` uses the existing double-submit CSRF; login/register sync: a device cookie wins and is written to the account, otherwise the account locale sets the cookie. Global error and the service-worker offline fallback are bilingual. Existing e2e may only rename English accessible names that became Chinese (nine, listed in verification). `latest_recorded` is now required on web; the missing-field case runs through a test-only loopback proxy in `web/e2e/helpers/` (Home is loaded server-side, so the browser cannot intercept it).
- Reviewer checks: recomputed all 88 Chinese pairs against a clean `1915613` production build — Landing below the header 11/11, Home idle/empty/ready/offline 44/44, personal/shared/pooled pages 33/33 byte-identical (Codex re-captured four pairs for animation timing). The 390 header mask changes only rows 24–40. Viewed English screenshots at 360/390/1440: no truncation, overflow or awkward wrapping; navigation labels, the floating "Record expense" button (settings 360), the five Landing lines and auth validation messages are complete.
- Evidence storage: 210 identical before/after screenshots (about 106 MB) were moved to the untracked `.tmp/phase-2i-pixel-archive/`; their SHA-256 values, with the kept 390×844 examples, are in `pixel-regression-sha256.txt` (SHA-256 `0c1ed5c5fc3eeaf81ffe239b9ab0144d230f0441a203f8a3e8441c7560a1e569`).
- Verification: Linux (Docker node:22, `core.autocrlf=false`) ran all four CI jobs' steps; both web Dockerfiles build, run as `node`, pass `/api/health/live` and serve `lang="zh-Hant"` without a cookie and `lang="en"` with `mimic-locale=en`. Vitest 700/700 on default settings. Linux Chromium e2e 2A–2I in one run: 80 passed, 0 failed, 3 skipped (two optional recordings, the 2R2 proxy case run separately and passed). The new web was run against the `1915613` API. No backend change; one push.

Follow-ups: 2I-2 (Home, the three chest pages and dialogs, tasks, groups, in-app invites, drafts, money formatting call sites; backend: taxonomy names by `users.locale`, fix Home recent categories showing English system names to Chinese users, validate `PATCH /me` locale); 2I-b Japanese; move the glossary to `docs/i18n/glossary.md`.

### Phase 2I-2 approved — in-app pages i18n and localized system category names (zh-TW / en) — 2026-11-19

The user approved Phase 2I-2 (spec `docs/superpowers/specs/2026-11-17-phase-2i2-i18n-app-design.md`, sections 0–11 and 2R–2R3, SHA-256 `de5045467b7e9ebac79a5840af41cb54edca02d681e2f9a669488a76593c637c`). Verification: `docs/design/assets/reviews/2026-11-17-phase-2i2/verification.md` (SHA-256 `c9481c79a921d69fc25fd63b0be4bf63eff0e2eb3080f92c9e4ac2c4e5a88625`); pixel list `pixel-regression-sha256.txt` (SHA-256 `ae6c975619b600752b77a0488ccfe99ef032c2a206d1cc2aee96502164231334`); 230 files in `screenshots/` (about 44 MB).

- Scope: Home (cards, Mimiku lines, QuickExpense), personal / shared / pooled chest pages with every form, dialog and panel (settlement, correction, lifecycle, taxonomy), tasks, groups, in-app invite create/share, draft recovery. Messages grew to 765 keys per locale (2I-1: 165). The 11 `formatMinorUnit` call sites use `useFormatMoney`; invite expiry follows the locale (`到期：2026年1月2日 下午3:04` / `Expires Jan 2, 2026, 3:04 PM`). `no-hardcoded-copy` now scans all of `web/src` for CJK and for English JSX text / labels. Backend: `taxonomy/term-locale.ts` (`resolveUserLocale`, `localizedTermName`); taxonomy without `locale` follows `users.locale` (explicit `locale` still wins); Home `recent_categories` uses localized names (Chinese users now see 飲食 instead of Food); `PATCH /me` accepts only `zh-TW` / `en` / `ja` (omitted = unchanged; `null` and unsupported values return 400). Response fields are unchanged.
- User decisions (2026-11-17/18/19): game-flavoured terms — Participant, Keeper, Your position, You're owed / You owe / Settled up, Settlement round, Ledger balance, Available balance, Fronted, unpaid, Ledger link, Party admin; Home Mimiku lines use the 2I spec §6.4 drafts; one round, not split; the Home context row's fixed entry is `My Chests` in English (the Home has no mode tabs — the 2026-11-17 inventory was wrong); the English `Your position` line may wrap its amount naturally (stop rule narrowed to headline summary amounts and notebook amount columns); English ISO dates must not break inside (2R2); the underline check covers links that were already underlined.
- Reviewer decisions: Chinese copy stays byte-identical except two developer-jargon sentences (settlement dialog "由 backend 推導", leave-group "NestJS will reject"); decorative eyebrows stay as-is in Chinese, English drops the duplicate and `CLOSE THE VAULT` becomes `CLOSE OUT`; list separator is a message key (`Intl.ListFormat` zh-TW inserts 和); `:lang(en)` adds `hyphens:auto`; party type Duo / Party; out-of-glossary terms unified to Party chests / Active / Custom amounts; invite panel "Bring a partner into this party." 2R: sentences that were several adjacent JSX text nodes keep the same text-node split through `t.rich` fragments (a merged node shifted glyphs at the boundary: 38 px at Home 1024×768); a DOM text-node comparison runs before every pixel pass. 2R2: English-only `<nowrap>` rich tag renders dates as `inline-block` + `nowrap`; zh messages have no tag. 2R3: the date box gets `text-decoration: inherit` so link underlines continue.
- Reviewer checks: recomputed all 200 Chinese pairs from the SHA-256 list (400 PNGs, all hashes match). A group (candidate web vs clean `d7cee7a`, both on the `d7cee7a` API; Home 44, chests 33, tasks 11, Landing below header 11, 13 dialogs and panels at 390; 112 pairs): all identical except the approved settlement sentence (3,749 px, bounding box `[36,359,333,398)` inside the paragraph). B group (candidate web on candidate vs `d7cee7a` API): 77/88 identical; the 11 Home ready pairs differ only in the `近期分類：Food → 飲食` `<small>` (248–257 px, inside the element rect). Viewed all 42 English screens at 360 and 1440 (and the 390 set in earlier rounds): no truncation, overflow or horizontal scroll; dates no longer split after 2R2; Home link underlines continuous after 2R3. Known, accepted: native date/month inputs follow the browser language; the long fixture names wrap at hyphens.
- Evidence storage: identical before/after pairs are in the untracked `.tmp/phase-2i2-pixel-archive/`; the review folder keeps 390×844 examples, diff masks and English screenshots.
- Verification: two trees (web-only = `d7cee7a` + `web/`; all) on Linux (Docker node:22, `core.autocrlf=false`) passed all four CI jobs; both web Dockerfiles build, run as `node`, pass `/api/health/live` and switch `lang` by cookie. Vitest 135 files / 702 tests. Backend unit 37 suites / 335 tests, HTTP 37 tests, `test:spaces-db` 20 suites / 156 tests on a dedicated `127.0.0.1` PostgreSQL. Existing 2A–2I-1 e2e: 92 passed, 2 optional 2B recordings skipped; 10 English selectors became Chinese under 2R-1 (listed in verification). The new web ran against the `d7cee7a` API; the locale e2e (English Food → switch → 飲食) ran on the full tree.

Deployment: two pushes — web + docs first, then backend (contract unchanged; after the backend deploy, Chinese Home recent categories change from Food to 飲食).

Follow-ups: 2I-b Japanese (`ja.json`, `ja` system-term translations, glossary to `docs/i18n/glossary.md` including 2I-2 §6); auto-generated English system tag names (`Date`, `Fuel`, `Work reimbursement`) to review in 2I-b; Home `recent_categories` canonical merge and the unused `resolveReferenceCategory` stay out of scope.

### Phase 2I-2S approved — system taxonomy written by migration (technical) — 2026-11-19

Technical round, no visual review. Spec `docs/superpowers/specs/2026-11-19-phase-2i2s-system-taxonomy-migration-design.md` (with 2R; SHA-256 `cbb685f7002eec4d86a7dbac5cbe849d176eb68cc27ed419f7025613b0edc51b`). Verification `docs/design/assets/reviews/2026-11-19-phase-2i2s/verification.md` (SHA-256 `c488fff9629d1cfcb2c1d8dad144e61da9826d87566e475c8a124910b9dd5a71`). Implemented and verified by a separate Claude session at the user's request (instead of Codex); reviewed independently in this session.

- Problem (user test on staging, 2026-11-19): the record form showed no system categories and saving "未分類" failed. The 31 system terms were only written by `prisma/seed.ts`, which is restricted to local databases; no migration wrote them and Railway's pre-deploy only runs `prisma migrate deploy`, so staging had none and any expense without a custom category returned 500 `SYSTEM_TAXONOMY_MISSING`. Pre-existing since the taxonomy phase; 2I-2 code unaffected.
- Fix: migration `20261119000100_system_taxonomy_terms` (SHA-256 of the worktree file `d848d10b4edb71195b731678595b40183c3e9959a89ec977b1d818f1310c4d88`) inserts 31 rows (16 categories including Uncategorized, 15 tags) with `ON CONFLICT ("system_key") DO UPDATE` of name / normalized_name / translations / category_keys / updated_at only when they differ; status, merged_into_id and version are never overwritten; no audit events. `migration-contract.spec.ts` compares the migration with `CATEGORY_CATALOG` + `TAG_CATALOG` column by column (a catalog change needs a new migration). New `test:migration-only-db` runs HTTP tests on a database built by `migrate deploy` only (guard name `/mimic_migration_only_test`, mutually exclusive with the seed guard). `docs/operations/railway-deployment.md` adds a readiness line for the 31 rows.
- Reviewer decisions: 31, not 30 (the spec missed Uncategorized); accept the `IS DISTINCT FROM` guard and the separate test database; keeping `test:migration-only-db` and `test:spaces-db` out of CI (no PostgreSQL service) is left for later.
- Evidence (PostgreSQL 16.15, Node 22, cloud workspace): red on `0ffdf91` (Uncategorized 500 `SYSTEM_TAXONOMY_MISSING`, 0 categories); green after the migration (201; zh-TW / en category names; Home `recent_categories[0]` = 飲食). Seeded database: 31 rows byte-identical before/after (same SHA-256), no duplicates. Re-running the SQL: `INSERT 0 0`. `prisma migrate status` up to date; `migrate diff` output identical with and without the new migration (pre-existing constraint-name differences only). Backend build, `tsc --noEmit`, unit 38 suites / 346 tests, HTTP 37, spaces-db 20 suites / 156, migration-only-db 6/6, Mimic naming all pass. Reviewer independently re-parsed the 31 VALUES rows: 0 mismatches with the catalog.
- Not covered here: PostgreSQL 18 and the WSL Docker CI run; GitHub Actions on push is the gate.

Deployment: one push of `main`. After Railway deploys `mimic-api`, the user checks on staging: system categories and tags listed; Uncategorized saves; Chinese Home recent categories show 飲食; English shows Food / `Top categories: Food`.

### Phase 2I-2T approved — database tests in CI (technical) — 2026-11-19

Technical round, no visual review. Implemented by a separate Claude session at the user's request; reviewed in this session. Verification `docs/design/assets/reviews/2026-11-19-phase-2i2t/verification.md` (SHA-256 `e94266b200924eaf5da4c5de9e8690b83d544397e482b47701847876d5e25aed`).

- Why: after 2I-2S, `test:spaces-db` and `test:migration-only-db` needed PostgreSQL and were not in CI, so a "data only written by seed" gap could reach staging again.
- Change: new CI job `backend-db` ("Backend database"), the other four jobs unchanged byte for byte. Service `postgres:18.7@sha256:e754b839…` bound to `127.0.0.1:5432` only, TCP `pg_isready` health check, throwaway CI credentials in the workflow (no secrets), `POSTGRES_DB: postgres`. Steps: `npm ci` → `prisma:generate` → `migrate deploy` on a fresh `/mimic_migration_only_test` (no seed) → `test:migration-only-db` → `migrate deploy` on a fresh `/mimic_financial_spaces_test` → `test:spaces-db`; `DATABASE_URL` only at step level; timeout 10 minutes. `scripts/verify-ci-workflow.mjs` now requires five jobs and checks this job's service, step order, URLs and that no step seeds; tests 32 → 50.
- `.github/workflows/ci.yml` is protected for the remote tools; the user copied the candidate from `.tmp/2i2t/ci.yml` (SHA-256 `12fb00c9e2fb2c98…`, matched on the device).
- Evidence (cloud workspace, PostgreSQL 18.7 from apt): migration-only 6/6 and spaces-db 20 suites / 156 in about 63 s; red when the system-taxonomy migration is removed (5 failed / 1 passed). actionlint 1.7.12: only the pre-existing SC2034 in the containers job. Mutations (deleting the two test steps, deleting the job, disabling the new validator) are all caught by the contract. Reviewer: diff is a pure addition of the job; contract tests 50/50 on the device with the copied ci.yml.
- Not proven until the push: the service port binding on a GitHub runner and the real job time.

Follow-ups: the containers job's SC2034 warning (needs a containers-hash review).

### Phase 2I-b approved — Japanese (ja) — 2026-11-24

Approved by the user on 2026-11-24 after the reviewer's visual review. Spec `docs/superpowers/specs/2026-11-19-phase-2ib-japanese-design.md` (includes 2R–2R7; SHA-256 `80cbe39a5c00c7bc154bd246c7be68e59ec9e597bf3384e52844c001934eca69`). Verification `docs/design/assets/reviews/2026-11-19-phase-2ib/verification.md` (working-tree CRLF SHA-256 `36e568dbb1a51a6c865bb29a5722098432808cfd2099c2dee43482a02d92f006`; git blob after LF normalisation `35d7ed0dd093b19c5f88a23ee2336dda9e861f65851ed97f3d714c751eee635e`).

- Copy: `web/src/i18n/messages/ja.json` (767 keys, SHA-256 `f104d59a34ccfccde344dc352d695bfde709bbdce38f7d8b5e88e01fa07d61b4`) equals the reviewed final `.tmp/2ib-ja-final.json` except the spec-authorised keys: removed `language.target`; added `language.japanese`, `language.menuLabel`, `language.currentShort`; `pooled.scheduleSummary` gains a `frequency` select (ja `か月ごと／週間ごと`, en `month(s)／week(s)`, zh-TW output unchanged). Reviewer re-diffed all three message files against `7bca944`: no other value changed.
- Language switch (user decisions): button shows the current language's own name + ▾ and opens a menu 中文（繁體）／English／日本語; below 360 px English shows `EN ▾` (2R, accessible name still `Language: English`); the menu flips/shifts to stay ≥ 8 px inside the viewport (2R2). Settings gets a third radio. 320 px header: 126/126 measurements single-line, minimum margin 10.33 px.
- Japanese typography: `:lang(ja)` system font chain (Hiragino / Yu Gothic / Meiryo / Noto Sans JP), `line-break: strict`, no web font; CDP shows Yu Gothic UI for ja kanji on Windows (not Chinese glyph forms).
- Backend: migration `20261119000200_system_taxonomy_ja` updates only `translations` of the 31 system terms (SHA-256 `492f17b8118a2c460369cbb055001bfba3a78a750a5cdd518ad4e54a24be7a24`); `TaxonomyQueryDto.locale` accepts `ja`. System tag English names unchanged this round. Glossary moved to `docs/i18n/glossary.md`.
- Regression (2R3–2R7 rules, RGBA tolerance 0): 475 DOM/RGBA pairs (zh A/B 112/88, en 99/88, ja B 88; ja A not applicable). 15 pairs recorded as `aa-noise（2R4）` — all rounded-corner anti-aliasing of the bottom-nav active item, dialog frame or select (≤ 8 px, channel delta ≤ 32, groups ≤ 4×4 inside the element's corner c×c, rect measured at capture time); the reviewer looked at every 8× crop. Expected diffs only in the language control (landing/login/register/settings) and the English schedule summary (`every period` → `every month`), confirmed by crop.
- Rule history: 2R4 generalised the nav-corner exception; 2R5 sized the corner by computed border-radius; 2R6 was wrong (full-page screenshots do not relayout to the page height) and 2R7 replaced it with capture-time rect + scroll and re-shooting differing pairs. Reviewer lesson: measure geometry at capture time.
- CI / compatibility: both trees (backend-only, all) pass the five CI jobs in WSL Docker `node:22`; both web Dockerfiles pass health and 16 locale-cookie runtime cases; migrate-deploy-only database passes; new web against the `7bca944` API falls back to English category names for ja. Full e2e on the dedicated 127.0.0.1 environment: 549 passed / 2 failed / 237 skipped; both failures (`phone` Avatar/Classes, Mimiku states) reproduce on `7bca944` (existing phone-width test debt).
- Evidence size: the reviewer moved 70 non-390×844 expected-diff pair files (landing zh/en, fund en) to `.tmp/phase-2ib-pixel-archive/`; their SHA-256 stays in `pixel-regression-sha256.txt` and the move is listed at the end of `screenshot-inventory.txt`. The review folder is about 105 MB, mostly the required ja screenshots at three widths.

Deployment: backend first (`feat(api)` commit), then web (`feat(web)` + docs). The user checks on staging after each push.

### Phase Guild approved — notebook/board surfaces, event icon consumers, shared correction marker — 2026-11-25

Approved by the user on 2026-11-25 after the reviewer's visual review (approval of the overall look, then of the two 2R16 fixes). Spec `docs/superpowers/specs/2026-11-19-phase-guild-design.md` (includes 2R–2R17; SHA-256 `542c68975ee4b3f8e7b1a3c008a64a5062ab398332ce1bcf536ee32afca5fd93`). Verification `docs/design/assets/reviews/2026-11-19-phase-guild/i1/verification.md` (working-tree SHA-256 `c39cabc85dd81a167313e34acc51500bc48af6e34c7698e23a8d45b156bc6a85`; CR-stripped `6c73c4f5134a7312498e053510f18e7e90ae7da71fa385f5538f2d0326ba7ce7`). Baseline `11317ce` (Phase 2I-b).

- User decisions (2026-11-19): "paper + board" surfaces — summary cards wrapped as one notebook per page, every `PixelDialog` (20 dialogs, supersedes the 2A "PixelDialog unchanged" decision) on notebook paper, settlement rounds and pooled close-out on the wood board; shared-expense correction marker under the original row (big amount stays the original; marker shows count + corrected total or voided + latest reason); Mimiku `action-settlement` stays staged; new icon consumers: settlement/return rows, the quest board (6 kinds) and form lock/offline notices; party-page chest lists not changed.
- User decisions (2026-11-24/25): `event-return` regenerated in G1 and candidate 02 (curved arrow + coin stack) selected; phone dialogs use the 1× frame below 48rem (variant B, 232 px content at 320); board-scoped danger `#a52c35`; gold emphasis removed inside the summary notebook (`.personal-total`, `.pooled-balance-card--book`); `SharedLifecyclePanel` and the pooled participants panel also moved to the board; cells whose baseline already overflows horizontally are verified by DOM + fixed elements + visual review; the pooled `::after` meter bar removed inside the summary notebook; correction marker icon placed left of its two text lines.
- Assets: promoted `event-settlement` (`74bca0bc…`), `event-correction` (`fb3df784…`), `event-return` (G1 candidate 02, `a27c6888…`, replaces the earlier staged file) and `frame-wood` (`edd8b03a…`) with `assets:promote -- --phase-guild`; manifest now 86/134 promoted (SHA-256 `b787ee2e8472686a31154f26acd5de6811b155ad1fc1499a5a93f1a4c90eaabb`).
- Copy: only three new keys in all three locales (`shared.list.correctedTo`, `shared.list.correctedVoid`, `shared.list.correctionReason`); the reviewer re-diffed all 767 existing keys of zh-TW/en/ja against `11317ce`: unchanged. Japanese strings listed for later review in `docs/design/assets/reviews/2026-11-19-phase-guild/ja-strings-for-review.md`; glossary row 作廢 gains ja 無効.
- Data: the corrected total is `target_amount_minor` (checked against `shared-corrections.service.ts`). Shared corrections are now read page by page until `next_cursor` is null (fixes the existing first-page-only `sourceRevision` bug).
- Existing bug fixed: on staging `11317ce` the shared-expense page overflowed horizontally at 320/360 px in all three locales (the member `select`'s intrinsic width widened the content column to 378 px); the candidate fits the viewport.
- Regression (RGBA tolerance 0 throughout; the 2R13 ±1 fallback was never used): software raster flags `--disable-gpu --disable-gpu-rasterization --disable-partial-raster --force-color-profile=srgb --disable-lcd-text`; 216 zero-diff cells; expected-diff pages proved with padded controls (shorter side padded by the fractional height delta, never negative margins), E regions including their own shadow/outline and text ink (+2 px), fixed/sticky paint masks as rect unions with per-element ≥ 1 clean capture. Final 2R17 round: 36 expected-diff cells, 216 other cells and 162 dialog cells passed. Rule history 2R2–2R17 is in the spec; every stop was a comparison-rule gap, not an implementation defect.
- CI: the five jobs pass in WSL Docker `node:22`; web tests 725/725; both web Dockerfiles build.
- Evidence size: 216 base/control/padded/intermediate PNGs moved to `.tmp/guild-pixel-archive/` (SHA-256 in `i1/pixel-regression-sha256.txt`); the review folder is about 33 MB (32.16 MB in `i1/`). The reviewer accepted it above the self-imposed 30 MB target because every remaining PNG is the last candidate of a distinct cell (no duplicates) and 2I-b was about 105 MB.

Deployment: web only (no backend change); one push.

### Phase Avatar approved — class choice on Home, Settings and the party roster — 2026-11-26

Approved by the user on 2026-11-26 after the reviewer's visual review. Spec `docs/superpowers/specs/2026-11-25-phase-avatar-design.md` (SHA-256 `33fc304d2de62ea28c95eece01264dc75e0f34f736b386d96fa923806aec430c`). Verification `docs/design/assets/reviews/2026-11-25-phase-avatar/verification.md` (SHA-256 `4468a6807d863e1551bb9684cb392a315ce880cc5f4fc8b81edbdeb8dfcd2aca`, LF). Baseline `e1a3e4f`. Implemented in Claude Code on the user's machine; reviewed here.

- Product rules (user, 2026-11-25): eight cosmetic classes (warrior, mage, ranger, rogue, alchemist, bard, cartographer, physician); first-time prompt on Home after registration, skippable with "Later" (stored server-side so it is asked once per account); change any time in Settings; no class means no Home actor and a neutral dashed slot in the roster; shown on Home (own full sprite), Settings and the party member roster (portrait). Participant boards not this round.
- User decisions at review (2026-11-26): overall look approved; the Home actor is a non-integer (~0.71×) nearest-neighbour downscale of the approved 192 px full master into the existing `layout.json` avatarSlots — accepted as a known exception to "integer scale on phones" (a 1× scene export would be a new asset); the prompt's X closes it for this visit only, only "Later" persists the dismissal.
- Data: migration `20261125000100_user_avatar_class` (SHA-256 `1c18be8613a7cdcaa87b23a811e7ec40263be2926de8954b78f9158e5d8e5a81`) adds nullable `"User".avatar_class VARCHAR(20)` with CHECK on the eight values and nullable `avatar_prompt_dismissed_at TIMESTAMPTZ(6)`; `avatar_url` untouched. `GET/PATCH /me` expose `avatar_class` and `avatar_prompt_dismissed`; `PATCH /me` accepts one of the eight classes or `avatar_prompt_dismissed: true` (others 400); `GET /groups/:groupId/members` adds `avatar_class`.
- Web: contract fields optional; with an old API (field absent) no prompt, no actor, no Settings class section, roster all neutral (24/24 old-API checks). Picker is a radiogroup in `PixelDialog`; selected cell 2px brass `#b79556`; bright gold only on "Choose".
- Assets: the 16 avatar masters promoted with `assets:promote -- --phase-avatar` (byte-identical to approved); manifest 102/134 promoted (SHA-256 `93f0044e3762e28b43b278bba242cd60fb684f24e49cf51bd9ef090f341d46b1`). The four legacy roster avatars are no longer referenced; files kept for a later cleanup.
- Copy: 19 new keys in `avatar` for zh-TW/en/ja; the reviewer re-diffed all 770 existing keys of each locale against `e1a3e4f`: unchanged. Class names added to `docs/i18n/glossary.md`; the 19 Japanese strings added to the pending Japanese review list.
- Regression (per `docs/design/pixel-regression-standard.md`, tolerance 0, software raster flags): group A (web vs web on the baseline API) and B (candidate web on baseline vs candidate API), three locales × six viewports; the no-class, prompt-dismissed user is pixel-identical everywhere except the expected roster (A) and roster + Settings (B); expected-diff pages proved with padded controls; safe-zone scan 7272 measurements with zero intersections with card, dialogue, Mimiku and fire.
- Tests / CI: backend unit 352, HTTP e2e 54, migration-only 14, spaces-db 156; web Vitest 759; both trees (web-only, all) pass the five CI jobs in WSL Docker `node:22`; both web Dockerfiles build.

Deployment: web first (art, web, docs commits), then the API commit (2H rule: new fields optional on the web).

### Avatar tidy-up — required contract fields, legacy roster avatars retired, "Choose class" — 2026-11-26

Web-only follow-up to Phase Avatar, implemented in commit `54c31cb` on baseline `e5a4320` (backend unchanged; the API at `e5a4320` already sends every field).

- User decisions (2026-11-26): the user agreed to delete the four legacy roster avatars (`web/public/pixel-ui/avatars/avatar-01..04.png`, `pixelUiFiles.avatars`) together with their entries in `web/scripts/export-pixel-runtime-assets.mjs` and the matching asset tests (the exporter now writes only `frames-ui.png`), and to delete the unused `groups.avatar` string in zh-TW/en/ja. Every other existing string is unchanged.
- Contract (2H rule, API deployed): `/me` `avatar_class` (one of the eight or null) and `avatar_prompt_dismissed` (boolean), and the member roster `avatar_class`, are now required in the web contracts. The "field absent = old API" branches are removed: Settings always shows the class section; Home's prompt and actor read null/value only. An unknown class value still reads as not chosen.
- Copy: new key `avatar.choose` (zh-TW 選擇職業, en Choose class, ja 職業を選ぶ) on the Settings button while no class is chosen; `avatar.change` once a class is chosen; the dialog it opens is unchanged. Japanese added to the pending review list (#23).
- Regression (per `docs/design/pixel-regression-standard.md`, tolerance 0): production builds of `e5a4320` and the candidate on the same `e5a4320` API, three locales × 320/390/1440, 14 pages, four users. Only the no-class users' Settings button changed (E = the button; 0 pixels outside E, equal page heights); every other page, the roster, Home with and without the prompt, and chosen-class Settings are pixel-identical.

### Pooled-fund correction — correction amounts are ledger deltas; web flips the sign for outflows — 2026-11-27

Decision by the user on 2026-11-27, during the implementation of spec `docs/superpowers/specs/2026-11-26-phase-pooled-correction-design.md` (baseline `2edaf2c`), after stop point §8-2.

- Finding: `POST /spaces/:spaceId/pooled-funds/corrections` stores `amount_minor` as a signed change to the ledger balance; `pooled-values.ts` adds every correction to the book regardless of source kind, and the backend tests use it that way (a `+50` repayment correction means the actual repayment was lower). The spec's "difference = correct − current, corrected = original + Σ" is right only for contributions; for repayments, returns and fund-paid expenses the label and the ledger balance would move in opposite directions (demo return 600 → 550 would take the ledger from 400 to 350 instead of 450).
- Decision (Option A): no API or migration change. The web shows the difference in record terms (correct − current) and sends `amount_minor` = difference for contributions (inflow) and −difference for repayments, returns and fund-paid expenses (outflows). The corrected amount shown under a record is original + Σ`amount_minor` for contributions and original − Σ`amount_minor` for outflows. Spec §4.2 and §4.3 updated accordingly.
- Rejected: Option B (sign by source kind in the backend), which would change the correction API's behaviour and the meaning of existing rows and tests.

### Phase Avatar motion, Mimiku native states, milestone icons — art approvals — 2026-11-30

All three sets were drawn by Codex (ImageGen plus scripted reduction and pixel edits), reviewed here, and approved by the user on 2026-11-30. Review folders are under `docs/design/assets/reviews/2026-11-30-*`. None of them is promoted to `web/public` yet; promotion happens in each implementation round.

- **Avatar motion** (`2026-11-30-avatar-motion/`; spec `docs/superpowers/specs/2026-11-30-phase-avatar-motion-design.md`).
  - Scope (user): only the eight class actors on Home. Besides breathing and blinking, each class gets one class-specific flourish: warrior blade glint, mage crystal sparkle, ranger cloak lift, rogue scarf flick and dagger flash, physician sun-staff halo, bard string strum, alchemist bubbles, cartographer compass needle.
  - G1: 16 base poses redrawn at native scene size. Desktop 128×160 cell with a 149 px figure, feet at y=156; phone 104×128 cell with a 119 px figure, feet at y=125. Hard alpha; at most 32 colours per sheet. The physician and alchemist phone poses were recoloured once.
  - G2: 16 sheets of 7 frames: 0 base, 1 breath (the area above the belt moved up 1 px), 2 blink, 3–6 flourish. `frames.json` declares the allowed change rectangles for every frame, and `diff_check.py` passes on all 112 frames. The mage, physician, alchemist and warrior flourishes were strengthened once, because 1 px sparkles disappear when the desktop scene renders below 1×.
  - This removes the ~0.71× Home actor exception recorded for Phase Avatar.
  - The g1 scene composites (`scene-*.png`, about 15 MB) are not committed; `build_g1.py` regenerates them.
- **Mimiku native states** (`2026-11-30-mimiku-states/`).
  - User decisions: redraw at native size instead of scaling the 512 painterly masters (both the legacy and the v1 masters have about 66k colours and alias when shown at 112–240 px).
  - Page mapping: auth idle, or serious on error; route error serious; invite reminder, or serious on error; offline concerned; features working.
  - serious, reminder, concerned and working are drawn at 118×123 (desktop) and 96×100 (phone). idle reuses the Home actor and its idle sheet.
  - Every pixel outside the expression mask is RGBA-identical to the Home actor, and pixels inside the mask use only colours that exist in the actor. The first submission was reduced to 32 colours and was redone for this reason: switching idle to serious must change only the face.
  - The reminder lines touch the top edge and the desktop concerned sweat drop touches the right edge, so these images must not be cropped.
- **Milestone icons** (`2026-11-30-milestone-icons/`).
  - The user chose option C on 2026-11-27: milestone celebrations and an adventure log first, achievements later.
  - Approved icons: `settlement-round-c-v2a` (closed ledgers with a red wax seal), `fund-archived-c-v2a` (cross-strapped chest with a padlock) and `quest-board-cleared-a-v2a` (empty board with a completion stamp), all 48×48.
  - v1 was too dark because the prompt applied the UI rule "no bright gold" to event icons. v2 uses the event-icon palette (warm wood, parchment, coin gold, red wax).

### Phase Avatar motion — implementation — 2026-11-30

Spec `docs/superpowers/specs/2026-11-30-phase-avatar-motion-design.md`, baseline `a153c18`.

- Promotion: the 16 approved G2 sheets are copied byte for byte to `approved/page-visual-v1/avatar-motion/avatar-<class>-<variant>-sheet.png` and served as `web/public/pixel-ui/v1/motion/avatar-<class>-<variant>.png` (`npm run assets:promote -- --phase-avatar-motion`, disposition `promoted-phase-avatar-motion`). This is the first promotion whose approved path differs from its runtime path; `promote-page-visual-assets.mjs` maps the two. `web/scripts/export-avatar-motion.mjs` writes the manifest entries, the `motion-timing.json` `avatars` block (frame timings read from the review `frames.json`) and the Home cells; `--check` verifies them.
- Cell placement: the cell's foot anchor (desktop 64, 156; phone 52, 125) sits on the existing `ground`, so the desktop cell is x 326–454, y 210–370 and the phone cell x 44–148, y 241–369. This matches the approved G1 scene composites (`build_g1.py` pastes at `ground − anchor`). Spec §3.1 lists y 206–366 / 238–366 (`ground.y − cell height`), which would lift the feet 4 px / 3 px off the ground; the anchor rule and the approved composite win. Both placements clear the card, dialogue and fire.
- Card clearance on phone now uses the cell top (241) instead of the old slot top (247), so the card never overlaps the cell (§8.5).
- Motion details not fixed by the spec: a blink or flourish that has to wait (it would overlap the other one) runs one breath frame (320 ms) after the other ends, so the pose always passes through frame 0. A flourish that falls while Mimiku plays ledger or celebration, or while a chest or carving animation runs (any `idle_suppressed_by` entry on the scene), is skipped and rescheduled; a ledger that starts mid-flourish ends the flourish at once. A blink within 600 ms of Mimiku's blink (start to start, past or scheduled) waits until 600 ms after Mimiku's.
- `<class>-full.png` and the portraits stay. Outside Home, no runtime code uses `-full.png`; the `avatarFullBounds` stretch and its helpers are removed. Deleting the full-body PNGs is left to the next decision.

### Phase Mimiku states — implementation — 2026-12-01

Spec `docs/superpowers/specs/2026-11-30-phase-mimiku-states-design.md`, baseline `e957ccb`.

- Promotion: the eight approved G1 images are copied byte for byte to `approved/page-visual-v1/mimiku-native/mimiku-<state>-<variant>.png` and served as `web/public/pixel-ui/v1/mimiku/state-<state>-<variant>.png` (`npm run assets:promote -- --phase-mimiku-states`, disposition `promoted-phase-mimiku-states`). The `build-states.cjs` checks, run against the served files, give 0 RGBA differences outside each mask, and the rebuilt bytes equal the served bytes.
- `MimikuState` (`web/src/shared/brand/mimiku-state.tsx`) renders a `<picture>`: one `<source media width height>` per breakpoint and a fallback `<img>`, so the browser downloads only the active variant and the selected source sets an exact native × 1 or × 2 box (`image-rendering: pixelated`, no `max-width`, no clipping wrapper, so the reminder rays and the desktop sweat drop keep their edge pixels). idle uses the Home idle sheet in the same `<img>` (`object-fit: cover`, `object-position` per `--frame`) and plays the `motion-timing.json` idle rule: frames 0–1 at `frame_ms`, the blink frame every 3–6 s. It stops at frame 0 on a hidden page and holds frame 0 under reduced motion. The other states are static.
- Sizes: each breakpoint uses the variant × scale whose height is closest to the old height without exceeding it by more than 10 %.

| Use | Old (px) | New |
|---|---|---|
| Sign-in, register (> 720 px) | 240 | desktop × 2, 236 × 246 |
| Sign-in, register (≤ 720 px) | 160 | desktop × 1, 118 × 123 |
| Route state (> 32rem / ≤ 32rem) | 160 / 112 | desktop × 1, 118 × 123 (123 ≤ 112 × 1.1 and closer than phone × 1) |
| Invite create, accept | 192 | phone × 2, 192 × 200 |
| Offline | 128 | desktop × 1, 118 × 123 |
| Features (> 760 px / ≤ 760 px) | 192 / 144 | phone × 2, 192 × 200 / desktop × 1, 118 × 123 |

- Removed: `web/public/pixel-ui/characters/` (six 512 images), `pixelUiFiles.characters`, all of `pixelUiRoles`, the `assets:clean-mimiku` script and its `clean-mimiku-alpha.mjs`, and the service-worker runtime cache rule for the old character paths (the v1 rule already covers `pixel-ui/v1/mimiku/`). Historical review records that name the old paths stay; the Mimiku calibration test keeps their recorded path, size and SHA-256 but no longer reads the deleted bytes.
- Phase Avatar tidy-up: the eight `avatars/<class>-full.png` runtime copies and their promotion entries are removed. Their manifest entries become `retired-phase-mimiku-states` with no runtime target; the 192 masters stay in `approved/` as source art. The portrait entries' consumer is now "Class picker and party roster".
- The owner's personal box opened under `/app/spaces/:id` shows the route-state read failure on both builds. This is existing behaviour, and it now shows the native serious Mimiku.

### Phase milestones — celebration and adventure log — implementation — 2026-12-01

Spec `docs/superpowers/specs/2026-11-30-phase-milestone-celebration-design.md`, baseline `df5166f`.

- Promotion: the three approved icons are copied byte for byte to `approved/page-visual-v1/milestone-icons/milestone-<kind>.png` (`settlement-round` ← `settlement-round-c-v2a`, `fund-archived` ← `fund-archived-c-v2a`, `quest-board-cleared` ← `quest-board-cleared-a-v2a`) and served as `web/public/pixel-ui/v1/icons/ui/milestone-<kind>.png`. The Mimiku `adventure-complete` strips keep their `motion/` path; their SHA-256 equal `motion-timing.json` (`c2026928…`, `2eb1e8d3…`). `npm run assets:promote -- --phase-milestones`, disposition `promoted-phase-milestones`; manifest 161 entries.
- Celebration overlay: a full-screen modal `<dialog>` mounted once by the app shell. The dialog itself is the dark scrim (a click outside the notebook paper closes it) and scrolls vertically when the paper is taller than the viewport, so nothing is cut at 320 × 568. Paper order: Mimiku strip at native size (desktop 120 × 126 from 48rem, phone 98 × 103), the 48 px icon at 2×, title, body, "N more" line, gold primary button, log link; Skip at the top right.
- Reduced motion shows the strip's last frame (spec §5.1). `motion-timing.json` still says `reduced_motion_final: "idle frame 0"` for celebration; the newer spec wins and the timing file is unchanged.
- Primary exclusion: while the overlay is open `<html data-primary-celebration>` is set and Home holds Mimiku idle on frame 0 and suppresses class flourishes (breathing and blinking go on, as for ledger). A Home ledger that is running finishes first; one that would start during a celebration waits for it.
- Milestones carry no amount anywhere (data, API, strings).

### Japanese review of the 63 pending strings — 2026-12-03

The 63 Japanese strings collected since Phase Guild (`docs/design/assets/reviews/2026-11-19-phase-guild/ja-strings-for-review.md`, #1–63) were reviewed in one sheet. Before review, every draft was checked against `web/src/i18n/messages/ja.json` (63/63 identical).

- Result: 52 OK; 10 changed as the reviewer proposed. The reviewer's references to existing wording were verified in the repo:
  - #25 `pooled.correction.actionLabel` → `{target}を訂正`;
  - #31 `current` → `現在の金額（訂正後）：…`;
  - #32 `correctAmount` → `訂正後の金額（{currency}）`, matching the shared form's `訂正後の総額`;
  - #48 and #49 celebration bodies: the settlement body now covers receipt confirmation and empty rounds, and the fund body uses the glossary's 終了手続き instead of 清算;
  - #50 polite form;
  - #57 empty state;
  - #59 `共同資金の宝箱をアーカイブ済み`;
  - #60 `クエストボードをクリア`;
  - #63 `もっと見る`, matching `common.loadMore`.
- #47 (`celebration.title.questBoardCleared`): the reviewer noted that the quest board milestone fires when open quests drop to zero for any reason, including a cancellation or a removal, so "all completed" can be untrue. The user chose to keep the trigger and make the copy neutral: ja `未完了のクエストはありません！`, zh-TW `任務板清空了！` (was `任務全部完成！`). en `Quest board cleared!` is unchanged.
- No layout change was expected, but #48, #49 and #57 are longer, so Japanese overflow at the narrowest widths is to be checked before release.
- 2026-12-04 check at 320 × 568: no overflow, but #49 pushed the main button 9 px below the first view (long chest name plus the "more" line) and #47 wrapped with only `ん！` on its second line. At the user's request two Japanese strings were shortened; the reviewer has not confirmed them yet:
  - #47 → `クエストボードをクリア！` (still neutral; same wording as #60);
  - #49 → `{chest} の終了手続きが完了しました。おつかれさまでした！` (keeps 終了手続き; the title already says it is archived).

### Pooled correction dialog and labels tidy-up — 2026-12-04

- Cause of the cut-off submit button at 320 × 568: `pooled.css` makes the whole pooled dialog (paper frame included) the scroll container with a maximum height of 552 px, and the button is the last item of a correction form that is up to about 604 px high. The shared `PixelDialog` component is not involved, so only `.pooled-correction-dialog` changes.
- In the correction dialog only the fields scroll; the title, the error message and the submit button stay in view. The error stays next to the button so a failed submit cannot be hidden below the scroll edge. Below 30rem of viewport height the whole dialog scrolls as before, because pinning would leave too little room for the fields.
- The scroll area has 5 px of padding with an equal negative margin, so the 3 px focus outline with its 2 px offset is not clipped and nothing moves when the dialog already fits.
- `contribution_id` on an occurrence is now required (still nullable, only a confirmed occurrence may carry one). The "missing field = older API" reading is removed from the Web contract.
- The correction target names now carry the due date (contributions) or the expense name (advance repayments), so the screen-reader labels of two records of the same person differ. The two Japanese strings are #64 and #65 in the review list, pending review.
- In the dialog's first line a YYYY-MM-DD date is held together with word joiners (U+2060); without them English wrapped it after a hyphen at 320 px. The button's accessible name keeps the plain date.

### Chest participant boards show portraits — 2026-12-04

- Both chest boards (pooled `.pooled-participants`, shared `.shared-participant-list`) show each current participant's 48 px class portrait to the left of "name · role", on one line and vertically centred. The manager buttons (end participation, change role) keep their place: the portrait and the name are wrapped together in `.board-participant`, which takes the slot the name had.
- The portrait and its screen-reader text follow the group roster exactly (`avatar.rosterAlt` with a class, otherwise the dashed empty slot plus a visually hidden `avatar.rosterAltNone`). The new `ParticipantPortrait` holds this for the two boards; `AvatarPortrait` and the roster are unchanged. No new strings.
- API: `GET /spaces/:id/participants` adds `avatar_class` (`toAvatarClass`, as the group member list does). No migration.
- Web ships first: the Web contract reads `avatar_class` as nullable and optional, and a missing, null or unknown value all mean "no class yet". Deploy order: Web, then API.
- Demo data is unchanged: demo accounts without a class show the empty slot, which is a valid state.
- The row layout rules of both boards are unchanged, so the portrait's 60 px (48 px + gap) shows up in the existing rules: on the pooled board the end-participation button already took the width of the widest line in the row (grid with `justify-content: space-between`), so it widens by up to 60 px when the name line is the widest; on the shared board at 768 and 1024 px the row is narrow (the desktop navigation takes width), so where a short name and both role buttons just fitted on one line, the name now wraps and the two buttons stack. Left edges and order of the buttons are unchanged on the pooled board; nothing is truncated or pushed out. Reviewed on 2026-12-04: kept as is.

### Participant boards: stacked rows on narrow boards, whole role labels — 2026-12-07

- The shared-expense board's list (`.shared-participant-list`) is an inline-size container. Below 50rem (800 px) of list width its rows stack as on phones: portrait, name and role on the first line, the role buttons below. The list is 628 px at 1024 (beside the desktop rail) and 868 px at 1280, so 1024 and narrower stack and 1280/1440 are unchanged. The container is the list, not the shared `.board` notebook.
- The role in "name · role" sits in `.board-participant__role` with `white-space: nowrap` on both boards, so 「參與者」／「参加者」 moves to the next line whole instead of splitting. This also changes 360 px zh-TW/ja (the baseline split the role there); accepted by Ed.
- The pooled board's rows were already a grid with the button below the name, so its layout is unchanged; only the role span was added.
- `participants[].avatar_class` is now required in the Web contract (nullable; unknown values still read as no class). The API sends it since `fd5753e`.

### Expense forms: tag chips, running balance, "More", fixed footer — 2026-12-07 (UX track 1)

- Tags in the personal and shared expense forms are chips (`.taxonomy-tag-chip`): the whole chip toggles, the checkbox stays in the accessibility tree. Unselected: dark-iron border; selected: dark-iron fill, brass border and a brass tick drawn with borders. Bright gold stays for the primary CTA only. The two personal-reference forms keep their own checkboxes for now.
- With one payer the payment amount field is hidden and the payment equals the total. With several payers, and for fixed shares, a status line shows "還差／多了 {amount}" or "金額剛好"; when exactly one field is empty, a button fills the remainder. The correction form does the same.
- Editing a shared expense whose shares equal an equal split (the API's remainder rule: one extra minor unit to the lowest user ids) opens in "平均分攤".
- Category, tags and note sit in "更多": collapsed for a new expense, open when a value is set (the system 「未分類」 category does not count). Only the fields scroll; errors, "load latest" and the submit button stay at the bottom when the viewport is ≥30rem tall.
- Delete confirmations have 「取消」; 「重新讀取最新資料」 appears only after a failure or conflict.
- Known follow-up: the dialogs size to their content, so on phones the new-expense dialog is narrower with "更多" closed (about 278 px at 390) and widens when it opens. To be fixed with a stable dialog width.

### Shell, navigation and shared tag chips — 2026-12-08 (UX track 3)

- One `TagChip` component (`features/expense-form/tag-chips.tsx`) now serves the expense forms and both personal-reference forms; the references also stop at 20 tags, as the API already did.
- Expense dialogs are 40rem wide on desktop and use the available width on phones, so opening "更多" no longer changes the width.
- A chosen-by-Ed placeholder portrait (review `2026-12-07-avatar-placeholder`, candidate C) replaces the dashed empty slot wherever no class is chosen; it is promoted as `avatars/placeholder-portrait.png` and never offered in the class picker.
- Quick expense lists every chest that can take an expense, grouped as 「我的寶箱」 and each group, most recently used first. Home reads `/home` once per other context for this (no new endpoint); a later backend summary endpoint or loading on open would cut that.
- Signed-in logo goes to `/app` (「回到首頁」); chest pages link the group name to the group page; the app navigation's accessible name uses `nav.header.label`.
- Pages reserve room under the floating 「記一筆支出」 button (measured height + shadow + gap), so it never covers the last content.
- Navigation and quest-card icons load eagerly; the loading state drops the 「MIMIC 復原紀錄」 kicker; the update notice shows only inside `/app`; non-keepers no longer see an empty 「準備結清」 block.

### Plain-language copy (U6) — 2026-12-08 (UX track 4)

- Ed approved 66 rewritten zh-TW sentences (review sheet "U6 白話文案對照"); this is the one exception to "existing Chinese strings stay word for word". en changes 12 strings to match; ja is untouched until the Japanese review returns.
- Internal words leave the UI: 快照、批次、位置、治理資訊 and similar become 保存、結算、應收應付、你不是參與者.
- Group lists keep the last phrase of a non-participant row whole in Chinese (`word-break: keep-all` on that row only).
- Pixel regression: 180 cells pass with no new expected-difference regions; ja shows 0 diff.
- Known follow-ups: two zh orphans at 320 px (刪／除, 鎖／定) are accepted; `home.governanceOnly` is now unused; the six edited e2e specs were not run in this round.

### Text and format round — 2026-12-09 (Japanese review, U16 eyebrows, V11 amounts)

- Japanese review of 25 strings returned 2026-12-08: 18 OK, 7 revised. 13 ja keys change (the 7 revisions plus the 6 U6 follow-ups); #47 is confirmed.
- U16: eyebrows use the interface language in zh-TW and ja (for example 「任務板」, 「クエストボード」); en keeps the English capitals. These 10 zh strings are Ed's second exception to "existing Chinese strings stay word for word". zh and ja eyebrows drop letter spacing and capitals. The 7 new ja eyebrows go to the next Japanese review.
- V11: amounts with an all-zero fraction show no decimals (`$3`); any other amount shows every digit (`$33.30`, `$33.34`). Storage, API and input fields are unchanged; TWD is still stored in cents.
- The non-participant label keeps its last phrase whole in ja too, and breaks inside the phrase only when the column is narrower than it (768 px group page).
- Pixel standard §4 gains three rules: margin-collapse padding, auto-width dialogs as one E, and same-row shifts.
- Known: ja fund-archived celebration at 320×568 puts the secondary link 6 px below the fold (dialog scrolls); the 768 group page column is too narrow (track 5B); 20 real-backend e2e tests fail before and after this round because they predate UX tracks 1 and 3 (track 5A).

### UX tracks 5A and 5B — 2026-12-09

- 5A, ledger pages: editable rows open the edit dialog from the whole row; delete lives in the dialog (its cancel returns to the dialog). Rows that cannot be edited stay as they are, and other row actions keep working without opening the row.
- 5A: success and info messages on the three chest pages are a toast above the floating button and bottom navigation (4 s, pauses on hover or focus, one at a time). Errors stay where they were.
- 5A: quest links carry `?task=KIND:id`; the chest page scrolls to that row, outlines it for 3 s and focuses its confirm button, or says the quest is already handled. Personal chest has previous and next month buttons (no later than this month). List dates use the localised day format.
- 5A: rows in a permanently locked shared period still open for editors, because the edit dialog is the only way to add a correction. Pooled fund expenses have no edit dialog on the web yet.
- 5B, group page: the top keeps "invite" (primary) and "rename" (owner only, now a dialog); "leave group" moves to the danger zone with "delete empty group". Shared and pooled chest lists sit side by side only when the content column is at least 43rem.
- 5B: a group card is one link to the group page; "open group chests" is a separate button. Language in settings has its own section and applies at once, without "save changes".
- 5B: the home page reads only the current context on the server; the quick expense picker reads the other contexts when first opened (loading, error and retry states).
- Pixel standard gains two notes: DOM-only differences inside closed dialogs, and dialog states over a page that is already E.


### Component look (Phase G) and button hierarchy (V12) — 2026-12-11

- Buttons, inputs, selects, dates, checkboxes, radios and tag chips use stepped 2px corners, a light/dark bevel and a same-colour drop shadow; pressed swaps the bevel. Large frames, scenes and fonts are unchanged. Component boxes are identical to before (360 pixel cells pass with zero difference outside the components).
- Fields, checkboxes and radios are drawn with `border-image` and pixel backgrounds instead of an outer wrapper, so the DOM is unchanged and focus outlines are not clipped. Ticks and dots are stepped. Uneven edges by one device pixel at DPR 1.25/1.5 are accepted (no seams or missing corners).
- Four variants: primary bright gold, secondary paper (replaces sky blue), ghost flat outline, danger red `#c44141` (`--mimic-color-danger-action`, white text 5.02:1). On notice boards secondary becomes dark iron.
- V12: at most one bright gold per screen or dialog, except row confirmations (paid, received, contributed, reimbursement and return sent or received). Delete, discard, leave, archive, end participation and cancel are red, including the buttons that open those confirmations. `emphasis` is required. 122 buttons mapped: primary 38, secondary 43, danger 26, ghost 15. On a shared chest, "add shared expense" is the main action and "start settlement" is secondary.
- The group danger zone never had a border (its colour variable was undefined); the dead declaration is removed.
- Later: toast close button style; focus outlines that scroll partly out of the expense form or viewport (existing).

### Fix round 3 — 2026-12-14

- PWA update: only controls inside a `<form>` that the person has touched and changed count as unsent input; navigation controls (chest picker, month, context links) never do. The state is recomputed when the notice appears, on route change, after submit, reset or dialog close, and before updating. Opt-out attribute: `data-dirty-ignore`.
- Draft recovery buttons have a gap; the toast close button is a ghost icon-only pixel button (44px); focusable elements in the app keep scroll room above the top bar and below the bottom navigation or floating button, and the expense form fields keep 8px scroll padding, so focus outlines are never clipped.
- The milestone celebration tightens its vertical spacing on viewports up to 37.5rem tall, so both actions fit the first screen in Japanese at 320×568.
- Pooled correction targets use the localised day; the month field has a `max`; two unused strings are removed.
- Pixel standard §5.7: when the change itself moves where things scroll to, compare after aligning the scroll position.
- Later: clear "unsent input" only after a successful submit (settings has no draft); the taxonomy rename field is outside a form; two old e2e specs still look for removed text 「回到 mimic 入口頁」.

### Import P1 (CSV) — 2026-12-16

- My chest gets an "import" button next to "add expense"; on phones the two buttons move under the heading.
- CSV is parsed only in the browser (UTF-8/Big5, Minguo dates, header detection that tolerates an empty last column). The server classifies (your history → keywords → uncategorised), flags possible duplicates, writes a batch all-or-nothing, and can undo a batch within 30 days.
- Existing expense responses do not expose `import_batch_id`: the web's strict response schemas would reject an unknown field while an older web runs against a newer API.
- Pixel standard §4.1: overflow of elements inside E (a new button's drop shadow) counts as E.
- Later: show which rows failed when a whole batch is rejected (the BFF passes only the error code); category names are not localised in en/ja on the personal page (existing); negative refund rows show the amount without a minus sign.

### Fix round 4 — 2026-12-18

- Category and tag names follow the interface language: the web now sends `locale` to the taxonomy API, and the personal month list maps `category_name` through the localised terms. No API change.
- A rejected import batch marks the rejected rows in red, unticks them and scrolls to the first; refund rows show a minus sign.
- PWA update: a submitted form counts as saved only after success (`mimic:form-saved`); a failed save keeps the update button disabled. The taxonomy rename field is a form.
- Railway: `mimic-api` also watches `/ops/backup/**` (applied by hand); after a red CI, use "Deploy Latest Commit".
- Later: Home recent categories still follow the account language; four `polish-phase-2e` expectations predate Phase G; the category picker shows "Uncategorised" twice.

### Import P2 (text and AI categories) — 2026-12-22

- Spec `docs/superpowers/specs/2026-12-22-phase-import-p2-design.md`. Provider Groq: main model `qwen/qwen3.8-27b`. The LLM only reads; the server adds up `amount_parts`, and every number must appear in the text, otherwise the row is flagged "please check the amount" and left unticked.
- Eval (60 fake sentences): qwen 100% amounts, 100% entry counts; `openai/gpt-oss-20b` 93.2% amounts (below the 98% target), so no separate fallback model: set `MIMIC_LLM_FALLBACK_MODEL=qwen/qwen3.8-27b` on Railway.
- 20 AI uses per user per day (text and category suggestions together), table `ai_usage_days`; only successful calls count. The text is not stored or logged.
- Railway variables `GROQ_API_KEY` and `MIMIC_LLM_*` are set by hand; `.railway/railway.ts` does not list them, so check before running `railway config apply`.
- Later: text refunds show the amount without a minus sign (CSV refunds have one since fix round 4); "50 美金" is read as the space currency without a warning; idempotency, in-flight slots and the per-minute limit live in one process.

### Import P2.1 (sentence entry in the record dialog) — 2026-12-22

- Spec `docs/superpowers/specs/2026-12-22-phase-import-p2-1-entry-design.md`. The personal "record an expense" dialog has "Fill in a form | Use a sentence" when the API reports AI available; otherwise the dialog is unchanged. One entry fills the form and is saved through the normal expense API (confirmation animation and milestones as usual); several go to the import review list with the same result, without asking the LLM again.
- "New" badge until the sentence mode is first opened on that device. App shortcut (Android) `/api/shortcuts/text-entry` refreshes the session before opening the dialog, because the access cookie lasts 15 minutes and `/app` would otherwise land on Home.
- `form-dirty.ts` now settles after the input event: settling during capture could re-render a controlled field before React read the new value and drop the character just typed.
- Later: try the shortcut on a real Android phone (does the keyboard open by itself); the amount field shows `281.00` (same helper as editing an expense).

### Spending analysis — 2026-12-24

- Spec `docs/superpowers/specs/2026-12-23-phase-analysis-design.md`. `/app/analysis`: week, month, year; "my spending" = my chests + my share in shared spaces (a personal reference counts once, corrections on their own date as the difference); pooled funds shown apart as contributions by due date. Menu: Home, My chests, Parties, Analysis, Quests; Settings is a gear in the top bar on phone and desktop.
- A running period is compared with the same days of the previous one (Dec 1–24 vs Nov 1–24); past periods compare whole periods. Comparison amounts are whole numbers. The default currency is the remembered one, else the one with most records this period. No floating record button on the analysis page.
- Read-only API `GET /me/analysis` and `/me/analysis/entries`, aggregated in the database; `previous_range` and `currency_counts` added. Only what the user can still see counts: leaving a shared space drops its past shares.
- Pixel standard: E = top bar + bottom menu (desktop side menu) on every page; elsewhere 0 difference.
- Later: Home "this month" card; budgets; tags; calendar; export; English "My Chests" truncates at 320 px (existing); `polish-phase-2e` (4), `i18n-phase-2i2` (3), `home-phase-2c` (4) e2e fail on the baseline too.

### Look unify (buttons, rounded cards, fewer words) — 2026-12-24

- Spec `docs/superpowers/specs/2026-12-24-phase-look-unify-design.md`. Containers (cards, dialogs, inputs, selects, the Home scene) are rounded with a 3px ink outline; cards have a beige shadow straight down. The thin rounded panel, the leather notebook frame and the bottom-right shadow cards are gone. Things you press or choose keep the Phase G pixel edge.
- `--mimic-color-ink` is now `#211a18` (no navy text); blue only for focus outlines. Buttons: primary, secondary, danger (no ghost); text buttons are ink with a brass underline; `.pixel-choice` for period, filter, party and entry-mode choices (chosen = ink, not gold).
- The floating record button is a pixel primary button. On My chests, Shared and Pooled pages it opens that page's record dialog directly (works offline, no URL round trip); elsewhere it stays a link to `?quick=1`. Settings, invite, create party and join party have no floating button and keep a gold submit. In-page record buttons that opened the same dialog are removed.
- Words: 13 keys removed (eyebrows, intro sentences, "as of" time); `tasks.title` 任務中心 → 任務 and `auth.login.submitLabel` 登入 mimic → 登入 (third exception to "existing Chinese unchanged", only these). Rule, privacy and deletion sentences stay. No new strings.
- Verification was a before/after screenshot sheet (27 screens, 390 zh-TW, 320 en/ja, 1280), not the 0-difference pixel standard.
- Later: entering through `?quick=1` and then going offline, closing the dialog lands on the offline page; the floating button can cover content while scrolling on small phones; English "My Chests" truncates at 320 px (existing).

### Mimiku buddy assets (held, sleep, look base) — 2026-12-24

- Ed approved the native assets in `docs/design/assets/reviews/2026-12-24-mimiku-buddy/` for the floating Mimiku companion (next phase; prototype https://claude.ai/artifact/U3eHSnk1S1ZfbyjXqTrPaG): `mimiku-held-{desktop,phone}` (picked up: wide eyes, tiny pupils looking up, three short surprise lines), `mimiku-sleep-{desktop,phone}` (the blink lids with a downward-curved lash line, no brows, no Z), `mimiku-lookbase-{desktop,phone}` (idle with the pupils painted back to eye white) and `eyes.json` (eye bounds, pupil pixels, per-direction ranges) so code draws the pupils in eight directions.
- Same rules as the 2026-11-30 states: every pixel outside the face mask equals the Home actor (RGBA), mask colours come from the actor, binary alpha, same centre and baseline. `build-buddy.cjs` rebuilds all outputs and checks this; lookbase plus `eyes.json` restores the actor with 0 difference. `mimiku-sleep-*-v1.png` is the rejected first sleep (brow lines read as scratches), kept for reference.
- Not promoted to runtime yet; the buddy phase does that through `assets:promote`.

### Analysis in colour and fix round 5 — 2026-12-25

- Spec `docs/superpowers/specs/2026-12-24-phase-analysis-color-design.md`. Fixed category colours by system key (food, housing, transportation, entertainment, shopping, family, household, utilities; everything else grey "Other"), every chart mark outlined in 2px ink; composition bar under the total, category bars with a line for the previous same days, stacked six-period trend, a pixel calendar for week and month (five steps of one hue, darkest step with white digits), category rows expand in place to six small bars, steps(6) entry animation off under reduced motion, and a one-sentence summary under the title (largest category; largest rise and fall of at least 3% of the total). No red or green for more or less, no bright gold in charts.
- `GET /me/analysis?detail=2` adds `categories[].system_key`, `trend[].categories` and `days`; without the parameter the response is unchanged, so an old page keeps working. Calendar cells show the day's amount only: the entries API cannot filter by date. Places have no category, so no place swatches.
- Fix round 5: the record dialog clears `quick=1` without a server round trip; the floating button slides away while scrolling down; bottom menu labels may wrap below 360px; Home recent categories follow the interface language; one "Uncategorised" in pickers; sentence refunds keep their minus sign; a sentence amount in another currency is flagged `CURRENCY_MISMATCH` (single entry: amount left empty; several: row unticked); whole amounts show without `.00`. The six e2e specs failing on the baseline were out of date and now pass; `asset-style-gate` allows 0.4% because the stored shots came from Playwright's Chromium.
- Later: "yen", "¥" and "NTD" are not recognised as other currencies; the fallback model's date accuracy varies run to run.
