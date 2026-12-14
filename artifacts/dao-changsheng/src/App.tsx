import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "@/components/error-boundary";
import GameUI from "./game/GameUI";
import { advanceGame, applyAction, createNewGame, deserializeSave, grantOfflineRewards } from "./game/engine";
import {
  chooseNewerSave,
  chooseNewestValidSave,
  resolveAuthMerge,
  shouldUseCopyBackup,
  ThrottledCloudSaver,
  transitionAuthIdentity,
} from "./game/persistence";
import type { CultivationPath, GameAction, GameState, GameView } from "./game/types";

const SAVE_KEY = "dao-changsheng-save-v1";
const SAVE_BACKUP_KEY = `${SAVE_KEY}-last-good`;

// Minimal PlayDrop SDK surface used here (host lifecycle + appData cloud
// save). The SDK script is optional: outside PlayDrop, or on the simple-HTML
// path that refuses it, init fails/times out and local saves carry on.
interface PlaydropSdk {
  host: {
    platform: string;
    phase: string;
    ready(): void;
    onPause(cb: (reason: string) => void): () => void;
    onResume(cb: () => void): () => void;
  };
  me: {
    isLoggedIn: boolean;
    userId: number | null;
    username: string | null;
    appData: { data: Record<string, unknown> } | null;
    updateAppData(data: Record<string, unknown>): Promise<unknown>;
    onAuthChange(
      cb: (state: { isLoggedIn: boolean; userId: number | null; username: string | null }) => void,
    ): () => void;
  };
}

async function initPlaydropSdk(): Promise<PlaydropSdk | null> {
  // SDK loads async so a slow/blocked CDN can never white-screen the game;
  // wait briefly for it to appear before falling back to local saves.
  let playdrop = (window as unknown as { playdrop?: { init(): Promise<PlaydropSdk> } }).playdrop;
  // A private preview deliberately omits the host script. Do not add three
  // seconds to every local launch if there is no SDK to wait for.
  if (!playdrop && !document.querySelector('script[src="https://assets.playdrop.ai/sdk/playdrop.js"]')) return null;
  for (let i = 0; !playdrop && i < 30; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    playdrop = (window as unknown as { playdrop?: { init(): Promise<PlaydropSdk> } }).playdrop;
  }
  if (!playdrop) return null;
  try {
    return await Promise.race([
      playdrop.init(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3_000)),
    ]);
  } catch {
    return null;
  }
}

function readLocalSave(): GameState | null {
  // Parse and validate both slots, then restore the newest valid one: the
  // primary can be valid but stale while the mirror is newer, and either
  // slot may be corrupt. Neither case may drop the player to creation.
  const raws = [SAVE_KEY, SAVE_BACKUP_KEY].map((key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  return chooseNewestValidSave(raws, (raw) => deserializeSave(raw));
}

function readCloudSave(sdk: PlaydropSdk): GameState | null {
  try {
    const rawCloud = sdk.me.appData?.data?.save;
    return rawCloud ? deserializeSave(JSON.stringify(rawCloud)) : null;
  } catch {
    return null; // Invalid cloud copy never replaces a valid local one.
  }
}

function writeLocalSave(state: GameState): boolean {
  try {
    const text = JSON.stringify(state);
    window.localStorage.setItem(SAVE_KEY, text);
    window.localStorage.setItem(SAVE_BACKUP_KEY, text);
    return true;
  } catch {
    return false;
  }
}

function GameApp() {
  const [state, setState] = useState<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<GameView>("cultivation");
  const [offlineSummary, setOfflineSummary] = useState<{
    seconds: number;
    cultivation: number;
    stones: number;
  } | null>(null);
  const [localSaveFailed, setLocalSaveFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [backupText, setBackupText] = useState<string | null>(null);
  const sdkRef = useRef<PlaydropSdk | null>(null);
  const cloudSaverRef = useRef<ThrottledCloudSaver | null>(null);
  const lastAuthUserIdRef = useRef<number | null>(null);

  const commit = useCallback((next: GameState) => {
    gameRef.current = next;
    setState(next);
  }, []);

  // Local persistence is fast and synchronous on every state change, so an
  // iOS container unloading the page cannot lose progress that only lived
  // in React state. Cloud persistence is throttled (routine updates) or
  // immediate (critical events / page-leave); per-second ticks must not
  // become per-second appData writes.
  const persist = useCallback(
    (next: GameState, cloud: "schedule" | "immediate" = "schedule") => {
      const saved = writeLocalSave(next);
      setLocalSaveFailed(!saved);
      if (!saved) {
        setNotice("本機儲存失敗，請至典藏匯出備份。");
      }
      if (cloud === "immediate") cloudSaverRef.current?.flush({ save: next });
      else cloudSaverRef.current?.schedule({ save: next });
    },
    [],
  );

  const lastTickMonoRef = useRef<number | null>(null);
  const hostPaused = useRef(false);
  const settle = useCallback((): GameState | null => {
    const current = gameRef.current;
    if (!current) return null;
    const now = Date.now();
    const mono = performance.now();
    const last = lastTickMonoRef.current;
    lastTickMonoRef.current = mono;
    if (last === null || mono - last > 10_000) {
      const result = grantOfflineRewards(current, now);
      if (result.summary) setOfflineSummary(result.summary);
      return result.state;
    }
    return advanceGame(current, mono - last, now);
  }, []);

  // Flush the settled snapshot back into memory as well as storage. A
  // visibilitychange may be followed by pagehide on the same suspension.
  // A null foreground clock forces even a short absence down the offline
  // path so that hidden enemies cannot land attacks while we are away.
  const suspend = useCallback(() => {
    if (!gameRef.current || lastTickMonoRef.current === null) return;
    const paused = settle();
    if (!paused) return;
    lastTickMonoRef.current = null;
    gameRef.current = paused;
    persist(paused, "immediate");
  }, [persist, settle]);

  const resume = useCallback(() => {
    if (hostPaused.current || document.hidden || lastTickMonoRef.current !== null) return;
    const next = settle();
    if (next) commit(next);
  }, [commit, settle]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = readLocalSave();
      if (!local) {
        try {
          const raw = window.localStorage.getItem(SAVE_KEY);
          if (raw && !window.localStorage.getItem(`${SAVE_KEY}-unreadable-backup`)) {
            window.localStorage.setItem(`${SAVE_KEY}-unreadable-backup`, raw);
          }
          if (raw) {
            setNotice("讀取進度時遇到問題，原始記錄已保留。可匯入備份，或開始新旅程。");
          }
        } catch {
          // Storage unavailable.
        }
      }
      // Cloud save (PlayDrop appData) may hold a newer copy than this
      // container's localStorage — e.g. iOS native relaunch. Newer wins;
      // neither source is ever overwritten by a blank/new game here.
      const sdk = await initPlaydropSdk();
      if (cancelled) return;
      sdkRef.current = sdk;
      let cloud: GameState | null = null;
      if (sdk) {
        lastAuthUserIdRef.current = sdk.me.isLoggedIn ? sdk.me.userId : null;
        cloudSaverRef.current = new ThrottledCloudSaver(
          (data) => {
            // PlayDrop guidance: never write progress outside the play
            // phase. Throwing retains the snapshot for a later retry.
            if (sdk.host.phase !== "play") {
              return Promise.reject(new Error("phase_not_play"));
            }
            return sdk.me.updateAppData({ ...sdk.me.appData?.data, ...data });
          },
          (status) => {
            if (status === "saved") setNotice("進度已儲存至雲端。");
            if (status === "failed") setNotice("雲端儲存失敗，進度仍保存在本機，將自動重試。");
          },
        );
        cloud = readCloudSave(sdk);
        sdk.host.onPause(() => {
          hostPaused.current = true;
          suspend();
          window.dispatchEvent(new Event("dao-pause"));
        });
        sdk.host.onResume(() => {
          hostPaused.current = false;
          resume();
        });
      }
      const restored = chooseNewerSave(local, cloud);
      if (restored) {
        const result = grantOfflineRewards(restored);
        lastTickMonoRef.current = performance.now();
        gameRef.current = result.state;
        setState(result.state);
        setOfflineSummary(result.summary);
        persist(result.state);
      }
      if (sdk) {
        // Guest -> account sign-in: the game keeps running, onAuthChange
        // fires and sdk.me.appData becomes the account save (which already
        // holds what was saved as a guest). Merge newest-valid-wins using
        // the in-memory watermark before any tick bumps it; never drop
        // guest progress, never overwrite a newer account save.
        sdk.me.onAuthChange((auth) => {
          const transition = transitionAuthIdentity(lastAuthUserIdRef.current, auth);
          // Record logout as null without changing the in-memory game. This
          // ensures signing back into the same account triggers a fresh merge.
          lastAuthUserIdRef.current = transition.userId;
          if (!transition.shouldMerge) return;
          const memory = gameRef.current;
          const merged = resolveAuthMerge(memory, readCloudSave(sdk));
          if (!merged.winner) return;
          if (merged.source === "account") {
            if (memory && merged.backupMemory) {
              try {
                window.localStorage.setItem(
                  `${SAVE_KEY}-pre-auth-backup`,
                  JSON.stringify(memory),
                );
              } catch {
                // Backup is best-effort; the account save still wins safely.
              }
            }
            // Drop queued guest snapshots; the merged write below goes
            // through the same serialized queue, so it lands last even if
            // an older write is still in flight.
            cloudSaverRef.current?.discardPending();
            const result = grantOfflineRewards(merged.winner);
            lastTickMonoRef.current = performance.now();
            commit(result.state);
            setOfflineSummary(result.summary);
            persist(result.state, "immediate");
            setNotice("已登入並載入帳號較新的進度。登入前進度已保留在本機備份。");
          } else {
            persist(merged.winner, "immediate");
            setNotice("已登入，訪客進度已合併至帳號雲端存檔。");
          }
        });
      }
      setReady(true);
      sdk?.host.ready();
    })();
    return () => { cancelled = true; };
  }, [commit, persist, resume, suspend]);

  useEffect(() => {
    if (!ready || !state) return;
    persist(state);
  }, [ready, state, persist]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      if (document.hidden || hostPaused.current) return;
      const next = settle();
      if (next) commit(next);
    }, 1_000);
    const onVisible = () => { if (document.hidden) suspend(); else resume(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("beforeunload", suspend);
    window.addEventListener("pageshow", resume);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("beforeunload", suspend);
      window.removeEventListener("pageshow", resume);
    };
  }, [commit, ready, resume, settle, suspend]);

  const onCreate = useCallback(
    (name: string, path: CultivationPath) => {
      // Only an explicit player action creates a character; a failed backup
      // or reload never reaches here, so existing progress is not blanked.
      lastTickMonoRef.current = performance.now();
      const next = createNewGame(name, path);
      setNotice(null);
      setOfflineSummary(null);
      setView("cultivation");
      commit(next);
      persist(next, "immediate");
    },
    [commit, persist],
  );

  const onAction = useCallback(
    (action: GameAction) => {
      const current = gameRef.current;
      if (!current) return;
      const now = Date.now();
      const upToDate = settle() ?? current;
      const next = applyAction(upToDate, action, now);
      commit(next);
      // Sync milestones immediately, ahead of the routine throttle interval.
      if (next.realmIndex > upToDate.realmIndex || action.type === "star.finish") {
        persist(next, "immediate");
      }
      if (action.type === "star.finish") {
        return {stones:next.stones-upToDate.stones, cultivation:Math.round(next.cultivation-upToDate.cultivation)};
      }
      return undefined;
    },
    [commit, persist, settle],
  );

  const onExport = useCallback((asText = false) => {
    const current = gameRef.current;
    if (!current) return;
    const now = Date.now();
    const fresh = settle() ?? current;
    commit(fresh);
    persist(fresh); // Save first: backup can never cost the player progress.
    const text = JSON.stringify(fresh, null, 2);
    const copyMode = shouldUseCopyBackup({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      hostPlatform: sdkRef.current?.host.platform ?? null,
    });
    if (asText || copyMode) {
      // iOS/native containers: Blob download navigates away and unloads the
      // game (host.share cannot attach files either), so offer copyable JSON.
      setBackupText(text);
      return;
    }
    try {
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `大道長生-進度備份-${new Date(now).toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice("備份已匯出，請妥善保存檔案。");
    } catch {
      setBackupText(text); // Download failed: fall back to copy, keep progress.
    }
  }, [commit, persist, settle]);

  const onImportFile = useCallback(
    (contents: string) => {
      try {
        const imported = deserializeSave(contents);
        if (
          gameRef.current &&
          !window.confirm("匯入備份會取代這個瀏覽器目前的修行進度。請先匯出備份以保留現有進度。確定要繼續嗎？")
        ) {
          return false;
        }
        const now = Date.now();
        lastTickMonoRef.current = performance.now();
        const result = grantOfflineRewards(imported, now);
        commit(result.state);
        persist(result.state, "immediate");
        setOfflineSummary(result.summary);
        setView("cultivation");
        setNotice("已從備份還原修行進度。");
        return true;
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "備份無法讀取，原有進度未變更。");
        return false;
      }
    },
    [commit, persist],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  if (!ready) {
    return (
      <main className="game-loading" aria-live="polite">
        正在整理修行記錄……
      </main>
    );
  }

  return (
    <ErrorBoundary>
      <GameUI
        state={state}
        view={view}
        offlineSummary={offlineSummary}
        onCreate={onCreate}
        onNavigate={setView}
        onAction={onAction}
        onExport={onExport}
        onImportFile={onImportFile}
        backupText={backupText}
        onCloseBackup={() => setBackupText(null)}
        onDismissOffline={() => setOfflineSummary(null)}
        onDismissNotice={dismissNotice}
        notice={notice}
        localSaveFailed={localSaveFailed}
      />
    </ErrorBoundary>
  );
}

export default GameApp;
