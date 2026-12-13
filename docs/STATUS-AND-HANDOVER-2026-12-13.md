# 《大道長生》現況與階段交付報告（2026-12-13）

分支：`fix/security-and-offline-rewards`（自 main `da8e559` 建立，main 未修改）

## P0 接管檢查

- main 最新 commit：`da8e559fbe4beafd32d9a9628aa7545eb73e9960`，與移交指令一致；工作目錄乾淨。
- 結構：pnpm workspace（Node 24 / TypeScript 5.9）。遊戲本體在
  `artifacts/dao-changsheng`（React + Vite）：`src/game/engine.ts`（遊戲邏輯）、
  `src/game/types.ts`、`src/game/GameUI.tsx` / `GameUI.css`、`src/App.tsx`（存檔/計時）。
  另有 `artifacts/api-server`（Express）、`artifacts/mockup-sandbox`、`lib/*`（api/db 骨架），
  遊戲目前未使用後端，為本機 localStorage 存檔（key `dao-changsheng-save-v1`）。
- 啟動/建置：`pnpm install` 後 `pnpm --filter @workspace/dao-changsheng run dev|build|typecheck`。
  注意：vite config 要求環境變數 `PORT` 與 `BASE_PATH`（Replit 注入），本機需自行提供，
  例如 `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/dao-changsheng run build`。
- 基準驗證（修改前）：typecheck 通過；帶 PORT/BASE_PATH build 通過。
- 已實作功能（以程式碼為準）：角色創建、三流派（劍/法/體）、靈根（天/雙/三）、
  自動吐納、離線收益（8 小時上限）、境界（凡人→練氣九層→築基/金丹/元嬰/化神/渡劫
  初中後期→飛昇）、自動戰鬥與技能冷卻、妖獸與每 5 階妖王、裝備/丹藥/行囊、
  遊歷奇遇（4 種事件、30 秒冷卻）、靈狐阿璃好感度（0–100）、本機自動存檔、
  JSON 匯入匯出、響應式介面。
- 未完成/薄弱：無自動化測試（本次補上引擎測試）；功法系統僅各流派 1 個技能；
  靈獸僅阿璃互動、無收集/戰鬥/進化；無雲端存檔/帳號；`replit.md` 仍為範本內容。

## P1 安全修復（本次）

### 存檔驗證（`validateSave`，engine.ts）

- 明確上下限：境界 0–25（整數）、修為/靈石 ≤ 1,000 萬、歷練階數 ≤ 10,000、
  物品屬性 ≤ 1,000、數量 ≤ 9,999、行囊 ≤ 500 件、技能 ≤ 10 個、
  技能倍率 0.1–10、冷卻 1–120 秒、妖獸數值 ≤ 1,000 萬、好感度 0–100、
  字串/陣列長度限制、時間戳合理性（未來時間拒絕）。
- 狀態一致性：氣血 ≤ 最大氣血（角色與妖獸）、同種類裝備至多一件已裝備、
  丹藥/材料不可裝備、物品 id 不可重複、靈根/流派必須為已知值。
- 衍生屬性（最大氣血/攻擊/防禦、靈狐等級）一律由流派+境界+已裝備重算，
  不信任存檔內的數值——舊存檔因此自動修復，手改攻擊力無效。
- 舊版相容：新增欄位（`lastOfflineClaimAt`、`clockAnomalyCount`）皆為 optional，
  舊存檔可直接載入。
- 匯入失敗保留原進度（App 既有流程：驗證成功且使用者確認後才取代）；
  本機存檔讀取失敗時，原始內容備份至 `dao-changsheng-save-v1-unreadable-backup`，
  不會被新遊戲直接覆蓋。
- 境界上限 25（飛昇）後突破不再無限增加。

### 離線收益（`grantOfflineRewards` / `advanceGame`）

- 單調水位線：結算錨點為 `max(lastSeenAt, lastOfflineClaimAt)`，永不後退；
  把時鐘撥回再撥前無法重複領取同一時段。
- 時間倒退（超過 5 分鐘容差）：不發收益、保留水位線、累計異常次數並寫入紀錄；
  之後時間恢復正常可從原水位線繼續，不永久損失。
- 上限維持 8 小時；不足 60 秒改為按比例累積（僅不跳結算視窗），不再捨棄。
- 關閉吐納時不發修為（既有行為保留）。
- **限制（誠實說明）**：本機存檔架構無法完全防作弊。玩家仍可手改 JSON
  （受驗證上限約束），或把時鐘一次撥快很多天領滿 8 小時。本次修復消除的是
  「重複領取」與「無上限數值」，不是所有作弊方式；真正防護需要雲端存檔/伺服器時間。

## P2 自動化測試

- 新增 `artifacts/dao-changsheng/src/game/engine.test.ts`（Node 內建 test runner + tsx，
  `pnpm --filter @workspace/dao-changsheng run test`），共 17 項、全數通過：
  三流派初始化、吐納/暫停回血、突破成功與資源不足、離線 1 分/1 時/8 時/超 8 時上限、
  不足 60 秒累積、時間倒退、前-後-前重複領取、重複結算、關閉吐納、
  自動戰鬥/技能冷卻/勝利掉落、玩家落敗/妖王、裝備替換與屬性重算/丹藥、
  合法存檔往返、舊存檔相容、衍生屬性重算、28 種非法存檔拒絕、壞 JSON 拋錯。
- typecheck 通過；build 通過（需 PORT/BASE_PATH）。
- 環境註記：本 VM 檔案系統對 pnpm 的 chown 回 EPERM，`pnpm install` 結尾報錯，
  但「Lockfile is up to date」且套件可用；lockfile 的 tsx importer 條目為手動補上
  （版本 4.23.15，與 catalog 解析一致），frozen-lockfile 驗證通過 lockfile 一致性檢查。

## 未通過 / 未解決 / 風險

- 未做瀏覽器實際遊玩測試（人工測試建議：匯入舊存檔、離線結算視窗、手機版面）。
- 數值平衡（P3）未開始；三流派與境界曲線未模擬。
- vite config 依賴 PORT/BASE_PATH 環境變數，本機開發體驗待改善（P5/P6）。
- `replit.md` 範本未更新。

## 下一步（依優先序）

1. ChatGPT 獨立審查本分支後再合併 main。
2. P3 數值模擬腳本（三流派 × 境界成長/打王/生存）。
3. P4 功法/靈獸分階段擴充；P5 水墨美術與手機體驗；P6 PWA/部署評估。

## 第二輪審查必修（commit a745b71）

- 裝備可信任目錄核對（ITEM_CATALOG 精確比對種類/品階/屬性，未知物品拒絕）；
  技能定義一致性核對。
- 前景改 performance.now() 單調計時（advanceGame 每呼叫上限 5 秒），
  離線結算水位線＋8 小時上限；漸進調快不超額不重複（本機架構無法完全防作弊）。
- 時間異常 episode 旗標：同一段持續倒退只計一次。
- 不足一秒餘額 subSecondRemainderMs 跨結算累積。
- 測試 23/23、typecheck/build 通過；PlayDrop 私人 Preview 已部署供瀏覽器測試。

## Preview 存檔匯入修復（本輪）

- 問題：Preview 匯入報「時間餘額不合法」。根因吻合 ChatGPT 檢查：
  App.tsx 以 performance.now() 計算前景 elapsedMs（小數毫秒），
  advanceGame 產生的 subSecondRemainderMs 為小數，validateSave 卻以
  isIntIn(0, 999) 強制整數，遊戲自己匯出的存檔被自己拒絕。
  來源判定：舊版（main）存檔沒有 subSecondRemainderMs 欄位，不會觸發此錯誤；
  匯出流程匯出前先 settle()，幾乎必然寫入小數餘額——失敗的是 Preview
  自己匯出的存檔（同理 Preview localStorage 存檔重載也會失敗）。
- 修復：validateSave 接受有限數值 [0, 1000)（不必整數），負數、>=1000、
  非數值仍拒絕；advanceGame/grantOfflineRewards 以 normalizeRemainderMs
  正規化餘額，保證前景與離線結算產生的餘額恆在 [0, 1000)。
- 新增測試：小數毫秒 remainder 匯出/匯入往返、離線結算後仍在範圍、
  負數/1000/非數值拒絕、0 與 999.999 接受、舊版無欄位存檔可匯入。
- 測試 24/24 通過；typecheck 通過；build 通過（PORT/BASE_PATH）。
- main 未修改，等待 ChatGPT 第二輪驗收。

## iOS 備份/雲存檔分支 P1 補強（fix/ios-backup-cloud-save）

- 雙槽恢復：readLocalSave 兩槽分別解析驗證，依 lastSeenAt 選較新合法
  （chooseNewestValidSave）；主槽有效但較舊、備援較新時恢復備援，
  任一槽損毀另一槽仍可恢復。
- 雲端寫入節流：local 每秒同步，cloud 以 ThrottledCloudSaver 節流
  （例行 15 秒一次、只寫最新快照）；突破/創角/匯入/登入合併與
  pagehide/pause 立即 flush（盡力而為，非同步寫入不保證卸載前完成，
  本機存檔為準）；寫入失敗保留最新待同步快照供後續重試；
  非 play phase 不寫入（PlayDrop 官方指引），快照保留重試。
- 登入狀態變更：依 PlayDrop 官方 SDK 規格接 sdk.me.onAuthChange；
  訪客登入後 appData 成為帳號存檔，以 tick 前的記憶體 lastSeenAt
  與帳號存檔比新合併（resolveAuthMerge）：帳號較新則載入帳號進度、
  登入前進度備份至本機 pre-auth 槽、丟棄排隊中的訪客快照；
  訪客較新或相同則保留訪客進度並立即同步至帳號（保留 appData
  其他欄位）。登出不清除進度；同一帳號重複事件忽略。
- 新增測試 7 項（雙槽比新/損毀、節流大量更新一次寫入、關鍵 flush、
  失敗保留重試、auth 合併兩向），共 36/36 通過；typecheck/build 通過。
- main 未修改；iOS 尚未驗收，須 Preview 重新部署後實機測試。
