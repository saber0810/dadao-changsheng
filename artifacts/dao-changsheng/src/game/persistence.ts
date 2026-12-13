// Persistence helpers: iOS-safe backup choice, save-slot recovery and the
// PlayDrop appData cloud-save queue. Pure/testable; App.tsx wires the DOM.

export interface BackupEnv {
  userAgent: string;
  maxTouchPoints?: number;
  /** PlayDrop host platform when the SDK is present: "web" | "native". */
  hostPlatform?: string | null;
}

export function isIosLike(env: BackupEnv): boolean {
  // iPhone/iPad/iPod, plus iPadOS reporting as Macintosh with touch.
  return /iPhone|iPad|iPod/.test(env.userAgent)
    || (/Macintosh/.test(env.userAgent) && (env.maxTouchPoints ?? 0) > 1);
}

/**
 * Blob + a.download navigates iOS WKWebView containers (PlayDrop native app)
 * to an external file viewer and unloads the game; desktop browsers handle
 * it as a download. Native host or iOS => copyable-JSON backup instead.
 */
export function shouldUseCopyBackup(env: BackupEnv): boolean {
  return env.hostPlatform === "native" || isIosLike(env);
}

/** Pick the newer of two candidate saves by their monotonic watermark. */
export function chooseNewerSave<T extends { lastSeenAt: number }>(
  a: T | null,
  b: T | null,
): T | null {
  if (!a) return b;
  if (!b) return a;
  return b.lastSeenAt > a.lastSeenAt ? b : a;
}

/**
 * Parse and validate every local slot independently, then restore the
 * newest valid one. Returning the first valid slot is not enough: the
 * primary slot can be valid but stale while the mirror holds newer
 * progress (e.g. a write interrupted between the two slots).
 */
export function chooseNewestValidSave<T extends { lastSeenAt: number }>(
  rawSlots: ReadonlyArray<string | null>,
  parse: (raw: string) => T,
): T | null {
  let best: T | null = null;
  for (const raw of rawSlots) {
    if (!raw) continue;
    try {
      best = chooseNewerSave(best, parse(raw));
    } catch {
      // Corrupt/invalid slot: the other slot may still recover.
    }
  }
  return best;
}

export interface AuthIdentityState {
  isLoggedIn: boolean;
  userId: number | null;
}

export interface AuthIdentityTransition {
  /** Null while signed out; otherwise the most recently observed account. */
  userId: number | null;
  /** True only when a new signed-in identity needs a save merge. */
  shouldMerge: boolean;
}

/** Track logout as a real identity transition so signing back into the same account merges again. */
export function transitionAuthIdentity(
  previousUserId: number | null,
  auth: AuthIdentityState,
): AuthIdentityTransition {
  if (!auth.isLoggedIn || auth.userId === null) {
    return { userId: null, shouldMerge: false };
  }
  if (auth.userId === previousUserId) {
    return { userId: previousUserId, shouldMerge: false };
  }
  return { userId: auth.userId, shouldMerge: true };
}

export interface AuthMergeResult<T> {
  winner: T | null;
  source: "memory" | "account" | "none";
  /** Memory progress is being superseded; keep a local backup of it. */
  backupMemory: boolean;
}

/**
 * Merge in-memory (guest) progress with the account save that PlayDrop
 * exposes via sdk.me.appData after onAuthChange sign-in. GameState is a
 * monolithic snapshot, so field-level merging could corrupt inventories
 * and derived stats; the safe merge is newest-valid-wins by lastSeenAt,
 * compared before any tick bumps the in-memory watermark. Ties keep the
 * in-memory copy (the account save already holds what was saved as a
 * guest, per the PlayDrop cloud-saves guide), so guest progress is never
 * dropped and a newer account save is never overwritten by older memory.
 */
export function resolveAuthMerge<T extends { lastSeenAt: number }>(
  memory: T | null,
  account: T | null,
): AuthMergeResult<T> {
  if (!memory && !account) return { winner: null, source: "none", backupMemory: false };
  if (!account) return { winner: memory, source: "memory", backupMemory: false };
  if (!memory) return { winner: account, source: "account", backupMemory: false };
  if (account.lastSeenAt > memory.lastSeenAt) {
    return { winner: account, source: "account", backupMemory: true };
  }
  return { winner: memory, source: "memory", backupMemory: false };
}

export type CloudSaveStatus = "idle" | "saving" | "saved" | "failed";

/**
 * Serialized appData writer: at most one updateAppData in flight, later
 * snapshots coalesce, failures retry with backoff. "saved" is reported only
 * after the host confirms; a failed write never discards the local save,
 * and the newest unsynced snapshot is retained so a later flush/enqueue
 * can retry it instead of losing it.
 */
export class CloudSaveQueue {
  private pending: Record<string, unknown> | null = null;
  private running = false;
  status: CloudSaveStatus = "idle";

  constructor(
    private write: (data: Record<string, unknown>) => Promise<unknown>,
    private onStatus: (status: CloudSaveStatus) => void = () => {},
    private retryDelaysMs: number[] = [1_000, 3_000, 9_000],
    private sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  /** True while a snapshot still needs a successful cloud write. */
  get hasPending(): boolean {
    return this.pending !== null;
  }

  enqueue(data: Record<string, unknown>): void {
    this.pending = data;
    if (!this.running) void this.drain();
  }

  /** Retry a retained (previously failed) snapshot, if any. */
  flush(): void {
    if (this.pending && !this.running) void this.drain();
  }

  /**
   * Drop the queued-but-not-started snapshot (e.g. an account save just
   * superseded guest progress). An in-flight write cannot be recalled;
   * callers enqueue the winning snapshot right after, and serialization
   * guarantees it lands last.
   */
  discardPending(): void {
    this.pending = null;
  }

  private setStatus(status: CloudSaveStatus): void {
    this.status = status;
    this.onStatus(status);
  }

  private async drain(): Promise<void> {
    this.running = true;
    try {
      while (this.pending) {
        const data = this.pending;
        this.pending = null;
        this.setStatus("saving");
        let ok = false;
        for (let attempt = 0; attempt <= this.retryDelaysMs.length; attempt++) {
          try {
            await this.write(data);
            ok = true;
            break;
          } catch {
            if (attempt < this.retryDelaysMs.length) {
              await this.sleep(this.retryDelaysMs[attempt]);
            }
          }
        }
        if (!ok && !this.pending) {
          // Retain the newest unsynced snapshot for a later retry; do not
          // spin here. A newer pending snapshot supersedes it instead.
          this.pending = data;
          this.setStatus("failed");
          break;
        }
        // Only claim saved when this snapshot (and nothing newer) landed.
        this.setStatus(ok && !this.pending ? "saved" : ok ? "saving" : "failed");
      }
    } finally {
      this.running = false;
    }
  }
}

export interface ThrottledCloudSaverOptions {
  /** Minimum spacing between routine cloud writes. Default 15s. */
  intervalMs?: number;
  retryDelaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
  setTimer?: (cb: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Throttles routine cloud persistence so per-second state updates do not
 * become per-second appData writes (PlayDrop guidance: save at
 * checkpoints, not every frame). schedule() only remembers the latest
 * snapshot; one write goes out per interval. flush() is for critical
 * events (breakthrough, import, sign-in merge) and page-leave: it starts
 * the write immediately but, being async, cannot guarantee completion
 * before unload — the local save remains the source of truth then.
 */
export class ThrottledCloudSaver {
  private readonly queue: CloudSaveQueue;
  private readonly intervalMs: number;
  private readonly setTimer: (cb: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private latest: Record<string, unknown> | null = null;
  private timer: unknown = null;

  constructor(
    write: (data: Record<string, unknown>) => Promise<unknown>,
    onStatus: (status: CloudSaveStatus) => void = () => {},
    options: ThrottledCloudSaverOptions = {},
  ) {
    this.queue = new CloudSaveQueue(write, onStatus, options.retryDelaysMs, options.sleep);
    this.intervalMs = options.intervalMs ?? 15_000;
    this.setTimer = options.setTimer ?? ((cb, ms) => setTimeout(cb, ms));
    this.clearTimer = options.clearTimer
      ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  get status(): CloudSaveStatus {
    return this.queue.status;
  }

  /** True while a snapshot still needs a successful cloud write. */
  get hasPending(): boolean {
    return this.latest !== null || this.queue.hasPending;
  }

  /** Routine update: remember the latest snapshot, write at most once per interval. */
  schedule(data: Record<string, unknown>): void {
    this.latest = data;
    if (this.timer === null) {
      this.timer = this.setTimer(() => {
        this.timer = null;
        this.flush();
      }, this.intervalMs);
    }
  }

  /** Critical event / page-leave: start writing the latest snapshot now. */
  flush(data?: Record<string, unknown>): void {
    if (data) this.latest = data;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    if (this.latest) {
      const snapshot = this.latest;
      this.latest = null;
      this.queue.enqueue(snapshot);
    } else {
      // Nothing new scheduled: retry a previously failed snapshot.
      this.queue.flush();
    }
  }

  /** Drop queued snapshots superseded by an account save (see queue). */
  discardPending(): void {
    this.latest = null;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    this.queue.discardPending();
  }

  dispose(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }
}
