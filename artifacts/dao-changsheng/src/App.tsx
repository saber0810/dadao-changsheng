import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "@/components/error-boundary";
import GameUI from "./game/GameUI";
import { advanceGame, applyAction, createNewGame, deserializeSave, grantOfflineRewards } from "./game/engine";
import type { CultivationPath, GameAction, GameState, GameView } from "./game/types";

const SAVE_KEY = "dao-changsheng-save-v1";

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

  const commit = useCallback((next: GameState) => {
    gameRef.current = next;
    setState(next);
  }, []);

  // Foreground ticking uses a monotonic clock, so wall-clock jumps while
  // the game is open grant nothing extra. A long monotonic gap (hidden
  // tab, sleep) is settled as offline time instead.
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
    try {
      const saved = window.localStorage.getItem(SAVE_KEY);
      if (saved) {
        const restored = deserializeSave(saved);
        const result = grantOfflineRewards(restored);
        lastTickMonoRef.current = performance.now();
        gameRef.current = result.state;
        setState(result.state);
        setOfflineSummary(result.summary);
      }
    } catch (error) {
      // Preserve the unreadable save under a backup key before any new
      // game can overwrite it, so progress is recoverable by hand.
      try {
        const raw = window.localStorage.getItem(SAVE_KEY);
        if (raw && !window.localStorage.getItem(`${SAVE_KEY}-unreadable-backup`)) {
          window.localStorage.setItem(`${SAVE_KEY}-unreadable-backup`, raw);
        }
      } catch {
        // Storage unavailable; the notice below still informs the player.
      }
      setNotice(
        error instanceof Error
          ? `讀取進度時遇到問題：${error.message}。可匯入備份，或開始新旅程。`
          : "讀取進度時遇到問題。可匯入備份，或開始新旅程。",
      );
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready || !state) return;
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      setNotice("瀏覽器未能儲存進度，請檢查儲存空間或匯出備份。");
    }
  }, [ready, state]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return; // settled as offline on return
      const next = settle();
      if (next) commit(next);
    }, 1_000);
    const onVisible = () => {
      if (document.hidden) return;
      const next = settle();
      if (next) commit(next);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [commit, ready, settle]);

  const onCreate = useCallback(
    (name: string, path: CultivationPath) => {
      lastTickMonoRef.current = performance.now();
      const next = createNewGame(name, path);
      setNotice(null);
      setOfflineSummary(null);
      setView("cultivation");
      commit(next);
    },
    [commit],
  );

  const onAction = useCallback(
    (action: GameAction) => {
      const current = gameRef.current;
      if (!current) return;
      const now = Date.now();
      const upToDate = settle() ?? current;
      commit(applyAction(upToDate, action, now));
    },
    [commit],
  );

  const onExport = useCallback(() => {
    const current = gameRef.current;
    if (!current) return;
    const now = Date.now();
    const fresh = settle() ?? current;
    commit(fresh);
    const blob = new Blob([JSON.stringify(fresh, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `大道長生-進度備份-${new Date(now).toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("備份已匯出，請妥善保存檔案。");
  }, [commit, settle]);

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
        setOfflineSummary(result.summary);
        setView("cultivation");
        setNotice("備份已還原，原有進度已由匯入檔取代。");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "備份無法讀取，原有進度未變更。");
      }
    },
    [commit],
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
        onDismissOffline={() => setOfflineSummary(null)}
        onDismissNotice={() => setNotice(null)}
        notice={notice}
      />
    </ErrorBoundary>
  );
}

export default GameApp;
