# Muse 交接：P7.2 首階段 2D 美術程式整合

日期：2026-12-13  
Repo：`saber0810/dadao-changsheng`  
工作分支：`feat/ink-2d-gameplay`  
目前原則：只在此分支繼續；不可合併 main、不可正式發布、不可覆蓋既有 PlayDrop Preview。

## 本次已直接整合

程式入口：`artifacts/dao-changsheng/src/game/ArtAssets.tsx`

| 元件 | 用途 | Props / 狀態 |
|---|---|---|
| `HeroSprite` | 主角全身立繪與狀態演出 | `action: idle / attack / cast / hurt / victory` |
| `FoxSprite` | 靈狐階段與互動表情 | `level`、`reaction: pet / feed / gift` |
| `MonsterSprite` | 普通妖獸／妖王 | `stage`、`isBoss` |
| `SceneArt` | 場景背景 | `kind: cultivation / breakthrough / battle / spirit-spring / stone-wall / monster-encounter / forest` |
| `SkillEffect` | 戰鬥視覺特效 | `kind: sword / spell / impact / breakthrough` |

整合位置：
- `GameUI.tsx`：修行頁、戰鬥頁、勝利頁、遊歷頁、靈狐頁已改用上述元件。
- `GameUI.css`：場景疊層、角色尺寸、呼吸／尾巴／攻擊動畫、reduced-motion。
- `uiQuality.test.ts`：增加向量素材元件存在及實際頁面引用檢查。
- `ROADMAP-INK-2D-2026-12-13.md`：記錄本輪改動與驗收限制。

## 美術語言

- 主色：月白、青墨、深靛；靈金作裝飾，朱紅只用於危險或受擊提示。
- 主角：長髮、飄帶、層疊法衣、金玉飾件、飛劍；輪廓需在手機畫面仍清晰。
- 靈狐：依既有好感階段成長，尾數與飾物逐階增加；互動反應不新增遊戲數值。
- 妖獸：深墨甲皮、火色鬃刺、金色角飾；Boss 以額外法環與光影區分。
- 場景：遠山、中景山脊、近景松木、雲霧與月輪構成縱深。
- 特效：劍氣用斜向筆鋒、法術用圓形符陣、命中用放射衝擊、突破用垂直光柱。

## 必須完成的驗收

1. `pnpm --filter @workspace/dao-changsheng run test`
2. `pnpm --filter @workspace/dao-changsheng run typecheck`
3. `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/dao-changsheng run build`
4. 確認正式產物內不再引用不存在的 `public/art/hero/*`、`scenes/*`、`monsters/*`、`fox/stage-2..5` 路徑。
5. 桌面與手機直向／橫向檢查：主角不裁切、狐尾不溢出、妖獸完整、背景不遮文字與按鈕、戰鬥資訊可讀。
6. 檢查 idle / attack / cast / hurt / victory 與 pet / feed / gift 狀態切換；切換頁面後不得殘留 interval。
7. 開啟系統 reduced-motion，確認所有裝飾動畫停止，遊戲操作與結算仍正常。
8. 載入舊存檔、匯出／匯入備份，確認資料不變。

## 重要限制與下一階段

本輪是可直接執行的原創 SVG 向量美術整合，目的是先讓遊戲五個畫面都有實際素材，不再依賴缺失的圖片路徑。它不是最終逐格手繪點陣素材，也不是骨架動畫成品。請勿把這輪描述成「商業高精緻原畫已完成」。

下一階段：
- 先用私人 Preview 驗收本輪整合，回報實際截圖與手機效能。
- 依實機畫面優先替換主角、靈狐、妖王三項高曝光素材為高解析分層原畫。
- 再製作真正可循環的角色逐格序列（透明 PNG/WebP），以固定畫布、固定錨點、統一光源與一致角色比例交付。
- 場景需提供遠／中／近三層透明素材，手機低效能模式可停用視差。
- 特效需提供獨立透明素材及觸發時長，不可改變傷害、掉落、冷卻或突破機率。

禁止事項：不要改 engine 數值、掉落、機率、存檔 schema；不要清除使用者存檔；不要改 main；不要覆蓋 v0.1.5 / v0.1.6。
