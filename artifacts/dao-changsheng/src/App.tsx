import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "@/components/error-boundary";
import GameUI from "./game/GameUI";
import { advanceGame, applyAction, createNewGame, deserializeSave, grantOfflineRewards } from "./game/engine";
import { chooseNewerSave, CloudSaveQueue, shouldUseCopyBackup } from "./game/persistence";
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
    appData: { data: Record<string, unknown> } | null;
    updateAppData(data: Record<string, unknown>): Promise<unknown>;
  };
}

async function initPlaydropSdk(): Promise<PlaydropSdk | null> {
  const playdrop = (window as unknown as { playdrop?: { init(): Promise<PlaydropSdk> } }).playdrop;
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
  // Primary slot first, then the last-good mirror: a container that loses or
  // corrupts one slot must not drop the player back to character creation.
  for (const key of [SAVE_KEY, SAVE_BACKUP_KEY]) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) return deserializeSave(raw);
    } catch {
      // Try the next slot; unreadable primary is preserved below.
    }
  }
  return null;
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
  const [notice, setNotice] = useState<string | null>(null);
  const [backupText, setBackupText] = useState<string | null>(null);
  const sdkRef = useRef<PlaydropSdk | null>(null);
  const cloudQueueRef = useRef<CloudSaveQueue | null>(null);

  const commit = useCallback((next: GameState) => {
    gameRef.current = next;
    setState(next);
  }, []);

  // Persist synchronously (local slots + serialized cloud queue). Called on
  // every state change and on pause/hide, so an iOS container unloading the
  // page cannot lose progress that only lived in React state.
  const persist = useCallback((next: GameState) => {
    if (!writeLocalSave(next)) {
      setNotice("瀏覽器未能儲存進度，請檢查儲存空間或匯出備份。");
    }
    cloudQueueRef.current?.enqueue({ save: next });
  }, []);

  const lastTickMonoRef = useRef<number | null>(null);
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
        cloudQueueRef.current = new CloudSaveQueue(
          (data) => sdk.me.updateAppData({ ...sdk.me.appData?.data, ...data }),
          (status) => {
            if (status === "saved") setNotice("進度已儲存至雲端。");
            if (status === "failed") setNotice("雲端儲存失敗，進度仍保存在本機，將自動重試。");
          },
        );
        try {
          const rawCloud = sdk.me.appData?.data?.save;
          if (rawCloud) cloud = deserializeSave(JSON.stringify(rawCloud));
        } catch {
          cloud = null; // Invalid cloud copy never replaces a valid local one.
        }
        sdk.host.onPause(() => {
          const current = gameRef.current;
          if (current) persist(settle() ?? current);
        });
        sdk.host.onResume(() => {
          const next = settle();
          if (next) commit(next);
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
      setReady(true);
      sdk?.host.ready();
    })();
    return () => { cancelled = true; };
  }, [commit, persist, settle]);

  useEffect(() => {
    if (!ready || !state) return;
    persist(state);
  }, [ready, state, persist]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const next = settle();
      if (next) commit(next);
    }, 1_000);
    const flush = () => {
      const current = gameRef.current;
      if (current) persist(settle() ?? current);
    };
    const onVisible = () => {
      if (document.hidden) { flush(); return; }
      const next = settle();
      if (next) commit(next);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [commit, persist, ready, settle]);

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
      persist(next);
    },
    [commit, persist],
  );

  const onAction = useCallback(
    (action: GameAction) => {
      const current = gameRef.current;
      if (!current) return;
      const now = Date.now();
      const upToDate = settle() ?? current;
      commit(applyAction(upToDate, action, now));
    },
    [commit, settle],
  );

  const onExport = useCallback(() => {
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
    if (copyMode) {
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
          return;
        }
        const now = Date.now();
        lastTickMonoRef.current = performance.now();
        const result = grantOfflineRewards(imported, now);
        commit(result.state);
        persist(result.state);
        setOfflineSummary(result.summary);
        setView("cultivation");
        setNotice("備份已還原，原有進度已由匯入檔取代。");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "備份無法讀取，原有進度未變更。");
      }
    },
    [commit, persist],
  );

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
        onDismissNotice={() => setNotice(null)}
        notice={notice}
      />
    </ErrorBoundary>
  );
}

export default GameApp;
